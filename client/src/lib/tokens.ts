/**
 * TypeScript mirror of the design tokens defined in client/src/index.css.
 * CSS is the single source of truth for DOM styling; this file exists only
 * for canvas/SVG code that cannot read CSS classes. Values here MUST match
 * the --tv-* / --md-* tokens in index.css. When a token changes, change both.
 *
 * Token groups:
 * - colour: --md-* roles + --tv-* score bands (read live via cssVar below)
 * - radius: --tv-radius-full/card/inner
 * - size:   --tv-size-* ladder (icon-btn 40, play 48, tile 56, listen 120)
 * - type:   --tv-text-* scale + icon steps 24/20/18/16
 * - shadow: --tv-shadow-1/2/3 (faint monochrome, 5-10% black)
 * - glass:  --tv-glass-* (blur 20px saturate 1.5, faint shadows)
 * - motion: --tv-ease-out, --tv-duration-fast/med/slow
 * - layout: --tv-content-max, --tv-bottom-reserve
 */

export const tokens = {
  radius: {
    full: "var(--tv-radius-full)",
    card: "var(--tv-radius-card)",
    inner: "var(--tv-radius-inner)",
  },
  size: {
    iconBtn: "var(--tv-size-icon-btn)",
    play: "var(--tv-size-play)",
    tile: "var(--tv-size-tile)",
    listenTarget: "var(--tv-size-listen-target)",
    listenIcon: "var(--tv-size-listen-icon)",
  },
  text: {
    display: "var(--tv-text-display)",
    hero: "var(--tv-text-hero)",
    headline: "var(--tv-text-headline)",
    title: "var(--tv-text-title)",
    body: "var(--tv-text-body)",
    label: "var(--tv-text-label)",
    caption: "var(--tv-text-caption)",
  },
  icon: { lg: 24, md: 20, sm: 18, xs: 16 },
  shadow: {
    1: "var(--tv-shadow-1)",
    2: "var(--tv-shadow-2)",
    3: "var(--tv-shadow-3)",
  },
  glass: {
    blur: "var(--tv-glass-blur)",
    shadow: "var(--tv-glass-shadow)",
  },
  motion: {
    easeOut: "var(--tv-ease-out)",
    fast: "var(--tv-duration-fast)",
    med: "var(--tv-duration-med)",
    slow: "var(--tv-duration-slow)",
  },
  layout: {
    contentMax: "var(--tv-content-max)",
    bottomReserve: "var(--tv-bottom-reserve)",
  },
  glow: { gauge: "var(--tv-glow-gauge)" },
  chart: { fontLabel: "10px", fontBody: "12px" },
  colour: {
    surface: "var(--md-surface)",
    onSurface: "var(--md-on-surface)",
    onSurfaceVariant: "var(--md-on-surface-variant)",
    outline: "var(--md-outline)",
    outlineVariant: "var(--md-outline-variant)",
    primary: "var(--md-primary)",
    calm: "var(--tv-calm)",
    mixed: "var(--tv-mixed)",
    elevated: "var(--tv-elevated)",
  },
} as const;

/** Resolve a CSS token to its live computed value (for canvas/SVG). */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Score-band colour token for a 0-100 stress score. */
export function scoreBandVar(score: number): string {
  return score <= 34 ? tokens.colour.calm : score <= 64 ? tokens.colour.mixed : tokens.colour.elevated;
}

/** Score-band colour token for a band name. */
export function bandVar(band: string): string {
  return band === "calm" ? tokens.colour.calm : band === "mixed" ? tokens.colour.mixed : tokens.colour.elevated;
}
