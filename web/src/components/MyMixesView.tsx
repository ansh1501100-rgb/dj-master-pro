"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Download,
  Edit3,
  Play,
  Trash2,
} from "lucide-react";
import { generateRekordboxXmlString } from "@/lib/musicTheory";
import type { RekordboxParsedTrack, SavedMix } from "@/lib/types";

export function MyMixesView({
  mixes,
  onReplayMix,
  onRenameMix,
  onDeleteMix,
}: {
  mixes: SavedMix[];
  onReplayMix: (mix: SavedMix) => void;
  onRenameMix: (id: string, name: string) => void;
  onDeleteMix: (id: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(mixes[0]?.id || null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  function handleExportJson(mix: SavedMix) {
    const blob = new Blob([JSON.stringify(mix, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${mix.name.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_breakdown.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportRekordbox(mix: SavedMix) {
    const rbTracks: RekordboxParsedTrack[] = mix.tracks.map((item, i) => ({
      trackId: String(i + 1),
      name: item.track.title,
      artist: item.track.artist,
      genre: item.track.genre,
      totalTimeSec: item.track.durationSec,
      averageBpm: item.track.bpm,
      tonality: item.track.musicalKey,
      camelotKey: item.track.camelotKey,
      location: "",
      tempoCount: 1,
      cueCount: 1,
      extraAttrs: [],
    }));
    const xml = generateRekordboxXmlString(mix.name, rbTracks);
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${mix.name.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_rekordbox.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-5"
    >
      <div className="rounded-2xl border border-[#292936] bg-[#171721] p-5">
        <h2 className="font-heading text-xl font-bold text-[#F5F3FF]">My Mixes</h2>
        <p className="mt-1 text-xs text-[#9292A5]">
          Replay complete AI mixes, inspect transition breakdowns, rename, or export as JSON / Rekordbox XML.
        </p>
      </div>

      {mixes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#292936] bg-[#171721] p-10 text-center text-sm text-[#9292A5]">
          No generated mixes saved yet. Create one in <strong>AI Set Builder</strong> or ask the <strong>AI DJ Assistant</strong>.
        </div>
      ) : (
        <div className="space-y-4">
          {mixes.map((mix) => {
            const isOpen = expandedId === mix.id;
            const artworks = mix.tracks
              .map((t) => t.track.artworkUrl)
              .filter(Boolean)
              .slice(0, 4) as string[];

            return (
              <div
                key={mix.id}
                className="rounded-2xl border border-[#292936] bg-[#171721] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {/* 2x2 Artwork Mosaic */}
                    <div className="grid h-16 w-16 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-xl border border-[#292936] bg-[#111119]">
                      {artworks.length ? (
                        artworks.map((src, idx) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={idx} src={src} alt="" className="h-full w-full object-cover" />
                        ))
                      ) : (
                        <div className="col-span-2 row-span-2 flex items-center justify-center">
                          <Disc3 className="h-7 w-7 text-[#8B5CF6]" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      {editingId === mix.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            className="rounded-lg border border-[#8B5CF6] bg-[#111119] px-2.5 py-1 text-sm text-[#F5F3FF]"
                          />
                          <button
                            onClick={() => {
                              if (draftName.trim()) onRenameMix(mix.id, draftName.trim());
                              setEditingId(null);
                            }}
                            className="rounded-lg bg-[#4ADE80] px-2.5 py-1 text-xs font-bold text-[#09090D]"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <h3 className="font-heading text-base font-bold text-[#F5F3FF] truncate">
                          {mix.name}
                        </h3>
                      )}

                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-[#9292A5]">
                        <span className="font-mono-tech text-[#8B5CF6]">{mix.personality}</span>
                        <span>•</span>
                        <span className="font-mono-tech">
                          {Math.round(mix.totalDurationSec / 60)} min
                        </span>
                        <span>•</span>
                        <span>{mix.transitionCount} transitions</span>
                        <span>•</span>
                        <span>{new Date(mix.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => onReplayMix(mix)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Replay Mix
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(mix.id);
                        setDraftName(mix.name);
                      }}
                      className="rounded-lg border border-[#292936] bg-[#111119] p-2 text-[#9292A5] hover:text-[#F5F3FF]"
                      title="Rename Mix"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleExportJson(mix)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#292936] bg-[#111119] px-2.5 py-2 text-xs text-[#9292A5] hover:text-[#F5F3FF]"
                    >
                      <Download className="h-3.5 w-3.5" /> JSON
                    </button>
                    <button
                      onClick={() => handleExportRekordbox(mix)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#292936] bg-[#111119] px-2.5 py-2 text-xs text-[#67E8F9] hover:border-[#67E8F9]/40"
                    >
                      <Download className="h-3.5 w-3.5" /> Rekordbox XML
                    </button>
                    <button
                      onClick={() => onDeleteMix(mix.id)}
                      className="rounded-lg border border-[#292936] bg-[#111119] p-2 text-[#9292A5] hover:text-red-400"
                      title="Delete Mix"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setExpandedId(isOpen ? null : mix.id)}
                      className="rounded-lg border border-[#292936] bg-[#111119] p-2 text-[#9292A5] hover:text-[#F5F3FF]"
                    >
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="space-y-2 border-t border-[#292936] pt-4">
                    <div className="text-xs font-medium text-[#9292A5]">
                      Tracklist & Transition Breakdown ({mix.avgCompatibility}% Avg Compatibility)
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      {mix.tracks.map((t) => (
                        <div
                          key={`${mix.id}_${t.trackNumber}`}
                          className="rounded-lg border border-[#292936] bg-[#111119] px-3 py-2 text-xs"
                        >
                          <div className="flex justify-between gap-2 font-medium text-[#F5F3FF]">
                            <span className="truncate">
                              {t.trackNumber}. {t.track.title}
                            </span>
                            <span className="shrink-0 font-mono-tech text-[#67E8F9]">
                              {t.track.bpm.toFixed(0)} / {t.track.camelotKey}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#9292A5]">
                            [{t.stage}] {t.transitionTechnique} • {t.harmonicReason}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
