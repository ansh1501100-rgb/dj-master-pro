"use client";

import React from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  Clock,
  Disc3,
  Music2,
  Play,
  Sparkles,
  TrendingUp,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { recommendTracks } from "@/lib/musicTheory";
import type { AIEngineTelemetry } from "@/lib/djAudioEngine";
import type { ActivityEvent, DJTrack, SavedMix, ScoringWeights } from "@/lib/types";

export function DashboardView({
  telemetry,
  library,
  savedMixes,
  activities,
  weights,
  completedTransitions,
  onStartAutoMix,
  onNavigate,
  onReplayMix,
}: {
  telemetry: AIEngineTelemetry;
  library: DJTrack[];
  savedMixes: SavedMix[];
  activities: ActivityEvent[];
  weights: ScoringWeights;
  completedTransitions: number;
  onStartAutoMix: () => void;
  onNavigate: (tab: "studio" | "library" | "setbuilder" | "mixes" | "analytics" | "assistant") => void;
  onReplayMix: (mix: SavedMix) => void;
}) {
  const analysedTracks = library.filter((t) => t.analysisStatus === "analysed" || t.source === "local");
  const uploadedTracks = library.filter((t) => t.source === "local");
  const anchorTrack = telemetry.activeDeckState.track || library[0] || null;
  const recommendations = anchorTrack ? recommendTracks(anchorTrack, library, weights, 4) : [];

  const avgBpm = library.length
    ? (library.reduce((s, t) => s + (t.bpm || 0), 0) / library.length).toFixed(1)
    : "—";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Hero Welcome + AI DJ Status */}
      <div className="relative overflow-hidden rounded-2xl border border-[#292936] bg-gradient-to-br from-[#171721] via-[#111119] to-[#191426] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#8B5CF6]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-[#38BDF8]/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#292936] bg-[#09090D]/70 px-3 py-1 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  telemetry.isPlaying ? "animate-pulse bg-[#4ADE80]" : "bg-[#38BDF8]"
                }`}
              />
              <span className="font-mono-tech text-[#F5F3FF]">
                AI DJ AGENT: {telemetry.isPlaying ? "AUTONOMOUS MIXING LIVE" : "ONLINE & READY"}
              </span>
            </div>

            <h2 className="font-heading text-2xl font-bold tracking-tight text-[#F5F3FF] sm:text-4xl">
              Autonomous AI Music Mixing Studio
            </h2>
            <p className="text-sm leading-relaxed text-[#9292A5] sm:text-base">
              Upload your songs or pick a musical mood. The AI agent analyses BPM, harmonic key, phrase boundaries, and loudness—then seamlessly mixes your entire set automatically.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={onStartAutoMix}
              className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#8B5CF6]/20 transition hover:brightness-110"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Automatic Mixing
            </button>
            <button
              onClick={() => onNavigate("library")}
              className="inline-flex items-center gap-2 rounded-xl border border-[#292936] bg-[#20202B] px-4 py-3 text-sm font-medium text-[#F5F3FF] transition hover:border-[#8B5CF6]/50"
            >
              <UploadCloud className="h-4 w-4 text-[#67E8F9]" />
              Upload Music
            </button>
          </div>
        </div>
      </div>

      {/* Currently Playing Strip (if active) */}
      {telemetry.activeDeckState.track && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#8B5CF6]/40 bg-[#171721] px-5 py-3.5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#20202B] border border-[#292936]">
              <Disc3 className={`h-5 w-5 text-[#67E8F9] ${telemetry.isPlaying ? "animate-spin" : ""}`} />
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#67E8F9]">
                Currently Playing Mix • {telemetry.personality} Mode
              </div>
              <div className="text-sm font-semibold text-[#F5F3FF]">
                {telemetry.activeDeckState.track.title}{" "}
                <span className="text-[#9292A5]">by {telemetry.activeDeckState.track.artist}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-tech text-xs text-[#9292A5]">
              {telemetry.activeDeckState.track.bpm.toFixed(0)} BPM • {telemetry.activeDeckState.track.camelotKey}
            </span>
            <button
              onClick={() => onNavigate("studio")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#20202B] px-3 py-1.5 text-xs font-medium text-[#F5F3FF] hover:bg-[#292936]"
            >
              Open Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Total Songs in Library",
            value: String(library.length),
            sub: `${analysedTracks.length} deep DSP analysed`,
            icon: Music2,
            color: "text-[#8B5CF6]",
          },
          {
            label: "Total Mixes Generated",
            value: String(savedMixes.length),
            sub: "Saved & replayable sets",
            icon: Sparkles,
            color: "text-[#38BDF8]",
          },
          {
            label: "Completed Transitions",
            value: String(completedTransitions),
            sub: "Autonomous blends executed",
            icon: Activity,
            color: "text-[#4ADE80]",
          },
          {
            label: "Library Average BPM",
            value: String(avgBpm),
            sub: "Harmonic Camelot indexed",
            icon: TrendingUp,
            color: "text-[#67E8F9]",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#292936] bg-[#171721] p-4 transition hover:border-[#3a3a4d]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#9292A5]">{kpi.label}</span>
              <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
            </div>
            <div className="mt-2 font-mono-tech text-2xl font-semibold text-[#F5F3FF]">{kpi.value}</div>
            <div className="mt-0.5 text-[11px] text-[#9292A5]">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Content Columns */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recently Generated Mixes + AI Recommendations */}
        <div className="space-y-6 lg:col-span-2">
          {/* Recently Generated Mixes */}
          <div className="rounded-xl border border-[#292936] bg-[#171721] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-heading text-base font-semibold text-[#F5F3FF]">
                Recently Generated Mixes
              </h3>
              <button
                onClick={() => onNavigate("setbuilder")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:underline"
              >
                <Wand2 className="h-3.5 w-3.5" /> New AI Set
              </button>
            </div>

            {savedMixes.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {savedMixes.slice(0, 4).map((mix) => (
                  <div
                    key={mix.id}
                    className="flex flex-col justify-between rounded-xl border border-[#292936] bg-[#111119] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="rounded bg-[#8B5CF6]/20 px-2 py-0.5 font-mono-tech text-[#8B5CF6]">
                          {mix.personality}
                        </span>
                        <span className="font-mono-tech text-[#9292A5]">
                          {Math.round(mix.totalDurationSec / 60)} min
                        </span>
                      </div>
                      <h4 className="mt-2 font-heading text-sm font-semibold text-[#F5F3FF] truncate">
                        {mix.name}
                      </h4>
                      <p className="mt-1 text-xs text-[#9292A5]">
                        {mix.tracks.length} tracks • {mix.transitionCount} transitions • {mix.avgCompatibility}% harmonic score
                      </p>
                    </div>
                    <button
                      onClick={() => onReplayMix(mix)}
                      className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#20202B] py-2 text-xs font-medium text-[#67E8F9] hover:bg-[#292936]"
                    >
                      <Play className="h-3.5 w-3.5" /> Play Mix
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#292936] bg-[#111119] p-6 text-center text-xs text-[#9292A5]">
                No saved mixes yet. Use <strong>AI Set Builder</strong> or <strong>AI DJ Assistant</strong> to generate your first complete set.
              </div>
            )}
          </div>

          {/* AI Recommendations */}
          <div className="rounded-xl border border-[#292936] bg-[#171721] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-base font-semibold text-[#F5F3FF]">
                  AI Harmonic Recommendations
                </h3>
                <p className="text-xs text-[#9292A5]">
                  {anchorTrack
                    ? `Best next transitions after "${anchorTrack.title}"`
                    : "Load tracks to compute harmonic & BPM pairings"}
                </p>
              </div>
              <button
                onClick={() => onNavigate("studio")}
                className="text-xs font-medium text-[#8B5CF6] hover:underline"
              >
                Open Studio
              </button>
            </div>

            <div className="space-y-2.5">
              {recommendations.map((rec) => (
                <div
                  key={rec.track.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#292936] bg-[#111119] px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#F5F3FF]">
                      {rec.track.title}
                    </div>
                    <div className="truncate text-xs text-[#9292A5]">
                      {rec.track.artist} • {rec.suggestedTransition}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tech text-xs text-[#67E8F9]">
                      {rec.track.bpm.toFixed(0)} BPM • {rec.track.camelotKey}
                    </span>
                    <span className="rounded-md bg-[#4ADE80]/15 px-2 py-0.5 font-mono-tech text-xs font-semibold text-[#4ADE80]">
                      {rec.compatibilityScore}%
                    </span>
                  </div>
                </div>
              ))}
              {!recommendations.length && (
                <div className="py-4 text-xs text-[#9292A5]">Loading music intelligence catalog...</div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Recently Uploaded Songs + Activity Feed */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[#292936] bg-[#171721] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-base font-semibold text-[#F5F3FF]">
                Recently Uploaded Songs
              </h3>
              <button
                onClick={() => onNavigate("library")}
                className="text-xs font-medium text-[#38BDF8] hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="space-y-2.5">
              {(uploadedTracks.length ? uploadedTracks : library).slice(0, 4).map((trk) => (
                <div
                  key={trk.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#292936] bg-[#111119] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#F5F3FF]">{trk.title}</div>
                    <div className="truncate text-[11px] text-[#9292A5]">{trk.artist}</div>
                  </div>
                  <span className="shrink-0 font-mono-tech text-[11px] text-[#67E8F9]">
                    {trk.bpm.toFixed(0)} / {trk.camelotKey}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#292936] bg-[#171721] p-5">
            <h3 className="mb-3 flex items-center gap-2 font-heading text-base font-semibold text-[#F5F3FF]">
              <Clock className="h-4 w-4 text-[#8B5CF6]" /> Recent Activity
            </h3>
            <div className="space-y-3">
              {activities.slice(0, 5).map((act) => (
                <div key={act.id} className="border-l-2 border-[#8B5CF6]/50 pl-3">
                  <div className="text-xs font-medium text-[#F5F3FF]">{act.title}</div>
                  <div className="text-[11px] text-[#9292A5]">{act.detail}</div>
                </div>
              ))}
              {!activities.length && (
                <div className="text-xs text-[#9292A5]">
                  AI actions, uploads, and mix transitions appear here in real time.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
