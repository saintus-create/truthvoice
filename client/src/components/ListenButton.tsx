import { MaterialIcon } from "@/components/MaterialIcon";
import { cn } from "@/lib/utils";

interface Props {
  mode: "idle" | "listening" | "analyzing";
  elapsed: number;
  level: number; // 0..1 live mic level while listening
  onTap: () => void;
}

/**
 * The Shazam moment, in Material Design 3 language:
 * a large pill FAB (primary container) that becomes an error-container
 * stop control while listening, with expanding tonal rings.
 */
export function ListenButton({ mode, elapsed, level, onTap }: Props) {
  const listening = mode === "listening";
  const analyzing = mode === "analyzing";
  const mm = Math.floor(elapsed / 60);
  const ss = Math.floor(elapsed % 60).toString().padStart(2, "0");

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
        {(listening || analyzing) && (
          <>
            <span className="animate-ring absolute inset-0 rounded-full border-2 border-[var(--md-primary)]/40" />
            <span className="animate-ring-slow absolute inset-0 rounded-full border border-[var(--md-primary)]/25" style={{ animationDelay: "0.7s" }} />
            <span className="animate-ring absolute inset-0 rounded-full border border-[var(--md-primary)]/15" style={{ animationDelay: "1.4s" }} />
          </>
        )}
        <button
          type="button"
          onClick={onTap}
          disabled={analyzing}
          aria-label={listening ? "Stop recording and analyze" : "Tap to listen"}
          className={cn(
            "m3-elev-3 relative z-10 flex h-44 w-44 flex-col items-center justify-center gap-2 rounded-full text-center transition-all duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--md-primary)]/50 sm:h-52 sm:w-52",
            listening
              ? "bg-[var(--md-error-container)] text-[var(--md-on-error-container)]"
              : "bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] hover:scale-[1.03] active:scale-[0.98]",
            analyzing && "animate-breathe cursor-wait"
          )}
          style={listening ? { transform: `scale(${1 + level * 0.05})` } : undefined}
        >
          {listening ? (
            <>
              <span className="flex h-8 items-end gap-[3px]" aria-hidden>
                {[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.95].map((d, i) => (
                  <span
                    key={i}
                    className="eq-bar w-[5px] rounded-full bg-current"
                    style={{ height: `${14 + level * 26 * d}px`, animationDuration: `${0.55 + d * 0.5}s`, animationDelay: `${i * 0.09}s` }}
                  />
                ))}
              </span>
              <MaterialIcon name="stop" filled size={28} className="mt-1" />
              <span className="m3-label">Tap to stop</span>
            </>
          ) : analyzing ? (
            <>
              <span className="flex h-8 items-end gap-[3px]" aria-hidden>
                {[0.7, 1, 0.55, 0.9, 0.6, 1, 0.75].map((d, i) => (
                  <span key={i} className="eq-bar w-[5px] rounded-full bg-current" style={{ height: `${16 * d}px`, animationDuration: `${0.7 + d * 0.4}s`, animationDelay: `${i * 0.1}s` }} />
                ))}
              </span>
              <span className="m3-label">Analyzing voice…</span>
            </>
          ) : (
            <>
              <MaterialIcon name="mic" filled size={56} />
              <span className="m3-label px-4">Tap to listen</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-2 h-6" aria-live="polite">
        {listening && (
          <p className="mono text-sm font-medium tabular-nums text-[var(--tv-elevated)]">
            Listening… {mm}:{ss} <span className="text-[var(--md-on-surface-variant)]">· speak naturally, tap again when done</span>
          </p>
        )}
        {analyzing && <p className="text-sm text-[var(--md-on-surface-variant)]">Reading pitch, tremor &amp; pacing — on your device, nothing is uploaded.</p>}
        {!listening && !analyzing && <p className="text-sm text-[var(--md-on-surface-variant)]">Records your mic and reads vocal stress patterns in seconds.</p>}
      </div>
    </div>
  );
}
