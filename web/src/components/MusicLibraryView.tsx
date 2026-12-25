"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Disc3,
  FileAudio,
  ListMusic,
  Loader2,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { analyzeLocalAudioFile } from "@/lib/clientAudioAnalysis";
import { orderQueueForSmoothDJMix } from "@/lib/musicTheory";
import type { DJTrack } from "@/lib/types";

export function MusicLibraryView({
  library,
  customPlaylist,
  setCustomPlaylist,
  onAddTracks,
  onPlayTrackNow,
  onAddToQueue,
  onLaunchCustomPlaylist,
  onSearchCatalog,
}: {
  library: DJTrack[];
  customPlaylist: DJTrack[];
  setCustomPlaylist: React.Dispatch<React.SetStateAction<DJTrack[]>>;
  onAddTracks: (tracks: DJTrack[]) => void;
  onPlayTrackNow: (track: DJTrack) => void;
  onAddToQueue: (track: DJTrack) => void;
  onLaunchCustomPlaylist: (tracks: DJTrack[], name: string) => void;
  onSearchCatalog: (query: string) => Promise<void>;
}) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [search, setSearch] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [searchingCatalog, setSearchingCatalog] = useState(false);
  const [filterGenre, setFilterGenre] = useState("ALL");
  const [filterSource, setFilterSource] = useState("ALL");
  const [sortBy, setSortBy] = useState<"recent" | "bpm" | "energy" | "title">("recent");
  const [playlistTitle, setPlaylistTitle] = useState("My Personalized AI Mix");

  async function processFiles(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("audio/") || /\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(f.name));
    if (!list.length) return;
    setUploading(true);
    const analysed: DJTrack[] = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      try {
        const res = await analyzeLocalAudioFile(f, (stage) =>
          setUploadStatus(`[${i + 1}/${list.length}] ${f.name}: ${stage}`)
        );
        analysed.push(res);
      } catch (err) {
        setUploadStatus(
          `Skipped ${f.name}: ${err instanceof Error ? err.message : "unsupported codec"}`
        );
      }
    }
    if (analysed.length) {
      onAddTracks(analysed);
      setUploadStatus(`Analysed & added ${analysed.length} track(s) to your AI library.`);
    }
    setUploading(false);
  }

  async function handleCatalogSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!catalogQuery.trim()) return;
    setSearchingCatalog(true);
    try {
      await onSearchCatalog(catalogQuery.trim());
    } finally {
      setSearchingCatalog(false);
    }
  }

  const genres = Array.from(new Set(library.map((t) => t.genre))).slice(0, 12);

  const filtered = library
    .filter((t) => {
      const q = search.toLowerCase();
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.language.toLowerCase().includes(q) ||
        t.camelotKey.toLowerCase().includes(q);
      const matchG = filterGenre === "ALL" || t.genre === filterGenre;
      const matchS =
        filterSource === "ALL" ||
        (filterSource === "UPLOADED" ? t.source === "local" : t.source !== "local");
      return matchQ && matchG && matchS;
    })
    .sort((a, b) => {
      if (sortBy === "bpm") return b.bpm - a.bpm;
      if (sortBy === "energy") return b.energyLevel - a.energyLevel;
      if (sortBy === "title") return a.title.localeCompare(b.title);
      return (b.addedAt || "").localeCompare(a.addedAt || "");
    });

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-5"
    >
      {/* Drag-and-Drop Multi-File Uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length) void processFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging
            ? "border-[#8B5CF6] bg-[#8B5CF6]/10"
            : "border-[#292936] bg-[#171721]"
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#20202B] border border-[#292936]">
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#67E8F9]" />
          ) : (
            <UploadCloud className="h-6 w-6 text-[#8B5CF6]" />
          )}
        </div>
        <h3 className="mt-3 font-heading text-base font-semibold text-[#F5F3FF]">
          Upload Your Music for Autonomous AI Analysis
        </h3>
        <p className="mt-1 text-xs text-[#9292A5]">
          Drag & drop multiple MP3, WAV, FLAC, M4A, or OGG files. The AI detects BPM, key, loudness, waveform & audio quality automatically.
        </p>
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-4 py-2 text-xs font-semibold text-white hover:brightness-110">
          <FileAudio className="h-4 w-4" />
          Select Multiple Audio Files
          <input
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg"
            onChange={(e) => e.target.files && void processFiles(e.target.files)}
            className="hidden"
          />
        </label>
        {uploadStatus && (
          <div className="mt-3 font-mono-tech text-xs text-[#67E8F9]">{uploadStatus}</div>
        )}
      </div>

      {/* Personalized Mixing Playlist Builder */}
      <div className="rounded-2xl border border-[#8B5CF6]/40 bg-[#171721] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#F5F3FF]">
              <ListMusic className="h-4 w-4 text-[#67E8F9]" /> Personalized Mixing Playlist ({customPlaylist.length} queued)
            </h3>
            <p className="text-xs text-[#9292A5]">
              Search any song below, click <strong>+ Queue</strong> to add it here, auto-arrange harmonically, and start autonomous mixing.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setCustomPlaylist((prev) => orderQueueForSmoothDJMix(prev))}
              disabled={customPlaylist.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#111119] px-3 py-1.5 text-xs font-medium text-[#67E8F9] hover:bg-[#20202B] disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" /> Auto-Sequence Harmonically
            </button>
            <button
              onClick={() => onLaunchCustomPlaylist(customPlaylist, playlistTitle)}
              disabled={!customPlaylist.length}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Start Mixing Playlist
            </button>
          </div>
        </div>

        <input
          value={playlistTitle}
          onChange={(e) => setPlaylistTitle(e.target.value)}
          placeholder="Name your personalized mix..."
          className="w-full max-w-md rounded-lg border border-[#292936] bg-[#111119] px-3 py-2 text-xs text-[#F5F3FF] focus:border-[#8B5CF6] focus:outline-none"
        />

        {customPlaylist.length > 0 && (
          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
            {customPlaylist.map((pt, idx) => (
              <div
                key={`pl_${pt.id}_${idx}`}
                className="flex items-center justify-between rounded-lg border border-[#292936] bg-[#111119] px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1 pr-2">
                  <span className="font-mono-tech text-[#8B5CF6] mr-2">{idx + 1}.</span>
                  <span className="font-medium text-[#F5F3FF]">{pt.title}</span>
                  <span className="ml-2 text-[#9292A5]">
                    {pt.artist} • {pt.bpm.toFixed(0)} BPM • {pt.camelotKey}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      if (idx === 0) return;
                      const cp = [...customPlaylist];
                      [cp[idx - 1], cp[idx]] = [cp[idx], cp[idx - 1]];
                      setCustomPlaylist(cp);
                    }}
                    className="p-1 text-[#9292A5] hover:text-[#67E8F9]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      if (idx === customPlaylist.length - 1) return;
                      const cp = [...customPlaylist];
                      [cp[idx + 1], cp[idx]] = [cp[idx], cp[idx + 1]];
                      setCustomPlaylist(cp);
                    }}
                    className="p-1 text-[#9292A5] hover:text-[#67E8F9]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setCustomPlaylist((p) => p.filter((x) => x.id !== pt.id))}
                    className="p-1 text-[#9292A5] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expand Catalog via Open Music Search + Filter Controls */}
      <div className="rounded-xl border border-[#292936] bg-[#171721] p-4 space-y-3">
        <form onSubmit={handleCatalogSearch} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9292A5]" />
            <input
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Discover & import songs from open APIs (Hindi, Punjabi, Haryanvi, English)..."
              className="w-full rounded-lg border border-[#292936] bg-[#111119] py-2 pl-9 pr-3 text-xs text-[#F5F3FF] placeholder-[#9292A5] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searchingCatalog}
            className="rounded-lg bg-[#20202B] px-4 py-2 text-xs font-semibold text-[#F5F3FF] hover:bg-[#292936]"
          >
            {searchingCatalog ? "Discovering..." : "Fetch Tracks"}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter library by title, artist, key..."
            className="rounded-lg border border-[#292936] bg-[#111119] px-3 py-1.5 text-xs text-[#F5F3FF] placeholder-[#9292A5]"
          />
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="rounded-lg border border-[#292936] bg-[#111119] px-2.5 py-1.5 text-xs text-[#F5F3FF]"
          >
            <option value="ALL">All Sources ({library.length})</option>
            <option value="UPLOADED">Uploaded Local Files</option>
            <option value="STREAM">Open Streaming Catalog</option>
          </select>
          <select
            value={filterGenre}
            onChange={(e) => setFilterGenre(e.target.value)}
            className="rounded-lg border border-[#292936] bg-[#111119] px-2.5 py-1.5 text-xs text-[#F5F3FF]"
          >
            <option value="ALL">All Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[#292936] bg-[#111119] px-2.5 py-1.5 text-xs text-[#F5F3FF]"
          >
            <option value="recent">Sort: Recently Added</option>
            <option value="bpm">Sort: BPM (High → Low)</option>
            <option value="energy">Sort: Energy (High → Low)</option>
            <option value="title">Sort: Title (A → Z)</option>
          </select>
        </div>
      </div>

      {/* Track List */}
      <div className="overflow-hidden rounded-xl border border-[#292936] bg-[#171721]">
        <div className="divide-y divide-[#292936]">
          {filtered.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#20202B]/50"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#292936] bg-[#111119]">
                  {t.artworkUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.artworkUrl} alt={t.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Disc3 className="h-5 w-5 text-[#8B5CF6]" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-[#F5F3FF]">{t.title}</span>
                    {t.analysisStatus === "analysed" || t.source === "local" ? (
                      <span className="inline-flex items-center gap-1 rounded bg-[#4ADE80]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#4ADE80]">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Analysed
                      </span>
                    ) : (
                      <span className="rounded bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#38BDF8]">
                        {t.source}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-[#9292A5]">
                    {t.artist} • {t.genre} • {t.language}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="font-mono-tech text-[#67E8F9]">
                  {t.bpm.toFixed(0)} BPM • {t.camelotKey}
                </div>
                <div className="font-mono-tech text-[#9292A5]">
                  {Math.floor(t.durationSec / 60)}:{String(Math.round(t.durationSec % 60)).padStart(2, "0")}
                </div>
                <div className="w-16">
                  <div className="flex justify-between text-[10px] text-[#9292A5]">
                    <span>E</span>
                    <span className="font-mono-tech text-[#F5F3FF]">{t.energyLevel}</span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#292936]">
                    <div
                      className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#4ADE80]"
                      style={{ width: `${Math.min(100, t.energyLevel * 10)}%` }}
                    />
                  </div>
                </div>

                {t.audioQuality && (
                  <span
                    className="inline-flex items-center gap-1 rounded border border-[#292936] bg-[#111119] px-2 py-0.5 text-[10px] text-[#4ADE80]"
                    title={t.audioQuality.issues.join(" ") || "Clean dynamic range & loudness"}
                  >
                    <ShieldCheck className="h-3 w-3" /> {t.audioQuality.rating}
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onPlayTrackNow(t)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6]/20 px-2.5 py-1.5 text-xs font-medium text-[#F5F3FF] hover:bg-[#8B5CF6]/35"
                  >
                    <Play className="h-3 w-3" /> Mix Now
                  </button>
                  <button
                    onClick={() => onAddToQueue(t)}
                    className="rounded-lg border border-[#292936] bg-[#111119] p-1.5 text-[#9292A5] hover:text-[#F5F3FF]"
                    title="Queue in AI Studio"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
