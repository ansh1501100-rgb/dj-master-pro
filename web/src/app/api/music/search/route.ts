import { NextRequest, NextResponse } from "next/server";
import { searchAudius, searchDeezerAndItunes, searchJioSaavn } from "@/lib/musicProviders";
import { orderQueueForSmoothDJMix } from "@/lib/musicTheory";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const genre = searchParams.get("genre") || "Party & Viral Hits";
  const lang = searchParams.get("lang") || "Mixed";

  if (!q) {
    return NextResponse.json({ count: 0, tracks: [] });
  }

  const [saavn, global, audius] = await Promise.all([
    searchJioSaavn(q, 20, genre, lang),
    searchDeezerAndItunes(q, 12, genre, lang),
    searchAudius(q, 10, genre),
  ]);

  const seen = new Set<string>();
  const merged = [];
  for (const t of [...saavn, ...global, ...audius]) {
    const k = `${t.title.toLowerCase().slice(0, 18)}:${t.artist.toLowerCase().slice(0, 12)}`;
    if (!seen.has(k) && t.audioUrl) {
      seen.add(k);
      merged.push(t);
    }
  }

  return NextResponse.json({
    query: q,
    count: merged.length,
    tracks: orderQueueForSmoothDJMix(merged),
  });
}
