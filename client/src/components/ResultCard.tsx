import { useEffect, useRef, useState } from "react";
import { MaterialIcon } from "@/components/MaterialIcon";
import type { AnalysisResult } from "@/lib/audioAnalysis";
import { formatTime } from "@/lib/audioAnalysis";
import { StressGauge } from "./StressGauge";
import { PitchChart, WaveformChart } from "./Charts";
import { cn } from "@/lib/utils";
import { StatementReview } from "./StatementReview";
import { bandVar, scoreBandVar } from "@/lib/tokens";

interface Props {
  result: AnalysisResult;
  sourceName: string;
  audioUrl: string | null;
  transcript: string;
  onReset: () => void;
}



export function ResultCard({ result, sourceName, audioUrl, transcript, onReset }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [shared, setShared] = useState(false);
  const color = bandVar(result.band);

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
    const text = `TruthVoice audio review of “${sourceName}”: ${result.bandLabel} (vocal stress pattern ${result.score}/100). This is not an assessment of truth or intent.`;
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
          <span className="flex size-tv-icon-btn shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
            <MaterialIcon name="speed" filled className="tv-icon-lg" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="m3-label truncate text-[var(--md-on-surface)]">{sourceName}</p>
            <p className="mono text-xs text-[var(--md-on-surface-variant)]">
              {formatTime(result.duration)} · pitch {result.measures.f0Median ? `${Math.round(result.measures.f0Median)} Hz` : "—"} · signal quality {result.signalQuality}
            </p>
          </div>
          <button type="button" onClick={() => void share()} className="m3-full m3-state-hover flex shrink-0 items-center gap-1.5 border border-[var(--md-outline)] px-4 py-2 text-xs font-medium text-[var(--md-primary)]">
            <MaterialIcon name="share" className="tv-icon-xs" /> {shared ? "Copied!" : "Share"}
          </button>
        </div>

        <div className="px-5 py-6 sm:px-7">
          <StatementReview initialTranscript={transcript} sourceName={sourceName} />

          {audioUrl && (
            <div className="mb-5 rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/50 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? "Pause playback" : "Play audio"}
                  className="m3-elev-1 flex size-tv-play shrink-0 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] transition hover:brightness-110"
                >
                  <MaterialIcon name={playing ? "pause" : "play_arrow"} filled className="tv-icon-lg" />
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

          <details className="group rounded-tv-inner border border-[var(--md-outline-variant)]/60 bg-[color-mix(in_srgb,var(--md-surface-container)_35%,transparent)] p-4">
            <summary className="m3-label flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 text-[var(--md-on-surface)] [&::-webkit-details-marker]:hidden">
              <span>Separate audio stress analysis <span className="font-normal text-[var(--md-outline)]">(not a truth signal)</span></span>
              <MaterialIcon name="expand_more" className="tv-icon-sm transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-4">
              <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
                <StressGauge result={result} />
                <div>
                  <h2 className="m3-headline text-[var(--md-on-surface)]">{result.bandLabel}</h2>
                  <p className="m3-body mt-2 text-[var(--md-on-surface-variant)]">{result.bandBlurb}</p>
                  <p className="mt-3 flex items-start gap-2 rounded-tv-inner bg-[var(--md-tertiary-container)] px-4 py-3 text-sm leading-relaxed text-[var(--md-on-tertiary-container)]">
                    <MaterialIcon name="warning" filled className="mt-0.5 shrink-0 tv-icon-sm" />
                    <span>
                      <strong>Important:</strong> vocal stress is not a lie detector. Stress, nerves, illness, fatigue or an
                      awkward question can all look the same — this can never prove someone is lying.
                    </span>
                  </p>
                  {result.signalQuality === "low" && (
                    <p className="mt-3 flex items-start gap-2 text-sm text-[var(--md-on-surface-variant)]">
                      <MaterialIcon name="info" className="mt-0.5 shrink-0 tv-icon-sm text-[var(--md-primary)]" />
                      This clip was short or quiet, so the acoustic estimates may be unstable. This is a rough recording-quality note, not confidence about truth or intent.
                    </p>
                  )}
                </div>
              </div>

              {/* Pitch contour */}
              <div className="mt-4 rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/50 backdrop-blur-md">
                <h3 className="m3-label mb-1 text-[var(--md-on-surface)]">Pitch contour</h3>
                <PitchChart frames={result.frames} result={result} />
              </div>

              {/* Indicators */}
              <h3 className="m3-label mt-7 uppercase tracking-wider text-[var(--md-on-surface-variant)]">Stress-pattern indicators only</h3>
              <div className="mt-3 space-y-3">
                {result.indicators.map((ind, i) => (
                  <div key={ind.id} className="animate-fade-up rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] px-4 py-3.5 ring-1 ring-[var(--md-outline-variant)]/40 backdrop-blur-md" style={{ animationDelay: `${i * 90}ms` }}>
                    <div className="flex items-baseline justify-between gap-3">
                      <h4 className="m3-label text-[var(--md-on-surface)]">{ind.label} <span className="mono ml-1 rounded-md bg-[var(--md-surface-container-high)] px-1.5 py-0.5 text-xs font-medium tabular-nums text-[var(--md-on-surface-variant)]">{ind.value}</span></h4>
                      <span className="mono text-sm font-medium tabular-nums" style={{ color: scoreBandVar(ind.score) }}>{ind.score}<span className="text-[var(--md-outline)]">/100</span></span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]">
                      <div className="indicator-bar h-full rounded-full" style={{ width: `${ind.score}%`, backgroundColor: scoreBandVar(ind.score) }} />
                    </div>
                    <p className="mt-2 text-sm text-[var(--md-on-surface-variant)]">{ind.detail}</p>
                    <p className="mt-0.5 text-tv-label italic text-[var(--md-outline)]">{ind.hint}</p>
                  </div>
                ))}
              </div>

              {/* Measured acoustics — raw values, no scoring */}
              <div className="mt-4 rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_58%,transparent)] p-4 ring-1 ring-[var(--md-outline-variant)]/50 backdrop-blur-md">
                <h3 className="m3-label mb-2 text-[var(--md-on-surface)]">Measured acoustics</h3>
                <dl className="mono grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums text-[var(--md-on-surface-variant)] sm:grid-cols-3">
                  <div className="flex justify-between gap-2"><dt>Pitch median</dt><dd className="text-[var(--md-on-surface)]">{Math.round(result.measures.f0Median)} Hz</dd></div>
                  <div className="flex justify-between gap-2"><dt>Pitch range</dt><dd className="text-[var(--md-on-surface)]">{Math.round(result.measures.f0P10)}–{Math.round(result.measures.f0P90)} Hz</dd></div>
                  <div className="flex justify-between gap-2"><dt>Jitter (local)</dt><dd className="text-[var(--md-on-surface)]">{result.measures.jitterLocal !== null ? `${result.measures.jitterLocal.toFixed(2)}%` : "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt>Shimmer (local)</dt><dd className="text-[var(--md-on-surface)]">{result.measures.shimmerLocal !== null ? `${result.measures.shimmerLocal.toFixed(1)}%` : "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt>CPP (dB-like)</dt><dd className="text-[var(--md-on-surface)]">{result.measures.cppMedian !== null ? `${result.measures.cppMedian.toFixed(1)}` : "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt>HNR</dt><dd className="text-[var(--md-on-surface)]">{result.measures.hnrMedian !== null ? `${result.measures.hnrMedian.toFixed(1)} dB` : "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt>Tremor 4–12 Hz</dt><dd className="text-[var(--md-on-surface)]">{result.measures.tremorAmp.toFixed(2)} st</dd></div>
                  <div className="flex justify-between gap-2"><dt>Speech rate</dt><dd className="text-[var(--md-on-surface)]">{result.measures.speechRateWps !== null ? `${result.measures.speechRateWps.toFixed(1)}/s` : "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt>Recording SNR</dt><dd className="text-[var(--md-on-surface)]">{result.measures.snrDb} dB</dd></div>
                </dl>
                <p className="mt-2 text-xs leading-relaxed text-[var(--md-outline)]">Raw acoustic measurements with an exploratory heuristic summary. The displayed range is a rough, non-probabilistic estimate based on clip and recording characteristics, not a statistical confidence interval. These are not truth or deception signals and are not validated for clinical or forensic use.</p>
              </div>
            </div>
          </details>

          <button
            type="button"
            onClick={onReset}
            className="m3-full m3-elev-1 mt-7 flex w-full items-center justify-center gap-2 bg-[var(--md-primary)] py-3.5 text-tv-body font-medium text-[var(--md-on-primary)] transition hover:brightness-110"
          >
            <MaterialIcon name="restart_alt" className="tv-icon-sm" /> Analyze another voice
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
  const dot = bandVar;
  return (
    <section aria-label="Recent analyses" className="mx-auto mt-10 w-full max-w-3xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="m3-label uppercase tracking-wider text-[var(--md-on-surface-variant)]">Recent analyses <span className="normal-case text-[var(--md-outline)]">(this device only)</span></h2>
        <button type="button" onClick={onClear} className="text-xs font-medium text-[var(--md-primary)] underline-offset-2 hover:underline">Clear history</button>
      </div>
      <ul className="space-y-2">
        {items.map((h, i) => (
          <li key={i}>
            <button type="button" onClick={() => onPick(i)} className={cn("m3-state-hover flex w-full items-center gap-3 rounded-tv-inner bg-[var(--md-surface-container-low)] px-4 py-3 text-left ring-1 ring-[var(--md-outline-variant)]")}>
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
