import CryptoJS from "crypto-js";
import { CAMELOT_TO_KEY, orderQueueForSmoothDJMix } from "./musicTheory";
import type { DJTrack, LanguageOption, VibeGenreOption } from "./types";

const SAAVN_DES_KEY = CryptoJS.enc.Utf8.parse("38346591");

function decryptSaavnUrl(encryptedUrl: string): string {
  try {
    const encrypted = CryptoJS.enc.Base64.parse(encryptedUrl);
    const decrypted = CryptoJS.DES.decrypt(
      { ciphertext: encrypted } as CryptoJS.lib.CipherParams,
      SAAVN_DES_KEY,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 }
    );
    let url = decrypted.toString(CryptoJS.enc.Utf8).trim();
    if (url.startsWith("http://")) url = url.replace("http://", "https://");
    // Prefer crisp 160kbps / 320kbps MP4 stream
    if (url.includes("_96.mp4")) url = url.replace("_96.mp4", "_160.mp4");
    return url;
  } catch {
    return "";
  }
}

function decodeHtmlEntities(str: string): string {
  return (str || "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const VIBE_DEFAULTS: Record<string, { bpm: number; energy: number }> = {
  "Party & Viral Hits": { bpm: 112, energy: 8.2 },
  "Club / EDM / House": { bpm: 126, energy: 8.8 },
  "Desi Hip-Hop & Rap": { bpm: 96, energy: 7.9 },
  "Bhangra & Wedding": { bpm: 106, energy: 8.6 },
  "Romantic & Chill": { bpm: 88, energy: 5.4 },
  "Retro 90s / 2000s": { bpm: 108, energy: 7.4 },
  "Workout / High Energy": { bpm: 130, energy: 9.2 },
  "Lo-Fi & Late Night": { bpm: 82, energy: 4.4 },
};

const CAMELOT_CODES = Object.keys(CAMELOT_TO_KEY);

function inferTrackMusicalTraits(
  id: string,
  title: string,
  genre: string,
  durationSec: number,
  isFullTrack: boolean,
  knownBpm?: number
) {
  const h = stableHash(`${id}:${title}`);
  const vibe = VIBE_DEFAULTS[genre] || { bpm: 114, energy: 7.6 };
  const bpm = knownBpm && knownBpm > 40 ? Number(knownBpm.toFixed(1)) : Number((vibe.bpm + ((h % 13) - 6)).toFixed(1));
  const camelotKey = CAMELOT_CODES[h % CAMELOT_CODES.length];
  const musicalKey = CAMELOT_TO_KEY[camelotKey] || "A minor";
  const energyLevel = Number(Math.min(9.6, Math.max(3.5, vibe.energy + ((h % 7) - 3) * 0.35)).toFixed(1));

  // Viral hook window: for full tracks jump right into chorus/drop (~28-36% mark, 38s play window)
  // For 30s previews jump straight to ~5s where hook hits
  const hookStartSec = isFullTrack
    ? Number(Math.min(Math.max(18, durationSec * 0.28), Math.max(20, durationSec - 55)).toFixed(1))
    : 4.0;
  const hookEndSec = isFullTrack
    ? Number(Math.min(durationSec - 10, hookStartSec + 38).toFixed(1))
    : Number(Math.max(18, durationSec - 2).toFixed(1));
  const outroCueSec = Number(Math.max(hookStartSec + 10, durationSec - (isFullTrack ? 22 : 8)).toFixed(1));

  return {
    bpm,
    camelotKey,
    musicalKey,
    energyLevel,
    hookStartSec,
    hookEndSec,
    outroCueSec,
  };
}

export async function searchJioSaavn(query: string, limit = 12, genreHint = "Party & Viral Hits", langHint = "Hindi"): Promise<DJTrack[]> {
  try {
    const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&api_version=4&ctx=web6dot0&q=${encodeURIComponent(
      query
    )}&n=${limit}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const out: DJTrack[] = [];

    for (const item of data.results || []) {
      const more = (item.more_info as Record<string, unknown>) || {};
      const enc = String(more.encrypted_media_url || "");
      if (!enc) continue;
      const streamUrl = decryptSaavnUrl(enc);
      if (!streamUrl) continue;

      const id = `saavn_${String(item.id || Math.random())}`;
      const title = decodeHtmlEntities(String(item.title || "Untitled"));
      const artistMap = (more.artistMap as Record<string, Array<{ name?: string }>>) || {};
      const primaryArtists = (artistMap.primary_artists || []).map((a) => a.name).filter(Boolean).join(", ");
      const artist = decodeHtmlEntities(primaryArtists || String(item.subtitle || "Unknown Artist").split("-")[0].trim());
      const dur = Number(more.duration || 180);
      const lang = String(item.language || langHint || "Hindi");
      const traits = inferTrackMusicalTraits(id, title, genreHint, dur, true);
      const img = String(item.image || "").replace("150x150", "500x500");

      out.push({
        id,
        title,
        artist,
        album: decodeHtmlEntities(String(more.album || "")),
        genre: genreHint,
        language: lang.charAt(0).toUpperCase() + lang.slice(1),
        durationSec: dur,
        bpm: traits.bpm,
        bpmConfidence: 0.65,
        musicalKey: traits.musicalKey,
        camelotKey: traits.camelotKey,
        keyConfidence: 0.6,
        energyLevel: traits.energyLevel,
        mood: traits.energyLevel >= 7.5 ? "High-Energy Viral" : "Groovy",
        vocalPresence: 0.7,
        percussiveRatio: 0.65,
        rhythmDensity: 0.68,
        audioUrl: streamUrl,
        artworkUrl: img,
        source: "jiosaavn",
        isFullTrack: true,
        hookStartSec: traits.hookStartSec,
        hookEndSec: traits.hookEndSec,
        outroCueSec: traits.outroCueSec,
        cues: [
          { name: "Intro", timeSec: 0, type: "entry" },
          { name: "Viral Hook / Drop", timeSec: traits.hookStartSec, type: "drop" },
          { name: "Mix-Out", timeSec: traits.outroCueSec, type: "exit" },
        ],
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function searchDeezerAndItunes(query: string, limit = 8, genreHint = "Party & Viral Hits", langHint = "English"): Promise<DJTrack[]> {
  const results: DJTrack[] = [];

  // Deezer Public Search
  try {
    const dzRes = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`, {
      next: { revalidate: 300 },
    });
    if (dzRes.ok) {
      const dzData = (await dzRes.json()) as { data?: Array<Record<string, unknown>> };
      const top = (dzData.data || []).slice(0, limit);
      await Promise.all(
        top.map(async (item) => {
          const preview = String(item.preview || "");
          if (!preview) return;
          const rawId = String(item.id || "");
          let realBpm = 0;
          try {
            const detailRes = await fetch(`https://api.deezer.com/track/${rawId}`, { next: { revalidate: 3600 } });
            if (detailRes.ok) {
              const det = (await detailRes.json()) as { bpm?: number };
              if (det.bpm && det.bpm > 40) realBpm = det.bpm;
            }
          } catch {
            // optional BPM enrichment
          }
          const title = String(item.title_short || item.title || "Untitled");
          const artist = String((item.artist as Record<string, unknown>)?.name || "Unknown Artist");
          const dur = 30;
          const traits = inferTrackMusicalTraits(`dz_${rawId}`, title, genreHint, dur, false, realBpm);
          const art = String((item.album as Record<string, unknown>)?.cover_big || "");

          results.push({
            id: `dz_${rawId}`,
            title,
            artist,
            genre: genreHint,
            language: langHint,
            durationSec: dur,
            bpm: traits.bpm,
            bpmConfidence: realBpm > 0 ? 0.9 : 0.55,
            musicalKey: traits.musicalKey,
            camelotKey: traits.camelotKey,
            keyConfidence: 0.55,
            energyLevel: traits.energyLevel,
            mood: traits.energyLevel >= 7.5 ? "Club Peak" : "Groovy",
            vocalPresence: 0.65,
            percussiveRatio: 0.7,
            rhythmDensity: 0.7,
            audioUrl: preview,
            artworkUrl: art,
            source: "deezer",
            isFullTrack: false,
            hookStartSec: traits.hookStartSec,
            hookEndSec: traits.hookEndSec,
            outroCueSec: traits.outroCueSec,
          });
        })
      );
    }
  } catch {
    // ignore
  }

  // iTunes Search API fallback/supplement
  if (results.length < 4) {
    try {
      const itRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`,
        { next: { revalidate: 300 } }
      );
      if (itRes.ok) {
        const itData = (await itRes.json()) as { results?: Array<Record<string, unknown>> };
        for (const item of itData.results || []) {
          const preview = String(item.previewUrl || "");
          if (!preview) continue;
          const id = `it_${String(item.trackId || Math.random())}`;
          const title = String(item.trackName || "Untitled");
          const artist = String(item.artistName || "Unknown Artist");
          const dur = 30;
          const traits = inferTrackMusicalTraits(id, title, genreHint, dur, false);
          results.push({
            id,
            title,
            artist,
            genre: String(item.primaryGenreName || genreHint),
            language: langHint,
            durationSec: dur,
            bpm: traits.bpm,
            bpmConfidence: 0.55,
            musicalKey: traits.musicalKey,
            camelotKey: traits.camelotKey,
            keyConfidence: 0.55,
            energyLevel: traits.energyLevel,
            mood: "Vibrant",
            vocalPresence: 0.65,
            percussiveRatio: 0.65,
            rhythmDensity: 0.65,
            audioUrl: preview,
            artworkUrl: String(item.artworkUrl100 || "").replace("100x100", "500x500"),
            source: "itunes",
            isFullTrack: false,
            hookStartSec: traits.hookStartSec,
            hookEndSec: traits.hookEndSec,
            outroCueSec: traits.outroCueSec,
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return results;
}

export async function searchAudius(query: string, limit = 6, genreHint = "Club / EDM / House"): Promise<DJTrack[]> {
  try {
    const res = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=dj-master-pro`,
      { next: { revalidate: 300 } }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const out: DJTrack[] = [];
    for (const item of data.data || []) {
      const id = String(item.id || "");
      if (!id) continue;
      const title = String(item.title || "Untitled");
      const artist = String((item.user as Record<string, unknown>)?.name || "Audius Artist");
      const dur = Number(item.duration || 180);
      const traits = inferTrackMusicalTraits(`aud_${id}`, title, genreHint, dur, true);
      const artwork = (item.artwork as Record<string, string>)?.["480x480"] || "";
      out.push({
        id: `aud_${id}`,
        title,
        artist,
        genre: String(item.genre || genreHint),
        language: "English",
        durationSec: dur,
        bpm: traits.bpm,
        bpmConfidence: 0.6,
        musicalKey: traits.musicalKey,
        camelotKey: traits.camelotKey,
        keyConfidence: 0.6,
        energyLevel: traits.energyLevel,
        mood: String(item.mood || "Club"),
        vocalPresence: 0.45,
        percussiveRatio: 0.78,
        rhythmDensity: 0.75,
        audioUrl: `https://discoveryprovider.audius.co/v1/tracks/${id}/stream?app_name=dj-master-pro`,
        artworkUrl: artwork,
        source: "audius",
        isFullTrack: true,
        hookStartSec: traits.hookStartSec,
        hookEndSec: traits.hookEndSec,
        outroCueSec: traits.outroCueSec,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const DISCOVERY_QUERIES: Record<LanguageOption, Record<VibeGenreOption, string[]>> = {
  All: {
    "Party & Viral Hits": ["bollywood party hits", "punjabi viral hits", "haryanvi dj hit", "english club pop hits"],
    "Club / EDM / House": ["bollywood dj remix", "tech house club", "punjabi club remix", "martin garrix david guetta"],
    "Desi Hip-Hop & Rap": ["divine krsna seedhe maut", "karan aujla shubh", "badshah raftaar", "travis scott drake"],
    "Bhangra & Wedding": ["diljit dosanjh bhangra", "gurdas maan sukhbir", "bollywood sangeet dance", "haryanvi dj dance"],
    "Romantic & Chill": ["arijit singh hits", "ap dhillon chill", "atif aslam hits", "the weeknd lana del rey"],
    "Retro 90s / 2000s": ["90s bollywood hits", "2000s hindi party", "bally sagoo punjabi mc", "2000s english pop"],
    "Workout / High Energy": ["sidhu moose wala hype", "haryanvi gym bass", "bollywood gym workout", "eminem phonk workout"],
    "Lo-Fi & Late Night": ["hindi lofi chill", "punjabi lofi", "english lofi beats", "midnight chill hop"],
  },
  Hindi: {
    "Party & Viral Hits": ["hindi bollywood party", "badshah honey singh hits", "bollywood viral dance"],
    "Club / EDM / House": ["bollywood dj remix", "hindi house remix", "nucleya ritviz"],
    "Desi Hip-Hop & Rap": ["divine krsna", "seedhe maut mc stan", "raftaar emiway"],
    "Bhangra & Wedding": ["hindi sangeet wedding dance", "bollywood shaadi hits", "mika singh dhol"],
    "Romantic & Chill": ["arijit singh romantic", "jubin nautiyal hits", "pritam love songs"],
    "Retro 90s / 2000s": ["90s hindi kumar sanu", "2000s bollywood club", "rd burman remix"],
    "Workout / High Energy": ["hindi workout motivational", "bhaag milkha chak de", "hindi bass boosted"],
    "Lo-Fi & Late Night": ["hindi lofi remix", "arijit lofi", "indian chillhop"],
  },
  Punjabi: {
    "Party & Viral Hits": ["diljit dosanjh karan aujla", "shubh ap dhillon", "sidhu moose wala"],
    "Club / EDM / House": ["punjabi dj remix", "ap dhillon remix", "garry sandhu dj"],
    "Desi Hip-Hop & Rap": ["karan aujla hip hop", "shubh rap", "ikky prem dhillon"],
    "Bhangra & Wedding": ["punjabi bhangra dhol", "sukhbir punjabi wedding", "malkit singh gurdas maan"],
    "Romantic & Chill": ["satinder sartaaj", "ammy virk romantic", "b praak hits"],
    "Retro 90s / 2000s": ["punjabi mc bally sagoo", "bohemia punjabi", "babbu maan classic"],
    "Workout / High Energy": ["sidhu moose wala gym", "parmish verma hype", "karan aujla workout"],
    "Lo-Fi & Late Night": ["punjabi lofi chill", "ap dhillon slowed", "talwiinder chill"],
  },
  Haryanvi: {
    "Party & Viral Hits": ["sapna choudhary haryanvi dj", "masoom sharma haryanvi", "pranjal dahiya haryanvi"],
    "Club / EDM / House": ["haryanvi dj remix", "khasA aala chahar", "gulzaar chhaniwala dj"],
    "Desi Hip-Hop & Rap": ["dhanda nyoliwala", "kd desi rock", "md kd haryanvi rap"],
    "Bhangra & Wedding": ["haryanvi wedding dj", "52 gaj ka daman", "teri aakhya ka yo kajal"],
    "Romantic & Chill": ["haryanvi romantic", "raju punjabi", "renuka panwar"],
    "Retro 90s / 2000s": ["haryanvi folk dj", "classic haryanvi hit", "ragni dj remix"],
    "Workout / High Energy": ["dhanda nyoliwala gym", "gulzaar chhaniwala gym", "haryanvi bass"],
    "Lo-Fi & Late Night": ["haryanvi chill", "haryanvi slowed reverb", "sumit goswami"],
  },
  English: {
    "Party & Viral Hits": ["dua lipa calvin harris", "the weeknd blinding lights", "fred again club"],
    "Club / EDM / House": ["john summit fisher", "david guetta tiesto", "deadmau5 melodic house"],
    "Desi Hip-Hop & Rap": ["travis scott kendrick", "drake 21 savage", "metro boomin"],
    "Bhangra & Wedding": ["bruno mars uptown funk", "pitbull floorfiller", "ed sheeran dance"],
    "Romantic & Chill": ["billie eilish", "frank ocean", "sza chill"],
    "Retro 90s / 2000s": ["daft punk 2000s", "rihanna timberland", "usher 2000s club"],
    "Workout / High Energy": ["skrillex fred again", "eminem workout", "linkin park remix"],
    "Lo-Fi & Late Night": ["chilledcow lofi", "nujabes chill", "kaytranada late night"],
  },
  Bhojpuri: {
    "Party & Viral Hits": ["pawan singh bhojpuri dj", "khesari lal yadav", "neelkamal singh"],
    "Club / EDM / House": ["bhojpuri dj remix", "lollipop lagelu dj", "ritesh pandey dj"],
    "Desi Hip-Hop & Rap": ["bhojpuri rap", "khesari rap", "desi bhojpuri"],
    "Bhangra & Wedding": ["bhojpuri shaadi dj", "pawan singh dance", "arvind akela kallu"],
    "Romantic & Chill": ["bhojpuri romantic", "shilpi raj", "pawan singh sad"],
    "Retro 90s / 2000s": ["manoj tiwari classic", "bhojpuri 2000s", "sharda sinha"],
    "Workout / High Energy": ["bhojpuri bass", "pawan singh power", "khesari dj"],
    "Lo-Fi & Late Night": ["bhojpuri chill", "bhojpuri lofi", "shilpi raj slow"],
  },
  Tamil: {
    "Party & Viral Hits": ["anirudh ravichander hits", "ar rahman party", "vijay leo tamil"],
    "Club / EDM / House": ["anirudh dj remix", "kuthu remix", "yuvan shankar raja remix"],
    "Desi Hip-Hop & Rap": ["hiphop tamizha", "arivu tamil rap", "asall kolar"],
    "Bhangra & Wedding": ["tamil kuthu dance", "vaathi coming", "rowdy baby"],
    "Romantic & Chill": ["sid sriram tamil", "anirudh melody", "harris jayaraj"],
    "Retro 90s / 2000s": ["90s ar rahman tamil", "ilaiyaraaja hits", "2000s tamil"],
    "Workout / High Energy": ["anirudh mass bgm", "vikram bgm", "master kuthu"],
    "Lo-Fi & Late Night": ["tamil lofi", "sid sriram chill", "santhosh narayanan"],
  },
  Sufi: {
    "Party & Viral Hits": ["nusrat fateh ali khan remix", "coke studio hits", "kailash kher"],
    "Club / EDM / House": ["sufi house remix", "afreen afreen remix", "coke studio electronic"],
    "Desi Hip-Hop & Rap": ["coke studio fusion", "talha anjum", "indian fusion rap"],
    "Bhangra & Wedding": ["sufi qawwali wedding", "jugni arif lohar", "mast kalandar"],
    "Romantic & Chill": ["rahat fateh ali khan", "ar rahman sufi", "kun faya kun"],
    "Retro 90s / 2000s": ["nusrat classic", "wadali brothers", "abhida parveen"],
    "Workout / High Energy": ["ali azmat sufi rock", "junoon sufi", "ar rahman energetic"],
    "Lo-Fi & Late Night": ["sufi lofi", "coke studio chill", "rahat lofi"],
  },
};

export async function searchJioSaavnTrending(saavnLang: string, genreHint = "Party & Viral Hits", langDisplay = "Hindi"): Promise<DJTrack[]> {
  try {
    const url = `https://www.jiosaavn.com/api.php?__call=content.getTrending&api_version=4&_format=json&_marker=0&ctx=web6dot0&entity_type=song&entity_language=${encodeURIComponent(
      saavnLang.toLowerCase()
    )}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(data)) return [];
    const out: DJTrack[] = [];
    for (const item of data) {
      const more = (item.more_info as Record<string, unknown>) || {};
      const enc = String(more.encrypted_media_url || "");
      if (!enc) continue;
      const streamUrl = decryptSaavnUrl(enc);
      if (!streamUrl) continue;
      const id = `saavn_${String(item.id || Math.random())}`;
      const title = decodeHtmlEntities(String(item.title || "Untitled"));
      const artistMap = (more.artistMap as Record<string, Array<{ name?: string }>>) || {};
      const primaryArtists = (artistMap.primary_artists || []).map((a) => a.name).filter(Boolean).join(", ");
      const artist = decodeHtmlEntities(primaryArtists || String(item.subtitle || "Unknown Artist").split("-")[0].trim());
      const dur = Number(more.duration || 180);
      const traits = inferTrackMusicalTraits(id, title, genreHint, dur, true);
      out.push({
        id,
        title,
        artist,
        album: decodeHtmlEntities(String(more.album || "")),
        genre: genreHint,
        language: langDisplay,
        durationSec: dur,
        bpm: traits.bpm,
        bpmConfidence: 0.65,
        musicalKey: traits.musicalKey,
        camelotKey: traits.camelotKey,
        keyConfidence: 0.6,
        energyLevel: traits.energyLevel,
        mood: traits.energyLevel >= 7.5 ? "High-Energy Viral" : "Groovy",
        vocalPresence: 0.7,
        percussiveRatio: 0.65,
        rhythmDensity: 0.68,
        audioUrl: streamUrl,
        artworkUrl: String(item.image || "").replace("150x150", "500x500"),
        source: "jiosaavn",
        isFullTrack: true,
        hookStartSec: traits.hookStartSec,
        hookEndSec: traits.hookEndSec,
        outroCueSec: traits.outroCueSec,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function discoverByVibe(language: LanguageOption, vibe: VibeGenreOption): Promise<DJTrack[]> {
  const queries = DISCOVERY_QUERIES[language]?.[vibe] || DISCOVERY_QUERIES.All["Party & Viral Hits"];
  const trendingTargets =
    language === "All"
      ? ["hindi", "punjabi", "haryanvi", "english"]
      : [language.toLowerCase()];

  const batches = await Promise.all([
    ...trendingTargets.slice(0, 3).map((tl) => searchJioSaavnTrending(tl, vibe, language === "All" ? tl : language)),
    ...queries.slice(0, 3).map((q) => searchJioSaavn(q, 14, vibe, language === "All" ? "Mixed" : language)),
    searchDeezerAndItunes(queries[queries.length - 1], 10, vibe, language === "All" ? "Global" : language),
    searchAudius(vibe === "Club / EDM / House" ? "electronic house" : "bollywood remix dance", 8, vibe),
  ]);

  const seen = new Set<string>();
  const combined: DJTrack[] = [];
  for (const list of batches) {
    for (const trk of list) {
      const key = `${trk.title.toLowerCase().slice(0, 18)}:${trk.artist.toLowerCase().slice(0, 14)}`;
      if (!seen.has(key) && trk.audioUrl) {
        seen.add(key);
        combined.push(trk);
      }
    }
  }

  return orderQueueForSmoothDJMix(combined.slice(0, 48));
}
