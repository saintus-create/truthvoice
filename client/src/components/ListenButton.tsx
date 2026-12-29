import { MaterialIcon } from "@/components/MaterialIcon";
import { cn } from "@/lib/utils";

interface Props {
  mode: "idle" | "listening" | "analyzing";
  elapsed: number;
  level: number; // 0..1 live mic level while listening
  onTap: () => void;
}

/**
 * The centerpiece is a single bare glyph — no disc, no fill, no border.
 * The button itself is an invisible 120px tap target; only the icon and
 * label are visible, sitting directly on the background in every state:
 * - Idle: filled mic (48px) + "Listen".
 * - Listening: EQ bars + stop glyph + "Tap to stop", with soft expanding
 *   rings around the glyph (rings are the only decoration, and only here).
 * - Analyzing: spinning progress glyph + "Analyzing…".
 * Colour is monochrome chrome: on-surface ink, surface-variant labels.
 */
export function ListenButton({ mode, elapsed, level, onTap }: Props) {
  const listening = mode === "listening";
  const analyzing = mode === "analyzing";
  const mm = Math.floor(elapsed / 60);
  const ss = Math.floor(elapsed % 60).toString().padStart(2, "0");

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex size-40 items-center justify-center">
        {listening && (
          <>
            <span className="animate-ring absolute inset-6 rounded-full border border-[var(--md-on-surface)]/25" />
            <span className="animate-ring-slow absolute inset-6 rounded-full border border-[var(--md-on-surface)]/15" style={{ animationDelay: "0.7s" }} />
            <span className="animate-ring absolute inset-6 rounded-full border border-[var(--md-on-surface)]/10" style={{ animationDelay: "1.4s" }} />
          </>
        )}
        <button
          type="button"
          onClick={onTap}
          disabled={analyzing}
          aria-label={listening ? "Stop recording and analyze" : "Tap to listen"}
          className={cn(
            "relative z-10 flex size-tv-listen flex-col items-center justify-center gap-1.5 rounded-full text-center text-[var(--md-on-surface)] transition-transform duration-[var(--tv-duration-med)] ease-tv-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-on-surface)]/40",
            analyzing ? "animate-breathe cursor-wait" : "hover:scale-105 active:scale-95"
          )}
          style={listening ? { transform: `scale(${1 + level * 0.04})` } : undefined}
        >
          {listening ? (
            <>
              <span className="flex h-11 items-end gap-[4px]" aria-hidden>
                {[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.95].map((d, i) => (
                  <span
                    key={i}
                    className="eq-bar w-[6px] rounded-full bg-current"
                    style={{ height: `${20 + level * 32 * d}px`, animationDuration: `${0.55 + d * 0.5}s`, animationDelay: `${i * 0.09}s` }}
                  />
                ))}
              </span>
              <MaterialIcon name="stop" filled className="tv-icon-lg mt-1.5" />
              <span className="m3-label">Tap to stop</span>
            </>
          ) : analyzing ? (
            <>
              <MaterialIcon name="progress_activity" className="tv-icon-lg animate-spin" />
              <span className="m3-label mt-1">Analyzing…</span>
            </>
          ) : (
            <>
              <MaterialIcon name="mic" filled className="text-[var(--tv-size-listen-icon)]" />
              <span className="m3-label">Listen</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-1 w-full text-center" aria-live="polite">
        {listening && (
          <p className="mono text-sm font-medium tabular-nums text-[var(--md-on-surface)]">
            {mm}:{ss} <span className="text-[var(--md-on-surface-variant)]">· tap again to analyze</span>
          </p>
        )}
        {analyzing && <p className="mx-auto max-w-xs text-sm text-[var(--md-on-surface-variant)]">Reading pitch, tremor &amp; pacing — on your device, nothing is uploaded.</p>}
        {!listening && !analyzing && <p className="mx-auto max-w-xs text-sm text-[var(--md-on-surface-variant)]">Records your mic and reads vocal stress patterns in seconds.</p>}
      </div>
    </div>
  );
}
