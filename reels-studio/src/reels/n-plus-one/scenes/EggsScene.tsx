import React from "react";
import { AbsoluteFill } from "remotion";
import { Background } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { POSTS } from "../data";
import { Stage } from "../../shared/Stage";

const HOME_X = 190;
const SHOP_X = 890;
const GROUND = 640;

/** Trip schedule: each round trip gets quicker, comedy-style. */
const trips = (start: number) => {
  const out: Array<{ from: number; length: number }> = [];
  let t = start;
  for (let k = 0; k < POSTS; k++) {
    const length = Math.max(3, 30 - k * 5);
    out.push({ from: t, length });
    t += length;
  }
  return out;
};

const House: React.FC = () => (
  <svg width={220} height={220} viewBox="0 0 200 200" style={{ position: "absolute", left: HOME_X - 110, top: GROUND - 210 }}>
    <path d="M 20 90 L 100 20 L 180 90 Z" fill={colors.purple} stroke={colors.violet} strokeWidth={5} strokeLinejoin="round" />
    <rect x={40} y={88} width={120} height={100} rx={8} fill={colors.navyLight} stroke={colors.violet} strokeWidth={5} />
    <rect x={86} y={130} width={30} height={58} rx={4} fill={colors.amber} />
    <rect x={52} y={110} width={26} height={24} rx={4} fill={colors.cyan} opacity={0.7} />
  </svg>
);

const Shop: React.FC = () => (
  <svg width={230} height={220} viewBox="0 0 210 200" style={{ position: "absolute", left: SHOP_X - 115, top: GROUND - 210 }}>
    <rect x={20} y={70} width={170} height={118} rx={8} fill={colors.navyLight} stroke={colors.pink} strokeWidth={5} />
    {[0, 1, 2, 3, 4].map((i) => (
      <path key={i} d={`M ${15 + i * 36} 50 L ${51 + i * 36} 50 L ${51 + i * 36} 76 Q ${33 + i * 36} 92 ${15 + i * 36} 76 Z`} fill={i % 2 ? "#fff" : colors.pink} />
    ))}
    <rect x={50} y={12} width={110} height={36} rx={8} fill={colors.pink} />
    <text x={105} y={38} textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight={900} fontSize={24} fill={colors.bg}>
      SHOP
    </text>
    <rect x={90} y={120} width={34} height={68} rx={4} fill={colors.amber} />
  </svg>
);

/** Stick-figure runner with swinging legs; carries an egg on the way home. */
const Runner: React.FC<{ x: number; facing: 1 | -1; egg: boolean; frame: number }> = ({ x, facing, egg, frame }) => {
  const swing = Math.sin(frame * 1.3) * 30;
  return (
    <svg width={120} height={170} viewBox="-60 -10 120 170" style={{ position: "absolute", left: x - 60, top: GROUND - 160, overflow: "visible" }}>
      <g transform={`scale(${facing} 1)`} stroke={colors.amber} strokeWidth={9} strokeLinecap="round" fill="none">
        <circle cx={0} cy={20} r={18} fill={colors.amber} stroke="none" />
        <line x1={0} y1={40} x2={4} y2={95} />
        <line x1={4} y1={95} x2={4 + Math.sin((swing * Math.PI) / 180) * 40} y2={150} />
        <line x1={4} y1={95} x2={4 - Math.sin((swing * Math.PI) / 180) * 40} y2={150} />
        <line x1={2} y1={58} x2={30} y2={egg ? 50 : 80 + swing * 0.3} />
        <line x1={2} y1={58} x2={-26} y2={80 - swing * 0.3} />
      </g>
      {egg ? <ellipse cx={facing * 38} cy={40} rx={13} ry={17} fill="#FFF7E6" stroke="#E9D9B8" strokeWidth={3} /> : null}
      <g stroke="#ffffff55" strokeWidth={5} strokeLinecap="round">
        <line x1={-facing * 50} y1={60} x2={-facing * 80} y2={60} />
        <line x1={-facing * 46} y1={90} x2={-facing * 90} y2={90} />
      </g>
    </svg>
  );
};

/** Scene 4: the analogy — fifty trips to the shop for fifty eggs. */
export const EggsScene: React.FC = () => {
  const { frame, line } = useScene();
  const schedule = trips(line(0).from);
  const index = schedule.findIndex((t) => frame < t.from + t.length);
  const current = index === -1 ? POSTS - 1 : index;
  const trip = schedule[current];
  const p = Math.max(0, Math.min(1, (frame - trip.from) / trip.length));
  const goingOut = p < 0.5;
  const legP = goingOut ? p * 2 : (p - 0.5) * 2;
  const x = goingOut ? HOME_X + 80 + (SHOP_X - HOME_X - 160) * legP : SHOP_X - 80 - (SHOP_X - HOME_X - 160) * legP;
  const eggsHome = frame < schedule[0].from ? 0 : index === -1 ? POSTS : current;
  const done = index === -1;

  return (
    <AbsoluteFill>
      <Background hueA={colors.amber} hueB={colors.purple} showCode={false} />
      <div style={{ position: "absolute", top: 250, left: 0, right: 0, textAlign: "center", fontFamily: fonts.sans, fontWeight: 900, fontSize: 64, color: colors.text }}>
        Trip <span style={{ color: colors.amber, textShadow: `0 0 24px ${colors.amber}` }}>{Math.min(POSTS, current + 1)}</span> of {POSTS}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: GROUND, height: 6, background: `${colors.violet}66` }} />
      <House />
      <Shop />
      {!done ? <Runner x={x} facing={goingOut ? 1 : -1} egg={!goingOut} frame={frame} /> : null}

      {/* egg tray filling up at home */}
      <div style={{ position: "absolute", left: 90, top: GROUND + 30, width: 900, display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
        {new Array(POSTS).fill(0).map((_, i) => (
          <div
            key={i}
            style={{
              width: 26,
              height: 32,
              borderRadius: "50% 50% 45% 45% / 60% 60% 40% 40%",
              background: i < eggsHome ? "#FFF7E6" : "#ffffff14",
              boxShadow: i < eggsHome ? "0 0 10px #FFF7E699" : "none",
            }}
          />
        ))}
      </div>

      <Stage
        arjun={frame >= line(1).from ? "frustrated" : "thinking"}
        arjunPose={frame >= line(1).from ? "facepalm" : "none"}
        tokki="happy"
        arjunLook={[0.5, -0.9]}
      />
      <Sfx at={line(0).from} sound="whoosh" volume={0.4} />
      <Sfx at={line(1).from} sound="pop" volume={0.5} />
    </AbsoluteFill>
  );
};
