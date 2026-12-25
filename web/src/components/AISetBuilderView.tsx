"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Loader2, Play, Sparkles, Wand2 } from "lucide-react";
import { EnergyProgressionGraph } from "@/components/WaveformVisualizer";
import { MIXING_PERSONALITIES, buildSevenStageSet } from "@/lib/musicTheory";
import type {
  DJTrack,
  LanguageOption,
  MixingPersonality,
  SavedMix,
  VibeGenreOption,
} from "@/lib/types";

const LANG_OPTIONS: LanguageOption[] = [
  "All",
  "Hindi",
  "Punjabi",
  "Haryanvi",
  "English",
  "Bhojpuri",
  "Tamil",
  "Sufi",
];

const VIBE_OPTIONS: VibeGenreOption[] = [
  "Party & Viral Hits",
  "Club / EDM / House",
  "Desi Hip-Hop & Rap",
  "Bhangra & Wedding",
  "Romantic & Chill",
  "Retro 90s / 2000s",
  "Workout / High Energy",
  "Lo-Fi & Late Night",
];

export function AISetBuilderView({
  library,
  hookMode,
  onSetGenerated,
  onPlayMixInStudio,
}: {
  library: DJTrack[];
  hookMode: boolean;
  onSetGenerated: (mix: SavedMix) => void;
  onPlayMixInStudio: (mix: SavedMix) => void;
}) {
  const [language, setLanguage] = useState<LanguageOption>("All");
  const [vibe, setVibe] = useState<VibeGenreOption>("Party & Viral Hits");
  const [durationMin, setDurationMin] = useState(30);
  const [energyTarget, setEnergyTarget] = useState(7.5);
  const [personality, setPersonality] = useState<MixingPersonality>("CLUB");
  const [atmosphere, setAtmosphere] = useState("Progressive Build to Peak");
  const [useHookClips, setUseHookClips] = useState(hookMode);
  const [generating, setGenerating] = useState(false);
  const [stepMsg, setStepMsg] = useState("");
  const [latestMix, setLatestMix] = useState<SavedMix | null>(null);

  async function handleGenerateSet() {
    setGenerating(true);
    try {
      setStepMsg("1/4 Fetching & scanning tracks matching your preferences...");
      let pool = library;
      try {
        const res = await fetch(
          `/api/music/discover?language=${encodeURIComponent(language)}&vibe=${encodeURIComponent(vibe)}`
        );
        const data = (await res.json()) as { tracks?: DJTrack[] };
        if (data.tracks?.length) {
          const localTracks = library.filter((t) => t.source === "local");
          pool = [...localTracks, ...data.tracks];
        }
      } catch {
        // Use existing library if offline
      }

      setStepMsg("2/4 Evaluating harmonic compatibility & BPM locks...");
      const plan = buildSevenStageSet(
        pool,
        `${language} ${vibe}`,
        durationMin,
        useHookClips,
        personality,
        energyTarget,
        atmosphere
      );

      setStepMsg("3/4 Calculating phrase-aligned transition cues & energy curve...");
      const totalSec = plan.tracks.reduce((s, t) => s + t.playDurationSec, 0);
      const avgCompat = plan.tracks.length
        ? Number(
            (
              plan.tracks.reduce((s, t) => s + t.compatibilityScore, 0) /
              plan.tracks.length
            ).toFixed(1)
          )
        : 0;

      const mix: SavedMix = {
        id: `mix_${Date.now()}`,
        name: `${language === "All" ? "Global & Desi" : language} • ${vibe} (${personality})`,
        createdAt: new Date().toISOString(),
        personality,
        atmosphere,
        totalDurationSec: totalSec,
        transitionCount: Math.max(0, plan.tracks.length - 1),
        avgCompatibility: avgCompat,
        tracks: plan.tracks,
        energyArc: plan.energyArc,
        hookMode: useHookClips,
      };

      setStepMsg("4/4 Complete AI DJ mix compiled and saved.");
      setLatestMix(mix);
      onSetGenerated(mix);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-6 space-y-5">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-[#F5F3FF]">
            <Wand2 className="h-5 w-5 text-[#8B5CF6]" /> AI Set Builder
          </h2>
          <p className="mt-1 text-xs text-[#9292A5]">
            Describe the musical journey you want—the AI analyses tracks, optimizes harmonic compatibility, plans transitions, and produces the complete mix automatically.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-[#9292A5]">Language / Region</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageOption)}
              className="mt-1.5 w-full rounded-xl border border-[#292936] bg-[#111119] px-3 py-2.5 text-sm text-[#F5F3FF]"
            >
              {LANG_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-[#9292A5]">Preferred Genre & Vibe</label>
            <select
              value={vibe}
              onChange={(e) => setVibe(e.target.value as VibeGenreOption)}
              className="mt-1.5 w-full rounded-xl border border-[#292936] bg-[#111119] px-3 py-2.5 text-sm text-[#F5F3FF]"
            >
              {VIBE_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-[#9292A5]">Desired Duration (Minutes)</label>
            <input
              type="number"
              min={5}
              max={180}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-[#292936] bg-[#111119] px-3 py-2.5 font-mono-tech text-sm text-[#F5F3FF]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#9292A5]">
              Target Energy Level ({energyTarget.toFixed(1)} / 10)
            </label>
            <input
              type="range"
              min={3}
              max={10}
              step={0.5}
              value={energyTarget}
              onChange={(e) => setEnergyTarget(Number(e.target.value))}
              className="mt-3 w-full"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#9292A5]">Musical Atmosphere</label>
            <select
              value={atmosphere}
              onChange={(e) => setAtmosphere(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#292936] bg-[#111119] px-3 py-2.5 text-sm text-[#F5F3FF]"
            >
              <option>Progressive Build to Peak</option>
              <option>Continuous High-Energy Party</option>
              <option>Warm Sunset & Chill Flow</option>
              <option>Wedding & Celebration Anthems</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-[#9292A5]">Selection Mode</label>
            <button
              type="button"
              onClick={() => setUseHookClips(!useHookClips)}
              className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-[#292936] bg-[#111119] px-3 py-2.5 text-xs text-[#F5F3FF]"
            >
              <span>{useHookClips ? "Best Hook / Viral Highlights" : "Full-Length Track Journey"}</span>
              <span className="font-mono-tech text-[#67E8F9]">{useHookClips ? "HOOK" : "FULL"}</span>
            </button>
          </div>
        </div>

        {/* Personality Picker */}
        <div>
          <label className="text-xs font-medium text-[#9292A5]">AI Mixing Personality</label>
          <div className="mt-2 grid gap-2 sm:grid-cols-5">
            {(Object.keys(MIXING_PERSONALITIES) as MixingPersonality[]).map((pKey) => {
              const prof = MIXING_PERSONALITIES[pKey];
              return (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => setPersonality(pKey)}
                  className={`rounded-xl border p-3 text-left transition ${
                    personality === pKey
                      ? "border-[#8B5CF6] bg-[#8B5CF6]/15"
                      : "border-[#292936] bg-[#111119] hover:border-[#3a3a4c]"
                  }`}
                >
                  <div className="font-heading text-xs font-bold text-[#F5F3FF]">{prof.id}</div>
                  <div className="mt-1 text-[11px] text-[#9292A5]">{prof.tagline}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            onClick={() => void handleGenerateSet()}
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#8B5CF6]/20 hover:brightness-110 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate Autonomous DJ Mix
          </button>
          {stepMsg && <span className="font-mono-tech text-xs text-[#67E8F9]">{stepMsg}</span>}
        </div>
      </div>

      {/* Generated Mix Breakdown */}
      {latestMix && (
        <div className="rounded-2xl border border-[#292936] bg-[#171721] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#4ADE80]">
                <CheckCircle2 className="h-4 w-4" /> Mix Breakdown Ready
              </div>
              <h3 className="mt-1 font-heading text-lg font-bold text-[#F5F3FF]">{latestMix.name}</h3>
              <p className="text-xs text-[#9292A5]">
                {latestMix.tracks.length} tracks • {latestMix.transitionCount} transitions • Avg Harmonic Compatibility{" "}
                <span className="font-mono-tech text-[#4ADE80]">{latestMix.avgCompatibility}%</span>
              </p>
            </div>
            <button
              onClick={() => onPlayMixInStudio(latestMix)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4ADE80] px-5 py-2.5 text-xs font-bold text-[#09090D] hover:brightness-110"
            >
              <Play className="h-4 w-4 fill-current" /> Play Mix in AI Studio
            </button>
          </div>

          <EnergyProgressionGraph tracks={latestMix.tracks.map((t) => t.track)} activeIndex={0} />

          <div className="space-y-2">
            {latestMix.tracks.map((item) => (
              <div
                key={`${item.trackNumber}_${item.track.id}`}
                className="rounded-xl border border-[#292936] bg-[#111119] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#F5F3FF]">
                    #{item.trackNumber} <span className="text-[#8B5CF6]">[{item.stage}]</span> — {item.track.title}{" "}
                    <span className="text-[#9292A5]">by {item.track.artist}</span>
                  </div>
                  <div className="font-mono-tech text-[#67E8F9]">
                    {item.track.bpm.toFixed(0)} BPM • {item.track.camelotKey} • {item.compatibilityScore}% Match
                  </div>
                </div>
                <div className="mt-1.5 text-[#9292A5]">
                  <strong className="text-[#F5F3FF]">AI Transition:</strong> {item.transitionTechnique} —{" "}
                  {item.harmonicReason}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
