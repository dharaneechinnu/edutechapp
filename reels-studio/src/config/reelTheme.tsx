import React, { createContext, useContext } from "react";
import { colors } from "./theme";

/**
 * A reel's look: backdrop, floor pattern, overhead effect and the
 * characters' colours. Every reel picks one in reel.json ("theme": "ocean"),
 * so each video has its own palette while the scenes stay the same code.
 */
export type ReelTheme = {
  id: string;
  /** Backdrop gradient, top → middle → bottom. */
  bg: [string, string, string];
  /** Colour of the floor pattern, the drifting text and the vignette tint. */
  floorColor: string;
  floor: "grid" | "dots" | "lines" | "hex" | "none";
  /** What drifts in the air: code snippets, stars, bokeh lights or falling glyphs. */
  sky: "code" | "stars" | "bokeh" | "rain";
  /** Particle colours. */
  particles: string[];
  /** Glow blobs used when a scene doesn't ask for its own. */
  hueA: string;
  hueB: string;
  arjun: {
    /** Hoodie gradient (light, dark) and collar/string colour. */
    hoodie: [string, string];
    trim: string;
    /** Glasses frame. */
    frames: string;
    /** Name tag / bubble colour. */
    tag: string;
  };
  tokki: {
    /** Head shell gradient (light, dark), body gradient, arm/ear accents. */
    shell: [string, string];
    body: [string, string];
    accent: [string, string];
    /** Eyes, mouth, antenna, chest light. */
    glow: string;
    /** Face screen. */
    face: string;
    tag: string;
  };
};

export const THEMES: Record<string, ReelTheme> = {
  neon: {
    id: "neon",
    bg: [colors.bgDeep, colors.bg, colors.navy],
    floorColor: colors.purple,
    floor: "grid",
    sky: "code",
    particles: [colors.violet, colors.sky, colors.cyan, colors.pink],
    hueA: colors.purple,
    hueB: colors.blue,
    arjun: { hoodie: ["#6A5AF0", "#2E2690"], trim: "#241D78", frames: "#1D1B33", tag: colors.amber },
    tokki: { shell: ["#F4F2FF", "#B7B1F2"], body: ["#E9E6FF", "#9C93EC"], accent: [colors.purple, colors.blue], glow: colors.cyan, face: colors.bg, tag: colors.cyan },
  },
  ember: {
    id: "ember",
    bg: ["#0B0306", "#1A0610", "#2E0D16"],
    floorColor: "#F97316",
    floor: "lines",
    sky: "bokeh",
    particles: ["#F97316", "#FBBF24", "#FB7185"],
    hueA: "#F97316",
    hueB: "#BE123C",
    arjun: { hoodie: ["#14B8A6", "#0F5F5A"], trim: "#0B4440", frames: "#1D1B33", tag: "#2DD4BF" },
    tokki: { shell: ["#FFF4EC", "#F5C9A8"], body: ["#FFE8D6", "#E8A57A"], accent: ["#F97316", "#DC2626"], glow: "#FBBF24", face: "#1A0610", tag: "#FBBF24" },
  },
  forest: {
    id: "forest",
    bg: ["#020A07", "#04150F", "#0A2A1E"],
    floorColor: "#34D399",
    floor: "dots",
    sky: "bokeh",
    particles: ["#34D399", "#A3E635", "#FDE68A"],
    hueA: "#10B981",
    hueB: "#65A30D",
    arjun: { hoodie: ["#EAB308", "#8A6A05"], trim: "#6B5204", frames: "#1D1B33", tag: "#FACC15" },
    tokki: { shell: ["#F0FFF8", "#A7E8CC"], body: ["#E3FBEF", "#7DD3AE"], accent: ["#059669", "#0D9488"], glow: "#34D399", face: "#04150F", tag: "#34D399" },
  },
  ocean: {
    id: "ocean",
    bg: ["#01060F", "#031A33", "#06345A"],
    floorColor: "#22D3EE",
    floor: "lines",
    sky: "bokeh",
    particles: ["#22D3EE", "#7DD3FC", "#E0F2FE"],
    hueA: "#0EA5E9",
    hueB: "#14B8A6",
    arjun: { hoodie: ["#FB7185", "#9F1239"], trim: "#7F1D3A", frames: "#1D1B33", tag: "#FB7185" },
    tokki: { shell: ["#F0FAFF", "#A5D8F3"], body: ["#E0F4FF", "#7CC4EA"], accent: ["#0284C7", "#0E7490"], glow: "#22D3EE", face: "#031A33", tag: "#22D3EE" },
  },
  diner: {
    id: "diner",
    bg: ["#0C020F", "#1F0526", "#3B0A3A"],
    floorColor: "#F472B6",
    floor: "grid",
    sky: "bokeh",
    particles: ["#F472B6", "#FDE047", "#C084FC"],
    hueA: "#EC4899",
    hueB: "#F59E0B",
    arjun: { hoodie: ["#2DD4BF", "#0F766E"], trim: "#115E59", frames: "#3B0A3A", tag: "#5EEAD4" },
    tokki: { shell: ["#FFF0F7", "#F5B5D5"], body: ["#FFE4F1", "#E98BBE"], accent: ["#DB2777", "#9333EA"], glow: "#F472B6", face: "#1F0526", tag: "#F472B6" },
  },
  terminal: {
    id: "terminal",
    bg: ["#010402", "#040D07", "#0A1C10"],
    floorColor: "#4ADE80",
    floor: "grid",
    sky: "rain",
    particles: ["#4ADE80", "#A3E635"],
    hueA: "#16A34A",
    hueB: "#F05032",
    arjun: { hoodie: ["#F05032", "#8C2414"], trim: "#6B1B0F", frames: "#111111", tag: "#FB923C" },
    tokki: { shell: ["#E5E7EB", "#9CA3AF"], body: ["#D1D5DB", "#6B7280"], accent: ["#374151", "#16A34A"], glow: "#A3E635", face: "#040D07", tag: "#A3E635" },
  },
  cosmos: {
    id: "cosmos",
    bg: ["#04010D", "#12062B", "#2A0C4A"],
    floorColor: "#C084FC",
    floor: "none",
    sky: "stars",
    particles: ["#C084FC", "#F0ABFC", "#FFFFFF"],
    hueA: "#A855F7",
    hueB: "#EC4899",
    arjun: { hoodie: ["#F472B6", "#9D174D"], trim: "#831843", frames: "#1D1B33", tag: "#F472B6" },
    tokki: { shell: ["#FAF5FF", "#D8B4FE"], body: ["#F3E8FF", "#C4A1F5"], accent: ["#7C3AED", "#DB2777"], glow: "#E879F9", face: "#12062B", tag: "#E879F9" },
  },
  steel: {
    id: "steel",
    bg: ["#03060B", "#0A1424", "#13263D"],
    floorColor: "#38BDF8",
    floor: "hex",
    sky: "code",
    particles: ["#38BDF8", "#34D399", "#E2E8F0"],
    hueA: "#0EA5E9",
    hueB: "#10B981",
    arjun: { hoodie: ["#22C55E", "#15803D"], trim: "#14532D", frames: "#1D1B33", tag: "#4ADE80" },
    tokki: { shell: ["#F1F5F9", "#B6C6DA"], body: ["#E2E8F0", "#94A3B8"], accent: ["#0369A1", "#0F766E"], glow: "#38BDF8", face: "#0A1424", tag: "#38BDF8" },
  },
  sunset: {
    id: "sunset",
    bg: ["#0A0502", "#1F0F04", "#3A1A06"],
    floorColor: "#FBBF24",
    floor: "dots",
    sky: "code",
    particles: ["#FBBF24", "#FB923C", "#FDE68A"],
    hueA: "#F59E0B",
    hueB: "#EF4444",
    arjun: { hoodie: ["#3B82F6", "#1E3A8A"], trim: "#1E3A8A", frames: "#1D1B33", tag: "#60A5FA" },
    tokki: { shell: ["#FFFBEB", "#FCD989"], body: ["#FEF3C7", "#F2C14E"], accent: ["#D97706", "#B45309"], glow: "#FBBF24", face: "#1F0F04", tag: "#FBBF24" },
  },
  vault: {
    id: "vault",
    bg: ["#070103", "#170409", "#2B0712"],
    floorColor: "#FB7185",
    floor: "hex",
    sky: "rain",
    particles: ["#FB7185", "#FDA4AF", "#94A3B8"],
    hueA: "#E11D48",
    hueB: "#64748B",
    arjun: { hoodie: ["#64748B", "#1E293B"], trim: "#0F172A", frames: "#0F172A", tag: "#CBD5E1" },
    tokki: { shell: ["#F8FAFC", "#CBD5E1"], body: ["#E2E8F0", "#94A3B8"], accent: ["#9F1239", "#475569"], glow: "#FB7185", face: "#170409", tag: "#FB7185" },
  },
};

const ThemeCtx = createContext<ReelTheme>(THEMES.neon);

export const ReelThemeProvider: React.FC<{ theme?: string; children: React.ReactNode }> = ({ theme, children }) => (
  <ThemeCtx.Provider value={THEMES[theme ?? "neon"] ?? THEMES.neon}>{children}</ThemeCtx.Provider>
);

export const useReelTheme = () => useContext(ThemeCtx);
