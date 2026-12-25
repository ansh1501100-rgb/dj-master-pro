import { KEY_TO_CAMELOT } from "./musicTheory";
import type { AudioQualityInfo, DJTrack } from "./types";

const PITCH_CLASSES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MAJOR_PROF = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROF = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function normalizeVec(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}
const MAJ_N = normalizeVec(MAJOR_PROF);
const MIN_N = normalizeVec(MINOR_PROF);

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export async function analyzeLocalAudioFile(
  file: File,
  onProgress?: (stage: string) => void
): Promise<DJTrack> {
  onProgress?.("Decoding audio stream...");
  const arrayBuf = await file.arrayBuffer();
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
    const sr = audioBuf.sampleRate;
    const ch0 = audioBuf.getChannelData(0);
    const durationSec = Number(audioBuf.duration.toFixed(2));

    onProgress?.("Measuring BPM & rhythmic pulse...");
    const maxSamples = Math.min(ch0.length, Math.floor(sr * 90));
    const hop = Math.floor(sr * 0.023);
    const energies: number[] = [];
    let totalSq = 0;
    let totalPeak = 0;
    let clippedSamples = 0;
    let silentFrames = 0;
    let sampledCount = 0;

    for (let i = 0; i + hop < maxSamples; i += hop) {
      let sumSq = 0;
      let frameCount = 0;
      for (let j = 0; j < hop; j += 2) {
        const v = ch0[i + j];
        const absV = Math.abs(v);
        sumSq += v * v;
        totalSq += v * v;
        if (absV > totalPeak) totalPeak = absV;
        if (absV >= 0.992) clippedSamples++;
        sampledCount++;
        frameCount++;
      }
      const frameRms = Math.sqrt(sumSq / Math.max(1, frameCount));
      if (frameRms < 0.008) silentFrames++;
      energies.push(frameRms);
    }

    // Smart Loudness & Quality Analysis
    const globalRms = Math.sqrt(totalSq / Math.max(1, sampledCount));
    const rmsDbfs = Number((20 * Math.log10(Math.max(1e-6, globalRms))).toFixed(1));
    const peakDbfs = Number((20 * Math.log10(Math.max(1e-6, totalPeak))).toFixed(1));
    const clippingRatio = Number((clippedSamples / Math.max(1, sampledCount)).toFixed(4));
    const silenceRatio = Number((silentFrames / Math.max(1, energies.length)).toFixed(3));
    // Normalize target around -14 dBFS RMS for consistent AI mixing loudness
    const targetRms = 0.20;
    const loudnessGain = Number(Math.max(0.55, Math.min(1.45, targetRms / Math.max(0.03, globalRms))).toFixed(2));

    const qualityIssues: string[] = [];
    if (clippingRatio > 0.005) qualityIssues.push("Digital clipping detected — AI reduces gain slightly.");
    if (silenceRatio > 0.18) qualityIssues.push("Extended silence detected — AI trims dead-air cue.");
    if (rmsDbfs < -22) qualityIssues.push("Low mastering loudness — AI boosts track gain.");
    const qualityRating: AudioQualityInfo["rating"] =
      clippingRatio > 0.015 ? "Needs Attention" : qualityIssues.length === 0 ? "Excellent" : "Good";

    const flux: number[] = [0];
    for (let i = 1; i < energies.length; i++) {
      flux.push(Math.max(0, energies[i] - energies[i - 1]));
    }

    const frameRate = sr / hop;
    const minLag = Math.floor((60 / 175) * frameRate);
    const maxLag = Math.ceil((60 / 65) * frameRate);
    let bestLag = minLag;
    let bestCorr = -1;
    let totalCorr = 0;
    let countLag = 0;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let c = 0;
      for (let i = 0; i < flux.length - lag; i++) {
        c += flux[i] * flux[i + lag];
      }
      totalCorr += c;
      countLag++;
      if (c > bestCorr) {
        bestCorr = c;
        bestLag = lag;
      }
    }
    const rawBpm = (60 * frameRate) / Math.max(1, bestLag);
    const bpm = Number(Math.max(65, Math.min(175, rawBpm)).toFixed(1));
    const avgCorr = totalCorr / Math.max(1, countLag);
    const bpmConfidence = Number(Math.min(0.96, Math.max(0.4, bestCorr / (avgCorr * 2.4 + 1e-6))).toFixed(2));

    onProgress?.("Detecting musical key & Camelot profile...");
    const chroma = new Array(12).fill(0);
    const segStart = Math.min(ch0.length - 4096, Math.floor(ch0.length * 0.25));
    const winN = 4096;
    if (segStart >= 0 && segStart + winN <= ch0.length) {
      for (let pc = 0; pc < 12; pc++) {
        let pSum = 0;
        for (const oct of [3, 4, 5]) {
          const midi = (oct + 1) * 12 + pc;
          const freq = 440 * Math.pow(2, (midi - 69) / 12);
          const k = Math.round((winN * freq) / sr);
          const omega = (2 * Math.PI * k) / winN;
          const coeff = 2 * Math.cos(omega);
          let q1 = 0;
          let q2 = 0;
          for (let n = 0; n < winN; n++) {
            const q0 = coeff * q1 - q2 + ch0[segStart + n];
            q2 = q1;
            q1 = q0;
          }
          pSum += Math.sqrt(Math.max(0, q1 * q1 + q2 * q2 - q1 * q2 * coeff));
        }
        chroma[pc] = pSum;
      }
    }
    const chromaNorm = normalizeVec(chroma);
    let bestKey = "A minor";
    let bestKeyScore = -1;
    let secondScore = -1;
    for (let i = 0; i < 12; i++) {
      const rotated = chromaNorm.map((_, idx) => chromaNorm[(idx + i) % 12]);
      const majS = dot(rotated, MAJ_N);
      const minS = dot(rotated, MIN_N);
      for (const [sc, name] of [
        [majS, `${PITCH_CLASSES[i]} major`],
        [minS, `${PITCH_CLASSES[i]} minor`],
      ] as [number, string][]) {
        if (sc > bestKeyScore) {
          secondScore = bestKeyScore;
          bestKeyScore = sc;
          bestKey = name;
        } else if (sc > secondScore) {
          secondScore = sc;
        }
      }
    }
    const keyConfidence = Number(
      Math.min(0.95, Math.max(0.3, bestKeyScore * 0.7 + (bestKeyScore - secondScore) * 2)).toFixed(2)
    );
    const camelotKey = KEY_TO_CAMELOT[bestKey] || "8A";

    onProgress?.("Extracting 128-bar waveform & phrase cues...");
    const bars = 128;
    const chunk = Math.max(1, Math.floor(ch0.length / bars));
    const peaks: number[] = [];
    for (let b = 0; b < bars; b++) {
      let mx = 0;
      const start = b * chunk;
      for (let j = 0; j < chunk; j += 16) {
        const a = Math.abs(ch0[start + j] || 0);
        if (a > mx) mx = a;
      }
      peaks.push(mx);
    }
    const maxPk = Math.max(...peaks, 0.01);
    const normPeaks = peaks.map((p) => Number((p / maxPk).toFixed(3)));

    const minHookBar = Math.floor(bars * 0.16);
    const maxHookBar = Math.floor(bars * 0.75);
    let peakBar = minHookBar;
    let peakVal = -1;
    for (let b = minHookBar; b <= maxHookBar; b++) {
      const avgWindow = (normPeaks[b] + (normPeaks[b + 1] || 0) + (normPeaks[b + 2] || 0)) / 3;
      if (avgWindow > peakVal) {
        peakVal = avgWindow;
        peakBar = b;
      }
    }
    const hookStartSec = Number(Math.max(4, (peakBar / bars) * durationSec - 2).toFixed(1));
    const hookEndSec = Number(Math.min(durationSec - 6, hookStartSec + 38).toFixed(1));
    const outroCueSec = Number(Math.max(hookStartSec + 10, durationSec - 22).toFixed(1));

    const meanEnergy = normPeaks.reduce((s, x) => s + x, 0) / normPeaks.length;
    const energyLevel = Number(Math.min(9.8, Math.max(2.8, meanEnergy * 11.5)).toFixed(1));

    const objectUrl = URL.createObjectURL(file);
    const parts = file.name.replace(/\.[^.]+$/, "").split(" - ");
    const artist = parts.length > 1 ? parts[0].trim() : "Uploaded Artist";
    const cleanTitle = parts.length > 1 ? parts.slice(1).join(" - ").trim() : parts[0].trim();

    return {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      artist,
      genre: bpm > 118 ? "Club / Electronic" : bpm > 100 ? "Pop / Dance" : "Hip-Hop / Groove",
      language: "Local",
      durationSec,
      bpm,
      bpmConfidence,
      musicalKey: bestKey,
      camelotKey,
      keyConfidence,
      energyLevel,
      mood: energyLevel >= 7.5 ? "Peak Energy" : energyLevel >= 5.5 ? "Groovy" : "Atmospheric",
      vocalPresence: 0.55,
      percussiveRatio: 0.68,
      rhythmDensity: 0.65,
      audioUrl: objectUrl,
      source: "local",
      isFullTrack: true,
      analysisStatus: "analysed",
      addedAt: new Date().toISOString(),
      hookStartSec,
      hookEndSec,
      outroCueSec,
      waveformPeaks: normPeaks,
      waveformReal: true,
      audioQuality: {
        rmsDbfs,
        peakDbfs,
        clippingRatio,
        silenceRatio,
        loudnessGain,
        rating: qualityRating,
        issues: qualityIssues,
      },
      cues: [
        { name: "Phrase 1 Intro", timeSec: 0, type: "entry" },
        { name: "Peak / Hook Cue", timeSec: hookStartSec, type: "drop" },
        { name: "AI Mix-Out Cue", timeSec: outroCueSec, type: "exit" },
      ],
    };
  } finally {
    await ctx.close();
  }
}
