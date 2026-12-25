"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bot,
  Cpu,
  Disc3,
  Home,
  Library,
  ListMusic,
  Pause,
  Play,
  Wand2,
} from "lucide-react";
import { AIAssistantView } from "@/components/AIAssistantView";
import { AIMixingStudioView } from "@/components/AIMixingStudioView";
import { AISetBuilderView } from "@/components/AISetBuilderView";
import { AnalyticsView } from "@/components/AnalyticsView";
import { DashboardView } from "@/components/DashboardView";
import { MusicLibraryView } from "@/components/MusicLibraryView";
import { MyMixesView } from "@/components/MyMixesView";
import { AutonomousAIMixingEngine } from "@/lib/djAudioEngine";
import { DEFAULT_WEIGHTS } from "@/lib/musicTheory";
import type {
  ActivityEvent,
  DJTrack,
  LanguageOption,
  MixingPersonality,
  SavedMix,
  ScoringWeights,
  TransitionRecord,
  VibeGenreOption,
} from "@/lib/types";

type NavTab =
  | "dashboard"
  | "studio"
  | "library"
  | "setbuilder"
  | "mixes"
  | "analytics"
  | "assistant";

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "dashboard", label: "Dashboard", icon: Home },
  { id: "studio", label: "AI Mixing Studio", icon: Cpu },
  { id: "library", label: "Music Library", icon: Library },
  { id: "setbuilder", label: "AI Set Builder", icon: Wand2 },
  { id: "mixes", label: "My Mixes", icon: ListMusic },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "assistant", label: "AI DJ Assistant", icon: Bot },
];

const LS_MIXES_KEY = "aether_dj_saved_mixes_v1";
const LS_HISTORY_KEY = "aether_dj_transition_history_v1";
const LS_LISTEN_KEY = "aether_dj_listening_seconds_v1";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [, setTick] = useState(0);

  const [library, setLibrary] = useState<DJTrack[]>([]);
  const [studioQueue, setStudioQueue] = useState<DJTrack[]>([]);
  const [customPlaylist, setCustomPlaylist] = useState<DJTrack[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [language, setLanguage] = useState<LanguageOption>("All");
  const [vibe, setVibe] = useState<VibeGenreOption>("Party & Viral Hits");
  const [hookMode, setHookMode] = useState(true);
  const [personality, setPersonality] = useState<MixingPersonality>("CLUB");
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [savedMixes, setSavedMixes] = useState<SavedMix[]>([]);
  const [transitionHistory, setTransitionHistory] = useState<TransitionRecord[]>([]);
  const [listeningSeconds, setListeningSeconds] = useState(0);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [weights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);

  const pushActivity = (
    type: ActivityEvent["type"],
    title: string,
    detail: string
  ) => {
    setActivities((prev) => [
      {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        type,
        title,
        detail,
      },
      ...prev.slice(0, 19),
    ]);
  };

  const engineRef = useRef<AutonomousAIMixingEngine | null>(null);
  if (!engineRef.current && typeof window !== "undefined") {
    engineRef.current = new AutonomousAIMixingEngine(
      () => setTick((t) => t + 1),
      (info) => {
        const rec: TransitionRecord = {
          id: `tr_${Date.now()}`,
          timestamp: new Date().toISOString(),
          fromTitle: info.fromTitle,
          toTitle: info.toTitle,
          style: info.style,
          qualityScore: info.qualityScore,
        };
        setTransitionHistory((prev) => {
          const next = [rec, ...prev.slice(0, 49)];
          try {
            localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(next));
          } catch {
            // ignore storage quota
          }
          return next;
        });
        pushActivity(
          "transition_done",
          "Autonomous transition completed",
          `${info.fromTitle} -> ${info.toTitle} (${info.style}, ${info.qualityScore}% match)`
        );
      }
    );
  }

  // Hydrate persisted mixes & real listening stats
  useEffect(() => {
    try {
      const m = localStorage.getItem(LS_MIXES_KEY);
      if (m) setSavedMixes(JSON.parse(m) as SavedMix[]);
      const h = localStorage.getItem(LS_HISTORY_KEY);
      if (h) setTransitionHistory(JSON.parse(h) as TransitionRecord[]);
      const l = localStorage.getItem(LS_LISTEN_KEY);
      if (l) setListeningSeconds(Number(l) || 0);
    } catch {
      // ignore invalid JSON
    }
  }, []);

  // Load initial open-source multi-language catalog on startup
  useEffect(() => {
    void loadMoodFeed("All", "Party & Viral Hits", false);
    return () => {
      engineRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real playback listening duration counter
  useEffect(() => {
    const id = setInterval(() => {
      const tel = engineRef.current?.getTelemetry();
      if (tel?.isPlaying) {
        setListeningSeconds((prev) => {
          const next = prev + 1;
          if (next % 5 === 0) {
            try {
              localStorage.setItem(LS_LISTEN_KEY, String(next));
            } catch {
              // ignore
            }
          }
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  function persistMixes(next: SavedMix[]) {
    setSavedMixes(next);
    try {
      localStorage.setItem(LS_MIXES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function loadMoodFeed(
    lang: LanguageOption,
    vb: VibeGenreOption,
    autoStart = false
  ) {
    setLanguage(lang);
    setVibe(vb);
    setLoadingFeed(true);
    try {
      const res = await fetch(
        `/api/music/discover?language=${encodeURIComponent(lang)}&vibe=${encodeURIComponent(vb)}`
      );
      const data = (await res.json()) as { tracks?: DJTrack[] };
      const fetched = data.tracks || [];
      if (fetched.length) {
        setLibrary((prev) => {
          const locals = prev.filter((t) => t.source === "local");
          const existingIds = new Set(locals.map((t) => t.id));
          return [...locals, ...fetched.filter((t) => !existingIds.has(t.id))];
        });
        setStudioQueue(fetched);
        setActiveIdx(0);
        if (autoStart && engineRef.current) {
          await engineRef.current.startAutonomousTrack(fetched[0], hookMode);
        }
      }
    } finally {
      setLoadingFeed(false);
    }
  }

  async function handleSearchCatalog(query: string) {
    const res = await fetch(
      `/api/music/search?q=${encodeURIComponent(query)}&genre=${encodeURIComponent(vibe)}&lang=${encodeURIComponent(language)}`
    );
    const data = (await res.json()) as { tracks?: DJTrack[] };
    const found = data.tracks || [];
    if (found.length) {
      setLibrary((prev) => {
        const ids = new Set(prev.map((t) => t.id));
        return [...found.filter((t) => !ids.has(t.id)), ...prev];
      });
      pushActivity("upload", "Catalog tracks imported", `Added ${found.length} tracks matching "${query}".`);
    }
  }

  function handleAddLocalTracks(tracks: DJTrack[]) {
    setLibrary((prev) => [...tracks, ...prev]);
    setStudioQueue((prev) => [...tracks, ...prev]);
    pushActivity(
      "upload",
      "Local tracks analysed",
      `Analysed ${tracks.length} audio file(s) with BPM, Camelot key, and loudness normalization.`
    );
  }

  function handlePlayTrackNow(track: DJTrack) {
    setStudioQueue((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      return [track, ...filtered];
    });
    setActiveIdx(0);
    setActiveTab("studio");
    if (engineRef.current) {
      void engineRef.current.startAutonomousTrack(track, hookMode);
    }
  }

  function handleAddToQueue(track: DJTrack) {
    setCustomPlaylist((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [...prev, track]
    );
    setStudioQueue((prev) =>
      prev.some((t) => t.id === track.id) ? prev : [...prev, track]
    );
    pushActivity("assistant", "Queued for personalized mix", `Added "${track.title}" to your custom mixing playlist.`);
  }

  function handleLaunchCustomPlaylist(tracks: DJTrack[], name: string) {
    if (!tracks.length) return;
    const mix: SavedMix = {
      id: `mix_${Date.now()}`,
      name: name || "My Personalized AI Mix",
      createdAt: new Date().toISOString(),
      personality,
      atmosphere: "Personalized Sequence",
      totalDurationSec: tracks.reduce((s, t) => s + (hookMode ? 40 : t.durationSec * 0.7), 0),
      transitionCount: Math.max(0, tracks.length - 1),
      avgCompatibility: 90,
      tracks: tracks.map((t, i) => ({
        trackNumber: i + 1,
        stage: i === 0 ? "Opening" : i === tracks.length - 1 ? "Closing" : "Flow",
        track: t,
        playDurationSec: hookMode ? 40 : Math.round(t.durationSec * 0.7),
        transitionTechnique: "Autonomous Harmonic Blend",
        compatibilityScore: 90,
        harmonicReason: `${t.bpm.toFixed(0)} BPM • ${t.camelotKey}`,
        mixingNotes: "User-curated personalized sequence",
      })),
      energyArc: tracks.map((t) => t.energyLevel),
      hookMode,
    };
    handleSaveMix(mix);
    setStudioQueue(tracks);
    setActiveIdx(0);
    setActiveTab("studio");
    if (engineRef.current) {
      void engineRef.current.startAutonomousTrack(tracks[0], hookMode);
    }
  }

  function handleSaveMix(mix: SavedMix) {
    persistMixes([mix, ...savedMixes]);
    pushActivity(
      "mix_created",
      "AI Mix Generated",
      `"${mix.name}" (${mix.tracks.length} tracks, ${mix.transitionCount} transitions)`
    );
  }

  function handleReplayMix(mix: SavedMix) {
    const tracks = mix.tracks.map((i) => i.track);
    if (!tracks.length) return;
    setPersonality(mix.personality);
    setHookMode(mix.hookMode);
    setStudioQueue(tracks);
    setActiveIdx(0);
    setActiveTab("studio");
    if (engineRef.current) {
      engineRef.current.setPersonality(mix.personality);
      void engineRef.current.startAutonomousTrack(tracks[0], mix.hookMode);
    }
  }

  function handleStartAutoMixShortcut() {
    setActiveTab("studio");
    if (studioQueue.length && engineRef.current) {
      void engineRef.current.startAutonomousTrack(studioQueue[activeIdx] || studioQueue[0], hookMode);
    }
  }

  const engine = engineRef.current;
  const telemetry = engine?.getTelemetry() || {
    activeDeck: "A" as const,
    upcomingDeck: "B" as const,
    isPlaying: false,
    isTransitioning: false,
    transitionProgress: 0,
    stage: "idle" as const,
    stageLabel: "AI DJ Ready",
    operationDetail: "Initialising Web Audio Engine...",
    lastTransitionStyle: "None",
    lastTransitionQuality: 0,
    personality,
    crossfadePosition: -1,
    activeDeckState: { track: null, isPlaying: false, currentTime: 0, duration: 0, gainLevel: 1 },
    upcomingDeckState: { track: null, isPlaying: false, currentTime: 0, duration: 0, gainLevel: 0 },
    errorMessage: null,
  };

  return (
    <div className="min-h-screen bg-[#09090D] text-[#F5F3FF] flex flex-col lg:flex-row">
      {/* Studio Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#292936] bg-[#111119] p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between px-2 pb-4 border-b border-[#292936]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#38BDF8] shadow-md shadow-[#8B5CF6]/20">
                <Disc3 className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="font-heading text-sm font-bold tracking-wide text-[#F5F3FF]">
                  AETHER MIX
                </h1>
                <p className="font-mono-tech text-[10px] text-[#67E8F9]">AI DJ STUDIO</p>
              </div>
            </div>
            <span
              className={`h-2 w-2 rounded-full ${
                telemetry.isPlaying ? "animate-pulse bg-[#4ADE80]" : "bg-[#38BDF8]"
              }`}
              title={telemetry.isPlaying ? "AI DJ Live" : "AI DJ Standby"}
            />
          </div>

          <nav className="mt-4 flex flex-wrap lg:flex-col gap-1.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? "bg-[#8B5CF6]/15 text-[#F5F3FF] border border-[#8B5CF6]/40"
                      : "text-[#9292A5] hover:bg-[#171721] hover:text-[#F5F3FF]"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#67E8F9]" : ""}`} />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Mini Playback Status Footer in Sidebar */}
        <div className="hidden lg:block space-y-3">
          {telemetry.activeDeckState.track && (
            <div className="rounded-xl border border-[#292936] bg-[#171721] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] text-[#4ADE80]">
                  {telemetry.isPlaying ? "LIVE MIXING" : "PAUSED"}
                </span>
                <button
                  onClick={() => engine?.togglePlayPause()}
                  className="rounded-md bg-[#20202B] p-1 text-[#F5F3FF] hover:bg-[#292936]"
                >
                  {telemetry.isPlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <div className="truncate text-xs font-medium text-[#F5F3FF]">
                {telemetry.activeDeckState.track.title}
              </div>
              <div className="truncate text-[11px] text-[#9292A5]">
                {telemetry.stageLabel}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#292936] bg-[#171721] p-3 text-[11px] text-[#9292A5]">
            <div className="font-medium text-[#F5F3FF]">Autonomous Pipeline</div>
            <div className="mt-0.5">BPM • Camelot Key • Loudness • Phrasing</div>
          </div>
        </div>
      </aside>

      {/* Main Studio Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl w-full mx-auto">
        {activeTab === "dashboard" && (
          <DashboardView
            telemetry={telemetry}
            library={library}
            savedMixes={savedMixes}
            activities={activities}
            weights={weights}
            completedTransitions={transitionHistory.length}
            onStartAutoMix={handleStartAutoMixShortcut}
            onNavigate={(tab) => setActiveTab(tab)}
            onReplayMix={handleReplayMix}
          />
        )}

        {activeTab === "studio" && engine && (
          <AIMixingStudioView
            engine={engine}
            telemetry={telemetry}
            queue={studioQueue}
            activeIdx={activeIdx}
            setActiveIdx={setActiveIdx}
            language={language}
            vibe={vibe}
            hookMode={hookMode}
            setHookMode={setHookMode}
            personality={personality}
            setPersonality={setPersonality}
            onSelectMoodFeed={loadMoodFeed}
            loadingFeed={loadingFeed}
          />
        )}

        {activeTab === "library" && (
          <MusicLibraryView
            library={library}
            customPlaylist={customPlaylist}
            setCustomPlaylist={setCustomPlaylist}
            onAddTracks={handleAddLocalTracks}
            onPlayTrackNow={handlePlayTrackNow}
            onAddToQueue={handleAddToQueue}
            onLaunchCustomPlaylist={handleLaunchCustomPlaylist}
            onSearchCatalog={handleSearchCatalog}
          />
        )}

        {activeTab === "setbuilder" && (
          <AISetBuilderView
            library={library}
            hookMode={hookMode}
            onSetGenerated={handleSaveMix}
            onPlayMixInStudio={handleReplayMix}
          />
        )}

        {activeTab === "mixes" && (
          <MyMixesView
            mixes={savedMixes}
            onReplayMix={handleReplayMix}
            onRenameMix={(id, name) =>
              persistMixes(savedMixes.map((m) => (m.id === id ? { ...m, name } : m)))
            }
            onDeleteMix={(id) =>
              persistMixes(savedMixes.filter((m) => m.id !== id))
            }
          />
        )}

        {activeTab === "analytics" && (
          <AnalyticsView
            library={library}
            savedMixes={savedMixes}
            listeningSeconds={listeningSeconds}
            transitionHistory={transitionHistory}
          />
        )}

        {activeTab === "assistant" && (
          <AIAssistantView
            library={library}
            hookMode={hookMode}
            onSaveMix={handleSaveMix}
            onReplayMix={handleReplayMix}
            savedMixes={savedMixes}
          />
        )}
      </main>
    </div>
  );
}
