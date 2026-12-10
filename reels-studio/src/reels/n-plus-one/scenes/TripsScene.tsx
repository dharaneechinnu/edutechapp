import React from "react";
import { AbsoluteFill } from "remotion";
import { Background, Database, Flash, ImpactText, ScreenShake, ServerIcon, SpeedLines } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { POSTS, SLOW_SECONDS } from "../data";
import { Stage } from "../../shared/Stage";

const APP_X = 250;
const DB_X = 830;
const OUT_Y = 470;
const BACK_Y = 560;
const TRAVEL = 14;

/** Launch frame of each of the 50 author queries: slow at first, then a frantic blur. */
const launches = (start: number) => {
  const out: number[] = [];
  let t = start;
  for (let k = 0; k < POSTS; k++) {
    out.push(t);
    t += Math.max(1.6, 9 - k * 0.5);
  }
  return out;
};

const Packet: React.FC<{ x: number; y: number; label: string; color: string; size?: number }> = ({ x, y, label, color, size = 24 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: "translate(-50%, -50%)",
      padding: "6px 14px",
      borderRadius: 12,
      background: `${color}33`,
      border: `2px solid ${color}`,
      boxShadow: `0 0 18px ${color}`,
      fontFamily: fonts.mono,
      fontWeight: 700,
      fontSize: size,
      color: colors.text,
      whiteSpace: "nowrap",
    }}
  >
    {label}
  </div>
);

/** Scene 3: one query for the posts, then one per post for its author: N + 1. */
export const TripsScene: React.FC = () => {
  const { frame, line } = useScene();
  const explain = line(0);
  const firstOut = explain.from + 4;
  const loopStart = explain.from + Math.round(explain.frames * 0.48);
  const times = launches(loopStart);
  const launched = times.filter((t) => frame >= t).length;
  const queries = (frame >= firstOut ? 1 : 0) + launched;
  const slam = line(2).from + Math.round(line(2).frames * 0.5);
  const elapsed = Math.min(SLOW_SECONDS, (queries / (POSTS + 1)) * SLOW_SECONDS);

  const lerp = (t: number, a: number, b: number) => a + (b - a) * t;
  const travel = (start: number) => (frame - start) / TRAVEL;

  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.red} showCode={false} />
      <SpeedLines from={slam} to={slam + 30} cx={540} cy={540} color={colors.violet} />
      <ScreenShake hits={[slam + 1]} strength={30}>
        {/* counters */}
        <div style={{ position: "absolute", top: 240, left: 70, right: 70, display: "flex", justifyContent: "space-around" }}>
          {[
            { label: "Queries", value: String(queries), color: queries > 1 ? colors.red : colors.cyan },
            { label: "Time", value: `${elapsed.toFixed(2)}s`, color: elapsed > 1 ? colors.red : colors.amber },
          ].map((c) => (
            <div key={c.label} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: fonts.mono, fontSize: 26, letterSpacing: 3, color: colors.muted, textTransform: "uppercase" }}>{c.label}</div>
              <div style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 84, color: c.color, textShadow: `0 0 24px ${c.color}` }}>{c.value}</div>
            </div>
          ))}
        </div>

        <ServerIcon size={170} label="Your app" accent={colors.violet} busy={launched > 0 && launched < POSTS} style={{ left: APP_X - 85, top: 400 }} />
        <Database width={190} label="Database" accent={colors.blue} style={{ left: DB_X - 95, top: 395 }} />

        {/* lanes */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <line x1={APP_X + 100} y1={OUT_Y} x2={DB_X - 110} y2={OUT_Y} stroke={colors.violet} strokeOpacity={0.3} strokeWidth={4} strokeDasharray="10 12" />
          <line x1={DB_X - 110} y1={BACK_Y} x2={APP_X + 100} y2={BACK_Y} stroke={colors.cyan} strokeOpacity={0.3} strokeWidth={4} strokeDasharray="10 12" />
        </svg>

        {/* query 1: all posts */}
        {travel(firstOut) > 0 && travel(firstOut) < 1 ? (
          <Packet x={lerp(travel(firstOut), APP_X + 100, DB_X - 110)} y={OUT_Y - 40} label="SELECT * FROM posts" color={colors.cyan} />
        ) : null}
        {travel(firstOut + TRAVEL + 6) > 0 && travel(firstOut + TRAVEL + 6) < 1 ? (
          <Packet x={lerp(travel(firstOut + TRAVEL + 6), DB_X - 110, APP_X + 100)} y={BACK_Y + 40} label="50 posts" color={colors.green} />
        ) : null}

        {/* queries 2..51: one author each */}
        {times.map((t, k) => {
          const out = travel(t);
          const back = travel(t + TRAVEL);
          return (
            <React.Fragment key={k}>
              {out > 0 && out < 1 ? <Packet x={lerp(out, APP_X + 100, DB_X - 110)} y={OUT_Y} label={`author #${k + 1}?`} color={colors.red} size={22} /> : null}
              {back > 0 && back < 1 ? <Packet x={lerp(back, DB_X - 110, APP_X + 100)} y={BACK_Y} label="1 row" color={colors.amber} size={20} /> : null}
            </React.Fragment>
          );
        })}

        {/* log of queries piling up */}
        <div
          style={{
            position: "absolute",
            left: 90,
            right: 90,
            top: 660,
            height: 120,
            overflow: "hidden",
            fontFamily: fonts.mono,
            fontSize: 22,
            lineHeight: 1.35,
            color: colors.red,
            opacity: launched > 0 ? 0.8 : 0,
            maskImage: "linear-gradient(to bottom, transparent, black 40%)",
            WebkitMaskImage: "linear-gradient(to bottom, transparent, black 40%)",
          }}
        >
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
            {times.slice(Math.max(0, launched - 5), launched).map((_, i, arr) => {
              const n = launched - arr.length + i + 1;
              return <div key={n}>SELECT * FROM authors WHERE id = {n};</div>;
            })}
          </div>
        </div>

        <Stage
          arjun={frame >= line(1).from ? "shocked" : launched > 20 ? "confused" : "thinking"}
          tokki={frame >= slam ? "excited" : "neutral"}
          arjunLook={[0.4, -0.9]}
          tokkiLook={[-0.8, -0.8]}
        />
      </ScreenShake>
      <ImpactText text="N + 1" at={slam} hold={44} color={colors.amber} fontSize={240} top={330} rotate={-4} />
      <Flash at={slam} color={colors.amber} />
      <Sfx at={firstOut} sound="send" volume={0.5} />
      <Sfx at={loopStart} sound="typing" volume={0.4} />
      <Sfx at={loopStart + 22} sound="typing" volume={0.4} />
      <Sfx at={slam} sound="impact" volume={0.85} />
    </AbsoluteFill>
  );
};
