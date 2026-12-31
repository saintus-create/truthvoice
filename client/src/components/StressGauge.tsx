import { useEffect, useState } from "react";
import { bandVar } from "@/lib/tokens";
import type { AnalysisResult } from "@/lib/audioAnalysis";

export function StressGauge({ result }: { result: AnalysisResult }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(result.score * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result.score]);

  const color = bandVar(result.band);
  const R = 84;
  const C = 2 * Math.PI * R;
  const arc = (shown / 100) * C * 0.75;

  return (
    <div className="relative mx-auto h-52 w-52">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-[225deg]">
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--md-surface-container-highest)" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${C * 0.75} ${C}`} />
        <circle
          cx="100" cy="100" r={R} fill="none"
          stroke={color} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={`${arc} ${C}`}
          style={{ transition: "stroke var(--tv-duration-slow) ease", filter: "drop-shadow(var(--tv-glow-gauge))" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-6xl font-medium tabular-nums" style={{ color }}>{shown}</span>
        <span className="mono mt-1 text-tv-caption tracking-[0.22em] text-[var(--md-on-surface-variant)]">STRESS-LIKE SCORE</span>
        <span className="m3-full mt-1.5 px-3 py-1 text-sm font-medium" style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>
          {result.bandLabel}
        </span>
        <span className="mono mt-1.5 text-xs tabular-nums text-[var(--md-outline)]">
          heuristic range {result.scoreLo}–{result.scoreHi}
        </span>
      </div>
    </div>
  );
}
