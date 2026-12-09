/** One visual language for every reel: dark navy, purple and blue neon. */
export const colors = {
  bg: "#050816",
  bgDeep: "#03040F",
  navy: "#0B1238",
  navyLight: "#141C52",
  purple: "#8B5CF6",
  violet: "#A78BFA",
  blue: "#3B82F6",
  sky: "#60A5FA",
  cyan: "#22D3EE",
  pink: "#F472B6",
  green: "#34D399",
  amber: "#FBBF24",
  red: "#FB7185",
  text: "#EEF0FF",
  muted: "#A3ABDF",
  dim: "#5D6699",
  panel: "rgba(17, 24, 74, 0.72)",
  panelBorder: "rgba(139, 92, 246, 0.55)",
} as const;

/** Colours used to tell tokens apart. */
export const tokenPalette = [
  colors.purple,
  colors.blue,
  colors.cyan,
  colors.pink,
  colors.green,
  colors.amber,
  colors.violet,
  colors.sky,
] as const;

export const fonts = {
  sans: "Inter, 'Helvetica Neue', Arial, sans-serif",
  mono: "'JetBrains Mono', 'DejaVu Sans Mono', monospace",
} as const;

export const gradients = {
  brand: `linear-gradient(100deg, ${colors.violet} 0%, ${colors.sky} 55%, ${colors.cyan} 100%)`,
  warm: `linear-gradient(100deg, ${colors.pink} 0%, ${colors.violet} 100%)`,
} as const;

export const glow = (color: string, strength = 1) =>
  `0 0 ${18 * strength}px ${color}, 0 0 ${48 * strength}px ${color}66`;
