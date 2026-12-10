import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background, Flash, ImpactText, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Heading, RecapOutro, Stamp, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** A big number that rolls between two values with an ease-out. */
const Count: React.FC<{ from: number; to: number; start: number; end: number; frame: number; color: string; size?: number; label?: string; suffix?: string; log?: boolean }> = ({ from, to, start, end, frame, color, size = 96, label, suffix = "", log = false }) => {
  const p = ramp(frame, start, end);
  const v = log ? Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * p) : from + (to - from) * p;
  return (
    <div style={{ textAlign: "center" }}>
      {label ? <div style={{ fontFamily: fonts.mono, fontSize: 26, letterSpacing: 3, color: colors.muted, textTransform: "uppercase" }}>{label}</div> : null}
      <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: size, color, textShadow: `0 0 26px ${color}`, lineHeight: 1.05 }}>
        {fmt(v)}
        {suffix}
      </div>
    </div>
  );
};

/** Scene 1: fast with 10 users, crawling with 10,000. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const grow = at(0, 0.45);
  const slow = interpolate(frame, [grow, grow + 30], [0.02, 38], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const o = line(1).from + 8;
  return (
    <AbsoluteFill>
      <Background hueA={frame >= grow ? colors.red : colors.green} hueB={colors.purple} />
      <ScreenShake hits={[grow + 31]} strength={18}>
        <div style={{ position: "absolute", left: 60, right: 60, top: 280, display: "flex", justifyContent: "space-around" }}>
          <Count from={10} to={10000} start={grow} end={grow + 30} frame={frame} color={colors.cyan} label="users" />
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: fonts.mono, fontSize: 26, letterSpacing: 3, color: colors.muted }}>RESPONSE</div>
            <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: 96, color: slow > 1 ? colors.red : colors.green, textShadow: `0 0 26px ${slow > 1 ? colors.red : colors.green}`, lineHeight: 1.05 }}>{slow < 1 ? slow.toFixed(2) : slow.toFixed(0)}s</div>
          </div>
        </div>
        {/* a crawling progress bar */}
        <div style={{ position: "absolute", left: 120, right: 120, top: 520, height: 40, borderRadius: 20, background: "#ffffff14", overflow: "hidden" }}>
          <div style={{ width: `${frame < grow ? Math.min(100, frame * 8) : 100 - 92 * ramp(frame, grow, grow + 10) + ((frame - grow) % 90) * 0.1}%`, height: "100%", background: frame < grow ? colors.green : colors.red, borderRadius: 20 }} />
        </div>
        <Stage arjun={frame >= grow + 20 ? "frustrated" : "happy"} tokki="thinking" tokkiEnterAt={line(1).from - 12} arjunLook={[0.4, -0.8]} />
      </ScreenShake>
      <ImpactText text="Big O" at={o} hold={60} color={colors.violet} fontSize={170} top={600} rotate={-5} />
      <Sfx at={grow} sound="rise" volume={0.45} />
      <Sfx at={grow + 31} sound="impact" volume={0.5} />
      <Sfx at={o} sound="impact" volume={0.55} />
    </AbsoluteFill>
  );
};

const CURVES = [
  { name: "O(1)", f: () => 0.06, color: colors.green },
  { name: "O(log n)", f: (x: number) => Math.log2(1 + x * 31) / 5 * 0.3, color: colors.cyan },
  { name: "O(n)", f: (x: number) => x * 0.62, color: colors.amber },
  { name: "O(n²)", f: (x: number) => x * x * 2.2, color: colors.red },
];

/** Scene 2: Big O is about growth: four curves. */
export const GrowthScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const W = 860;
  const H = 400;
  const starts = CURVES.map((_, i) => at(0, 0.15 + i * 0.13));
  return (
    <AbsoluteFill>
      <Background hueA={colors.violet} hueB={colors.cyan} showCode={false} />
      <Heading text="Not seconds. Growth." color={colors.violet} />
      <div style={{ position: "absolute", left: 110, top: 330, width: W, height: H }}>
        <svg width={W} height={H} style={{ overflow: "visible" }}>
          <line x1={0} y1={H} x2={W} y2={H} stroke={colors.muted} strokeWidth={4} />
          <line x1={0} y1={0} x2={0} y2={H} stroke={colors.muted} strokeWidth={4} />
          <text x={W} y={H + 40} textAnchor="end" fontFamily="JetBrains Mono" fontSize={24} fill={colors.muted}>input size (n) →</text>
          <text x={-14} y={-14} fontFamily="JetBrains Mono" fontSize={24} fill={colors.muted}>work ↑</text>
          {CURVES.map((c, i) => {
            const p = ramp(frame, starts[i], starts[i] + 22);
            if (p <= 0) return null;
            const pts: string[] = [];
            let last = [0, 0];
            for (let k = 0; k <= 60 * p; k++) {
              const x = k / 60;
              const y = Math.min(1.05, c.f(x));
              last = [x * W, H - y * H];
              pts.push(`${last[0]},${last[1]}`);
              if (y >= 1.05) break;
            }
            return (
              <g key={c.name}>
                <polyline points={pts.join(" ")} fill="none" stroke={c.color} strokeWidth={8} strokeLinecap="round" style={{ filter: `drop-shadow(0 0 10px ${c.color})` }} />
                <text x={Math.min(last[0] + 12, W - 140)} y={Math.max(30, last[1] - 10)} fontFamily="JetBrains Mono" fontWeight={800} fontSize={32} fill={c.color}>
                  {c.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      {starts.map((s) => (
        <Sfx key={s} at={s} sound="blip" volume={0.4} />
      ))}
    </AbsoluteFill>
  );
};

/** Scene 3: one loop = O(n): ten times the users, ten times the work. */
export const LinearScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const scan = at(0, 0.12);
  const scanEnd = at(0, 0.45);
  const x10 = at(0, 0.6);
  const pos = interpolate(frame, [scan, scanEnd], [0, 10], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background hueA={colors.amber} hueB={colors.blue} showCode={false} />
      <Heading text="One loop = O(n)" color={colors.amber} />
      <Card color={colors.amber} style={{ left: 170, top: 320, width: 740, padding: "12px 24px" }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 30, lineHeight: 1.4 }}>
          <span style={{ color: colors.violet }}>for</span> user <span style={{ color: colors.violet }}>in</span> users:
          <br />
          {"    "}send_email(user)
        </div>
      </Card>
      <div style={{ position: "absolute", left: 90, top: 480, display: "flex", gap: 12 }}>
        {new Array(10).fill(0).map((_, i) => {
          const on = pos > i;
          return <div key={i} style={{ width: 78, height: 78, borderRadius: 18, border: `3px solid ${on ? colors.amber : colors.dim}`, background: on ? `${colors.amber}44` : "transparent", boxShadow: Math.floor(pos) === i ? `0 0 30px ${colors.amber}` : "none" }} />;
        })}
      </div>
      {[
        { n: "10 users", w: 0.1, s: "10 steps", a: x10 },
        { n: "100 users", w: 1, s: "100 steps", a: x10 + 12 },
      ].map((r, i) => (
        <div key={r.n} style={{ position: "absolute", left: 90, top: 600 + i * 70, width: 900, display: "flex", alignItems: "center", gap: 16, opacity: ramp(frame, r.a, r.a + 6) }}>
          <div style={{ width: 190, fontFamily: fonts.mono, fontWeight: 700, fontSize: 26, color: colors.text }}>{r.n}</div>
          <div style={{ width: 520 * r.w * ramp(frame, r.a, r.a + 16), minWidth: 8, height: 34, borderRadius: 17, background: colors.amber }} />
          <div style={{ fontFamily: fonts.mono, fontSize: 26, color: colors.amber }}>{r.s}</div>
        </div>
      ))}
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={scan} sound="typing" volume={0.35} />
      <Sfx at={x10} sound="pop" volume={0.4} />
      <Sfx at={x10 + 12} sound="pop" volume={0.4} />
    </AbsoluteFill>
  );
};

/** Scene 4: a loop inside a loop fills an n×n grid: 100 million steps. */
export const NestedScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const fill = at(0, 0.15);
  const fillEnd = at(0, 0.55);
  const count = at(0, 0.62);
  const boom = line(1).from;
  const filled = Math.floor(interpolate(frame, [fill, fillEnd], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <AbsoluteFill>
      <Background hueA={colors.red} hueB={colors.purple} showCode={false} />
      <ScreenShake hits={[boom + 1]} strength={26}>
        <Card color={colors.red} style={{ left: 120, top: 240, width: 840, padding: "12px 24px" }}>
          <div style={{ fontFamily: fonts.mono, fontSize: 28, lineHeight: 1.4 }}>
            <span style={{ color: colors.violet }}>for</span> a <span style={{ color: colors.violet }}>in</span> users:
            <br />
            {"    "}
            <span style={{ color: colors.violet }}>for</span> b <span style={{ color: colors.violet }}>in</span> users: <span style={{ color: colors.red }}># O(n²)</span>
          </div>
        </Card>
        <div style={{ position: "absolute", left: 540 - 150, top: 380, width: 300, display: "flex", flexWrap: "wrap", gap: 4 }}>
          {new Array(100).fill(0).map((_, i) => (
            <div key={i} style={{ width: 26, height: 26, borderRadius: 5, background: i < filled ? colors.red : "#ffffff12", boxShadow: i === filled - 1 ? `0 0 14px ${colors.red}` : "none" }} />
          ))}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 690 }}>
          {frame >= count ? <Count from={10000} to={100000000} start={count} end={count + 30} frame={frame} color={colors.red} size={84} label="steps for 10,000 users" log /> : null}
        </div>
        <Stage arjun={frame >= boom ? "shocked" : "thinking"} tokki="neutral" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      </ScreenShake>
      <Flash at={boom} color={colors.red} />
      <Sfx at={fill} sound="typing" volume={0.4} />
      <Sfx at={count} sound="rise" volume={0.45} />
      <Sfx at={boom} sound="impact" volume={0.7} />
    </AbsoluteFill>
  );
};

/** Scene 5: replace the inner loop with a set lookup and race the two. */
export const FixScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const code = at(0, 0.1);
  const race = at(0, 0.6);
  const wow = line(1).from;
  const slowP = ramp(frame, race, race + 600);
  const fastP = ramp(frame, race, race + 8);
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.cyan} showCode={false} />
      <Heading text="Fix: use a set" color={colors.green} />
      <Appear at={code} style={{ left: 120, top: 320, width: 840 }}>
        <Card color={colors.green} style={{ position: "relative", padding: "12px 24px" }}>
          <div style={{ fontFamily: fonts.mono, fontSize: 28, lineHeight: 1.4 }}>
            seen = <span style={{ color: colors.cyan }}>set</span>()
            <br />
            <span style={{ color: colors.violet }}>for</span> u <span style={{ color: colors.violet }}>in</span> users:
            <br />
            {"    "}
            <span style={{ color: colors.violet }}>if</span> u.email <span style={{ color: colors.violet }}>in</span> seen: <span style={{ color: colors.green }}># O(1)</span>
          </div>
        </Card>
      </Appear>
      {[
        { label: "nested loops", p: slowP, steps: "100,000,000", c: colors.red },
        { label: "set lookup", p: fastP, steps: "10,000", c: colors.green },
      ].map((r, i) => (
        <div key={r.label} style={{ position: "absolute", left: 90, top: 560 + i * 100, width: 900, opacity: ramp(frame, race - 6, race) }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: fonts.mono, fontWeight: 700, fontSize: 24, color: colors.text }}>
            <span>{r.label}</span>
            <span style={{ color: r.c }}>{r.p >= 1 ? "done! " : ""}{r.steps} steps</span>
          </div>
          <div style={{ marginTop: 8, height: 30, borderRadius: 15, background: "#ffffff12", overflow: "hidden" }}>
            <div style={{ width: `${r.p * 100}%`, height: "100%", background: r.c, boxShadow: `0 0 20px ${r.c}` }} />
          </div>
        </div>
      ))}
      <Stamp text="10,000× less" at={wow + 10} color={colors.green} rotate={-7} size={52} style={{ left: 480, top: 450 }} />
      <Stage arjun={frame >= wow ? "excited" : "thinking"} tokki={frame >= race + 8 ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={code} sound="typing" volume={0.4} />
      <Sfx at={race + 8} sound="ding" volume={0.5} />
      <Sfx at={wow + 10} sound="impact" volume={0.5} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Ask how it grows"
    highlight={["grows"]}
    hueA={colors.violet}
    hueB={colors.green}
    mode="chips"
    items={[
      { title: "O(1)", sub: "instant", color: colors.green },
      { title: "O(log n)", sub: "great", color: colors.cyan },
      { title: "O(n)", sub: "fine", color: colors.amber },
      { title: "O(n²)", sub: "careful!", color: colors.red },
    ]}
  />
);
