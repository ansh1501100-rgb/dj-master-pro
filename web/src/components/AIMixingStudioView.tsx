"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Cpu,
  Disc3,
  Flame,
  Loader2,
  Pause,
  Play,
  SkipForward,
  Sparkles,
} from "lucide-react";
import {
  EnergyProgressionGraph,
  LiveSpectrumBars,
  SynchronizedDualWaveforms,
} from "@/components/WaveformVisualizer";
import type { AIEngineTelemetry, AutonomousAIMixingEngine } from "@/lib/djAudioEngine";
import { MIXING_PERSONALITIES, scoreTrackPair } from "@/lib/musicTheory";
import type {
  AIStageKey,
  DJTrack,
  LanguageOption,
  MixingPersonality,
  VibeGenreOption,
} from "@/lib/types";

const AI_PIPELINE_STEPS: { key: AIStageKey; label: string }[] = [
  { key: "analysing_audio", label: "Analysing audio" },
  { key: "detecting_bpm_key", label: "Detecting BPM and key" },
  { key: "evaluating_compatibility", label: "Evaluating song compatibility" },
  { key: "finding_transition_points", label: "Finding transition points" },
  { key: "analysing_phrase_structure", label: "Analysing phrase structure" },
  { key: "aligning_tempos", label: "Aligning tempos" },
  { key: "selecting_transition_style", label: "Selecting transition style" },
  { key: "balancing_audio", label: "Balancing audio" },
  { key: "blending_songs", label: "Blending songs" },
  { key: "transition_completed", label: "Transition completed" },
];

const LANGUAGES: LanguageOption[] = [
  "All",
  "Hindi",
  "Punjabi",
  "Haryanvi",
  "English",
  "Bhojpuri",
  "Tamil",
  "Sufi",
];

const VIBES: VibeGenreOption[] = [
  "Party & Viral Hits",
  "Club / EDM / House",
  "Desi Hip-Hop & Rap",
  "Bhangra & Wedding",
  "Romantic & Chill",
  "Retro 90s / 2000s",
  "Workout / High Energy",
  "Lo-Fi & Late Night",
];

export function AIMixingStudioView({
  engine,
  telemetry,
  queue,
  activeIdx,
  setActiveIdx,
  language,
  vibe,
  hookMode,
  setHookMode,
  personality,
  setPersonality,
  onSelectMoodFeed,
  loadingFeed,
}: {
  engine: AutonomousAIMixingEngine;
  telemetry: AIEngineTelemetry;
  queue: DJTrack[];
  activeIdx: number;
  setActiveIdx: (idx: number) => void;
  language: LanguageOption;
  vibe: VibeGenreOption;
  hookMode: boolean;
  setHookMode: (v: boolean) => void;
  personality: MixingPersonality;
  setPersonality: (p: MixingPersonality) => void;
  onSelectMoodFeed: (lang: LanguageOption, vb: VibeGenreOption, autoStart?: boolean) => Promise<void>;
  loadingFeed: boolean;
}) {
  const [autoAdvance, setAutoAdvance] = useState(true);
  const autoTriggeredRef = useRef(false);

  const currentTrack = telemetry.activeDeckState.track || queue[activeIdx] || null;
  const nextIdx = queue.length > 1 ? (activeIdx + 1) % queue.length : -1;
  const upcomingTrack =
    telemetry.isTransitioning && telemetry.upcomingDeckState.track
      ? telemetry.upcomingDeckState.track
      : nextIdx >= 0
      ? queue[nextIdx]
      : null;

  const pairMatch =
    currentTrack && upcomingTrack ? scoreTrackPair(currentTrack, upcomingTrack) : null;

  const currentDur = telemetry.activeDeckState.duration || currentTrack?.durationSec || 30;
  const currentProg = currentDur > 0 ? telemetry.activeDeckState.currentTime / currentDur : 0;
  const upcomingDur = telemetry.upcomingDeckState.duration || upcomingTrack?.durationSec || 30;
  const upcomingProg =
    telemetry.isTransitioning && upcomingDur > 0
      ? telemetry.upcomingDeckState.currentTime / upcomingDur
      : 0;

  // Automatic transition trigger when reaching exit cue
  useEffect(() => {
    if (
      !autoAdvance ||
      !telemetry.activeDeckState.isPlaying ||
      !currentTrack ||
      telemetry.isTransitioning ||
      queue.length < 2
    ) {
      return;
    }
    const targetExit = hookMode
      ? Math.min(currentTrack.hookEndSec, Math.max(14, currentDur - 8))
      : Math.max(18, currentDur - 10);

    if (telemetry.activeDeckState.currentTime >= targetExit && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      void handleNextAutonomousTransition();
    }
  });

  async function handleStartOrPlayCurrent(idx = activeIdx) {
    const trk = queue[idx];
    if (!trk) return;
    autoTriggeredRef.current = false;
    setActiveIdx(idx);
    await engine.startAutonomousTrack(trk, hookMode);
  }

  async function handleNextAutonomousTransition(explicitIdx?: number) {
    if (queue.length < 2 || telemetry.isTransitioning) return;
    const targetIdx = explicitIdx !== undefined ? explicitIdx : (activeIdx + 1) % queue.length;
    const nextT = queue[targetIdx];
    if (!nextT) return;
    autoTriggeredRef.current = false;
    setActiveIdx(targetIdx);
    await engine.executeAutonomousTransition(nextT, { hookMode, personality });
  }

  const activeStageIdx = AI_PIPELINE_STEPS.findIndex((s) => s.key === telemetry.stage);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-5"
    >
      {/* Top Studio Controls Bar (Preferences + Personalities — zero manual hardware clutter) */}
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#67E8F9]">
              <Cpu className="h-4 w-4" /> Autonomous AI Mixing Studio
            </div>
            <h2 className="mt-0.5 font-heading text-xl font-bold text-[#F5F3FF]">
              Live Mixing Workspace
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setHookMode(!hookMode)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                hookMode
                  ? "border-[#8B5CF6]/50 bg-[#8B5CF6]/15 text-[#F5F3FF]"
                  : "border-[#292936] bg-[#111119] text-[#9292A5]"
              }`}
              title="Start songs right at their viral peak/hook or play full tracks"
            >
              <Flame className="h-3.5 w-3.5 text-[#38BDF8]" />
              {hookMode ? "Highlight / Hook Flow" : "Full Track Journey"}
            </button>

            <button
              onClick={() => setAutoAdvance(!autoAdvance)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                autoAdvance
                  ? "border-[#4ADE80]/40 bg-[#4ADE80]/10 text-[#4ADE80]"
                  : "border-[#292936] bg-[#111119] text-[#9292A5]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {autoAdvance ? "Autonomous Queue: ON" : "Autonomous Queue: PAUSED"}
            </button>

            <button
              onClick={() =>
                telemetry.activeDeckState.track
                  ? engine.togglePlayPause()
                  : void handleStartOrPlayCurrent(activeIdx)
              }
              disabled={!queue.length || loadingFeed}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-4 py-2 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-40"
            >
              {loadingFeed ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : telemetry.activeDeckState.isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              {telemetry.activeDeckState.isPlaying
                ? "Pause AI DJ"
                : telemetry.activeDeckState.track
                ? "Resume AI DJ"
                : "Start Autonomous Mix"}
            </button>

            <button
              onClick={() => void handleNextAutonomousTransition()}
              disabled={telemetry.isTransitioning || queue.length < 2}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#292936] bg-[#20202B] px-3.5 py-2 text-xs font-medium text-[#F5F3FF] hover:border-[#38BDF8]/50 disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5 text-[#38BDF8]" />
              Trigger Next AI Transition
            </button>
          </div>
        </div>

        {/* Mixing Personalities */}
        <div className="grid gap-2 sm:grid-cols-5">
          {(Object.keys(MIXING_PERSONALITIES) as MixingPersonality[]).map((pKey) => {
            const prof = MIXING_PERSONALITIES[pKey];
            const active = personality === pKey;
            return (
              <button
                key={pKey}
                onClick={() => {
                  setPersonality(pKey);
                  engine.setPersonality(pKey);
                }}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active
                    ? "border-[#8B5CF6] bg-[#8B5CF6]/15"
                    : "border-[#292936] bg-[#111119] hover:border-[#3a3a4c]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-heading text-xs font-bold text-[#F5F3FF]">{prof.id}</span>
                  <span className="font-mono-tech text-[10px] text-[#67E8F9]">
                    {(prof.transitionMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-[#9292A5]">{prof.tagline}</p>
              </button>
            );
          })}
        </div>

        {/* Language & Mood Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={language}
            onChange={(e) =>
              void onSelectMoodFeed(e.target.value as LanguageOption, vibe, telemetry.isPlaying)
            }
            className="rounded-lg border border-[#292936] bg-[#111119] px-3 py-1.5 text-xs text-[#F5F3FF]"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                Language: {l}
              </option>
            ))}
          </select>
          <select
            value={vibe}
            onChange={(e) =>
              void onSelectMoodFeed(language, e.target.value as VibeGenreOption, telemetry.isPlaying)
            }
            className="rounded-lg border border-[#292936] bg-[#111119] px-3 py-1.5 text-xs text-[#F5F3FF]"
          >
            {VIBES.map((v) => (
              <option key={v} value={v}>
                Mood / Genre: {v}
              </option>
            ))}
          </select>
          <span className="text-xs text-[#9292A5]">
            {queue.length} sequenced tracks in active studio pool
          </span>
        </div>
      </div>

      {/* Main Studio Grid: Current & Upcoming + Dual Synchronized Waveforms */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Current vs Upcoming Artwork + Technical Telemetry */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Current Track Card */}
            <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#171721] p-4">
              <div className="flex items-center gap-3.5">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#292936] bg-[#111119]">
                  {currentTrack?.artworkUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Disc3
                        className={`h-7 w-7 text-[#8B5CF6] ${
                          telemetry.activeDeckState.isPlaying ? "animate-spin" : ""
                        }`}
                      />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8B5CF6]">
                    Now Playing • Deck {telemetry.activeDeck}
                  </span>
                  <h3 className="truncate font-heading text-base font-semibold text-[#F5F3FF]">
                    {currentTrack?.title || "No Track Loaded"}
                  </h3>
                  <p className="truncate text-xs text-[#9292A5]">
                    {currentTrack?.artist || "Select a playlist or upload audio"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2 font-mono-tech text-[11px] text-[#67E8F9]">
                    <span>{currentTrack ? `${currentTrack.bpm.toFixed(0)} BPM` : "— BPM"}</span>
                    <span>•</span>
                    <span>
                      {currentTrack
                        ? `${currentTrack.camelotKey} (${currentTrack.musicalKey})`
                        : "— Key"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] font-mono-tech text-[#9292A5]">
                <span>{telemetry.activeDeckState.currentTime.toFixed(1)}s</span>
                <div className="mx-3 h-1.5 flex-1 overflow-hidden rounded-full bg-[#292936]">
                  <div
                    className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8]"
                    style={{ width: `${Math.min(100, currentProg * 100)}%` }}
                  />
                </div>
                <span>{currentDur.toFixed(0)}s</span>
              </div>
            </div>

            {/* Upcoming Track Card */}
            <div className="rounded-xl border border-[#292936] bg-[#171721] p-4">
              <div className="flex items-center gap-3.5">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#292936] bg-[#111119]">
                  {upcomingTrack?.artworkUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={upcomingTrack.artworkUrl}
                      alt={upcomingTrack.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Disc3 className="h-7 w-7 text-[#38BDF8]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    Queued Next • Deck {telemetry.upcomingDeck}
                  </span>
                  <h3 className="truncate font-heading text-base font-semibold text-[#F5F3FF]">
                    {upcomingTrack?.title || "End of Queue"}
                  </h3>
                  <p className="truncate text-xs text-[#9292A5]">
                    {upcomingTrack?.artist || "Add more tracks"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2 font-mono-tech text-[11px] text-[#67E8F9]">
                    <span>{upcomingTrack ? `${upcomingTrack.bpm.toFixed(0)} BPM` : "— BPM"}</span>
                    <span>•</span>
                    <span>{upcomingTrack ? upcomingTrack.camelotKey : "— Key"}</span>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px]">
                <span className="text-[#9292A5]">Transition Quality Forecast</span>
                <span className="font-mono-tech font-semibold text-[#4ADE80]">
                  {pairMatch ? `${pairMatch.compatibilityScore}% Match` : "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Synchronized Waveforms + Neural Merge Visualizer */}
          <div className="rounded-2xl border border-[#292936] bg-[#171721] p-4 space-y-3">
            <SynchronizedDualWaveforms
              engine={engine}
              currentTrack={currentTrack}
              upcomingTrack={upcomingTrack}
              currentProgress={currentProg}
              upcomingProgress={upcomingProg}
              isTransitioning={telemetry.isTransitioning}
              transitionProgress={telemetry.transitionProgress}
            />
            <LiveSpectrumBars engine={engine} />
          </div>

          {/* Energy Progression Graph + Transition Timeline */}
          <div className="grid gap-4 sm:grid-cols-2">
            <EnergyProgressionGraph tracks={queue} activeIndex={activeIdx} />

            <div className="rounded-xl border border-[#292936] bg-[#111119] p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#9292A5]">Current AI Operation</span>
                <span className="font-mono-tech text-[#4ADE80]">
                  {telemetry.lastTransitionQuality > 0
                    ? `Last Blend: ${telemetry.lastTransitionQuality}%`
                    : "Ready"}
                </span>
              </div>
              <p className="my-2 text-xs leading-relaxed text-[#F5F3FF]">
                {telemetry.operationDetail}
              </p>
              <div className="flex items-center justify-between text-[11px] font-mono-tech text-[#9292A5]">
                <span>Style: {pairMatch?.suggestedTransition || telemetry.lastTransitionStyle}</span>
                <span>
                  {telemetry.isTransitioning
                    ? `${Math.round(telemetry.transitionProgress * 100)}%`
                    : "Standby"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live 10-Stage AI Processing Pipeline + Upcoming Queue */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#292936] bg-[#171721] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-sm font-semibold text-[#F5F3FF]">
                AI Processing Pipeline
              </h3>
              <span className="font-mono-tech text-[11px] text-[#67E8F9]">{telemetry.stageLabel}</span>
            </div>

            <div className="space-y-1.5">
              {AI_PIPELINE_STEPS.map((step, idx) => {
                const isActive = step.key === telemetry.stage;
                const isDone = activeStageIdx > idx || telemetry.stage === "transition_completed";
                return (
                  <div
                    key={step.key}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                      isActive
                        ? "border border-[#8B5CF6]/50 bg-[#8B5CF6]/15 text-[#F5F3FF]"
                        : isDone
                        ? "text-[#4ADE80]"
                        : "text-[#9292A5]"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {isDone && !isActive ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                      ) : isActive ? (
                        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#67E8F9]" />
                      ) : (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#292936]" />
                      )}
                      {step.label}
                    </span>
                    <span className="font-mono-tech text-[10px]">
                      {isActive ? "ACTIVE" : isDone ? "OK" : "—"}
                    </span>
                  </div>
                );
              })}
            </div>

            {telemetry.errorMessage && (
              <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                {telemetry.errorMessage}
              </div>
            )}
          </div>

          {/* Sequenced Queue */}
          <div className="rounded-2xl border border-[#292936] bg-[#171721] p-4">
            <h3 className="mb-2.5 font-heading text-sm font-semibold text-[#F5F3FF]">
              AI Sequenced Mix Timeline
            </h3>
            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {queue.map((t, idx) => {
                const isCur = idx === activeIdx;
                return (
                  <button
                    key={`${t.id}_${idx}`}
                    onClick={() => void handleNextAutonomousTransition(idx)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                      isCur
                        ? "border-[#8B5CF6] bg-[#8B5CF6]/15"
                        : "border-[#292936] bg-[#111119] hover:border-[#38BDF8]/40"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate text-xs font-medium text-[#F5F3FF]">
                        {idx + 1}. {t.title}
                      </div>
                      <div className="truncate text-[11px] text-[#9292A5]">{t.artist}</div>
                    </div>
                    <span className="shrink-0 font-mono-tech text-[10px] text-[#67E8F9]">
                      {t.bpm.toFixed(0)} • {t.camelotKey}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
