import { NextRequest, NextResponse } from "next/server";
import { discoverByVibe } from "@/lib/musicProviders";
import type { LanguageOption, VibeGenreOption } from "@/lib/types";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const language = (searchParams.get("language") || "All") as LanguageOption;
  const vibe = (searchParams.get("vibe") || "Party & Viral Hits") as VibeGenreOption;

  const tracks = await discoverByVibe(language, vibe);
  return NextResponse.json({
    language,
    vibe,
    count: tracks.length,
    tracks,
  });
}
