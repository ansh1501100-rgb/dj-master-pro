import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOST_SUFFIXES = [
  "saavncdn.com",
  "mzstatic.com",
  "apple.com",
  "dzcdn.net",
  "audius.co",
  "audius-creator",
  "storage.googleapis.com",
];

function isAllowedAudioHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some((s) => lower === s || lower.endsWith(`.${s}`) || lower.includes(s));
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url");
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url query parameter" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid audio URL" }, { status: 400 });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }
  if (!isAllowedAudioHost(parsed.hostname)) {
    return NextResponse.json({ error: "Host not permitted in audio proxy" }, { status: 403 });
  }

  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
  };
  const range = req.headers.get("range");
  if (range) headers["Range"] = range;

  const upstream = await fetch(parsed.toString(), { headers, redirect: "follow" });
  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json({ error: `Upstream audio returned ${upstream.status}` }, { status: upstream.status });
  }

  const outHeaders = new Headers();
  const ctype = upstream.headers.get("content-type") || "audio/mp4";
  outHeaders.set("Content-Type", ctype);
  outHeaders.set("Access-Control-Allow-Origin", "*");
  outHeaders.set("Accept-Ranges", "bytes");
  outHeaders.set("Cache-Control", "public, max-age=3600");

  for (const h of ["content-length", "content-range"]) {
    const val = upstream.headers.get(h);
    if (val) outHeaders.set(h, val);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
