import { useRef, useState } from "react";
import { ClipboardPaste, FileAudio, FlaskConical, Link2, Loader2, UploadCloud, X } from "lucide-react";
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
 * Every neat way to provide media, in one tidy panel:
 * drag & drop · browse · paste a link · paste from clipboard · samples.
 * (Live recording is the big button above; dropping works anywhere on the page.)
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
        <span className="h-px flex-1 bg-[#26334d]" />
        <h2 className="text-sm font-semibold tracking-wide text-[#93a5b8]">OR PROVIDE MEDIA ANOTHER WAY</h2>
        <span className="h-px flex-1 bg-[#26334d]" />
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); takeFiles(e.dataTransfer.files); }}
        className={cn(
          "rounded-3xl border-2 border-dashed bg-[#151c2c]/80 p-5 transition-colors sm:p-6",
          dragOver ? "border-[#42d6c4] bg-[#42d6c4]/10" : "border-[#2c3d5c] hover:border-[#3d547c]"
        )}
      >
        {/* Drop + browse */}
        <div className="flex flex-col items-center gap-3 text-center">
          <UploadCloud className={cn("h-9 w-9 transition-colors", dragOver ? "text-[#42d6c4]" : "text-[#42d6c4]/80")} />
          <p className="text-[15px] text-[#d7e2ee]">
            {dragOver ? "Drop it — we've got it." : <>Drag &amp; drop an audio file anywhere,<br className="hidden sm:block" /> or browse your device</>}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="rounded-full bg-[#1e2b47] px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-[#33496e] transition hover:bg-[#27385c] disabled:opacity-50"
          >
            <FileAudio className="mr-2 inline h-4 w-4 text-[#42d6c4]" />
            Choose audio file
          </button>
          <p className="mono text-[11px] text-[#64788f]">MP3 · WAV · M4A · OGG · WebM · FLAC — video files work too, we just take the sound</p>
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
          <span className="h-px flex-1 bg-[#26334d]" />
          <span className="mono text-[11px] text-[#64788f]">LINK · CLIPBOARD · SAMPLES</span>
          <span className="h-px flex-1 bg-[#26334d]" />
        </div>

        {/* Paste a link */}
        <form
          onSubmit={(e) => { e.preventDefault(); void loadUrl(); }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label className="sr-only" htmlFor="audio-url">Paste an audio link</label>
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64788f]" />
            <input
              id="audio-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste a direct audio link — e.g. https://…/clip.mp3"
              className="h-11 w-full rounded-full border border-[#2c3d5c] bg-[#0d1420] pl-10 pr-4 text-sm text-white outline-none transition focus:border-[#42d6c4] focus:ring-2 focus:ring-[#42d6c4]/40"
            />
          </div>
          <button
            type="submit"
            disabled={busy || urlBusy || !url.trim()}
            className="h-11 shrink-0 rounded-full bg-[#42d6c4] px-5 text-sm font-bold text-[#06231f] transition hover:bg-[#5ce3d2] disabled:opacity-40"
          >
            {urlBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Load link"}
          </button>
        </form>

        {/* Clipboard + samples */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => void pasteClipboard()}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[#2c3d5c] bg-[#1c2740] px-4 py-2.5 text-sm font-semibold text-[#d7e2ee] transition hover:bg-[#243354] disabled:opacity-50"
          >
            <ClipboardPaste className="h-4 w-4 text-[#42d6c4]" /> Paste from clipboard
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSample("calm")}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[#2c3d5c] bg-[#1c2740] px-4 py-2.5 text-sm font-semibold text-[#d7e2ee] transition hover:bg-[#243354] disabled:opacity-50"
          >
            <FlaskConical className="h-4 w-4 text-[#42d6c4]" /> Try a calm sample
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onSample("stressed")}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[#2c3d5c] bg-[#1c2740] px-4 py-2.5 text-sm font-semibold text-[#d7e2ee] transition hover:bg-[#243354] disabled:opacity-50"
          >
            <FlaskConical className="h-4 w-4 text-[#ff786f]" /> Try a stressed sample
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-[#64788f]">
          Tip: copy an audio file in your file manager, then press <span className="mono rounded bg-[#1c2740] px-1.5 py-0.5 text-[#93a5b8]">Ctrl+V</span> anywhere on this page.
        </p>

        {(urlError || notice) && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#ffb454]/40 bg-[#ffb454]/10 px-4 py-3 text-sm text-[#ffd9a3]" role="alert">
            <p className="flex-1">{urlError ?? notice}</p>
            <button type="button" aria-label="Dismiss" onClick={() => { setUrlError(null); setNotice(null); }} className="shrink-0 opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#ff786f]/40 bg-[#ff786f]/10 px-4 py-3 text-sm text-[#ffb4ae]" role="alert">
            <p className="flex-1">{error}</p>
            <button type="button" aria-label="Dismiss error" onClick={onClearError} className="shrink-0 opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
