import type {
  DJSetPlan,
  DJTrack,
  LanguageOption,
  MixingPersonality,
  RekordboxImportResult,
  RekordboxParsedTrack,
  ScoringWeights,
  SetTrackItem,
  TrackRecommendation,
  TransitionPlan,
  TransitionStyle,
  VibeGenreOption,
} from "./types";

export const DEFAULT_WEIGHTS: ScoringWeights = {
  bpm: 0.2,
  harmonic: 0.2,
  genre: 0.15,
  energy: 0.15,
  phrase: 0.15,
  rhythm: 0.1,
  vocal: 0.05,
};

export interface PersonalityProfile {
  id: MixingPersonality;
  label: string;
  tagline: string;
  transitionMs: number;
  preferredStyle: TransitionStyle;
  energyBias: number; // -1.5 .. +1.5
  arcCurve: "gradual_build" | "peak_wave" | "steady_groove" | "relaxed_flow";
}

export const MIXING_PERSONALITIES: Record<MixingPersonality, PersonalityProfile> = {
  SMOOTH: {
    id: "SMOOTH",
    label: "Smooth",
    tagline: "Long, seamless harmonic blends and relaxed energy flow",
    transitionMs: 9500,
    preferredStyle: "long-blend",
    energyBias: -0.4,
    arcCurve: "gradual_build",
  },
  FESTIVAL: {
    id: "FESTIVAL",
    label: "Festival",
    tagline: "High-energy sequencing, drop-aligned phrasing & dramatic lifts",
    transitionMs: 5500,
    preferredStyle: "drop-transition",
    energyBias: 1.2,
    arcCurve: "peak_wave",
  },
  CLUB: {
    id: "CLUB",
    label: "Club",
    tagline: "Continuous rhythmic flow, surgical bass swaps & dancefloor groove",
    transitionMs: 7500,
    preferredStyle: "bass-swap",
    energyBias: 0.5,
    arcCurve: "gradual_build",
  },
  RADIO: {
    id: "RADIO",
    label: "Radio",
    tagline: "Polished song sequencing with crisp, vocal-safe clean transitions",
    transitionMs: 4800,
    preferredStyle: "short-blend",
    energyBias: 0.1,
    arcCurve: "steady_groove",
  },
  CHILL: {
    id: "CHILL",
    label: "Chill",
    tagline: "Relaxed selection, atmospheric reverb tails & gentle crossfades",
    transitionMs: 9000,
    preferredStyle: "reverb-transition",
    energyBias: -1.4,
    arcCurve: "relaxed_flow",
  },
};

export const TRANSITION_STYLES_LIST: { id: TransitionStyle; label: string; simpleDesc: string }[] = [
  { id: "auto", label: "AI Auto-Select", simpleDesc: "AI picks the cleanest transition for each song pair" },
  { id: "bass-swap", label: "Beat-Aligned Bass Swap", simpleDesc: "Matches tempo and swaps low-end smoothly on Beat 1" },
  { id: "filter-transition", label: "Gradual Energy Filter", simpleDesc: "Sweeps frequencies cleanly to lift into the next song" },
  { id: "echo-transition", label: "Echo Reset Transition", simpleDesc: "Delays the final beat cleanly when tempos differ" },
  { id: "reverb-transition", label: "Atmospheric Reverb Blend", simpleDesc: "Lush ambient tail connecting melodic tracks" },
  { id: "long-blend", label: "Smooth Extended Crossfade", simpleDesc: "Gradual multi-bar harmonic overlap" },
  { id: "short-blend", label: "Crisp Radio Cut", simpleDesc: "Tight punchy handoff keeping pace moving" },
  { id: "drop-transition", label: "Drop-Based Transition", simpleDesc: "Builds tension and lands directly on the next hook" },
];

export const KEY_TO_CAMELOT: Record<string, string> = {
  "Ab minor": "1A",
  "G# minor": "1A",
  "B major": "1B",
  "Eb minor": "2A",
  "D# minor": "2A",
  "F# major": "2B",
  "Gb major": "2B",
  "Bb minor": "3A",
  "A# minor": "3A",
  "Db major": "3B",
  "C# major": "3B",
  "F minor": "4A",
  "Ab major": "4B",
  "G# major": "4B",
  "C minor": "5A",
  "Eb major": "5B",
  "D# major": "5B",
  "G minor": "6A",
  "Bb major": "6B",
  "A# major": "6B",
  "D minor": "7A",
  "F major": "7B",
  "A minor": "8A",
  "C major": "8B",
  "E minor": "9A",
  "G major": "9B",
  "B minor": "10A",
  "D major": "10B",
  "F# minor": "11A",
  "Gb minor": "11A",
  "A major": "11B",
  "C# minor": "12A",
  "Db minor": "12A",
  "E major": "12B",
};

export const CAMELOT_TO_KEY: Record<string, string> = {
  "1A": "G# minor",
  "1B": "B major",
  "2A": "D# minor",
  "2B": "F# major",
  "3A": "A# minor",
  "3B": "C# major",
  "4A": "F minor",
  "4B": "G# major",
  "5A": "C minor",
  "5B": "D# major",
  "6A": "G minor",
  "6B": "A# major",
  "7A": "D minor",
  "7B": "F major",
  "8A": "A minor",
  "8B": "C major",
  "9A": "E minor",
  "9B": "G major",
  "10A": "B minor",
  "10B": "D major",
  "11A": "F# minor",
  "11B": "A major",
  "12A": "C# minor",
  "12B": "E major",
};

export function toCamelot(raw: string): string {
  if (!raw) return "8A";
  const s = raw.trim();
  if (/^(1[0-2]|[1-9])[ABab]$/.test(s)) return s.toUpperCase();
  return KEY_TO_CAMELOT[s] || "8A";
}

function parseCamelot(code: string): [number, "A" | "B"] | null {
  const m = code.toUpperCase().match(/^(1[0-2]|[1-9])([AB])$/);
  if (!m) return null;
  return [Number(m[1]), m[2] as "A" | "B"];
}

export function camelotCompatibility(kA: string, kB: string): { score: number; reason: string } {
  const a = parseCamelot(kA);
  const b = parseCamelot(kB);
  if (!a || !b) return { score: 65, reason: "Rhythmic/filter transition" };

  const diff = (b[0] - a[0] + 12) % 12;
  const dist = Math.min(diff, 12 - diff);

  if (a[0] === b[0] && a[1] === b[1]) return { score: 100, reason: `Exact harmonic match (${kA})` };
  if (a[0] === b[0] && a[1] !== b[1]) return { score: 92, reason: `Relative major/minor shift (${kA} -> ${kB})` };
  if (dist === 1 && a[1] === b[1]) return { score: 94, reason: `Adjacent Camelot wheel step (${kA} -> ${kB})` };
  if (diff === 2 && a[1] === b[1]) return { score: 83, reason: `Harmonic energy lift +2 (${kA} -> ${kB})` };
  if (diff === 7 && a[1] === b[1]) return { score: 78, reason: `Power energy lift +7 (${kA} -> ${kB})` };
  if (dist === 1 && a[1] !== b[1]) return { score: 72, reason: `Smooth modal switch (${kA} -> ${kB})` };
  return { score: 42, reason: `Key contrast (${kA} -> ${kB}); resolved via filter/echo` };
}

export function effectiveBpmRatio(bpmOut: number, bpmIn: number): { eff: number; pct: number; rel: string } {
  if (bpmOut <= 0 || bpmIn <= 0) return { eff: bpmIn, pct: 0, rel: "direct" };
  const cands = [
    { eff: bpmIn, rel: "direct" },
    { eff: bpmIn * 2, rel: "2x double-time" },
    { eff: bpmIn * 0.5, rel: "0.5x half-time" },
  ];
  let best = cands[0];
  for (const c of cands) {
    if (Math.abs(c.eff - bpmOut) < Math.abs(best.eff - bpmOut)) best = c;
  }
  const pct = (Math.abs(best.eff - bpmOut) / bpmOut) * 100;
  return { eff: Number(best.eff.toFixed(1)), pct: Number(pct.toFixed(2)), rel: best.rel };
}

export function normalizeWeights(w: ScoringWeights): ScoringWeights {
  const sum = w.bpm + w.harmonic + w.genre + w.energy + w.phrase + w.rhythm + w.vocal;
  if (sum <= 0) return DEFAULT_WEIGHTS;
  return {
    bpm: w.bpm / sum,
    harmonic: w.harmonic / sum,
    genre: w.genre / sum,
    energy: w.energy / sum,
    phrase: w.phrase / sum,
    rhythm: w.rhythm / sum,
    vocal: w.vocal / sum,
  };
}

export function scoreTrackPair(outT: DJTrack, inT: DJTrack, weights: ScoringWeights = DEFAULT_WEIGHTS): TrackRecommendation {
  const w = normalizeWeights(weights);
  const { pct, rel } = effectiveBpmRatio(outT.bpm, inT.bpm);
  const bpmScore = pct <= 1.5 ? 100 : pct <= 4 ? 90 : pct <= 7 ? 74 : pct <= 12 ? 52 : 28;

  const harm = camelotCompatibility(outT.camelotKey, inT.camelotKey);
  const gA = outT.genre.toLowerCase();
  const gB = inT.genre.toLowerCase();
  const genreScore = gA === gB || gA.includes(gB) || gB.includes(gA) ? 100 : outT.language === inT.language ? 84 : 66;

  const eDiff = inT.energyLevel - outT.energyLevel;
  const absE = Math.abs(eDiff);
  const energyScore = absE <= 0.9 ? 96 : eDiff > 0 && eDiff <= 1.8 ? 92 : absE <= 2.5 ? 74 : 48;

  const phraseScore = 90;
  const rhythmScore = Math.max(30, Math.round(100 - Math.abs(outT.percussiveRatio - inT.percussiveRatio) * 85));
  const vocalScore = outT.vocalPresence > 0.6 && inT.vocalPresence > 0.6 ? 55 : 85;

  const compatibilityScore = Number(
    (
      bpmScore * w.bpm +
      harm.score * w.harmonic +
      genreScore * w.genre +
      energyScore * w.energy +
      phraseScore * w.phrase +
      rhythmScore * w.rhythm +
      vocalScore * w.vocal
    ).toFixed(1)
  );

  const suggestedTransition =
    bpmScore < 55
      ? "Echo-Out Tempo Reset"
      : harm.score >= 90 && bpmScore >= 85
      ? "Smooth Harmonic Crossfade"
      : inT.energyLevel - outT.energyLevel >= 1.5
      ? "Gradual Energy Filter Lift"
      : "Beat-Aligned Phrase Blend";

  const problems: string[] = [];
  if (bpmScore < 65) problems.push(`Tempo delta ${pct}% (${rel}) — AI uses echo/filter reset.`);
  if (harm.score < 55) problems.push(harm.reason);
  if (!problems.length) problems.push("High compatibility — AI executes beat-aligned low-end balance.");

  return {
    track: inT,
    compatibilityScore,
    breakdown: {
      bpmScore,
      harmonicScore: harm.score,
      genreScore,
      energyScore,
      phraseScore,
      rhythmScore,
      vocalScore,
    },
    whyItWorks: [
      `${outT.bpm.toFixed(0)} -> ${inT.bpm.toFixed(0)} BPM (${rel})`,
      harm.reason,
      `Energy flow ${outT.energyLevel.toFixed(1)} -> ${inT.energyLevel.toFixed(1)}`,
    ],
    suggestedTransition,
    possibleProblems: problems,
  };
}

export function recommendTracks(
  current: DJTrack,
  pool: DJTrack[],
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  topK = 5
): TrackRecommendation[] {
  return pool
    .filter((t) => t.id !== current.id)
    .map((t) => scoreTrackPair(current, t, weights))
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
    .slice(0, Math.max(3, topK));
}

export function orderQueueForSmoothDJMix(tracks: DJTrack[]): DJTrack[] {
  if (tracks.length <= 2) return tracks;
  const remaining = [...tracks].sort((a, b) => a.energyLevel - b.energyLevel);
  const ordered: DJTrack[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const cur = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const s = scoreTrackPair(cur, remaining[i]).compatibilityScore;
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

export function buildTransitionPlan(outT: DJTrack, inT: DJTrack, style: TransitionStyle = "auto"): TransitionPlan {
  const { eff, pct, rel } = effectiveBpmRatio(outT.bpm, inT.bpm);
  const harm = camelotCompatibility(outT.camelotKey, inT.camelotKey);
  let chosen = style;
  if (chosen === "auto") {
    if (pct > 7.5) chosen = "echo-transition";
    else if (harm.score >= 90 && pct <= 3.5) chosen = "long-blend";
    else if (inT.energyLevel - outT.energyLevel >= 1.5) chosen = "filter-transition";
    else chosen = "bass-swap";
  }

  const bars = chosen === "long-blend" ? 16 : chosen === "short-blend" || chosen === "drop-transition" ? 4 : 8;
  const mixDur = Number((((60 / Math.max(60, outT.bpm || 120)) * 4) * bars).toFixed(1));

  return {
    style: chosen,
    outgoingSong: `${outT.artist} - ${outT.title}`,
    incomingSong: `${inT.artist} - ${inT.title}`,
    entryPointSec: inT.hookStartSec || 0,
    exitPointSec: outT.outroCueSec || Math.max(0, outT.durationSec - mixDur),
    bpmAdjustment:
      pct <= 6
        ? `Aligns ${eff} -> ${outT.bpm.toFixed(0)} BPM (${pct}% ${rel})`
        : `Uses ${chosen} tempo reset (${pct}% delta)`,
    phraseAlignment: `Phrase-aligned ${bars}-bar blend (${harm.reason})`,
    eqStrategy: "Automatic mid/high spectral balance during overlap",
    bassManagement: "Sub-bass handoff locked on phrase boundary Beat 1",
    effects: [chosen === "reverb-transition" ? "Atmospheric Reverb" : chosen === "echo-transition" ? "1/2-Beat Echo Tail" : "Resonant Filter Sweep"],
    durationSec: mixDur,
    difficulty: "Intermediate",
    expectedResult: "Seamless autonomous DJ blend with consistent loudness.",
  };
}

const STAGES = [
  { name: "Opening", frac: 0.1, targetE: 4.8 },
  { name: "Warm-up", frac: 0.15, targetE: 5.8 },
  { name: "Groove", frac: 0.2, targetE: 6.9 },
  { name: "Build-up", frac: 0.2, targetE: 8.0 },
  { name: "Peak", frac: 0.2, targetE: 9.0 },
  { name: "Recovery", frac: 0.08, targetE: 6.4 },
  { name: "Closing", frac: 0.07, targetE: 5.4 },
];

export function buildSevenStageSet(
  pool: DJTrack[],
  eventType: string,
  targetDurationMin: number,
  hookMode: boolean,
  personality: MixingPersonality = "CLUB",
  targetEnergy = 7.5,
  atmosphere = "Dynamic Flow"
): DJSetPlan {
  const profile = MIXING_PERSONALITIES[personality];
  if (!pool.length) {
    return {
      eventType,
      personality,
      atmosphere,
      targetDurationMin,
      actualDurationMin: 0,
      tracks: [],
      energyArc: [],
    };
  }
  const targetSec = Math.max(3, targetDurationMin) * 60;
  const used = new Set<string>();
  const items: SetTrackItem[] = [];
  let elapsed = 0;
  let current: DJTrack | null = null;
  const energyScale = Math.max(0.65, Math.min(1.2, (targetEnergy + profile.energyBias) / 7.5));

  while (elapsed < targetSec * 0.95 && used.size < pool.length) {
    const progress = elapsed / targetSec;
    let cum = 0;
    let stage = STAGES[0];
    for (const s of STAGES) {
      cum += s.frac;
      if (progress <= cum) {
        stage = s;
        break;
      }
    }
    const desiredE = Math.min(9.8, Math.max(3.0, stage.targetE * energyScale));
    const cands = pool.filter((t) => !used.has(t.id));
    if (!cands.length) break;

    let pick: DJTrack;
    let tech = "Autonomous Cold Open";
    let compat = 100;
    let harmReason = `Opening track aligned to ${personality} profile`;

    if (!current) {
      pick = [...cands].sort((a, b) => Math.abs(a.energyLevel - desiredE) - Math.abs(b.energyLevel - desiredE))[0];
    } else {
      const scored = cands
        .map((c) => {
          const r = scoreTrackPair(current!, c);
          return { c, r, rank: r.compatibilityScore - Math.abs(c.energyLevel - desiredE) * 4.2 };
        })
        .sort((a, b) => b.rank - a.rank);
      pick = scored[0].c;
      compat = scored[0].r.compatibilityScore;
      tech = scored[0].r.suggestedTransition;
      harmReason = scored[0].r.whyItWorks.slice(0, 2).join(" • ");
    }

    const playDur = hookMode
      ? Math.max(22, Math.min(44, (pick.hookEndSec || 40) - (pick.hookStartSec || 0)))
      : Math.max(45, Math.min(pick.durationSec * 0.72, 200));

    items.push({
      trackNumber: items.length + 1,
      stage: stage.name,
      track: pick,
      playDurationSec: Number(playDur.toFixed(1)),
      transitionTechnique: tech,
      compatibilityScore: compat,
      harmonicReason: harmReason,
      mixingNotes: harmReason,
    });
    used.add(pick.id);
    elapsed += playDur;
    current = pick;
  }

  for (let i = 0; i < items.length - 1; i++) {
    items[i].nextTrackTitle = `${items[i + 1].track.artist} - ${items[i + 1].track.title}`;
  }

  return {
    eventType,
    personality,
    atmosphere,
    targetDurationMin,
    actualDurationMin: Number((elapsed / 60).toFixed(2)),
    tracks: items,
    energyArc: items.map((i) => i.track.energyLevel),
  };
}

export interface ParsedAssistantIntent {
  durationMin: number;
  languages: LanguageOption[];
  vibe: VibeGenreOption;
  personality: MixingPersonality;
  energyTarget: number;
  atmosphere: string;
  searchQuery: string;
  summary: string;
}

export function parseNaturalLanguageMixPrompt(prompt: string): ParsedAssistantIntent {
  const p = prompt.toLowerCase();

  // Duration detection
  const durMatch = p.match(/(\d+)\s*(min|minute|minutes|m)\b/);
  const hrMatch = p.match(/(\d+)\s*(hr|hour|hours)\b/);
  let durationMin = 30;
  if (durMatch) durationMin = Math.max(5, Math.min(180, Number(durMatch[1])));
  else if (hrMatch) durationMin = Math.max(15, Math.min(240, Number(hrMatch[1]) * 60));

  // Languages
  const langs: LanguageOption[] = [];
  if (p.includes("hindi") || p.includes("bollywood")) langs.push("Hindi");
  if (p.includes("punjabi") || p.includes("bhangra")) langs.push("Punjabi");
  if (p.includes("haryanvi")) langs.push("Haryanvi");
  if (p.includes("english") || p.includes("pop") || p.includes("edm")) langs.push("English");
  if (p.includes("bhojpuri")) langs.push("Bhojpuri");
  if (p.includes("tamil")) langs.push("Tamil");
  if (p.includes("sufi")) langs.push("Sufi");
  if (!langs.length) langs.push("All");

  // Vibe
  let vibe: VibeGenreOption = "Party & Viral Hits";
  if (p.includes("house") || p.includes("edm") || p.includes("club") || p.includes("techno")) vibe = "Club / EDM / House";
  else if (p.includes("hip hop") || p.includes("hip-hop") || p.includes("rap") || p.includes("trap")) vibe = "Desi Hip-Hop & Rap";
  else if (p.includes("wedding") || p.includes("sangeet") || p.includes("bhangra")) vibe = "Bhangra & Wedding";
  else if (p.includes("romantic") || p.includes("chill") || p.includes("soft")) vibe = "Romantic & Chill";
  else if (p.includes("lofi") || p.includes("lo-fi") || p.includes("late night")) vibe = "Lo-Fi & Late Night";
  else if (p.includes("workout") || p.includes("gym") || p.includes("intense")) vibe = "Workout / High Energy";
  else if (p.includes("90s") || p.includes("retro")) vibe = "Retro 90s / 2000s";

  // Personality
  let personality: MixingPersonality = "CLUB";
  if (p.includes("smooth") || p.includes("harmonic") || p.includes("seamless")) personality = "SMOOTH";
  else if (p.includes("festival") || p.includes("drop") || p.includes("massive") || p.includes("high-energy") || p.includes("energetic")) personality = "FESTIVAL";
  else if (p.includes("chill") || p.includes("relaxed") || p.includes("lounge") || p.includes("calm")) personality = "CHILL";
  else if (p.includes("radio") || p.includes("clean") || p.includes("quick")) personality = "RADIO";

  const energyTarget =
    personality === "FESTIVAL" || p.includes("high-energy") || p.includes("energetic")
      ? 8.5
      : personality === "CHILL"
      ? 4.8
      : 7.2;

  const atmosphere = p.includes("gradually build") || p.includes("build")
    ? "Progressive Energy Build"
    : p.includes("chill")
    ? "Warm Atmospheric Flow"
    : "Peak Dancefloor Momentum";

  const searchQuery = [langs.filter((l) => l !== "All").join(" "), vibe.split("/")[0].trim()].filter(Boolean).join(" ");

  return {
    durationMin,
    languages: langs,
    vibe,
    personality,
    energyTarget,
    atmosphere,
    searchQuery: searchQuery || "bollywood punjabi party",
    summary: `${durationMin}-min ${langs.join(" + ")} mix (${vibe}) using ${personality} personality and ${atmosphere}.`,
  };
}

export function parseRekordboxXmlClient(xmlText: string): RekordboxImportResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const root = doc.documentElement;
  if (!root || root.tagName !== "DJ_PLAYLISTS") {
    throw new Error("Invalid Rekordbox XML: missing <DJ_PLAYLISTS> root element.");
  }

  const product = root.querySelector("PRODUCT");
  const knownAttrs = new Set([
    "TrackID", "Name", "Artist", "Album", "Genre", "TotalTime", "AverageBpm",
    "Tonality", "Location", "BitRate", "SampleRate", "Size", "Kind", "Year", "Comments", "Label",
  ]);
  const unsupported = new Set<string>();
  const tracks: RekordboxParsedTrack[] = [];

  root.querySelectorAll("COLLECTION > TRACK").forEach((el) => {
    const attrs = Array.from(el.attributes);
    const extra: string[] = [];
    for (const a of attrs) {
      if (!knownAttrs.has(a.name)) {
        unsupported.add(`TRACK@${a.name}`);
        extra.push(a.name);
      }
    }
    const tonality = el.getAttribute("Tonality") || "Unknown";
    tracks.push({
      trackId: el.getAttribute("TrackID") || "",
      name: el.getAttribute("Name") || "Untitled",
      artist: el.getAttribute("Artist") || "Unknown Artist",
      genre: el.getAttribute("Genre") || "Unknown",
      totalTimeSec: Number(el.getAttribute("TotalTime") || 0),
      averageBpm: Number(el.getAttribute("AverageBpm") || 0),
      tonality,
      camelotKey: toCamelot(tonality),
      location: el.getAttribute("Location") || "",
      tempoCount: el.querySelectorAll("TEMPO").length,
      cueCount: el.querySelectorAll("POSITION_MARK").length,
      extraAttrs: extra,
    });
  });

  const playlists: Record<string, string[]> = {};
  root.querySelectorAll('PLAYLISTS NODE[Type="1"]').forEach((node) => {
    const pName = node.getAttribute("Name") || "Playlist";
    const keys: string[] = [];
    node.querySelectorAll("TRACK").forEach((t) => {
      const k = t.getAttribute("Key");
      if (k) keys.push(k);
    });
    playlists[pName] = keys;
  });

  const issues: string[] = [];
  for (let i = 0; i < tracks.length - 1; i++) {
    const a = tracks[i];
    const b = tracks[i + 1];
    const { pct } = effectiveBpmRatio(a.averageBpm, b.averageBpm);
    const h = camelotCompatibility(a.camelotKey, b.camelotKey);
    if (pct > 8) issues.push(`${a.name} -> ${b.name}: Large BPM jump (${a.averageBpm} -> ${b.averageBpm})`);
    if (h.score < 55) issues.push(`${a.name} -> ${b.name}: ${h.reason}`);
  }

  const asDjTracks: DJTrack[] = tracks.map((t) => ({
    id: t.trackId,
    title: t.name,
    artist: t.artist,
    genre: t.genre,
    language: "Unknown",
    durationSec: t.totalTimeSec || 180,
    bpm: t.averageBpm || 120,
    bpmConfidence: 0.8,
    musicalKey: t.tonality,
    camelotKey: t.camelotKey,
    keyConfidence: 0.75,
    energyLevel: 6.5,
    mood: "Club",
    vocalPresence: 0.5,
    percussiveRatio: 0.6,
    rhythmDensity: 0.6,
    audioUrl: "",
    source: "rekordbox",
    isFullTrack: true,
    hookStartSec: 30,
    hookEndSec: 75,
    outroCueSec: Math.max(10, (t.totalTimeSec || 180) - 25),
  }));
  const optimizedOrderIds = orderQueueForSmoothDJMix(asDjTracks).map((t) => t.id);

  return {
    productName: product?.getAttribute("Name") || "rekordbox",
    productVersion: product?.getAttribute("Version") || "",
    tracks,
    playlists,
    unsupportedFields: Array.from(unsupported),
    issues,
    optimizedOrderIds,
  };
}

export function generateRekordboxXmlString(playlistName: string, tracks: RekordboxParsedTrack[]): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const trackEls = tracks
    .map(
      (t) => `    <TRACK TrackID="${esc(t.trackId)}" Name="${esc(t.name)}" Artist="${esc(t.artist)}" Genre="${esc(
        t.genre
      )}" TotalTime="${Math.round(t.totalTimeSec)}" AverageBpm="${t.averageBpm.toFixed(2)}" Tonality="${esc(
        t.camelotKey
      )}" Location="${esc(t.location)}">
      <TEMPO Inizio="0.000" Bpm="${t.averageBpm.toFixed(2)}" Metro="4/4" Battito="1"/>
    </TRACK>`
    )
    .join("\n");

  const keyRefs = tracks.map((t) => `        <TRACK Key="${esc(t.trackId)}"/>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<DJ_PLAYLISTS Version="1.0.0">
  <PRODUCT Name="rekordbox" Version="6.8.1" Company="AlphaTheta"/>
  <COLLECTION Entries="${tracks.length}">
${trackEls}
  </COLLECTION>
  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="1">
      <NODE Name="${esc(playlistName)}" Type="1" KeyType="0" Entries="${tracks.length}">
${keyRefs}
      </NODE>
    </NODE>
  </PLAYLISTS>
</DJ_PLAYLISTS>
`;
}
