import { useCallback, useEffect, useRef, useState } from "react";
import { AudioWaveform, ChevronDown, Loader2, ShieldCheck } from "lucide-react";
import { ListenButton } from "@/components/ListenButton";
import { InputHub } from "@/components/InputHub";
import { ResultCard, HistoryList } from "@/components/ResultCard";
import { analyzeSamples, decodeToMono, type AnalysisResult } from "@/lib/audioAnalysis";
import { makeSampleBlob } from "@/lib/samples";
import { useRecorder } from "@/lib/useRecorder";
import { cn } from "@/lib/utils";

type Phase = "idle" | "listening" | "analyzing" | "result";

interface HistoryItem { name: string; score: number; band: string; bandLabel: string; at: number; result: AnalysisResult; }
const HISTORY_KEY = "truthvoice-history-v1";

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch { return []; }
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const [level, setLevel] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const resultRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);

  const runAnalysis = useCallback(async (blob: Blob, name: string) => {
    setError(null);
    setPhase("analyzing");
    try {
      const url = URL.createObjectURL(blob);
      const { data, sampleRate } = await decodeToMono(blob);
      const res = analyzeSamples(data, sampleRate, transcript);

      // Sanity checks with friendly guidance
      if (res.duration < 1.2) throw new Error("That clip is under a second — record or upload at least a few seconds of speech for a meaningful read.");
      if (res.voicedRatio < 0.04) throw new Error("We couldn't find clear speech in that audio. Try a clip with a voice speaking fairly close to the mic, without music or heavy background noise.");

      setAudioUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return url; });
      setResult(res);
      setSourceName(name);
      setPhase("result");
      setHistory((h) => {
        const next = [{ name, score: res.score, band: res.band, bandLabel: res.bandLabel, at: Date.now(), result: res }, ...h].slice(0, 8);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* private mode */ }
        return next;
      });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setPhase("idle");
      setError(e instanceof Error ? e.message : "Something went wrong analyzing that audio. Please try a different clip.");
    }
  }, [transcript]);

  const recorder = useRecorder(runAnalysis);

  const handleTap = useCallback(() => {
    if (phase === "listening") { recorder.stop(); return; }
    if (phase === "analyzing") return;
    setError(null);
    setPhase("listening");
    void recorder.start(setLevel).catch(() => undefined);
  }, [phase, recorder]);

  // Sync recorder errors back into the page
  useEffect(() => {
    if (recorder.state === "error" && recorder.error) {
      setError(recorder.error);
      setPhase("idle");
    }
    if (recorder.state === "recording") setPhase("listening");
  }, [recorder.state, recorder.error]);

  const handleFile = useCallback((blob: Blob, name: string) => { void runAnalysis(blob, name); }, [runAnalysis]);

  const handleSample = useCallback((kind: "calm" | "stressed") => {
    const blob = makeSampleBlob(kind);
    void runAnalysis(blob, kind === "calm" ? "Sample — calm voice" : "Sample — stressed voice");
  }, [runAnalysis]);

  const reset = useCallback(() => {
    setResult(null);
    setPhase("idle");
    setError(null);
    setAudioUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null; });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const pickHistory = useCallback((i: number) => {
    const h = history[i];
    if (!h) return;
    setResult(h.result);
    setSourceName(h.name);
    setAudioUrl(null);
    setPhase("result");
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [history]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* noop */ }
  }, []);

  /* Global drag & drop — drop a file anywhere on the page */
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const onDragEnter = (e: DragEvent) => { if (!hasFiles(e)) return; dragDepth.current++; setDropActive(true); };
    const onDragLeave = () => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDropActive(false); };
    const onDragOver = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepth.current = 0;
      setDropActive(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFile(f, f.name);
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [handleFile]);

  /* Global paste — Ctrl+V an audio file from anywhere */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("audio") || x.type.startsWith("video"));
      if (f) { e.preventDefault(); handleFile(f, f.name || "Pasted audio"); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFile]);

  const busy = phase === "analyzing";

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0d1420] text-white">
      {/* ambient glow */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_60%_55%_at_50%_-10%,rgba(66,214,196,0.16),transparent_70%)]" />

      {/* global drop overlay */}
      {dropActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0d1420]/85 backdrop-blur-sm">
          <div className="rounded-[2rem] border-2 border-dashed border-[#42d6c4] bg-[#151c2c] px-10 py-8 text-center">
            <AudioWaveform className="mx-auto h-10 w-10 text-[#42d6c4]" />
            <p className="mt-3 text-lg font-bold">Drop to analyze</p>
            <p className="text-sm text-[#93a5b8]">We'll read the voice patterns from your clip.</p>
          </div>
        </div>
      )}

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#42d6c4] to-[#1fae9c] shadow-lg shadow-[#42d6c4]/25">
            <AudioWaveform className="h-5 w-5 text-white" />
          </span>
          <span className="text-lg font-bold tracking-tight">Truth<span className="text-[#42d6c4]">Voice</span></span>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-[#2c3d5c] bg-[#151c2c] px-3 py-1.5 text-xs font-medium text-[#93a5b8] sm:flex">
          <ShieldCheck className="h-3.5 w-3.5 text-[#42d6c4]" /> 100% on-device · nothing uploaded
        </span>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-16">
        {phase !== "result" ? (
          <>
            <div className="pt-4 text-center sm:pt-8">
              <h1 className="mx-auto max-w-2xl text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">
                Is this voice <span className="bg-gradient-to-r from-[#42d6c4] to-[#7dd8ff] bg-clip-text text-transparent">telling the truth?</span>
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[#93a5b8] sm:text-base">
                One tap. TruthVoice listens to the voice and reads its stress patterns — pitch, tremor, pauses and
                volume — then shows you what it found. Shazam, but for honesty signals.
              </p>
            </div>

            <div className="mt-8 sm:mt-10">
              <ListenButton mode={phase} elapsed={recorder.elapsed} level={level} onTap={handleTap} />
            </div>

            {busy && (
              <div className="relative mx-auto mt-2 h-1.5 w-64 overflow-hidden rounded-full bg-[#26334d]" aria-hidden>
                <span className="scan-line absolute top-0 h-full w-16 rounded-full bg-[#42d6c4]" />
              </div>
            )}

            <div className="mt-6">
              <InputHub onFile={handleFile} onSample={handleSample} busy={busy} error={error} onClearError={() => setError(null)} />
            </div>

            {/* Optional transcript */}
            <div className="mx-auto mt-5 w-full max-w-3xl">
              <button
                type="button"
                onClick={() => setShowTranscript((s) => !s)}
                aria-expanded={showTranscript}
                className="flex items-center gap-1.5 text-sm font-semibold text-[#93a5b8] transition hover:text-white"
              >
                <ChevronDown className={cn("h-4 w-4 transition-transform", showTranscript && "rotate-180")} />
                Add a transcript <span className="font-normal text-[#64788f]">(optional — adds filler-word analysis)</span>
              </button>
              {showTranscript && (
                <div className="animate-fade-up mt-3">
                  <label className="sr-only" htmlFor="transcript">Transcript of the audio</label>
                  <textarea
                    id="transcript"
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    rows={4}
                    placeholder="Type or paste what was said… e.g. “Um, so I was, like, definitely at home that night, you know?”"
                    className="w-full resize-y rounded-3xl border border-[#2c3d5c] bg-[#151c2c] px-5 py-4 text-sm leading-relaxed text-white outline-none transition focus:border-[#42d6c4] focus:ring-2 focus:ring-[#42d6c4]/40"
                  />
                  <p className="mt-1.5 text-xs text-[#64788f]">Applies to the next clip you record, upload or load.</p>
                </div>
              )}
            </div>

            {/* How it works */}
            <section aria-label="How it works" className="mx-auto mt-12 grid w-full max-w-3xl gap-3 sm:grid-cols-3">
              {[
                { n: "1", t: "Provide the voice", d: "Tap to listen, drop a file, paste a link, or try a sample." },
                { n: "2", t: "We read the patterns", d: "Pitch swings, tremor, jitter, pauses and volume shifts — all on-device." },
                { n: "3", t: "You see the signals", d: "A stress score with every indicator explained in plain language." },
              ].map((s) => (
                <div key={s.n} className="rounded-3xl border border-[#26334d] bg-[#151c2c]/70 p-5">
                  <span className="mono flex h-8 w-8 items-center justify-center rounded-full bg-[#42d6c4]/15 text-sm font-semibold text-[#42d6c4]">{s.n}</span>
                  <h3 className="mt-3 font-semibold">{s.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#93a5b8]">{s.d}</p>
                </div>
              ))}
            </section>

            <div ref={resultRef}>
              <HistoryList items={history} onClear={clearHistory} onPick={pickHistory} />
            </div>
          </>
        ) : result ? (
          <div ref={resultRef} className="pt-4">
            <ResultCard result={result} sourceName={sourceName} audioUrl={audioUrl} onReset={reset} />
            <HistoryList items={history} onClear={clearHistory} onPick={pickHistory} />
          </div>
        ) : null}

        <footer className="mx-auto mt-12 max-w-3xl text-center">
          <p className="text-xs leading-relaxed text-[#64788f]">
            TruthVoice explores vocal <em>stress</em> patterns only. Decades of research show voice stress is <strong className="text-[#93a5b8]">not</strong> a
            reliable lie detector — stress has many innocent causes, and calm liars exist. Use it for curiosity and conversation, never as proof about a person.
          </p>
          <p className="mono mt-3 text-[11px] text-[#4b5d73]">Analysis happens entirely in your browser. No audio ever leaves this device.</p>
        </footer>
      </main>

      {busy && (
        <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#33496e] bg-[#182134] px-4 py-2.5 text-sm font-medium shadow-2xl">
          <Loader2 className="h-4 w-4 animate-spin text-[#42d6c4]" /> Analyzing voice…
        </div>
      )}
    </div>
  );
}
