import { MaterialIcon } from "@/components/MaterialIcon";
import { cn } from "@/lib/utils";

interface Props {
  mode: "idle" | "listening" | "analyzing";
  elapsed: number;
  level: number; // 0..1 live mic level while listening
  onTap: () => void;
}

/**
 * The centerpiece is one shape at one size in every state — a circle
 * (the same "full" shape as every other button in the app):
 * - Idle: frosted glass circle with mic + label.
 * - Listening: primary glass circle with EQ bars (Shazam turns blue
 *   while listening; here it's Material primary).
 * - Analyzing: same circle, breathing, with a spinning progress glyph.
 * Expanding tonal rings echo the circle.
 */
export function ListenButton({ mode, elapsed, level, onTap }: Props) {
  const listening = mode === "listening";
  const analyzing = mode === "analyzing";
  const mm = Math.floor(elapsed / 60);
  const ss = Math.floor(elapsed % 60).toString().padStart(2, "0");

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-52 w-52 items-center justify-center">
        {(listening || analyzing) && (
          <>
            <span className="animate-ring absolute inset-3 rounded-full border-2 border-[var(--md-primary)]/40" />
            <span className="animate-ring-slow absolute inset-3 rounded-full border border-[var(--md-primary)]/25" style={{ animationDelay: "0.7s" }} />
            <span className="animate-ring absolute inset-3 rounded-full border border-[var(--md-primary)]/15" style={{ animationDelay: "1.4s" }} />
          </>
        )}
        <button
          type="button"
          onClick={onTap}
          disabled={analyzing}
          aria-label={listening ? "Stop recording and analyze" : "Tap to listen"}
          className={cn(
            "relative z-10 flex h-44 w-44 flex-col items-center justify-center gap-1 rounded-full text-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--md-primary)]/50",
            !listening && !analyzing ? "hover:scale-[1.03] active:scale-[0.97]" : "",
            listening
              ? "m3-glass-primary text-[var(--md-on-primary)]"
              : analyzing
                ? "animate-breathe cursor-wait bg-[color-mix(in_srgb,var(--md-primary-container)_82%,transparent)] text-[var(--md-on-primary-container)] backdrop-blur-xl shadow-[inset_0_1px_0_0_rgb(255_255_255/0.12),0_18px_48px_rgb(0_0_0/0.28)]"
                : "m3-glass-disc text-[var(--md-on-surface)]"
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
              <MaterialIcon name="stop" filled size={24} className="mt-1.5" />
              <span className="m3-label">Tap to stop</span>
            </>
          ) : analyzing ? (
            <>
              <MaterialIcon name="progress_activity" size={44} className="animate-spin" />
              <span className="m3-label mt-1">Analyzing…</span>
            </>
          ) : (
            <>
              <MaterialIcon name="mic" filled size={64} />
              <span className="m3-label">Listen</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-1 w-full text-center" aria-live="polite">
        {listening && (
          <p className="mono text-sm font-medium tabular-nums text-[var(--md-primary)]">
            {mm}:{ss} <span className="text-[var(--md-on-surface-variant)]">· tap again to analyze</span>
          </p>
        )}
        {analyzing && <p className="mx-auto max-w-xs text-sm text-[var(--md-on-surface-variant)]">Reading pitch, tremor &amp; pacing — on your device, nothing is uploaded.</p>}
        {!listening && !analyzing && <p className="mx-auto max-w-xs text-sm text-[var(--md-on-surface-variant)]">Records your mic and reads vocal stress patterns in seconds.</p>}
      </div>
    </div>
  );
}
