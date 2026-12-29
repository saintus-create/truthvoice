import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Gauge, Info, Pause, Play, RotateCcw, Share2 } from "lucide-react";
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
  return score <= 34 ? "#42d6c4" : score <= 64 ? "#ffb454" : "#ff786f";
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
      <div className="overflow-hidden rounded-[2rem] border border-[#2c3d5c] bg-[#151c2c] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]">
        {/* Header strip */}
        <div className="flex items-center gap-3 border-b border-[#26334d] px-5 py-4 sm:px-7">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${color}22` }}>
            <Gauge className="h-5 w-5" style={{ color }} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-white">{sourceName}</p>
            <p className="mono text-xs text-[#93a5b8]">
              {formatTime(result.duration)} · avg pitch {result.pitchMean ? `${Math.round(result.pitchMean)} Hz` : "—"} · confidence {result.confidence}
            </p>
          </div>
          <button type="button" onClick={() => void share()} className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#33496e] bg-[#1c2740] px-3.5 py-2 text-xs font-semibold text-[#d7e2ee] transition hover:bg-[#243354]">
            <Share2 className="h-3.5 w-3.5 text-[#42d6c4]" /> {shared ? "Copied!" : "Share"}
          </button>
        </div>

        <div className="px-5 py-6 sm:px-7">
          <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
            <StressGauge result={result} />
            <div>
              <h2 className="text-2xl font-bold text-white">{result.bandLabel}</h2>
              <p className="mt-2 leading-relaxed text-[#b9c9da]">{result.bandBlurb}</p>
              <p className="mt-3 flex items-start gap-2 rounded-2xl border border-[#ffb454]/35 bg-[#ffb454]/10 px-4 py-3 text-sm leading-relaxed text-[#ffd9a3]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Important:</strong> vocal stress is not a lie detector. Stress, nerves, illness, fatigue or an
                  awkward question can all look the same — this can never prove someone is lying.
                </span>
              </p>
              {result.confidence === "low" && (
                <p className="mt-3 flex items-start gap-2 text-sm text-[#93a5b8]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#42d6c4]" />
                  This clip was short or quiet, so treat the score as a rough first impression. 8+ seconds of clear speech works best.
                </p>
              )}
            </div>
          </div>

          {/* Playback */}
          {audioUrl && (
            <div className="mt-7 rounded-3xl border border-[#26334d] bg-[#0d1420]/70 p-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? "Pause playback" : "Play audio"}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#42d6c4] text-[#06231f] shadow-lg transition hover:scale-105"
                >
                  {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
                </button>
                <div className="min-w-0 flex-1">
                  <WaveformChart peaks={result.waveformPeaks} color={color} />
                </div>
                <span className="mono shrink-0 text-xs tabular-nums text-[#93a5b8]">
                  {formatTime(pos)} / {formatTime(result.duration)}
                </span>
              </div>
              <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />
            </div>
          )}

          {/* Pitch contour */}
          <div className="mt-4 rounded-3xl border border-[#26334d] bg-[#0d1420]/70 p-4">
            <h3 className="mb-1 text-sm font-semibold text-white">Pitch contour</h3>
            <PitchChart frames={result.frames} result={result} />
          </div>

          {/* Indicators */}
          <h3 className="mt-7 text-sm font-semibold tracking-wide text-[#93a5b8]">WHAT THE VOICE SHOWED</h3>
          <div className="mt-3 space-y-3">
            {result.indicators.map((ind, i) => (
              <div key={ind.id} className="rounded-2xl border border-[#26334d] bg-[#0d1420]/60 px-4 py-3.5 animate-fade-up" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="font-semibold text-white">{ind.label}</h4>
                  <span className="mono text-sm font-semibold tabular-nums" style={{ color: indicatorColor(ind.score) }}>{ind.score}<span className="text-[#64788f]">/100</span></span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#26334d]">
                  <div className="indicator-bar h-full rounded-full" style={{ width: `${ind.score}%`, backgroundColor: indicatorColor(ind.score) }} />
                </div>
                <p className="mt-2 text-sm text-[#b9c9da]">{ind.detail}</p>
                <p className="mt-0.5 text-[13px] italic text-[#64788f]">{ind.hint}</p>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="mt-7 flex w-full items-center justify-center gap-2 rounded-full bg-[#42d6c4] py-3.5 text-[15px] font-bold text-[#06231f] transition hover:bg-[#5ce3d2]"
          >
            <RotateCcw className="h-4 w-4" /> Analyze another voice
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
  const dot = (band: string) => (band === "calm" ? "#42d6c4" : band === "mixed" ? "#ffb454" : "#ff786f");
  return (
    <section aria-label="Recent analyses" className="mx-auto mt-10 w-full max-w-3xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-[#93a5b8]">RECENT ANALYSES <span className="text-[#64788f]">(this device only)</span></h2>
        <button type="button" onClick={onClear} className="text-xs font-semibold text-[#93a5b8] underline-offset-2 hover:text-white hover:underline">Clear history</button>
      </div>
      <ul className="space-y-2">
        {items.map((h, i) => (
          <li key={i}>
            <button type="button" onClick={() => onPick(i)} className={cn("flex w-full items-center gap-3 rounded-2xl border border-[#26334d] bg-[#151c2c] px-4 py-3 text-left transition hover:border-[#3d547c]")}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot(h.band) }} />
              <span className="min-w-0 flex-1 truncate text-sm text-[#d7e2ee]">{h.name}</span>
              <span className="mono text-xs text-[#64788f]">{new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              <span className="mono text-sm font-semibold" style={{ color: dot(h.band) }}>{h.score}/100</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
