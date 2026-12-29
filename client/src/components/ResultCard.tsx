import { useEffect, useRef, useState } from "react";
import { MaterialIcon } from "@/components/MaterialIcon";
import type { AnalysisResult } from "@/lib/audioAnalysis";
import { bandColor, formatTime } from "@/lib/audioAnalysis";
import { StressGauge } from "./StressGauge";
import { PitchChart, WaveformChart } from "./Charts";
import { cn } from "@/lib/utils";

interface Props {
  result: AnalysisResult;
  sourceName: string;
  audioUrl: string | null;
  onReset: () => void;
}

function indicatorColor(score: number): string {
  return score <= 34 ? "var(--tv-calm)" : score <= 64 ? "var(--tv-mixed)" : "var(--tv-elevated)";
}

export function ResultCard({ result, sourceName, audioUrl, onReset }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [shared, setShared] = useState(false);
  const color = bandColor(result.band);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => setPos(a.currentTime);
    const onEnd = () => setPlaying(false);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    return () => { a.removeEventListener("timeupdate", onTime); a.removeEventListener("ended", onEnd); };
  }, [audioUrl]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); }
    else { void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
  };

  const share = async () => {
    const text = `TruthVoice analysis of “${sourceName}”: ${result.bandLabel} (stress score ${result.score}/100). Remember — vocal stress isn't proof of lying.`;
    try {
      if (navigator.share) { await navigator.share({ title: "TruthVoice result", text }); return; }
      throw new Error("no-share");
    } catch {
      try { await navigator.clipboard.writeText(text); setShared(true); setTimeout(() => setShared(false), 2000); } catch { /* noop */ }
    }
  };

  return (
    <section aria-label="Analysis result" className="animate-fade-up mx-auto w-full max-w-3xl">
      <div className="m3-card m3-glass-card overflow-hidden">
        {/* Header strip */}
        <div className="flex items-center gap-3 border-b border-[var(--md-outline-variant)] px-5 py-4 sm:px-7">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
            <MaterialIcon name="speed" filled className="text-[22px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="m3-label truncate text-[var(--md-on-surface)]">{sourceName}</p>
            <p className="mono text-xs text-[var(--md-on-surface-variant)]">
              {formatTime(result.duration)} · avg pitch {result.pitchMean ? `${Math.round(result.pitchMean)} Hz` : "—"} · confidence {result.confidence}
            </p>
          </div>
          <button type="button" onClick={() => void share()} className="m3-full m3-state-hover flex shrink-0 items-center gap-1.5 border border-[var(--md-outline)] px-4 py-2 text-xs font-medium text-[var(--md-primary)]">
            <MaterialIcon name="share" className="text-[16px]" /> {shared ? "Copied!" : "Share"}
          </button>
        </div>

        <div className="px-5 py-6 sm:px-7">
          <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
            <StressGauge result={result} />
            <div>
              <h2 className="m3-headline text-[var(--md-on-surface)]">{result.bandLabel}</h2>
              <p className="m3-body mt-2 text-[var(--md-on-surface-variant)]">{result.bandBlurb}</p>
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-[var(--md-tertiary-container)] px-4 py-3 text-sm leading-relaxed text-[var(--md-on-tertiary-container)]">
                <MaterialIcon name="warning" filled className="mt-0.5 shrink-0 text-[18px]" />
                <span>
                  <strong>Important:</strong> vocal stress is not a lie detector. Stress, nerves, illness, fatigue or an
                  awkward question can all look the same — this can never prove someone is lying.
                </span>
              </p>
              {result.confidence === "low" && (
                <p className="mt-3 flex items-start gap-2 text-sm text-[var(--md-on-surface-variant)]">
                  <MaterialIcon name="info" className="mt-0.5 shrink-0 text-[18px] text-[var(--md-primary)]" />
                  This clip was short or quiet, so treat the score as a rough first impression. 8+ seconds of clear speech works best.
                </p>
              )}
            </div>
          </div>

          {/* Playback */}
          {audioUrl && (
            <div className="mt-7 rounded-3xl bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/50 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? "Pause playback" : "Play audio"}
                  className="m3-elev-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] transition hover:brightness-110"
                >
                  <MaterialIcon name={playing ? "pause" : "play_arrow"} filled className="text-[24px]" />
                </button>
                <div className="min-w-0 flex-1">
                  <WaveformChart peaks={result.waveformPeaks} color={color} />
                </div>
                <span className="mono shrink-0 text-xs tabular-nums text-[var(--md-on-surface-variant)]">
                  {formatTime(pos)} / {formatTime(result.duration)}
                </span>
              </div>
              <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />
            </div>
          )}

          {/* Pitch contour */}
          <div className="mt-4 rounded-3xl bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/50 backdrop-blur-md">
            <h3 className="m3-label mb-1 text-[var(--md-on-surface)]">Pitch contour</h3>
            <PitchChart frames={result.frames} result={result} />
          </div>

          {/* Indicators */}
          <h3 className="m3-label mt-7 uppercase tracking-wider text-[var(--md-on-surface-variant)]">What the voice showed</h3>
          <div className="mt-3 space-y-3">
            {result.indicators.map((ind, i) => (
              <div key={ind.id} className="animate-fade-up rounded-2xl bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] px-4 py-3.5 ring-1 ring-[var(--md-outline-variant)]/40 backdrop-blur-md" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="m3-label text-[var(--md-on-surface)]">{ind.label}</h4>
                  <span className="mono text-sm font-medium tabular-nums" style={{ color: indicatorColor(ind.score) }}>{ind.score}<span className="text-[var(--md-outline)]">/100</span></span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]">
                  <div className="indicator-bar h-full rounded-full" style={{ width: `${ind.score}%`, backgroundColor: indicatorColor(ind.score) }} />
                </div>
                <p className="mt-2 text-sm text-[var(--md-on-surface-variant)]">{ind.detail}</p>
                <p className="mt-0.5 text-[13px] italic text-[var(--md-outline)]">{ind.hint}</p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="m3-full m3-elev-1 mt-7 flex w-full items-center justify-center gap-2 bg-[var(--md-primary)] py-3.5 text-[15px] font-medium text-[var(--md-on-primary)] transition hover:brightness-110"
          >
            <MaterialIcon name="restart_alt" className="text-[18px]" /> Analyze another voice
          </button>
        </div>
      </div>
    </section>
  );
}

export function HistoryList({ items, onClear, onPick }: {
  items: { name: string; score: number; band: string; at: number }[];
  onClear: () => void;
  onPick: (i: number) => void;
}) {
  if (!items.length) return null;
  const dot = (band: string) => (band === "calm" ? "var(--tv-calm)" : band === "mixed" ? "var(--tv-mixed)" : "var(--tv-elevated)");
  return (
    <section aria-label="Recent analyses" className="mx-auto mt-10 w-full max-w-3xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="m3-label uppercase tracking-wider text-[var(--md-on-surface-variant)]">Recent analyses <span className="normal-case text-[var(--md-outline)]">(this device only)</span></h2>
        <button type="button" onClick={onClear} className="text-xs font-medium text-[var(--md-primary)] underline-offset-2 hover:underline">Clear history</button>
      </div>
      <ul className="space-y-2">
        {items.map((h, i) => (
          <li key={i}>
            <button type="button" onClick={() => onPick(i)} className={cn("m3-state-hover flex w-full items-center gap-3 rounded-2xl bg-[var(--md-surface-container-low)] px-4 py-3 text-left ring-1 ring-[var(--md-outline-variant)]")}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot(h.band) }} />
              <span className="min-w-0 flex-1 truncate text-sm text-[var(--md-on-surface)]">{h.name}</span>
              <span className="mono text-xs text-[var(--md-outline)]">{new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              <span className="mono text-sm font-medium" style={{ color: dot(h.band) }}>{h.score}/100</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
