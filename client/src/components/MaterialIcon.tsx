import { cn } from "@/lib/utils";

/**
 * Official Google Material Symbols (the icon font shipped with Material
 * Design 3, same set used in Gmail / Android / Shazam-style Google apps).
 * Usage: <MaterialIcon name="mic" /> — ligature text renders as the glyph.
 * Filled variant via `filled` (FILL axis), weight/size via className
 * (font-size controls size; inherits currentColor like any icon).
 */
export function MaterialIcon({
  name,
  filled = false,
  size,
  className,
  ariaHidden = true,
}: {
  name: string;
  filled?: boolean;
  /** Explicit pixel size — wins over Tailwind text-size classes. */
  size?: number;
  className?: string;
  ariaHidden?: boolean;
}) {
  return (
    <span
      aria-hidden={ariaHidden}
      className={cn("material-symbols-rounded select-none leading-none", className)}
      style={{
        fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 24`,
        ...(size ? { fontSize: size } : {}),
      }}
    >
      {name}
    </span>
  );
}
