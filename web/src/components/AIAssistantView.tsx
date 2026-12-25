"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { Bot, Loader2, Play, Send, Sparkles, User } from "lucide-react";
import {
  buildSevenStageSet,
  parseNaturalLanguageMixPrompt,
} from "@/lib/musicTheory";
import type { AssistantMessage, DJTrack, SavedMix } from "@/lib/types";

const EXAMPLE_PROMPTS = [
  "Create a 30-minute energetic Bollywood and Punjabi mix. Start with moderately energetic songs, gradually build the energy and finish with high-energy tracks. Use smooth harmonic transitions.",
  "Build a 20-minute Haryanvi and Punjabi wedding party set with festival drop transitions.",
  "Make a 25-minute chill late-night Hindi and English lo-fi mix with gentle transitions.",
];

export function AIAssistantView({
  library,
  hookMode,
  onSaveMix,
  onReplayMix,
  savedMixes,
}: {
  library: DJTrack[];
  hookMode: boolean;
  onSaveMix: (mix: SavedMix) => void;
  onReplayMix: (mix: SavedMix) => void;
  savedMixes: SavedMix[];
}) {
  const [input, setInput] = useState("");
  const [working, setWorking] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      timestamp: new Date().toISOString(),
      content:
        "I am your autonomous AI DJ Assistant. Describe the mix you want in plain language—languages, genres, duration, energy progression, or vibe—and I will curate, sequence, harmonize, and prepare the complete mix for playback.",
    },
  ]);

  async function submitPrompt(promptText: string) {
    const clean = promptText.trim();
    if (!clean || working) return;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: clean,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setWorking(true);

    try {
      const intent = parseNaturalLanguageMixPrompt(clean);

      // Query open APIs for each requested language so the AI builds from real tracks
      const fetchedBatches = await Promise.all(
        intent.languages.map(async (lang) => {
          try {
            const res = await fetch(
              `/api/music/discover?language=${encodeURIComponent(lang)}&vibe=${encodeURIComponent(intent.vibe)}`
            );
            const data = (await res.json()) as { tracks?: DJTrack[] };
            return data.tracks || [];
          } catch {
            return [];
          }
        })
      );

      const localTracks = library.filter((t) => t.source === "local");
      const seen = new Set<string>();
      const combinedPool: DJTrack[] = [];
      for (const t of [...localTracks, ...fetchedBatches.flat(), ...library]) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          combinedPool.push(t);
        }
      }

      const plan = buildSevenStageSet(
        combinedPool,
        intent.summary,
        intent.durationMin,
        hookMode,
        intent.personality,
        intent.energyTarget,
        intent.atmosphere
      );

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
        name: `AI Mix: ${intent.languages.join(" + ")} (${intent.durationMin}m)`,
        createdAt: new Date().toISOString(),
        personality: intent.personality,
        atmosphere: intent.atmosphere,
        totalDurationSec: totalSec,
        transitionCount: Math.max(0, plan.tracks.length - 1),
        avgCompatibility: avgCompat,
        tracks: plan.tracks,
        energyArc: plan.energyArc,
        hookMode,
      };

      onSaveMix(mix);

      const reasoning = [
        `Interpreted Request: ${intent.summary}`,
        `Selected Mixing Personality: ${intent.personality} (${intent.atmosphere})`,
        `Evaluated ${combinedPool.length} tracks and sequenced ${plan.tracks.length} songs across 7 energy stages.`,
        `Average Harmonic & BPM Compatibility: ${avgCompat}% across ${mix.transitionCount} planned transitions.`,
        plan.tracks.length
          ? `Opening with "${plan.tracks[0].track.title}" (${plan.tracks[0].track.bpm.toFixed(0)} BPM, ${plan.tracks[0].track.camelotKey}) -> Peak with "${
              [...plan.tracks].sort((a, b) => b.track.energyLevel - a.track.energyLevel)[0].track.title
            }".`
          : "No tracks available.",
      ];

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          timestamp: new Date().toISOString(),
          content: `Your mix "${mix.name}" is ready (${Math.round(
            totalSec / 60
          )} min planned across ${plan.tracks.length} tracks).`,
          generatedMixId: mix.id,
          reasoning,
        },
      ]);
    } finally {
      setWorking(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-4"
    >
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-5">
        <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-[#F5F3FF]">
          <Bot className="h-5 w-5 text-[#8B5CF6]" /> AI DJ Assistant
        </h2>
        <p className="mt-1 text-xs text-[#9292A5]">
          Command your autonomous DJ using natural language. Ask for specific languages, durations, energy arcs, or transition moods.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((ex, idx) => (
            <button
              key={idx}
              onClick={() => void submitPrompt(ex)}
              className="rounded-lg border border-[#292936] bg-[#111119] px-3 py-1.5 text-left text-[11px] text-[#9292A5] transition hover:border-[#8B5CF6]/60 hover:text-[#F5F3FF]"
            >
              <Sparkles className="mr-1 inline h-3 w-3 text-[#67E8F9]" />
              {ex.slice(0, 74)}...
            </button>
          ))}
        </div>
      </div>

      {/* Chat Thread */}
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-5 space-y-4 min-h-[340px] max-h-[520px] overflow-y-auto">
        {messages.map((msg) => {
          const linkedMix = msg.generatedMixId
            ? savedMixes.find((m) => m.id === msg.generatedMixId)
            : undefined;
          return (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#8B5CF6]/20 text-[#8B5CF6]">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-2xl rounded-xl border p-4 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "border-[#8B5CF6]/50 bg-[#8B5CF6]/15 text-[#F5F3FF]"
                    : "border-[#292936] bg-[#111119] text-[#F5F3FF]"
                }`}
              >
                <p>{msg.content}</p>
                {msg.reasoning && (
                  <ul className="mt-2.5 space-y-1 border-t border-[#292936] pt-2.5 text-[11px] text-[#9292A5]">
                    {msg.reasoning.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                )}
                {linkedMix && (
                  <button
                    onClick={() => onReplayMix(linkedMix)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Play Generated Mix in Studio
                  </button>
                )}
              </div>
              {msg.role === "user" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#20202B] text-[#67E8F9]">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}
        {working && (
          <div className="flex items-center gap-2 text-xs text-[#67E8F9]">
            <Loader2 className="h-4 w-4 animate-spin" /> AI DJ is analysing tracks and compiling harmonic transitions...
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your ideal mix (e.g., 30-min energetic Bollywood and Punjabi mix with smooth transitions)..."
          className="flex-1 rounded-xl border border-[#292936] bg-[#171721] px-4 py-3 text-sm text-[#F5F3FF] placeholder-[#9292A5] focus:border-[#8B5CF6] focus:outline-none"
        />
        <button
          type="submit"
          disabled={working || !input.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          <Send className="h-4 w-4" /> Generate
        </button>
      </form>
    </motion.div>
  );
}
