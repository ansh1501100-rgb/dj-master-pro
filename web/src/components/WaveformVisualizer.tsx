"use client";

import React, { useEffect, useRef } from "react";
import type { AutonomousAIMixingEngine } from "@/lib/djAudioEngine";
import type { DJTrack } from "@/lib/types";

function DeterministicFallbackOrRealWave({
  track,
  progress,
  accentStart,
  accentEnd,
  label,
}: {
  track: DJTrack | null;
  progress: number;
  accentStart: string;
  accentEnd: string;
  label: string;
}) {
  const bars = 96;
  const peaks: number[] = React.useMemo(() => {
    if (track?.waveformPeaks?.length) {
      const src = track.waveformPeaks;
      return Array.from({ length: bars }, (_, i) => src[Math.floor((i / bars) * src.length)] ?? 0.3);
    }
    // Lightweight visual envelope derived from track energy & BPM when stream has not decoded full buffer
    const e = (track?.energyLevel || 6) / 10;
    const seed = (track?.title || label).length * 7;
    return Array.from({ length: bars }, (_, i) => {
      const wave = 0.35 + 0.45 * Math.abs(Math.sin((i + seed) * 0.24) * Math.cos(i * 0.11));
      return Number(Math.min(0.98, Math.max(0.14, wave * (0.65 + e * 0.4))).toFixed(2));
    });
  }, [track, label]);

  const activeCutoff = Math.floor(Math.max(0, Math.min(1, progress)) * bars);

  return (
    <div className="rounded-xl border border-[#292936] bg-[#111119] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#9292A5]">{label}</span>
        <span className="font-mono-tech text-[#67E8F9]">
          {track
            ? track.waveformReal
              ? "Measured Audio Waveform"
              : "Live Stream Envelope"
            : "Awaiting Track"}
        </span>
      </div>
      <div className="flex h-16 items-center gap-[2px]">
        {peaks.map((pk, idx) => {
          const played = idx <= activeCutoff;
          return (
            <div
              key={idx}
              className="flex-1 rounded-full transition-colors duration-150"
              style={{
                height: `${Math.max(12, pk * 100)}%`,
                background: played
                  ? `linear-gradient(180deg, ${accentStart}, ${accentEnd})`
                  : "#292936",
                opacity: track ? (played ? 1 : 0.6) : 0.25,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function SynchronizedDualWaveforms({
  engine,
  currentTrack,
  upcomingTrack,
  currentProgress,
  upcomingProgress,
  isTransitioning,
  transitionProgress,
}: {
  engine: AutonomousAIMixingEngine;
  currentTrack: DJTrack | null;
  upcomingTrack: DJTrack | null;
  currentProgress: number;
  upcomingProgress: number;
  isTransitioning: boolean;
  transitionProgress: number;
}) {
  const mergeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Central morphing dual-to-single merged waveform driven by real AnalyserNode + transitionProgress
  useEffect(() => {
    let raf = 0;
    let phase = 0;

    const render = () => {
      const c = mergeCanvasRef.current;
      if (c) {
        const ctx = c.getContext("2d");
        if (ctx) {
          const w = c.width;
          const h = c.height;
          ctx.clearRect(0, 0, w, h);

          const spec = engine.getMasterSpectrum();
          const avgAmp =
            spec.reduce((s, v) => s + v, 0) / Math.max(1, spec.length * 255);
          const amp = Math.max(0.12, avgAmp * 1.45);
          const mergeFactor = isTransitioning ? transitionProgress : 0;

          // Draw two waves that gradually merge into a single continuous center line as mergeFactor -> 1
          const midY = h / 2;
          const separation = (1 - mergeFactor) * (h * 0.22);

          // Wave 1 (Current — Violet)
          ctx.beginPath();
          ctx.strokeStyle = "#8B5CF6";
          ctx.lineWidth = 2.2;
          for (let x = 0; x <= w; x += 4) {
            const normX = x / w;
            const bin = spec[Math.floor(normX * (spec.length - 1))] / 255;
            const yOffset =
              Math.sin(normX * 14 + phase) * (10 + bin * 26 * amp) +
              Math.cos(normX * 6 - phase * 0.7) * 5;
            const y = midY - separation + yOffset * (1 - mergeFactor * 0.35);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Wave 2 (Upcoming — Electric Blue)
          ctx.beginPath();
          ctx.strokeStyle = "#38BDF8";
          ctx.lineWidth = 2.2;
          for (let x = 0; x <= w; x += 4) {
            const normX = x / w;
            const bin = spec[Math.floor((1 - normX) * (spec.length - 1))] / 255;
            const yOffset =
              Math.sin(normX * 14 + phase + (1 - mergeFactor) * 1.8) * (10 + bin * 24 * amp);
            const y = midY + separation + yOffset;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Unified Cyan Blended Waveform overlay during merge
          if (mergeFactor > 0.08) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(103, 232, 249, ${Math.min(0.95, mergeFactor * 1.1)})`;
            ctx.lineWidth = 2.8;
            for (let x = 0; x <= w; x += 4) {
              const normX = x / w;
              const bin = spec[Math.floor(normX * (spec.length - 1))] / 255;
              const y =
                midY +
                Math.sin(normX * 14 + phase) * (12 + bin * 28 * amp);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }

          phase += 0.065;
        }
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [engine, isTransitioning, transitionProgress]);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <DeterministicFallbackOrRealWave
          track={currentTrack}
          progress={currentProgress}
          accentStart="#8B5CF6"
          accentEnd="#38BDF8"
          label={currentTrack ? `NOW: ${currentTrack.title}` : "ACTIVE CHANNEL"}
        />
        <DeterministicFallbackOrRealWave
          track={upcomingTrack}
          progress={upcomingProgress}
          accentStart="#38BDF8"
          accentEnd="#67E8F9"
          label={upcomingTrack ? `NEXT: ${upcomingTrack.title}` : "UPCOMING CHANNEL"}
        />
      </div>

      {/* Central AI Morphing Blend Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[#292936] bg-[#09090D] p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#9292A5]">
            AI Neural Waveform Convergence
          </span>
          <span className="font-mono-tech text-[#67E8F9]">
            {isTransitioning
              ? `MERGING (${Math.round(transitionProgress * 100)}%)`
              : "MONITORING PHRASE BOUNDARY"}
          </span>
        </div>
        <canvas ref={mergeCanvasRef} width={720} height={86} className="h-[86px] w-full" />
      </div>
    </div>
  );
}

export function LiveSpectrumBars({ engine }: { engine: AutonomousAIMixingEngine }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext("2d");
        if (ctx) {
          const data = engine.getMasterSpectrum();
          ctx.clearRect(0, 0, c.width, c.height);
          const count = Math.min(36, data.length);
          const barW = c.width / count;
          for (let i = 0; i < count; i++) {
            const val = data[i] / 255;
            const barH = Math.max(3, val * c.height);
            const grad = ctx.createLinearGradient(0, c.height - barH, 0, c.height);
            grad.addColorStop(0, "#67E8F9");
            grad.addColorStop(0.5, "#38BDF8");
            grad.addColorStop(1, "#8B5CF6");
            ctx.fillStyle = grad;
            ctx.fillRect(i * barW + 1.5, c.height - barH, Math.max(2, barW - 3), barH);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return (
    <canvas
      ref={canvasRef}
      width={540}
      height={56}
      className="h-14 w-full rounded-lg bg-[#09090D]/80 px-1"
    />
  );
}

export function EnergyProgressionGraph({
  tracks,
  activeIndex,
}: {
  tracks: DJTrack[];
  activeIndex: number;
}) {
  const slice = tracks.slice(0, 14);
  if (slice.length < 2) {
    return (
      <div className="flex h-24 items-center justify-center rounded-xl border border-[#292936] bg-[#111119] text-xs text-[#9292A5]">
        Add 2+ tracks to visualize the AI energy progression curve.
      </div>
    );
  }

  const w = 480;
  const h = 92;
  const padX = 16;
  const padY = 14;
  const pts = slice.map((t, idx) => {
    const x = padX + (idx / (slice.length - 1)) * (w - padX * 2);
    const normE = Math.max(1, Math.min(10, t.energyLevel)) / 10;
    const y = h - padY - normE * (h - padY * 2);
    return { x, y, track: t, idx };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaD = `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`;

  return (
    <div className="rounded-xl border border-[#292936] bg-[#111119] p-3">
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#9292A5]">Energy Progression Curve</span>
        <span className="font-mono-tech text-[#4ADE80]">
          {slice[activeIndex]?.energyLevel?.toFixed(1) || "—"} / 10.0
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full">
        <defs>
          <linearGradient id="energyFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#energyFill)" />
        <path d={pathD} fill="none" stroke="#38BDF8" strokeWidth="2.2" />
        {pts.map((p) => {
          const isCur = p.idx === activeIndex;
          return (
            <circle
              key={p.track.id + p.idx}
              cx={p.x}
              cy={p.y}
              r={isCur ? 5 : 3}
              fill={isCur ? "#67E8F9" : "#8B5CF6"}
              stroke="#09090D"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
    </div>
  );
}
