import { useCallback, useEffect, useRef, useState } from "react";
import { ListenButton } from "@/components/ListenButton";
import { InputHub } from "@/components/InputHub";
import { ResultCard, HistoryList } from "@/components/ResultCard";
import { MaterialIcon } from "@/components/MaterialIcon";
import { analyzeSamples, decodeToMono, formatTime, type AnalysisResult } from "@/lib/audioAnalysis";
import { makeSampleBlob } from "@/lib/samples";
import { useRecorder } from "@/lib/useRecorder";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { bandVar } from "@/lib/tokens";

type Phase = "idle" | "listening" | "analyzing" | "result";
type View = "listen" | "media" | "result" | "history";

interface HistoryItem { name: string; score: number; band: string; bandLabel: string; at: number; result: AnalysisResult; transcript?: string; }
const HISTORY_KEY = "truthvoice-history-v1";

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch { return []; }
}

function timeAgo(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 2592000) return `${Math.floor(s / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}



export default function Home() {
  const { theme, toggleTheme } = useTheme();
  const [phase, setPhase] = useState<Phase>("idle");
  const [view, setView] = useState<View>("listen");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [reviewSessionId, setReviewSessionId] = useState(0);
  const [sourceName, setSourceName] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const [level, setLevel] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [showSettings, setShowSettings] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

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
      setReviewSessionId((id) => id + 1);
      setSourceName(name);
      setPhase("result");
      setHistory((h) => {
        const next = [{ name, score: res.score, band: res.band, bandLabel: res.bandLabel, at: Date.now(), result: res, transcript }, ...h].slice(0, 8);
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
    setReviewSessionId((id) => id + 1);
    setSourceName(h.name);
    setTranscript(h.transcript ?? "");
    setAudioUrl(null);
    setPhase("result");
    setView("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [history]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* noop */ }
  }, []);

  /* Global drag & drop */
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

  /* Global paste */
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("audio") || x.type.startsWith("video"));
      if (f) { e.preventDefault(); handleFile(f, f.name || "Pasted audio"); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFile]);

  const busy = phase === "analyzing";

  /* Bottom dialogue/status strip — always in the same place */
  const dialogue = (() => {
    if (error) return { icon: <MaterialIcon name="error" filled className="shrink-0 text-[var(--md-error)] tv-icon-md" />, text: error, tone: "error" as const, action: null as null | { label: string; onClick: () => void } };
    if (phase === "listening") return { icon: <span className="relative flex h-2.5 w-2.5 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--tv-elevated)] opacity-70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--tv-elevated)]" /></span>, text: `Listening… ${formatTime(recorder.elapsed)} — speak naturally, then tap the button again.`, tone: "live" as const, action: null };
    if (phase === "analyzing") return { icon: <MaterialIcon name="progress_activity" className="shrink-0 animate-spin tv-icon-md text-[var(--md-primary)]" />, text: "Analyzing voice patterns — pitch, tremor, pauses. This stays on your device.", tone: "busy" as const, action: null };
    if (phase === "result" && result) return { icon: <MaterialIcon name="speed" className="shrink-0 tv-icon-md" />, text: `${result.bandLabel} — stress score ${result.score}/100 for “${sourceName}”.`, tone: "result" as const, action: { label: "View", onClick: () => goView("result") } };
    return { icon: <MaterialIcon name="graphic_eq" filled className="shrink-0 text-[var(--md-primary)] tv-icon-md" />, text: "Tap the mic to listen, or add media — upload, link, paste, or a sample.", tone: "idle" as const, action: { label: "Add media", onClick: () => goView("media") } };
  })();
  const dialogueColor = dialogue.tone === "result" && result ? bandVar(result.band) : undefined;

  const navItems: { id: View; label: string; icon: string; badge?: string }[] = [
    { id: "listen", label: "Listen", icon: "mic" },
    { id: "media", label: "Media", icon: "folder_open" },
    { id: "result", label: "Result", icon: "speed", badge: result ? String(result.score) : undefined },
    { id: "history", label: "History", icon: "history", badge: history.length ? String(history.length) : undefined },
  ];

  return (
    <div className="relative min-h-dvh bg-[var(--md-surface)] text-[var(--md-on-surface)]">
      {/* Material glass ambience: soft tonal blobs for the frosted surfaces to refract */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <span className="absolute -left-24 top-[12%] h-80 w-80 rounded-full bg-[var(--md-primary)] opacity-[0.16] blur-3xl dark:opacity-[0.22]" />
        <span className="absolute right-[-6rem] top-[38%] h-96 w-96 rounded-full bg-[var(--md-tertiary)] opacity-[0.13] blur-3xl dark:opacity-[0.18]" />
        <span className="absolute bottom-[6%] left-[28%] h-72 w-72 rounded-full bg-[var(--md-secondary)] opacity-[0.10] blur-3xl dark:opacity-[0.14]" />
      </div>
      {/* Minimal top row — like Shazam: small brand left, floating gear right */}
      <header className="sticky top-0 z-30">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-4 sm:px-5">
          {/* Brand: flat wordmark only — no badge, border, or fill.
              It sits directly on the background like standard app titles. */}
          <span className="text-tv-label font-semibold tracking-tight text-[var(--md-on-surface)]">TruthVoice</span>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Settings"
            title="Settings"
            className="m3-state-hover flex size-tv-icon-btn items-center justify-center rounded-full text-[var(--md-on-surface)]"
          >
            <MaterialIcon name="settings" className="tv-icon-lg" />
          </button>
        </div>
      </header>

      {/* global drop overlay */}
      {dropActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[var(--md-surface)]/85 backdrop-blur-sm">
          <div className="m3-card border-2 border-dashed border-[var(--md-primary)] bg-[var(--md-surface-container-low)] px-10 py-8 text-center">
            <MaterialIcon name="graphic_eq" filled className="mx-auto text-[var(--tv-text-display)] text-[var(--md-primary)]" />
            <p className="m3-title mt-3">Drop to analyze</p>
            <p className="text-sm text-[var(--md-on-surface-variant)]">We'll read the voice patterns from your clip.</p>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-5xl px-5 pb-[var(--tv-bottom-reserve)]">
        {view === "listen" && (
          <div className="animate-fade-up flex min-h-[calc(100dvh-220px)] flex-col">
            <div className="pt-[9vh] text-center sm:pt-[11vh]">
              <h1 className="mx-auto max-w-md text-tv-hero font-bold leading-tight tracking-tight text-[var(--md-on-surface)] sm:text-4xl">
                {phase === "listening" ? "Listening…" : "Tap to listen"}
              </h1>
              <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--md-on-surface-variant)]">
                {phase === "listening"
                  ? "Speak naturally — the recording stays on your device."
                  : "Review spoken claims against evidence. Voice stress is not a truth test."}
              </p>
            </div>

            <div className="mt-9">
              <ListenButton mode={phase === "result" ? "idle" : phase} elapsed={recorder.elapsed} level={level} onTap={handleTap} />
            </div>

            {busy && (
              <div className="relative mx-auto mt-2 h-1.5 w-64 overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]" aria-hidden>
                <span className="scan-line absolute top-0 h-full w-16 rounded-full bg-[var(--md-primary)]" />
              </div>
            )}

            {/* Recently Found — horizontal cards, Shazam style */}
            <section aria-label="Recently analyzed" className="mt-auto pt-14">
              <h2 className="m3-title text-[var(--md-on-surface)]">Recently Found</h2>
              <div className="-mx-5 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {history.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => goView("media")}
                    className="m3-state-hover flex w-[85%] max-w-sm shrink-0 snap-start items-center gap-3.5 m3-card m3-glass-card p-4 text-left"
                  >
                    <span className="flex size-tv-tile shrink-0 items-center justify-center rounded-tv-inner bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                      <MaterialIcon name="mic" filled className="tv-icon-lg" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-[var(--md-on-surface-variant)]">Nothing yet</span>
                      <span className="m3-label block truncate text-[var(--md-on-surface)]">Your first listen</span>
                      <span className="block truncate text-sm text-[var(--md-on-surface-variant)]">Tap the mic, or try a sample in Media</span>
                    </span>
                  </button>
                ) : (
                  history.map((h, i) => (
                    <button
                      key={`${h.at}-${i}`}
                      type="button"
                      onClick={() => pickHistory(i)}
                      className="m3-state-hover flex w-[85%] max-w-sm shrink-0 snap-start items-center gap-3.5 m3-card m3-glass-card p-4 text-left"
                    >
                      <span
                        className="flex size-tv-tile shrink-0 flex-col items-center justify-center rounded-tv-inner"
                        style={{ backgroundColor: `color-mix(in srgb, ${bandVar(h.band)} 20%, transparent)`, color: bandVar(h.band) }}
                      >
                        <MaterialIcon name="graphic_eq" filled className="tv-icon-lg" />
                        <span className="mono text-tv-caption font-semibold leading-none">{h.score}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-[var(--md-on-surface-variant)]">{timeAgo(h.at)}</span>
                        <span className="m3-label block truncate text-[var(--md-on-surface)]">{h.name}</span>
                        <span className="block truncate text-sm text-[var(--md-on-surface-variant)]">{h.bandLabel} · {h.score}/100</span>
                      </span>
                      <MaterialIcon name="chevron_right" className="shrink-0 text-[var(--md-outline)] tv-icon-md" />
                    </button>
                  ))
                )}
              </div>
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
                <MaterialIcon name="expand_more" className={cn("tv-icon-sm transition-transform", showTranscript && "rotate-180")} />
                Add a transcript <span className="font-normal text-[var(--md-outline)]">(optional — enables statement review and filler counts)</span>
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
                    className="w-full resize-y rounded-tv-inner border border-[var(--md-outline)] bg-transparent px-5 py-4 text-sm leading-relaxed text-[var(--md-on-surface)] outline-none transition focus:border-2 focus:border-[var(--md-primary)]"
                  />
                  <p className="mt-1.5 text-xs text-[var(--md-outline)]">Applies to the next clip. On the result screen, edit each statement and compare it with your sources.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {view === "result" && (
          <div className="animate-fade-up pt-4">
            {result ? (
              <ResultCard key={reviewSessionId} result={result} sourceName={sourceName} audioUrl={audioUrl} transcript={transcript} onReset={reset} />
            ) : (
              <div className="m3-card m3-glass-card mx-auto max-w-md px-6 py-12 text-center">
                <span className="mx-auto flex size-tv-tile items-center justify-center rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                  <MaterialIcon name="speed" className="tv-icon-lg" />
                </span>
                <h2 className="m3-title mt-4">No result yet</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
                  Listen to a voice or add a clip, then review its statements and evidence here.
                </p>
                <div className="mt-5 flex justify-center gap-2">
                  <button type="button" onClick={() => goView("listen")} className="m3-full bg-[var(--md-primary)] px-5 py-2.5 text-sm font-medium text-[var(--md-on-primary)] transition hover:brightness-110">
                    <MaterialIcon name="mic" filled className="mr-1.5 inline-block align-[-3px] tv-icon-sm" /> Listen
                  </button>
                  <button type="button" onClick={() => goView("media")} className="m3-full m3-state-hover border border-[var(--md-outline)] px-5 py-2.5 text-sm font-medium text-[var(--md-primary)]">
                    <MaterialIcon name="folder_open" className="mr-1.5 inline-block align-[-3px] tv-icon-sm" /> Add media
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
              TruthVoice organizes spoken statements and reviewer-supplied evidence; it does not determine a speaker’s intent. Acoustic stress patterns are shown separately and cannot verify whether a claim is true.
            </p>
          </div>
        )}
      </main>

      {/* ===== Floating bottom stack: dialogue pill + pill navigation bar ===== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-44" style={{ background: "var(--tv-scrim)" }} />
        <div className="mx-auto w-full max-w-3xl px-4">
          {dialogue.tone !== "idle" && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "pointer-events-auto flex items-center gap-3 rounded-full px-4 py-2.5",
              dialogue.tone === "error"
                ? "bg-[var(--md-error-container)] text-[var(--md-on-error-container)] ring-[var(--md-error)]/30"
                : "m3-glass text-[var(--md-on-surface)]"
            )}
            style={dialogueColor ? { color: dialogueColor } : undefined}
          >
            <span style={dialogueColor ? { color: dialogueColor } : undefined} className="flex shrink-0 items-center">{dialogue.icon}</span>
            <p className="min-w-0 flex-1 text-sm leading-snug line-clamp-2" title={dialogue.text}>{dialogue.text}</p>
            {dialogue.tone === "error" && (
              <button type="button" aria-label="Dismiss message" onClick={() => setError(null)} className="shrink-0 opacity-70 transition hover:opacity-100">
                <MaterialIcon name="close" className="tv-icon-sm" />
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

          )}

          {/* Navigation: collapsed to a small glass handle by default.
              Tap to expand the full pill bar; choosing a destination
              (or tapping the handle again) collapses it away. */}
          <div className="mt-2.5 flex justify-center">
            {!navOpen ? (
              <button
                type="button"
                onClick={() => setNavOpen(true)}
                aria-expanded={false}
                aria-label={`Open menu — currently on ${navItems.find((n) => n.id === view)?.label}`}
                className="m3-glass-strong m3-state-hover pointer-events-auto flex items-center gap-2 rounded-full py-2 pl-3 pr-4 text-[var(--md-on-surface)]"
              >
                <MaterialIcon name={navItems.find((n) => n.id === view)?.icon ?? "mic"} filled className="tv-icon-md text-[var(--md-primary)]" />
                <span className="text-sm font-medium">{navItems.find((n) => n.id === view)?.label}</span>
                <MaterialIcon name="expand_less" className="tv-icon-sm text-[var(--md-on-surface-variant)]" />
                {result && (
                  <span className="mono flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--md-error)] px-1.5 text-tv-caption font-semibold text-[var(--md-on-error)]">
                    {result.score}
                  </span>
                )}
              </button>
            ) : (
              <nav aria-label="Primary" className="m3-glass-strong animate-fade-up pointer-events-auto w-full max-w-xl rounded-full">
                <div className="grid grid-cols-4 px-2 py-1.5">
                  {navItems.map((item) => {
                    const active = view === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { goView(item.id); setNavOpen(false); }}
                        aria-current={active ? "page" : undefined}
                        className="group flex flex-col items-center gap-0.5 rounded-full py-1.5"
                      >
                        <span className="relative flex h-8 w-14 items-center justify-center">
                          <span
                            aria-hidden
                            className={cn(
                              "m3-full absolute inset-0 transition-all duration-300",
                              active ? "bg-[var(--md-secondary-container)] opacity-100" : "opacity-0 group-hover:bg-[var(--md-surface-container-highest)] group-hover:opacity-100"
                            )}
                          />
                          <MaterialIcon name={item.icon} filled={active} className={cn("relative tv-icon-lg transition-colors", active ? "text-[var(--md-on-secondary-container)]" : "text-[var(--md-on-surface-variant)]")} />
                          {item.badge && (
                            <span className="mono absolute right-0.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--md-error)] px-1 text-tv-caption font-semibold text-[var(--md-on-error)]">
                              {item.badge}
                            </span>
                          )}
                        </span>
                        <span className={cn("text-xs leading-none", active ? "font-medium text-[var(--md-primary)]" : "text-[var(--md-on-surface-variant)]")}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-center pb-1.5">
                  <button
                    type="button"
                    onClick={() => setNavOpen(false)}
                    aria-label="Collapse menu"
                    className="m3-full m3-state-hover flex items-center gap-1 px-3 py-1 text-xs font-medium text-[var(--md-on-surface-variant)]"
                  >
                    <MaterialIcon name="expand_more" className="tv-icon-xs" /> Hide
                  </button>
                </div>
              </nav>
            )}
          </div>
        </div>
      </div>

      {/* Settings dialog (M3) — opened from the floating gear */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center" role="dialog" aria-modal="true" aria-label="Settings" onClick={() => setShowSettings(false)}>
          <div className="m3-card m3-glass-strong animate-fade-up m-4 w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="m3-headline text-[var(--md-on-surface)]">Settings</h2>
              <button type="button" onClick={() => setShowSettings(false)} aria-label="Close settings" className="m3-full m3-state-hover flex size-tv-icon-btn items-center justify-center rounded-full text-[var(--md-on-surface-variant)]">
                <MaterialIcon name="close" className="tv-icon-lg" />
              </button>
            </div>

            <p className="m3-label mt-5 text-[var(--md-on-surface)]">Theme</p>
            <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Theme">
              {([
                { id: "light" as const, label: "Light", icon: "light_mode" },
                { id: "dark" as const, label: "Dark", icon: "dark_mode" },
              ]).map((opt) => {
                const selected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => { if (theme !== opt.id) toggleTheme?.(); }}
                    aria-pressed={selected}
                    className={cn(
                      "m3-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium transition",
                      selected
                        ? "bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]"
                        : "border border-[var(--md-outline)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)]"
                    )}
                  >
                    <MaterialIcon name={opt.icon} filled={selected} className="tv-icon-sm" /> {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--md-outline)]">Material Design 3 (Material You) color schemes. Your choice is saved on this device.</p>

            <div className="mt-5 flex items-start gap-3 rounded-tv-inner bg-[color-mix(in_srgb,var(--md-surface-container)_55%,transparent)] px-4 py-3 ring-1 ring-[var(--md-outline-variant)]/50">
              <MaterialIcon name="verified_user" className="mt-0.5 shrink-0 tv-icon-md text-[var(--md-primary)]" />
              <p className="text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
                <strong className="text-[var(--md-on-surface)]">Private by design.</strong> All analysis happens in your browser — no audio is ever uploaded.
              </p>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[var(--md-outline)]">
              TruthVoice reads vocal <em>stress</em> patterns only. Stress is not proof of lying — nerves, illness or an awkward question can look identical.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
