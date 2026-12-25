export type LanguageOption =
  | "All"
  | "Hindi"
  | "Punjabi"
  | "Haryanvi"
  | "English"
  | "Bhojpuri"
  | "Tamil"
  | "Sufi";

export type VibeGenreOption =
  | "Party & Viral Hits"
  | "Club / EDM / House"
  | "Desi Hip-Hop & Rap"
  | "Bhangra & Wedding"
  | "Romantic & Chill"
  | "Retro 90s / 2000s"
  | "Workout / High Energy"
  | "Lo-Fi & Late Night";

export type MixingPersonality = "SMOOTH" | "FESTIVAL" | "CLUB" | "RADIO" | "CHILL";

export type TransitionStyle =
  | "auto"
  | "intro-to-outro"
  | "long-blend"
  | "short-blend"
  | "eq-transition"
  | "bass-swap"
  | "filter-transition"
  | "echo-transition"
  | "reverb-transition"
  | "loop-transition"
  | "drop-transition"
  | "breakdown-transition"
  | "vocal-transition"
  | "acapella-mixing"
  | "genre-transition"
  | "tempo-transition";

export type AIStageKey =
  | "idle"
  | "analysing_audio"
  | "detecting_bpm_key"
  | "evaluating_compatibility"
  | "finding_transition_points"
  | "analysing_phrase_structure"
  | "aligning_tempos"
  | "selecting_transition_style"
  | "balancing_audio"
  | "blending_songs"
  | "transition_completed";

export interface AudioQualityInfo {
  rmsDbfs: number;
  peakDbfs: number;
  clippingRatio: number;
  silenceRatio: number;
  loudnessGain: number; // linear multiplier to normalize perceived loudness
  rating: "Excellent" | "Good" | "Fair" | "Needs Attention";
  issues: string[];
}

export interface DJTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  genre: string;
  language: string;
  durationSec: number;
  bpm: number;
  bpmConfidence: number;
  musicalKey: string;
  camelotKey: string;
  keyConfidence: number;
  energyLevel: number; // 1 - 10
  mood: string;
  vocalPresence: number; // 0 - 1
  percussiveRatio: number; // 0 - 1
  rhythmDensity: number; // 0 - 1
  audioUrl: string;
  artworkUrl?: string;
  source: "jiosaavn" | "itunes" | "deezer" | "audius" | "local" | "rekordbox";
  isFullTrack: boolean;
  analysisStatus?: "analysed" | "analysing" | "catalog";
  addedAt?: string;
  hookStartSec: number;
  hookEndSec: number;
  outroCueSec: number;
  waveformPeaks?: number[];
  waveformReal?: boolean;
  audioQuality?: AudioQualityInfo;
  cues?: { name: string; timeSec: number; type: string }[];
  notes?: string;
}

export interface ScoringWeights {
  bpm: number;
  harmonic: number;
  genre: number;
  energy: number;
  phrase: number;
  rhythm: number;
  vocal: number;
}

export interface TrackRecommendation {
  track: DJTrack;
  compatibilityScore: number;
  breakdown: {
    bpmScore: number;
    harmonicScore: number;
    genreScore: number;
    energyScore: number;
    phraseScore: number;
    rhythmScore: number;
    vocalScore: number;
  };
  whyItWorks: string[];
  suggestedTransition: string;
  possibleProblems: string[];
}

export interface TransitionPlan {
  style: string;
  outgoingSong: string;
  incomingSong: string;
  entryPointSec: number;
  exitPointSec: number;
  bpmAdjustment: string;
  phraseAlignment: string;
  eqStrategy: string;
  bassManagement: string;
  effects: string[];
  durationSec: number;
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Pro";
  expectedResult: string;
}

export interface SetTrackItem {
  trackNumber: number;
  stage: string;
  track: DJTrack;
  playDurationSec: number;
  transitionTechnique: string;
  compatibilityScore: number;
  harmonicReason: string;
  nextTrackTitle?: string;
  mixingNotes: string;
}

export interface DJSetPlan {
  eventType: string;
  personality: MixingPersonality;
  atmosphere: string;
  targetDurationMin: number;
  actualDurationMin: number;
  tracks: SetTrackItem[];
  energyArc: number[];
}

export interface SavedMix {
  id: string;
  name: string;
  createdAt: string;
  personality: MixingPersonality;
  atmosphere: string;
  totalDurationSec: number;
  transitionCount: number;
  avgCompatibility: number;
  tracks: SetTrackItem[];
  energyArc: number[];
  hookMode: boolean;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: "upload" | "mix_created" | "transition_done" | "assistant" | "rekordbox";
  title: string;
  detail: string;
}

export interface TransitionRecord {
  id: string;
  timestamp: string;
  fromTitle: string;
  toTitle: string;
  style: string;
  qualityScore: number;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  generatedMixId?: string;
  reasoning?: string[];
}

export interface RekordboxParsedTrack {
  trackId: string;
  name: string;
  artist: string;
  genre: string;
  totalTimeSec: number;
  averageBpm: number;
  tonality: string;
  camelotKey: string;
  location: string;
  tempoCount: number;
  cueCount: number;
  extraAttrs: string[];
}

export interface RekordboxImportResult {
  productName: string;
  productVersion: string;
  tracks: RekordboxParsedTrack[];
  playlists: Record<string, string[]>;
  unsupportedFields: string[];
  issues: string[];
  optimizedOrderIds: string[];
}
