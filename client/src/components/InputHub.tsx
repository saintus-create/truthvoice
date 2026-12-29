import { useRef, useState } from "react";
import { MaterialIcon } from "@/components/MaterialIcon";
import { cn } from "@/lib/utils";

interface Props {
  onFile: (blob: Blob, name: string) => void;
  onSample: (kind: "calm" | "stressed") => void;
  busy: boolean;
  error: string | null;
  onClearError: () => void;
}

const ACCEPT = "audio/*,video/mp4,video/webm,video/quicktime,.mp3,.wav,.m4a,.ogg,.opus,.flac,.aac";

/**
 * Every neat way to provide media, in one tidy Material 3 panel:
 * drag & drop · browse · paste a link · paste from clipboard · samples.
 */
export function InputHub({ onFile, onSample, busy, error, onClearError }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const takeFiles = (files: FileList | File[] | null) => {
    const f = files?.[0];
    if (!f) return;
    onClearError();
    setUrlError(null);
    if (!f.type.startsWith("audio") && !f.type.startsWith("video") && !/\.(mp3|wav|m4a|ogg|opus|flac|aac|webm|mp4|mov)$/i.test(f.name)) {
      setUrlError(`“${f.name}” doesn't look like an audio file. Try an MP3, WAV, M4A or WebM clip.`);
      return;
    }
    onFile(f, f.name);
  };

  const loadUrl = async () => {
    const u = url.trim();
    if (!u) return;
    setUrlError(null); setNotice(null); setUrlBusy(true);
    try {
      const res = await fetch(u);
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const blob = await res.blob();
      if (!blob.type.startsWith("audio") && !blob.type.startsWith("video")) {
        throw new Error("That link didn't return an audio file.");
      }
      const name = decodeURIComponent(u.split("/").pop()?.split("?")[0] || "Audio from link");
      onFile(blob, name);
      setUrl("");
    } catch {
      setUrlError("Couldn't fetch audio from that link — the site may block cross-site downloads. Download the file first, then drag & drop it here.");
    } finally {
      setUrlBusy(false);
    }
  };

  const pasteClipboard = async () => {
    setUrlError(null); setNotice(null);
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("audio") || t.startsWith("video"));
        if (type) {
          const blob = await item.getType(type);
          onFile(blob, "Pasted from clipboard");
          return;
        }
      }
      setNotice("No audio on the clipboard yet — copy an audio file first, then try again (or just press Ctrl+V anywhere).");
    } catch {
      setNotice("Your browser wouldn't share the clipboard. Copy the audio, then press Ctrl+V anywhere on this page.");
    }
  };

  return (
    <section aria-label="Add audio another way" className="mx-auto w-full max-w-3xl">
      <div className="mb-3 flex items-center gap-3">
        <span className="h-px flex-1 bg-[var(--md-outline-variant)]" />
        <h2 className="m3-label uppercase tracking-wider text-[var(--md-on-surface-variant)]">Or provide media another way</h2>
        <span className="h-px flex-1 bg-[var(--md-outline-variant)]" />
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); takeFiles(e.dataTransfer.files); }}
        className={cn(
          "m3-card border-2 border-dashed p-5 transition-colors sm:p-6",
          dragOver
            ? "border-[var(--md-primary)] bg-[var(--md-primary-container)]/40"
            : "border-[var(--md-outline)] bg-[var(--md-surface-container-low)] hover:border-[var(--md-primary)]/70"
        )}
      >
        {/* Drop + browse */}
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]">
            <MaterialIcon name="cloud_upload" className="text-[28px]" />
          </span>
          <p className="m3-body text-[var(--md-on-surface)]">
            {dragOver ? "Drop it — we've got it." : <>Drag &amp; drop an audio file anywhere,<br className="hidden sm:block" /> or browse your device</>}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="m3-full m3-state-hover bg-[var(--md-secondary-container)] px-5 py-2.5 text-sm font-medium text-[var(--md-on-secondary-container)] transition hover:bg-[var(--md-surface-container-high)] disabled:opacity-50"
          >
            <MaterialIcon name="audio_file" className="mr-2 inline-block align-[-3px] text-[18px]" />
            Choose audio file
          </button>
          <p className="mono text-[11px] text-[var(--md-outline)]">MP3 · WAV · M4A · OGG · WebM · FLAC — video files work too, we just take the sound</p>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            aria-label="Choose an audio file"
            onChange={(e) => { takeFiles(e.target.files); e.target.value = ""; }}
          />
        </div>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-[var(--md-outline-variant)]" />
          <span className="mono text-[11px] uppercase tracking-wider text-[var(--md-outline)]">Link · Clipboard · Samples</span>
          <span className="h-px flex-1 bg-[var(--md-outline-variant)]" />
        </div>

        {/* Paste a link — M3 outlined text field */}
        <form onSubmit={(e) => { e.preventDefault(); void loadUrl(); }} className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="audio-url">Paste an audio link</label>
          <div className="relative flex-1">
            <MaterialIcon name="link" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[18px] text-[var(--md-on-surface-variant)]" />
            <input
              id="audio-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste a direct audio link — e.g. https://…/clip.mp3"
              className="h-12 w-full rounded-full border border-[var(--md-outline)] bg-transparent pl-11 pr-4 text-sm text-[var(--md-on-surface)] outline-none transition focus:border-2 focus:border-[var(--md-primary)]"
            />
          </div>
          <button
            type="submit"
            disabled={busy || urlBusy || !url.trim()}
            className="m3-full m3-elev-1 h-12 shrink-0 bg-[var(--md-primary)] px-6 text-sm font-medium text-[var(--md-on-primary)] transition hover:brightness-110 disabled:opacity-40"
          >
            {urlBusy ? <MaterialIcon name="progress_activity" className="animate-spin text-[18px]" /> : "Load link"}
          </button>
        </form>

        {/* Clipboard + samples — M3 outlined buttons */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => void pasteClipboard()}
            className="m3-full m3-state-hover flex flex-1 items-center justify-center gap-2 border border-[var(--md-outline)] px-4 py-2.5 text-sm font-medium text-[var(--md-primary)] disabled:opacity-50"
          >
            <MaterialIcon name="content_paste" className="text-[18px]" /> Paste from clipboard
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSample("calm")}
            className="m3-full m3-state-hover flex flex-1 items-center justify-center gap-2 border border-[var(--md-outline)] px-4 py-2.5 text-sm font-medium text-[var(--md-primary)] disabled:opacity-50"
          >
            <MaterialIcon name="science" className="text-[18px]" /> Try a calm sample
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSample("stressed")}
            className="m3-full m3-state-hover flex flex-1 items-center justify-center gap-2 border border-[var(--md-outline)] px-4 py-2.5 text-sm font-medium text-[var(--md-error)] disabled:opacity-50"
          >
            <MaterialIcon name="science" className="text-[18px] text-[var(--md-error)]" /> Try a stressed sample
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-[var(--md-on-surface-variant)]">
          Tip: copy an audio file in your file manager, then press <span className="mono rounded-md bg-[var(--md-surface-container-high)] px-1.5 py-0.5 text-[var(--md-on-surface-variant)]">Ctrl+V</span> anywhere on this page.
        </p>

        {(urlError || notice) && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[var(--md-tertiary-container)] px-4 py-3 text-sm text-[var(--md-on-tertiary-container)]" role="alert">
            <p className="flex-1">{urlError ?? notice}</p>
            <button type="button" aria-label="Dismiss" onClick={() => { setUrlError(null); setNotice(null); }} className="shrink-0 opacity-70 hover:opacity-100">
              <MaterialIcon name="close" className="text-[18px]" />
            </button>
          </div>
        )}
        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[var(--md-error-container)] px-4 py-3 text-sm text-[var(--md-on-error-container)]" role="alert">
            <p className="flex-1">{error}</p>
            <button type="button" aria-label="Dismiss error" onClick={onClearError} className="shrink-0 opacity-70 hover:opacity-100">
              <MaterialIcon name="close" className="text-[18px]" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
