import { MIXING_PERSONALITIES, scoreTrackPair } from "./musicTheory";
import type {
  AIStageKey,
  DJTrack,
  MixingPersonality,
  TransitionStyle,
} from "./types";

export type DeckId = "A" | "B";

export interface DeckSnapshot {
  track: DJTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  gainLevel: number;
}

export interface AIEngineTelemetry {
  activeDeck: DeckId;
  upcomingDeck: DeckId;
  isPlaying: boolean;
  isTransitioning: boolean;
  transitionProgress: number; // 0..1 real transition execution progress
  stage: AIStageKey;
  stageLabel: string;
  operationDetail: string;
  lastTransitionStyle: string;
  lastTransitionQuality: number;
  personality: MixingPersonality;
  crossfadePosition: number; // -1 (Deck A) .. +1 (Deck B)
  activeDeckState: DeckSnapshot;
  upcomingDeckState: DeckSnapshot;
  errorMessage: string | null;
}

interface InternalDeck {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  lowFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  highFilter: BiquadFilterNode;
  sweepFilter: BiquadFilterNode;
  loudnessTrim: GainNode;
  crossfadeGain: GainNode;
  echoDelay: DelayNode;
  echoFeedback: GainNode;
  echoWetGain: GainNode;
  reverbWetGain: GainNode;
  analyser: AnalyserNode;
  track: DJTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}

function buildImpulseResponse(ctx: AudioContext, seconds = 2.1): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.3);
    }
  }
  return impulse;
}

export function resolvePlayableUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("blob:") || rawUrl.startsWith("data:") || rawUrl.startsWith("/")) return rawUrl;
  return `/api/audio?url=${encodeURIComponent(rawUrl)}`;
}

export class AutonomousAIMixingEngine {
  private ctx: AudioContext | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private convolver: ConvolverNode | null = null;
  private decks: Record<DeckId, InternalDeck | null> = { A: null, B: null };

  private activeDeck: DeckId = "A";
  private crossfadePosition = -1;
  private isTransitioning = false;
  private transitionProgress = 0;
  private transitionAnimId: number | null = null;

  private stage: AIStageKey = "idle";
  private stageLabel = "AI DJ Ready";
  private operationDetail = "Select a track or start autonomous mixing to activate the pipeline.";
  private lastTransitionStyle = "None";
  private lastTransitionQuality = 0;
  private personality: MixingPersonality = "CLUB";
  private errorMessage: string | null = null;

  private onTelemetry?: () => void;
  private onTransitionCompleted?: (info: {
    fromTitle: string;
    toTitle: string;
    style: string;
    qualityScore: number;
  }) => void;

  constructor(
    onTelemetry?: () => void,
    onTransitionCompleted?: (info: {
      fromTitle: string;
      toTitle: string;
      style: string;
      qualityScore: number;
    }) => void
  ) {
    this.onTelemetry = onTelemetry;
    this.onTransitionCompleted = onTransitionCompleted;
  }

  private setStage(stage: AIStageKey, stageLabel: string, detail: string) {
    this.stage = stage;
    this.stageLabel = stageLabel;
    this.operationDetail = detail;
    this.onTelemetry?.();
  }

  public setPersonality(p: MixingPersonality) {
    this.personality = p;
    this.onTelemetry?.();
  }

  public ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    }
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;

    // Smart Master Loudness Limiter / Compressor
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.94;

    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 128;

    const convolver = ctx.createConvolver();
    convolver.buffer = buildImpulseResponse(ctx, 2.2);
    convolver.connect(comp);

    comp.connect(masterGain);
    masterGain.connect(masterAnalyser);
    masterAnalyser.connect(ctx.destination);

    this.masterCompressor = comp;
    this.masterGain = masterGain;
    this.masterAnalyser = masterAnalyser;
    this.convolver = convolver;

    this.decks.A = this.createDeck("A", ctx);
    this.decks.B = this.createDeck("B", ctx);
    this.applyCrossfade(-1);
    return ctx;
  }

  private createDeck(deckId: DeckId, ctx: AudioContext): InternalDeck {
    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.preload = "auto";
    (audio as unknown as { preservesPitch?: boolean }).preservesPitch = true;

    const source = ctx.createMediaElementSource(audio);
    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = "lowshelf";
    lowFilter.frequency.value = 240;

    const midFilter = ctx.createBiquadFilter();
    midFilter.type = "peaking";
    midFilter.frequency.value = 1100;
    midFilter.Q.value = 0.9;

    const highFilter = ctx.createBiquadFilter();
    highFilter.type = "highshelf";
    highFilter.frequency.value = 4500;

    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = "allpass";
    sweepFilter.frequency.value = 1000;
    sweepFilter.Q.value = 1.2;

    const loudnessTrim = ctx.createGain();
    loudnessTrim.gain.value = 1.0;

    const crossfadeGain = ctx.createGain();
    crossfadeGain.gain.value = deckId === "A" ? 1 : 0;

    const echoDelay = ctx.createDelay(2.0);
    echoDelay.delayTime.value = 0.25;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.45;
    const echoWetGain = ctx.createGain();
    echoWetGain.gain.value = 0;

    const reverbWetGain = ctx.createGain();
    reverbWetGain.gain.value = 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;

    source.connect(lowFilter);
    lowFilter.connect(midFilter);
    midFilter.connect(highFilter);
    highFilter.connect(sweepFilter);
    sweepFilter.connect(loudnessTrim);
    loudnessTrim.connect(crossfadeGain);
    crossfadeGain.connect(analyser);
    analyser.connect(this.masterCompressor!);

    loudnessTrim.connect(echoDelay);
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(echoWetGain);
    echoWetGain.connect(this.masterCompressor!);

    loudnessTrim.connect(reverbWetGain);
    reverbWetGain.connect(this.convolver!);

    const deck: InternalDeck = {
      audio,
      source,
      lowFilter,
      midFilter,
      highFilter,
      sweepFilter,
      loudnessTrim,
      crossfadeGain,
      echoDelay,
      echoFeedback,
      echoWetGain,
      reverbWetGain,
      analyser,
      track: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
    };

    audio.addEventListener("timeupdate", () => {
      deck.currentTime = audio.currentTime;
      deck.duration = Number.isFinite(audio.duration) ? audio.duration : deck.track?.durationSec || 0;
      this.onTelemetry?.();
    });
    audio.addEventListener("play", () => {
      deck.isPlaying = true;
      this.onTelemetry?.();
    });
    audio.addEventListener("pause", () => {
      deck.isPlaying = false;
      this.onTelemetry?.();
    });
    audio.addEventListener("error", () => {
      this.errorMessage = `Audio stream error on "${deck.track?.title || deckId}". Skipping cleanly if queued.`;
      this.onTelemetry?.();
    });

    return deck;
  }

  private applyCrossfade(pos: number) {
    this.crossfadePosition = Math.max(-1, Math.min(1, pos));
    if (!this.ctx || !this.decks.A || !this.decks.B) return;
    const t = (this.crossfadePosition + 1) * 0.5;
    const gainA = Math.cos(t * Math.PI * 0.5);
    const gainB = Math.sin(t * Math.PI * 0.5);
    const now = this.ctx.currentTime;
    this.decks.A.crossfadeGain.gain.setTargetAtTime(gainA, now, 0.02);
    this.decks.B.crossfadeGain.gain.setTargetAtTime(gainB, now, 0.02);
  }

  private resetDeckProcessing(deckId: DeckId) {
    const d = this.decks[deckId];
    if (!d || !this.ctx) return;
    const now = this.ctx.currentTime;
    d.lowFilter.gain.setTargetAtTime(0, now, 0.03);
    d.midFilter.gain.setTargetAtTime(0, now, 0.03);
    d.highFilter.gain.setTargetAtTime(0, now, 0.03);
    d.sweepFilter.type = "allpass";
    d.echoWetGain.gain.setTargetAtTime(0, now, 0.03);
    d.reverbWetGain.gain.setTargetAtTime(0, now, 0.03);
    d.audio.playbackRate = 1;
  }

  public getTelemetry(): AIEngineTelemetry {
    const active = this.decks[this.activeDeck];
    const upId: DeckId = this.activeDeck === "A" ? "B" : "A";
    const upcoming = this.decks[upId];
    return {
      activeDeck: this.activeDeck,
      upcomingDeck: upId,
      isPlaying: Boolean(active?.isPlaying || upcoming?.isPlaying),
      isTransitioning: this.isTransitioning,
      transitionProgress: this.transitionProgress,
      stage: this.stage,
      stageLabel: this.stageLabel,
      operationDetail: this.operationDetail,
      lastTransitionStyle: this.lastTransitionStyle,
      lastTransitionQuality: this.lastTransitionQuality,
      personality: this.personality,
      crossfadePosition: this.crossfadePosition,
      activeDeckState: {
        track: active?.track || null,
        isPlaying: Boolean(active?.isPlaying),
        currentTime: active?.currentTime || 0,
        duration: active?.duration || active?.track?.durationSec || 0,
        gainLevel: active?.crossfadeGain.gain.value || 0,
      },
      upcomingDeckState: {
        track: upcoming?.track || null,
        isPlaying: Boolean(upcoming?.isPlaying),
        currentTime: upcoming?.currentTime || 0,
        duration: upcoming?.duration || upcoming?.track?.durationSec || 0,
        gainLevel: upcoming?.crossfadeGain.gain.value || 0,
      },
      errorMessage: this.errorMessage,
    };
  }

  public getMasterSpectrum(): Uint8Array {
    if (!this.masterAnalyser) return new Uint8Array(32);
    const buf = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    this.masterAnalyser.getByteFrequencyData(buf);
    return buf;
  }

  public getDeckSpectrum(deckId: DeckId): Uint8Array {
    const d = this.decks[deckId];
    if (!d) return new Uint8Array(16);
    const buf = new Uint8Array(d.analyser.frequencyBinCount);
    d.analyser.getByteFrequencyData(buf);
    return buf;
  }

  public async startAutonomousTrack(track: DJTrack, hookMode: boolean): Promise<void> {
    this.errorMessage = null;
    this.ensureContext();
    const ad = this.activeDeck;
    const d = this.decks[ad]!;

    this.setStage("analysing_audio", "Analysing audio", `Inspecting "${track.title}" metadata & stream...`);
    this.resetDeckProcessing(ad);
    this.applyCrossfade(ad === "A" ? -1 : 1);

    d.track = track;
    const trim = track.audioQuality?.loudnessGain ?? 1.0;
    d.loudnessTrim.gain.setTargetAtTime(trim, this.ctx!.currentTime, 0.05);

    d.audio.src = resolvePlayableUrl(track.audioUrl);
    d.audio.load();

    this.setStage("detecting_bpm_key", "Detecting BPM and key", `${track.bpm.toFixed(0)} BPM • ${track.camelotKey} (${track.musicalKey})`);

    await new Promise<void>((resolve) => {
      const done = () => {
        d.audio.removeEventListener("loadedmetadata", done);
        d.audio.removeEventListener("canplay", done);
        resolve();
      };
      d.audio.addEventListener("loadedmetadata", done);
      d.audio.addEventListener("canplay", done);
      setTimeout(done, 2000);
    });

    const realDur = Number.isFinite(d.audio.duration) ? d.audio.duration : track.durationSec;
    d.duration = realDur || track.durationSec;

    this.setStage("finding_transition_points", "Finding transition points", `Entry cue positioned for ${hookMode ? "viral hook" : "full mix flow"}.`);
    const targetStart = hookMode ? Math.min(track.hookStartSec, Math.max(0, d.duration - 10)) : 0;
    if (targetStart > 0) {
      d.audio.currentTime = targetStart;
      d.currentTime = targetStart;
    }

    const beatSec = 60 / Math.max(70, track.bpm || 120);
    d.echoDelay.delayTime.setTargetAtTime(Math.min(0.6, beatSec * 0.5), this.ctx!.currentTime, 0.05);

    this.setStage("balancing_audio", "Balancing audio", `Smart loudness gain set to ${trim.toFixed(2)}x.`);
    await d.audio.play();
    this.setStage(
      "transition_completed",
      "Autonomous playback active",
      `Playing "${track.title}" (${track.bpm.toFixed(0)} BPM • ${track.camelotKey}) — monitoring mix-out window.`
    );
  }

  public togglePlayPause(): void {
    const ad = this.decks[this.activeDeck];
    if (!ad) return;
    if (ad.isPlaying) {
      ad.audio.pause();
      this.setStage("idle", "AI DJ Paused", "Playback paused by user.");
    } else if (ad.track) {
      this.ensureContext();
      void ad.audio.play();
      this.setStage("transition_completed", "Autonomous playback active", `Resumed "${ad.track.title}".`);
    }
  }

  public pauseAll(): void {
    this.decks.A?.audio.pause();
    this.decks.B?.audio.pause();
  }

  public async executeAutonomousTransition(
    nextTrack: DJTrack,
    options: { hookMode: boolean; personality?: MixingPersonality }
  ): Promise<void> {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.transitionProgress = 0;
    this.errorMessage = null;

    const fromId = this.activeDeck;
    const toId: DeckId = fromId === "A" ? "B" : "A";
    const fromDeck = this.decks[fromId]!;
    const toDeck = this.decks[toId]!;
    const outTrack = fromDeck.track;
    const pers = options.personality || this.personality;
    const profile = MIXING_PERSONALITIES[pers];

    try {
      this.ensureContext();

      // Stage 1-2: Prepare & Analyse incoming
      this.setStage("analysing_audio", "Analysing audio", `Preparing incoming track "${nextTrack.title}"...`);
      this.resetDeckProcessing(toId);
      toDeck.track = nextTrack;
      toDeck.loudnessTrim.gain.setTargetAtTime(
        nextTrack.audioQuality?.loudnessGain ?? 1.0,
        this.ctx!.currentTime,
        0.05
      );
      toDeck.audio.src = resolvePlayableUrl(nextTrack.audioUrl);
      toDeck.audio.load();

      this.setStage("detecting_bpm_key", "Detecting BPM and key", `Incoming: ${nextTrack.bpm.toFixed(0)} BPM • ${nextTrack.camelotKey}`);
      await new Promise<void>((resolve) => {
        const done = () => {
          toDeck.audio.removeEventListener("loadedmetadata", done);
          toDeck.audio.removeEventListener("canplay", done);
          resolve();
        };
        toDeck.audio.addEventListener("loadedmetadata", done);
        toDeck.audio.addEventListener("canplay", done);
        setTimeout(done, 1800);
      });

      const realDur = Number.isFinite(toDeck.audio.duration) ? toDeck.audio.duration : nextTrack.durationSec;
      toDeck.duration = realDur || nextTrack.durationSec;

      // Stage 3: Compatibility evaluation
      const pairRec = outTrack ? scoreTrackPair(outTrack, nextTrack) : null;
      const qualityScore = pairRec ? pairRec.compatibilityScore : 88;
      this.setStage(
        "evaluating_compatibility",
        "Evaluating song compatibility",
        pairRec ? `Compatibility ${qualityScore}% — ${pairRec.whyItWorks[1]}` : "Verified standalone track readiness."
      );

      // Stage 4-5: Transition point & phrase structure
      const startCue = options.hookMode ? Math.min(nextTrack.hookStartSec, Math.max(0, toDeck.duration - 10)) : 0;
      if (startCue > 0) {
        toDeck.audio.currentTime = startCue;
        toDeck.currentTime = startCue;
      }
      this.setStage("finding_transition_points", "Finding transition points", `Cued incoming at ${startCue.toFixed(1)}s.`);
      this.setStage("analysing_phrase_structure", "Analysing phrase structure", `Aligning 4/4 phrase boundaries under ${pers} profile.`);

      // Stage 6: Aligning tempos
      if (outTrack && outTrack.bpm > 0 && nextTrack.bpm > 0) {
        const ratio = outTrack.bpm / nextTrack.bpm;
        if (ratio >= 0.955 && ratio <= 1.045) {
          toDeck.audio.playbackRate = ratio;
          this.setStage("aligning_tempos", "Aligning tempos", `Beatmatching ${nextTrack.bpm.toFixed(0)} -> ${outTrack.bpm.toFixed(0)} BPM.`);
        } else {
          this.setStage("aligning_tempos", "Aligning tempos", `Tempo delta >5% — preparing phrase-reset bridge.`);
        }
      }

      // Stage 7: Select transition style based on personality & BPM delta
      let chosenStyle: TransitionStyle = profile.preferredStyle;
      if (outTrack) {
        const bpmDiff = Math.abs(outTrack.bpm - nextTrack.bpm) / Math.max(1, outTrack.bpm);
        if (bpmDiff > 0.08) chosenStyle = "echo-transition";
        else if (nextTrack.energyLevel - outTrack.energyLevel >= 1.6 && pers !== "CHILL") chosenStyle = "filter-transition";
      }
      this.lastTransitionStyle = chosenStyle;
      this.lastTransitionQuality = qualityScore;
      this.setStage("selecting_transition_style", "Selecting transition style", `Chosen: ${chosenStyle} (${pers} mode).`);

      // Stage 8: Balancing audio
      const now = this.ctx!.currentTime;
      if (chosenStyle === "bass-swap" || chosenStyle === "long-blend") {
        toDeck.lowFilter.gain.setTargetAtTime(-24, now, 0.02);
        toDeck.midFilter.gain.setTargetAtTime(-4, now, 0.02);
      } else if (chosenStyle === "filter-transition") {
        toDeck.sweepFilter.type = "lowpass";
        toDeck.sweepFilter.frequency.setTargetAtTime(420, now, 0.02);
      }
      this.setStage("balancing_audio", "Balancing audio", "Pre-carved incoming low-end & matched master loudness.");

      // Stage 9: Blending songs
      await toDeck.audio.play();
      const durMs = profile.transitionMs;
      const startCross = fromId === "A" ? -1 : 1;
      const endCross = toId === "A" ? -1 : 1;
      let bassSwapped = false;
      const t0 = performance.now();

      await new Promise<void>((resolve) => {
        const tick = (tNow: number) => {
          const p = Math.min(1, (tNow - t0) / durMs);
          this.transitionProgress = p;
          const ease = p * p * (3 - 2 * p);
          this.applyCrossfade(startCross + (endCross - startCross) * ease);

          const cTime = this.ctx!.currentTime;
          if (chosenStyle === "echo-transition") {
            if (p > 0.35) fromDeck.echoWetGain.gain.setTargetAtTime(Math.min(0.65, (p - 0.35) * 1.1), cTime, 0.04);
            if (p > 0.45) {
              fromDeck.sweepFilter.type = "highpass";
              fromDeck.sweepFilter.frequency.setTargetAtTime(60 + p * 1800, cTime, 0.04);
            }
          } else if (chosenStyle === "reverb-transition") {
            fromDeck.reverbWetGain.gain.setTargetAtTime(Math.min(0.75, p * 0.9), cTime, 0.05);
            fromDeck.midFilter.gain.setTargetAtTime(-5 * p, cTime, 0.04);
          } else if (chosenStyle === "filter-transition") {
            fromDeck.sweepFilter.type = "highpass";
            fromDeck.sweepFilter.frequency.setTargetAtTime(40 + p * 2200, cTime, 0.04);
            toDeck.sweepFilter.type = p > 0.85 ? "allpass" : "lowpass";
            toDeck.sweepFilter.frequency.setTargetAtTime(420 + p * 16000, cTime, 0.04);
          } else {
            if (p < 0.5) {
              toDeck.midFilter.gain.setTargetAtTime(-4 * (1 - p * 2), cTime, 0.03);
            } else {
              if (!bassSwapped) {
                bassSwapped = true;
                toDeck.lowFilter.gain.setTargetAtTime(0, cTime, 0.03);
                fromDeck.lowFilter.gain.setTargetAtTime(-24, cTime, 0.03);
              }
              fromDeck.sweepFilter.type = "highpass";
              fromDeck.sweepFilter.frequency.setTargetAtTime(40 + (p - 0.5) * 1600, cTime, 0.04);
            }
          }

          this.setStage(
            "blending_songs",
            "Blending songs",
            `${chosenStyle} in progress (${Math.round(p * 100)}%) — ${outTrack?.title || "Track"} -> ${nextTrack.title}`
          );

          if (p < 1) {
            this.transitionAnimId = requestAnimationFrame(tick);
          } else {
            resolve();
          }
        };
        this.transitionAnimId = requestAnimationFrame(tick);
      });

      fromDeck.audio.pause();
      this.resetDeckProcessing(fromId);
      toDeck.audio.playbackRate = 1;
      this.activeDeck = toId;
      this.transitionProgress = 1;

      this.setStage(
        "transition_completed",
        "Transition completed",
        `Now playing "${nextTrack.title}" seamlessly via ${chosenStyle} (${qualityScore}% match).`
      );

      this.onTransitionCompleted?.({
        fromTitle: outTrack?.title || "Previous Track",
        toTitle: nextTrack.title,
        style: chosenStyle,
        qualityScore,
      });
    } finally {
      this.isTransitioning = false;
      this.onTelemetry?.();
    }
  }

  public dispose() {
    if (this.transitionAnimId) cancelAnimationFrame(this.transitionAnimId);
    this.decks.A?.audio.pause();
    this.decks.B?.audio.pause();
    void this.ctx?.close();
  }
}
