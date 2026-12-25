"use client";

import React from "react";
import { motion } from "motion/react";
import { Activity, BarChart3, Clock, Disc3, Music, Sparkles } from "lucide-react";
import type { DJTrack, SavedMix, TransitionRecord } from "@/lib/types";

export function AnalyticsView({
  library,
  savedMixes,
  listeningSeconds,
  transitionHistory,
}: {
  library: DJTrack[];
  savedMixes: SavedMix[];
  listeningSeconds: number;
  transitionHistory: TransitionRecord[];
}) {
  const analysedCount = library.filter(
    (t) => t.analysisStatus === "analysed" || t.source === "local" || t.bpmConfidence > 0
  ).length;
  const avgBpm = library.length
    ? (library.reduce((s, t) => s + t.bpm, 0) / library.length).toFixed(1)
    : "0.0";

  // Genre distribution from real library
  const genreMap = new Map<string, number>();
  for (const t of library) {
    const g = t.genre || "Unknown";
    genreMap.set(g, (genreMap.get(g) || 0) + 1);
  }
  const topGenres = Array.from(genreMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const avgTransitionQuality = transitionHistory.length
    ? (
        transitionHistory.reduce((s, r) => s + r.qualityScore, 0) /
        transitionHistory.length
      ).toFixed(1)
    : "—";

  const minsListened = Math.floor(listeningSeconds / 60);
  const secsRem = Math.floor(listeningSeconds % 60);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-5">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-[#F5F3FF]">
          <BarChart3 className="h-5 w-5 text-[#38BDF8]" /> Studio Analytics
        </h2>
        <p className="mt-1 text-xs text-[#9292A5]">
          Real-time telemetry measured directly from your analysed music library, live playback, and completed AI transitions.
        </p>
      </div>

      {/* Real KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {[
          { label: "Total Mixes Generated", value: String(savedMixes.length), icon: Sparkles },
          { label: "Total Songs Analysed", value: String(analysedCount), icon: Music },
          { label: "Average Library BPM", value: avgBpm, icon: Disc3 },
          {
            label: "Listening Duration",
            value: `${minsListened}m ${secsRem}s`,
            icon: Clock,
          },
          {
            label: "Completed Transitions",
            value: String(transitionHistory.length),
            icon: Activity,
          },
          {
            label: "Avg Transition Quality",
            value: avgTransitionQuality === "—" ? "No transitions yet" : `${avgTransitionQuality}%`,
            icon: BarChart3,
          },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-[#292936] bg-[#171721] p-4">
            <div className="flex items-center justify-between text-xs text-[#9292A5]">
              <span>{card.label}</span>
              <card.icon className="h-4 w-4 text-[#8B5CF6]" />
            </div>
            <div className="mt-2 font-mono-tech text-2xl font-bold text-[#F5F3FF]">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Genre Breakdown + Mixing History */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#292936] bg-[#171721] p-5 space-y-3">
          <h3 className="font-heading text-base font-semibold text-[#F5F3FF]">
            Most Frequent Genres in Library
          </h3>
          {topGenres.length ? (
            <div className="space-y-3">
              {topGenres.map(([genre, count]) => {
                const pct = Math.round((count / Math.max(1, library.length)) * 100);
                return (
                  <div key={genre}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F5F3FF]">{genre}</span>
                      <span className="font-mono-tech text-[#67E8F9]">
                        {count} tracks ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#292936]">
                      <div
                        className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-[#9292A5]">No tracks loaded yet.</div>
          )}
        </div>

        <div className="rounded-xl border border-[#292936] bg-[#171721] p-5 space-y-3">
          <h3 className="font-heading text-base font-semibold text-[#F5F3FF]">
            Completed AI Transition History
          </h3>
          {transitionHistory.length ? (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {transitionHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-[#292936] bg-[#111119] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-medium text-[#F5F3FF]">
                      {item.fromTitle} → {item.toTitle}
                    </div>
                    <div className="text-[11px] text-[#9292A5]">
                      {item.style} • {new Date(item.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-[#4ADE80]/15 px-2 py-0.5 font-mono-tech text-[11px] text-[#4ADE80]">
                    {item.qualityScore}%
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#292936] bg-[#111119] p-6 text-center text-xs text-[#9292A5]">
              Start autonomous mixing in the <strong>AI Mixing Studio</strong> to log live transition quality scores here.
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
