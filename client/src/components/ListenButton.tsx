import { MaterialIcon } from "@/components/MaterialIcon";
import { cn } from "@/lib/utils";

interface Props {
  mode: "idle" | "listening" | "analyzing";
  elapsed: number;
  level: number; // 0..1 live mic level while listening
  onTap: () => void;
}

/**
 * The Shazam moment, in Material 3 clothing:
 * one huge circular disc button, centered and alone.
 * Idle -> surface-container disc, bold mic glyph.
 * Listening -> primary disc with EQ bars (Shazam turns blue while listening).
 * Analyzing -> breathing primary-container disc.
 */
export function ListenButton({ mode, elapsed, level, onTap }: Props) {
  const listening = mode === "listening";
  const analyzing = mode === "analyzing";
  const mm = Math.floor(elapsed / 60);
  const ss = Math.floor(elapsed % 60).toString().padStart(2, "0");

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
        {(listening || analyzing) && (
          <>
            <span className="animate-ring absolute inset-0 rounded-full border-2 border-[var(--md-primary)]/45" />
            <span className="animate-ring-slow absolute inset-0 rounded-full border border-[var(--md-primary)]/30" style={{ animationDelay: "0.7s" }} />
            <span className="animate-ring absolute inset-0 rounded-full border border-[var(--md-primary)]/20" style={{ animationDelay: "1.4s" }} />
          </>
        )}
        <button
          type="button"
          onClick={onTap}
          disabled={analyzing}
          aria-label={listening ? "Stop recording and analyze" : "Tap to listen"}
          className={cn(
            "m3-elev-3 relative z-10 flex h-56 w-56 flex-col items-center justify-center gap-1 rounded-full text-center transition-all duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--md-primary)]/50 sm:h-72 sm:w-72",
            listening
              ? "bg-[var(--md-primary)] text-[var(--md-on-primary)]"
              : analyzing
                ? "animate-breathe cursor-wait bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]"
                : "bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] ring-1 ring-[var(--md-outline-variant)] hover:scale-[1.02] active:scale-[0.985]"
          )}
          style={listening ? { transform: `scale(${1 + level * 0.04})` } : undefined}
        >
          {listening ? (
            <>
              <span className="flex h-14 items-end gap-[5px]" aria-hidden>
                {[0.9, 0.5, 1, 0.65, 0.85, 0.45, 0.95].map((d, i) => (
                  <span
                    key={i}
                    className="eq-bar w-[7px] rounded-full bg-current"
                    style={{ height: `${26 + level * 40 * d}px`, animationDuration: `${0.55 + d * 0.5}s`, animationDelay: `${i * 0.09}s` }}
                  />
                ))}
              </span>
              <MaterialIcon name="stop" filled size={30} className="mt-2" />
              <span className="m3-label">Tap to stop</span>
            </>
          ) : analyzing ? (
            <>
              <span className="flex h-14 items-end gap-[5px]" aria-hidden>
                {[0.7, 1, 0.55, 0.9, 0.6, 1, 0.75].map((d, i) => (
                  <span key={i} className="eq-bar w-[7px] rounded-full bg-current" style={{ height: `${28 * d}px`, animationDuration: `${0.7 + d * 0.4}s`, animationDelay: `${i * 0.1}s` }} />
                ))}
              </span>
              <span className="m3-label mt-2">Analyzing voice…</span>
            </>
          ) : (
            <MaterialIcon name="mic" filled size={96} />
          )}
        </button>
      </div>

      <div className="mt-3 h-6 w-full text-center" aria-live="polite">
        {listening && (
          <p className="mono text-sm font-medium tabular-nums text-[var(--md-primary)]">
            {mm}:{ss} <span className="text-[var(--md-on-surface-variant)]">· tap the disc again to analyze</span>
          </p>
        )}
        {analyzing && <p className="text-sm text-[var(--md-on-surface-variant)]">Reading pitch, tremor &amp; pacing — on your device, nothing is uploaded.</p>}
        {!listening && !analyzing && <p className="text-sm text-[var(--md-on-surface-variant)]">Records your mic and reads vocal stress patterns in seconds.</p>}
      </div>
    </div>
  );
}
