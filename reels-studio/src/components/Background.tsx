import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { random01 } from "../animations";
import { useReelTheme, type ReelTheme } from "../config/reelTheme";
import { FullBleed } from "../config/safeZone";
import { fonts } from "../config/theme";
import { FloatingCode } from "./FloatingCode";
import { Particles } from "./Particles";

type Props = {
  /** Accent colours of the two moving light blobs (the scene's mood). */
  hueA?: string;
  hueB?: string;
  showGrid?: boolean;
  /** Show the theme's overhead effect (code, stars, bokeh or glyph rain). */
  showCode?: boolean;
};

const hexTile = (color: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='104' height='180' viewBox='0 0 104 180'><path d='M52 0 L104 30 L104 90 L52 120 L0 90 L0 30 Z M52 120 L52 180' fill='none' stroke='${color}' stroke-opacity='0.45' stroke-width='3'/></svg>`,
  )}")`;

const floorImage = (t: ReelTheme): { image: string; size: string } => {
  const c = t.floorColor;
  switch (t.floor) {
    case "dots":
      return { image: `radial-gradient(circle, ${c}AA 0 5px, transparent 6px)`, size: "70px 70px" };
    case "lines":
      return { image: `linear-gradient(${c}66 3px, transparent 3px)`, size: "100% 70px" };
    case "hex":
      return { image: hexTile(c), size: "104px 180px" };
    default:
      return { image: `linear-gradient(${c}55 2px, transparent 2px), linear-gradient(90deg, ${c}55 2px, transparent 2px)`, size: "90px 90px" };
  }
};

/** Twinkling star field. */
const Stars: React.FC<{ color: string }> = ({ color }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const stars = useMemo(() => new Array(90).fill(0).map((_, i) => ({ x: random01(i * 7 + 1) * width, y: random01(i * 11 + 3) * height * 0.8, r: 1 + random01(i * 13) * 2.6, t: random01(i * 17) * 60 })), [width, height]);
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={i % 5 === 0 ? color : "#fff"} opacity={0.35 + 0.65 * Math.abs(Math.sin((frame + s.t) / 18))} />
      ))}
    </svg>
  );
};

/** Big soft out-of-focus lights drifting slowly. */
const Bokeh: React.FC<{ palette: string[] }> = ({ palette }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill>
      {new Array(14).fill(0).map((_, i) => {
        const size = 60 + random01(i * 5 + 2) * 160;
        const x = random01(i * 9 + 4) * width + Math.sin((frame + i * 40) / 90) * 40;
        const y = ((random01(i * 3 + 8) * height - frame * (0.2 + random01(i) * 0.4)) % height + height) % height;
        const c = palette[i % palette.length];
        return <div key={i} style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: "50%", background: `radial-gradient(circle, ${c}40 0%, ${c}18 55%, transparent 70%)`, border: `2px solid ${c}22` }} />;
      })}
    </AbsoluteFill>
  );
};

const GLYPHS = "01ABCDEF0123456789{}<>#$";

/** Faint falling columns of characters. */
const Rain: React.FC<{ color: string }> = ({ color }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const cols = 16;
  return (
    <AbsoluteFill style={{ opacity: 0.22 }}>
      {new Array(cols).fill(0).map((_, c) => {
        const speed = 2 + random01(c * 7) * 3;
        const len = 8 + Math.floor(random01(c * 3) * 10);
        const head = ((frame * speed + random01(c * 11) * height * 2) % (height + len * 40)) - len * 40;
        return (
          <div key={c} style={{ position: "absolute", left: (c + 0.5) * (width / cols) - 12, top: head, fontFamily: fonts.mono, fontWeight: 700, fontSize: 28, lineHeight: "40px", color, textAlign: "center" }}>
            {new Array(len).fill(0).map((_, k) => (
              <div key={k} style={{ opacity: (k + 1) / len, color: k === len - 1 ? "#fff" : color }}>
                {GLYPHS[Math.floor(random01(c * 31 + k * 7 + Math.floor(frame / 6)) * GLYPHS.length)]}
              </div>
            ))}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/**
 * Shared animated backdrop. Its colours, floor pattern and overhead effect
 * come from the reel's theme; the two glow blobs follow the scene's mood.
 */
export const Background: React.FC<Props> = ({ hueA, hueB, showGrid = true, showCode = true }) => {
  const frame = useCurrentFrame();
  const t = useReelTheme();
  const a = hueA ?? t.hueA;
  const b = hueB ?? t.hueB;
  const ax = 30 + Math.sin(frame / 80) * 18;
  const ay = 28 + Math.cos(frame / 95) * 10;
  const bx = 70 + Math.cos(frame / 70) * 18;
  const by = 72 + Math.sin(frame / 110) * 10;
  const floor = floorImage(t);
  return (
    <FullBleed style={{ background: `linear-gradient(180deg, ${t.bg[0]} 0%, ${t.bg[1]} 45%, ${t.bg[2]} 100%)` }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${ax}% ${ay}%, ${a}3A 0%, transparent 45%), radial-gradient(circle at ${bx}% ${by}%, ${b}3A 0%, transparent 45%), radial-gradient(ellipse at 50% 105%, ${t.hueA}66 0%, transparent 60%), radial-gradient(ellipse at 100% 0%, ${t.hueB}40 0%, transparent 50%)`,
        }}
      />
      {t.sky === "stars" ? <Stars color={t.floorColor} /> : null}
      {t.sky === "bokeh" ? <Bokeh palette={t.particles} /> : null}
      {showGrid && t.floor !== "none" ? (
        <div
          style={{
            position: "absolute",
            left: -540,
            right: -540,
            bottom: -200,
            height: 900,
            transform: "perspective(700px) rotateX(62deg)",
            transformOrigin: "50% 100%",
            backgroundImage: floor.image,
            backgroundSize: floor.size,
            backgroundPositionY: `${(frame * 2) % 180}px`,
            maskImage: "linear-gradient(to top, black 10%, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to top, black 10%, transparent 85%)",
          }}
        />
      ) : null}
      {showCode && t.sky === "code" ? <FloatingCode palette={[t.floorColor, t.tokki.glow, t.arjun.tag]} /> : null}
      {showCode && t.sky === "rain" ? <Rain color={t.floorColor} /> : null}
      <Particles palette={t.particles} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.65) 100%)" }} />
    </FullBleed>
  );
};
