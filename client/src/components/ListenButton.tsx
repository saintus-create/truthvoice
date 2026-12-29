import { Mic, Square } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  mode: "idle" | "listening" | "analyzing";
  elapsed: number;
  level: number; // 0..1 live mic level while listening
  onTap: () => void;
}

/**
 * The Shazam moment: one big pulsing button.
 * Idle  -> "Tap to listen" (records from the mic)
 * Listening -> animated EQ bars + expanding rings + timer, tap to stop
 * Analyzing -> breathing ring while the voice is processed on-device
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
            <span className="animate-ring absolute inset-0 rounded-full border-2 border-[#42d6c4]/50" />
            <span className="animate-ring-slow absolute inset-0 rounded-full border border-[#42d6c4]/35" style={{ animationDelay: "0.7s" }} />
            <span className="animate-ring absolute inset-0 rounded-full border border-[#42d6c4]/25" style={{ animationDelay: "1.4s" }} />
          </>
        )}
        <button
          type="button"
          onClick={onTap}
          disabled={analyzing}
          aria-label={listening ? "Stop recording and analyze" : "Tap to listen"}
          className={cn(
            "group relative z-10 flex h-44 w-44 flex-col items-center justify-center gap-2 rounded-full text-center shadow-[0_18px_60px_-12px_rgba(66,214,196,0.45)] transition-all duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#42d6c4]/60 sm:h-52 sm:w-52",
            listening
              ? "bg-gradient-to-br from-[#ff786f] to-[#e05252] shadow-[0_18px_60px_-12px_rgba(255,120,111,0.55)]"
              : "bg-gradient-to-br from-[#42d6c4] to-[#1fae9c] hover:scale-[1.03] active:scale-[0.98]",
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
                    className="eq-bar w-[5px] rounded-full bg-white"
                    style={{ height: `${14 + level * 26 * d}px`, animationDuration: `${0.55 + d * 0.5}s`, animationDelay: `${i * 0.09}s` }}
                  />
                ))}
              </span>
              <Square className="mt-1 h-6 w-6 fill-white text-white" />
              <span className="text-sm font-bold tracking-wide text-white">Tap to stop</span>
            </>
          ) : analyzing ? (
            <>
              <span className="flex h-8 items-end gap-[3px]" aria-hidden>
                {[0.7, 1, 0.55, 0.9, 0.6, 1, 0.75].map((d, i) => (
                  <span key={i} className="eq-bar w-[5px] rounded-full bg-white" style={{ height: `${16 * d}px`, animationDuration: `${0.7 + d * 0.4}s`, animationDelay: `${i * 0.1}s` }} />
                ))}
              </span>
              <span className="text-sm font-bold tracking-wide text-white">Analyzing voice…</span>
            </>
          ) : (
            <>
              <Mic className="h-11 w-11 text-white drop-shadow" />
              <span className="px-4 text-base font-bold leading-tight text-white">Tap to listen</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-2 h-6" aria-live="polite">
        {listening && (
          <p className="mono text-sm font-medium tabular-nums text-[#ff9d97]">
            Listening… {mm}:{ss} <span className="text-[#93a5b8]">· speak naturally, tap again when done</span>
          </p>
        )}
        {analyzing && <p className="text-sm text-[#93a5b8]">Reading pitch, tremor &amp; pacing — on your device, nothing is uploaded.</p>}
        {!listening && !analyzing && <p className="text-sm text-[#93a5b8]">Records your mic and reads vocal stress patterns in seconds.</p>}
      </div>
    </div>
  );
}
