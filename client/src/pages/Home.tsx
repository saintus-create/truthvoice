import { useCallback, useEffect, useRef, useState } from "react";
import { MaterialIcon } from "@/components/MaterialIcon";
import { ListenButton } from "@/components/ListenButton";
import { InputHub } from "@/components/InputHub";
import { ResultCard, HistoryList } from "@/components/ResultCard";
import { analyzeSamples, decodeToMono, formatTime, type AnalysisResult } from "@/lib/audioAnalysis";
import { makeSampleBlob } from "@/lib/samples";
import { useRecorder } from "@/lib/useRecorder";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

type Phase = "idle" | "listening" | "analyzing" | "result";
type View = "listen" | "media" | "result" | "history";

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
  const { theme, toggleTheme } = useTheme();
  const [phase, setPhase] = useState<Phase>("idle");
  const [view, setView] = useState<View>("listen");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const [level, setLevel] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const topRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);

  const goView = useCallback((v: View) => {
    setView(v);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const runAnalysis = useCallback(async (blob: Blob, name: string) => {
    setError(null);
    setPhase("analyzing");
    try {
      const url = URL.createObjectURL(blob);
      const { data, sampleRate } = await decodeToMono(blob);
      const res = analyzeSamples(data, sampleRate, transcript);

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
      setView("result");
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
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
    setView("listen");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const pickHistory = useCallback((i: number) => {
    const h = history[i];
    if (!h) return;
    setResult(h.result);
    setSourceName(h.name);
    setAudioUrl(null);
    setPhase("result");
    setView("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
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

  /* Bottom dialogue/status strip — always in the same place, says what's happening */
  const dialogue = (() => {
    if (error) return { icon: <MaterialIcon name="error" filled className="shrink-0 text-[var(--md-error)] text-[20px]" />, text: error, tone: "error" as const, action: null as null | { label: string; onClick: () => void } };
    if (phase === "listening") return { icon: <span className="relative flex h-2.5 w-2.5 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--tv-elevated)] opacity-70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--tv-elevated)]" /></span>, text: `Listening… ${formatTime(recorder.elapsed)} — speak naturally, then tap the button again.`, tone: "live" as const, action: null };
    if (phase === "analyzing") return { icon: <MaterialIcon name="progress_activity" className="shrink-0 animate-spin text-[20px] text-[var(--md-primary)]" />, text: "Analyzing voice patterns — pitch, tremor, pauses. This stays on your device.", tone: "busy" as const, action: null };
    if (phase === "result" && result) return { icon: <MaterialIcon name="speed" className="shrink-0 text-[20px]" />, text: `${result.bandLabel} — stress score ${result.score}/100 for “${sourceName}”.`, tone: "result" as const, action: { label: "View", onClick: () => goView("result") } };
    return { icon: <MaterialIcon name="graphic_eq" filled className="shrink-0 text-[var(--md-primary)] text-[20px]" />, text: "Tap the mic to listen, or add media — upload, link, paste, or a sample.", tone: "idle" as const, action: { label: "Add media", onClick: () => goView("media") } };
  })();
  const dialogueColor = dialogue.tone === "result" && result ? (result.band === "calm" ? "var(--tv-calm)" : result.band === "mixed" ? "var(--tv-mixed)" : "var(--tv-elevated)") : undefined;

  const navItems: { id: View; label: string; icon: string; badge?: string }[] = [
    { id: "listen", label: "Listen", icon: "mic" },
    { id: "media", label: "Media", icon: "folder_open" },
    { id: "result", label: "Result", icon: "speed", badge: result ? String(result.score) : undefined },
    { id: "history", label: "History", icon: "history", badge: history.length ? String(history.length) : undefined },
  ];

  return (
    <div className="relative min-h-dvh bg-[var(--md-surface)] text-[var(--md-on-surface)]">
      {/* M3 top app bar (small) — always at the top */}
      <header className="sticky top-0 z-30 bg-[var(--md-surface-container)]/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="m3-elev-1 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)]">
              <MaterialIcon name="graphic_eq" filled className="text-[20px]" />
            </span>
            <div className="leading-tight">
              <span className="m3-title block">TruthVoice</span>
              <span className="mono block text-[10px] tracking-wider text-[var(--md-on-surface-variant)]">MATERIAL DESIGN 3</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="m3-full hidden items-center gap-1.5 bg-[var(--md-secondary-container)] px-3 py-1.5 text-xs font-medium text-[var(--md-on-secondary-container)] sm:flex">
              <MaterialIcon name="verified_user" className="text-[16px]" /> 100% on-device · nothing uploaded
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Light theme" : "Dark theme"}
              className="m3-full m3-state-hover flex h-10 w-10 items-center justify-center rounded-full text-[var(--md-on-surface-variant)]"
            >
              {theme === "dark" ? <MaterialIcon name="light_mode" className="text-[22px]" /> : <MaterialIcon name="dark_mode" className="text-[22px]" />}
            </button>
          </div>
        </div>
      </header>

      {/* global drop overlay */}
      {dropActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--md-surface)]/85 backdrop-blur-sm">
          <div className="m3-card border-2 border-dashed border-[var(--md-primary)] bg-[var(--md-surface-container-low)] px-10 py-8 text-center">
            <MaterialIcon name="graphic_eq" filled className="mx-auto text-[40px] text-[var(--md-primary)]" />
            <p className="m3-title mt-3">Drop to analyze</p>
            <p className="text-sm text-[var(--md-on-surface-variant)]">We'll read the voice patterns from your clip.</p>
          </div>
        </div>
      )}

      {/* Scrollable content between the bars */}
      <main ref={topRef} className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-48 pt-2">
        {view === "listen" && (
          <div className="animate-fade-up">
            <div className="pt-4 text-center sm:pt-8">
              <h1 className="m3-display mx-auto max-w-2xl text-[var(--md-on-surface)]">
                Is this voice <span className="text-[var(--md-primary)]">telling the truth?</span>
              </h1>
              <p className="m3-body mx-auto mt-4 max-w-xl text-[var(--md-on-surface-variant)]">
                One tap. TruthVoice listens to the voice and reads its stress patterns — pitch, tremor, pauses and
                volume — then shows you what it found. Shazam, but for honesty signals.
              </p>
            </div>

            <div className="mt-8 sm:mt-10">
              <ListenButton mode={phase === "result" ? "idle" : phase} elapsed={recorder.elapsed} level={level} onTap={handleTap} />
            </div>

            {busy && (
              <div className="relative mx-auto mt-2 h-1.5 w-64 overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]" aria-hidden>
                <span className="scan-line absolute top-0 h-full w-16 rounded-full bg-[var(--md-primary)]" />
              </div>
            )}

            <section aria-label="How it works" className="mx-auto mt-10 grid w-full max-w-3xl gap-3 sm:grid-cols-3">
              {[
                { n: "1", t: "Provide the voice", d: "Tap to listen, or open Media to upload, paste a link, or try a sample." },
                { n: "2", t: "We read the patterns", d: "Pitch swings, tremor, jitter, pauses and volume shifts — all on-device." },
                { n: "3", t: "You see the signals", d: "A stress score with every indicator explained in plain language." },
              ].map((s) => (
                <div key={s.n} className="m3-card bg-[var(--md-surface-container-low)] p-5 ring-1 ring-[var(--md-outline-variant)]">
                  <span className="mono flex h-8 w-8 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-sm font-medium text-[var(--md-on-primary-container)]">{s.n}</span>
                  <h3 className="m3-label mt-3 text-[var(--md-on-surface)]">{s.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--md-on-surface-variant)]">{s.d}</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {view === "media" && (
          <div className="animate-fade-up pt-4">
            <h1 className="m3-headline text-center text-[var(--md-on-surface)]">Add a voice clip</h1>
            <p className="mx-auto mt-2 max-w-xl text-center text-sm text-[var(--md-on-surface-variant)]">
              Every way to provide media, in one place. Drag &amp; drop works anywhere on the page — even here.
            </p>
            <div className="mt-6">
              <InputHub onFile={handleFile} onSample={handleSample} busy={busy} error={null} onClearError={() => setError(null)} />
            </div>

            <div className="mx-auto mt-5 w-full max-w-3xl">
              <button
                type="button"
                onClick={() => setShowTranscript((s) => !s)}
                aria-expanded={showTranscript}
                className="m3-label flex items-center gap-1.5 text-[var(--md-on-surface-variant)] transition hover:text-[var(--md-on-surface)]"
              >
                <MaterialIcon name="expand_more" className={cn("text-[18px] transition-transform", showTranscript && "rotate-180")} />
                Add a transcript <span className="font-normal text-[var(--md-outline)]">(optional — adds filler-word analysis)</span>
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
                    className="w-full resize-y rounded-3xl border border-[var(--md-outline)] bg-transparent px-5 py-4 text-sm leading-relaxed text-[var(--md-on-surface)] outline-none transition focus:border-2 focus:border-[var(--md-primary)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--md-outline)]">Applies to the next clip you add.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {view === "result" && (
          <div className="animate-fade-up pt-4">
            {result ? (
              <ResultCard result={result} sourceName={sourceName} audioUrl={audioUrl} onReset={reset} />
            ) : (
              <div className="m3-card mx-auto max-w-md bg-[var(--md-surface-container-low)] px-6 py-12 text-center ring-1 ring-[var(--md-outline-variant)]">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                  <MaterialIcon name="speed" className="text-[32px]" />
                </span>
                <h2 className="m3-title mt-4">No result yet</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
                  Listen to a voice or add a clip, and the verdict card will appear right here.
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <button type="button" onClick={() => goView("listen")} className="m3-full bg-[var(--md-primary)] px-5 py-2.5 text-sm font-medium text-[var(--md-on-primary)] transition hover:brightness-110">
                    <MaterialIcon name="mic" filled className="mr-1.5 inline-block align-[-3px] text-[18px]" /> Listen
                  </button>
                  <button type="button" onClick={() => goView("media")} className="m3-full m3-state-hover border border-[var(--md-outline)] px-5 py-2.5 text-sm font-medium text-[var(--md-primary)]">
                    <MaterialIcon name="folder_open" className="mr-1.5 inline-block align-[-3px] text-[18px]" /> Add media
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {view === "history" && (
          <div className="animate-fade-up pt-4">
            <h1 className="m3-headline text-center text-[var(--md-on-surface)]">History</h1>
            <p className="mt-2 text-center text-sm text-[var(--md-on-surface-variant)]">Past analyses on this device only — tap one to reopen its result.</p>
            <HistoryList items={history} onClear={clearHistory} onPick={pickHistory} />
            {history.length === 0 && (
              <p className="mt-6 text-center text-sm text-[var(--md-outline)]">Nothing here yet. Your first analysis will show up here.</p>
            )}
            <p className="mx-auto mt-10 max-w-2xl text-center text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
              TruthVoice explores vocal <em>stress</em> patterns only. Decades of research show voice stress is <strong>not</strong> a
              reliable lie detector — stress has many innocent causes, and calm liars exist. Use it for curiosity and conversation, never as proof about a person.
            </p>
          </div>
        )}
      </main>

      {/* ===== Bottom scaffold: dialogue area + navigation bar (always fixed) ===== */}
      <div className="fixed inset-x-0 bottom-0 z-40">
        {/* Dialogue / status area */}
        <div className="mx-auto w-full max-w-3xl px-3 pb-2 sm:px-5">
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "m3-elev-2 flex items-center gap-3 rounded-3xl px-4 py-3 ring-1",
              dialogue.tone === "error"
                ? "bg-[var(--md-error-container)] text-[var(--md-on-error-container)] ring-[var(--md-error)]/30"
                : "bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] ring-[var(--md-outline-variant)]"
            )}
            style={dialogueColor ? { color: dialogueColor } : undefined}
          >
            <span style={dialogueColor ? { color: dialogueColor } : undefined} className="flex shrink-0 items-center">{dialogue.icon}</span>
            <p className="min-w-0 flex-1 truncate text-sm" title={dialogue.text}>{dialogue.text}</p>
            {dialogue.tone === "error" && (
              <button type="button" aria-label="Dismiss message" onClick={() => setError(null)} className="shrink-0 opacity-70 transition hover:opacity-100">
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            )}
            {dialogue.action && (
              <button
                type="button"
                onClick={dialogue.action.onClick}
                className="m3-full m3-state-hover shrink-0 px-3 py-1.5 text-sm font-medium text-[var(--md-primary)]"
                style={dialogueColor ? { color: dialogueColor } : undefined}
              >
                {dialogue.action.label}
              </button>
            )}
          </div>
        </div>

        {/* M3 navigation bar — same buttons, same place, every screen */}
        <nav aria-label="Primary" className="bg-[var(--md-surface-container)] pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto grid w-full max-w-xl grid-cols-4 px-2">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goView(item.id)}
                  aria-current={active ? "page" : undefined}
                  className="group flex flex-col items-center gap-1 py-2.5"
                >
                  <span className="relative flex h-8 w-16 items-center justify-center">
                    <span
                      aria-hidden
                      className={cn(
                        "m3-full absolute inset-0 transition-all duration-300",
                        active ? "bg-[var(--md-secondary-container)] opacity-100" : "opacity-0 group-hover:opacity-60 group-hover:bg-[var(--md-surface-container-high)]"
                      )}
                    />
                    <MaterialIcon name={item.icon} filled={active} className={cn("relative text-[22px] transition-colors", active ? "text-[var(--md-on-surface)]" : "text-[var(--md-on-surface-variant)]")} />
                    {item.badge && (
                      <span className="mono absolute right-1 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--md-error)] px-1 text-[10px] font-semibold text-[var(--md-on-error)]">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className={cn("text-xs leading-none", active ? "font-medium text-[var(--md-on-surface)]" : "text-[var(--md-on-surface-variant)]")}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
