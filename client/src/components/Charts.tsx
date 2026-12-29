import { useEffect, useRef } from "react";
import type { PitchFrame } from "@/lib/audioAnalysis";
import type { AnalysisResult } from "@/lib/audioAnalysis";

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function WaveformChart({ peaks, color }: { peaks: number[]; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const mid = h / 2;
    ctx.strokeStyle = cssVar("--md-outline-variant");
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

    const n = peaks.length;
    const bw = w / n;
    peaks.forEach((p, i) => {
      const bh = Math.max(2, p * (h - 8));
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.35 + p * 0.65;
      const x = i * bw;
      ctx.beginPath();
      ctx.roundRect(x + bw * 0.18, mid - bh / 2, Math.max(1.5, bw * 0.64), bh, 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, [peaks, color]);

  return <canvas ref={ref} className="h-28 w-full" role="img" aria-label="Audio waveform" />;
}

export function PitchChart({ frames, result }: { frames: PitchFrame[]; result: AnalysisResult }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const pitches = frames.filter((f) => f.pitch).map((f) => f.pitch as number);
    const muted = cssVar("--md-on-surface-variant");
    if (!pitches.length) {
      ctx.fillStyle = muted;
      ctx.font = "12px Roboto Mono, monospace";
      ctx.fillText("No clear voice pitch detected in this clip.", 12, h / 2);
      return;
    }
    const lo = Math.min(...pitches) * 0.92;
    const hi = Math.max(...pitches) * 1.08;
    const dur = Math.max(0.1, frames[frames.length - 1].t);
    const X = (t: number) => 34 + (t / dur) * (w - 46);
    const Y = (p: number) => h - 10 - ((p - lo) / (hi - lo || 1)) * (h - 22);

    ctx.strokeStyle = cssVar("--md-outline-variant");
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = muted;
    ctx.font = "10px Roboto Mono, monospace";
    [0.25, 0.5, 0.75].forEach((f) => {
      const y = h - 10 - f * (h - 22);
      ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(w - 12, y); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.fillText(`${Math.round(hi)} Hz`, 0, 14);
    ctx.fillText(`${Math.round(lo)} Hz`, 0, h - 4);

    if (result.pitchMean > 0) {
      ctx.strokeStyle = cssVar("--md-outline");
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(34, Y(result.pitchMean)); ctx.lineTo(w - 12, Y(result.pitchMean)); ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.strokeStyle = cssVar(result.band === "calm" ? "--tv-calm" : result.band === "mixed" ? "--tv-mixed" : "--tv-elevated");
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let pen = false;
    for (const f of frames) {
      if (!f.pitch) { pen = false; continue; }
      const x = X(f.t), y = Y(f.pitch);
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.fillText("pitch contour — gaps = silence / unvoiced", 34, h - 4);
  }, [frames, result]);

  return <canvas ref={ref} className="h-36 w-full" role="img" aria-label="Pitch contour chart" />;
}
