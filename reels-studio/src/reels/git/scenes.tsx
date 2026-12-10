import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { Background, BrowserWindow, Confetti, Flash, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Heading, RecapOutro, Stamp, TypeText, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";

const COMMITS = [
  { hash: "a1f3c9", msg: "init project" },
  { hash: "7be210", msg: "add login" },
  { hash: "c4d8e1", msg: "add posts" },
  { hash: "e92f05", msg: "fix styles" },
];

/** The demo app, healthy or broken. */
const App: React.FC<{ broken: number; top?: number; height?: number }> = ({ broken, top = 250, height = 400 }) => {
  const c = broken > 0.5 ? colors.red : colors.green;
  return (
    <BrowserWindow url="localhost:3000" width={940} height={height} accent={c} style={{ left: 70, top }}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
        <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: 70, color: c, textShadow: `0 0 24px ${c}` }}>{broken > 0.5 ? "App crashed" : "It works!"}</div>
        <div style={{ fontFamily: fonts.mono, fontSize: 26, color: colors.muted }}>{broken > 0.5 ? "TypeError: cannot read 'user' of undefined" : "all 42 tests passing"}</div>
      </div>
      {broken > 0.5 ? (
        <svg width={940} height={height} style={{ position: "absolute", inset: 0 }}>
          <path d="M 520 0 L 480 90 L 560 150 L 470 260 L 540 330" stroke={colors.red} strokeWidth={5} fill="none" opacity={0.7} />
        </svg>
      ) : null}
    </BrowserWindow>
  );
};

/** Scene 1: one change broke everything, and undo doesn't save him. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const crash = 8;
  const undoStart = at(0, 0.6);
  const presses = Math.max(0, Math.min(12, Math.floor((frame - undoStart) / 3)));
  return (
    <AbsoluteFill>
      <Background hueA={colors.red} hueB={colors.purple} />
      <ScreenShake hits={[crash + 1]} strength={24}>
        <App broken={frame >= crash ? 1 : 0} />
        {frame >= undoStart ? (
          <div style={{ position: "absolute", left: 0, right: 0, top: 690, display: "flex", justifyContent: "center", gap: 20, alignItems: "center" }}>
            <div style={{ ...pill(colors.amber, 34), transform: `translateY(${frame % 3 === 0 ? 6 : 0}px)` }}>Ctrl + Z</div>
            <div style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 40, color: colors.red }}>×{presses}</div>
          </div>
        ) : null}
        <Stamp text="Broken" at={crash + 4} style={{ left: 600, top: 280 }} size={60} rotate={10} />
        <Stage arjun={frame >= crash ? "frustrated" : "neutral"} tokki="neutral" tokkiEnterAt={line(1).from - 12} arjunLook={[0.3, -0.8]} />
      </ScreenShake>
      <Flash at={crash} color={colors.red} />
      <Sfx at={crash} sound="glitch" volume={0.6} />
      <Sfx at={undoStart} sound="typing" volume={0.45} />
      <Sfx at={line(1).from - 12} sound="whoosh" volume={0.5} />
    </AbsoluteFill>
  );
};

const X = [170, 390, 610, 830];

const Dot: React.FC<{ x: number; y: number; color: string; s: number; label?: string; r?: number }> = ({ x, y, color, s, label, r = 30 }) => (
  <>
    <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, background: colors.bg, border: `8px solid ${color}`, boxSizing: "border-box", boxShadow: `0 0 24px ${color}`, transform: `scale(${s})` }} />
    {label ? <div style={{ position: "absolute", left: x - 80, width: 160, top: y - r - 44, textAlign: "center", fontFamily: fonts.mono, fontSize: 22, color: colors.muted, opacity: s }}>{label}</div> : null}
  </>
);

/** Scene 2: commits as save points on a timeline. */
export const CommitsScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const { fps } = useVideoConfig();
  const pops = [at(0, 0.3), at(0, 0.45), at(0, 0.6), at(0, 0.75)];
  const back = line(1).from;
  const head = frame < back ? X[3] : interpolate(frame, [back + 6, back + 30], [X[3], X[0]], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.blue} showCode={false} />
      <Heading text="Commits = save points" color={colors.green} />
      <div style={{ position: "absolute", left: 100, top: 476, height: 8, width: 880 * ramp(frame, 4, 24), background: `${colors.green}66`, borderRadius: 4 }} />
      {COMMITS.map((c, i) => {
        const s = spring({ frame: frame - pops[i], fps, config: { damping: 10, stiffness: 220 } });
        return (
          <React.Fragment key={c.hash}>
            <Dot x={X[i]} y={480} color={colors.green} s={s} label={c.hash} />
            <div style={{ position: "absolute", left: X[i] - 100, width: 200, top: 530, textAlign: "center", opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>
              <div style={{ display: "inline-block", ...pill(colors.green, 20) }}>SAVE</div>
              <div style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 26, color: colors.text, marginTop: 8 }}>{c.msg}</div>
            </div>
            <Sfx at={pops[i]} sound="pop" volume={0.45} />
          </React.Fragment>
        );
      })}
      {/* HEAD marker: rewinds when Arjun asks about time travel */}
      {frame >= pops[3] ? (
        <div style={{ position: "absolute", left: head - 50, top: 340, width: 100, textAlign: "center" }}>
          <div style={{ ...pill(colors.amber, 22), display: "inline-block" }}>HEAD</div>
          <div style={{ margin: "4px auto 0", width: 0, height: 0, borderLeft: "14px solid transparent", borderRight: "14px solid transparent", borderTop: `18px solid ${colors.amber}` }} />
        </div>
      ) : null}
      <Stage arjun={frame >= back ? "excited" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={back + 6} sound="rise" volume={0.4} />
    </AbsoluteFill>
  );
};

/** Draws a path in from 0..1. */
const Path: React.FC<{ d: string; color: string; p: number; len?: number }> = ({ d, color, p, len = 900 }) => (
  <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
    <path d={d} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} style={{ filter: `drop-shadow(0 0 10px ${color})` }} />
  </svg>
);

/** Scene 3: a branch for experiments; main stays safe. */
export const BranchScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const { fps } = useVideoConfig();
  const branch = at(0, 0.25);
  const safe = at(0, 0.75);
  const p = ramp(frame, branch, branch + 24);
  const featureDots = [at(0, 0.45), at(0, 0.58)];
  return (
    <AbsoluteFill>
      <Background hueA={colors.violet} hueB={colors.pink} showCode={false} />
      <Heading text="Branches = parallel universes" color={colors.violet} />
      <Path d="M 100 420 L 980 420" color={colors.green} p={1} />
      <Path d="M 390 420 C 470 420, 470 640, 560 640 L 900 640" color={colors.pink} p={p} />
      {[170, 390].map((x) => (
        <Dot key={x} x={x} y={420} color={colors.green} s={1} />
      ))}
      <Dot x={830} y={420} color={colors.green} s={1} />
      {[640, 830].map((x, i) => (
        <Dot key={x} x={x} y={640} color={colors.pink} s={spring({ frame: frame - featureDots[i], fps, config: { damping: 10 } })} />
      ))}
      <Appear at={branch + 4} style={{ left: 560, top: 700 }}>
        <div style={pill(colors.pink, 26)}>feature/dark-mode</div>
      </Appear>
      <Appear at={4} style={{ left: 100, top: 330 }}>
        <div style={pill(colors.green, 26)}>main</div>
      </Appear>
      <Appear at={safe} style={{ left: 600, top: 330 }}>
        <div style={pill(colors.green, 26)}>still safe</div>
      </Appear>
      <Stamp text="Parallel universe" at={line(1).from + 8} color={colors.pink} rotate={-6} size={46} style={{ left: 170, top: 500 }} />
      <Stage arjun={frame >= line(1).from ? "excited" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={branch} sound="whoosh" volume={0.45} />
      <Sfx at={safe} sound="ding" volume={0.4} />
      <Sfx at={line(1).from + 8} sound="pop" volume={0.5} />
    </AbsoluteFill>
  );
};

/** Scene 4: merge back; a conflict asks you to choose. */
export const MergeScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const merge = at(0, 0.1);
  const conflict = at(0, 0.5);
  const seen = line(1).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.pink} hueB={colors.amber} showCode={false} />
      <Heading text="Merge it back" color={colors.amber} />
      <Path d="M 100 390 L 980 390" color={colors.green} p={1} />
      <Path d="M 250 390 C 320 390, 320 500, 400 500 L 600 500 C 680 500, 680 390, 760 390" color={colors.pink} p={0.55 + 0.45 * ramp(frame, merge, merge + 20)} len={700} />
      <Dot x={250} y={390} color={colors.green} s={1} />
      <Dot x={500} y={500} color={colors.pink} s={1} />
      <Dot x={760} y={390} color={colors.amber} s={ramp(frame, merge + 18, merge + 26)} r={36} label="merge" />
      {frame >= conflict ? (
        <ScreenShake hits={[seen + 1]} strength={14}>
          <Card title="merge conflict · theme.js" color={colors.red} style={{ left: 70, top: 570, width: 940, padding: "14px 24px", opacity: ramp(frame, conflict, conflict + 8) }}>
            <div style={{ fontFamily: fonts.mono, fontSize: 25, lineHeight: 1.4 }}>
              <div style={{ color: colors.red }}>{"<<<<<<< main"}</div>
              <div style={{ color: colors.green }}>{'background: "white";'}</div>
              <div style={{ color: colors.muted }}>{"======="}</div>
              <div style={{ color: colors.pink }}>{'background: "#050816";'}</div>
              <div style={{ color: colors.red }}>{">>>>>>> feature/dark-mode"}</div>
            </div>
          </Card>
        </ScreenShake>
      ) : null}
      <Appear at={at(0, 0.8)} style={{ left: 600, top: 690 }}>
        <div style={pill(colors.amber, 26)}>you choose</div>
      </Appear>
      <Stage arjun={frame >= seen ? "confused" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={merge + 18} sound="ding" volume={0.45} />
      <Sfx at={conflict} sound="glitch" volume={0.45} />
    </AbsoluteFill>
  );
};

/** Scene 5: git restore brings the working app back. */
export const RestoreScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const cmd = at(0, 0.3);
  const fixed = at(0, 0.85);
  return (
    <AbsoluteFill>
      <Background hueA={frame >= fixed ? colors.green : colors.red} hueB={colors.blue} />
      <ScreenShake hits={[fixed + 1]} strength={12}>
        <App broken={frame >= fixed ? 0 : 1} height={360} />
        <Card color={colors.cyan} style={{ left: 70, top: 650, width: 940, padding: "16px 24px" }}>
          <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 34, color: colors.text }}>
            <span style={{ color: colors.green }}>$ </span>
            <TypeText text="git restore ." start={cmd} cps={14} caret={frame < fixed} />
          </div>
        </Card>
        <Stage arjun={frame >= fixed ? "excited" : "thinking"} arjunJump={frame >= line(1).from ? -Math.abs(Math.sin((frame - line(1).from) / 4)) * 18 : 0} tokki={frame >= fixed ? "excited" : "happy"} tokkiArmsUp={frame >= line(1).from ? 1 : 0} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      </ScreenShake>
      <Flash at={fixed} color={colors.green} />
      <Confetti at={line(1).from} y={500} />
      <Sfx at={cmd} sound="typing" volume={0.45} />
      <Sfx at={fixed} sound="rise" volume={0.5} />
      <Sfx at={line(1).from} sound="ding" volume={0.5} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Your code's time machine"
    highlight={["time", "machine"]}
    hueA={colors.green}
    hueB={colors.pink}
    items={[
      { title: "Commit", sub: "often", color: colors.green },
      { title: "Branch", sub: "to experiment", color: colors.pink },
      { title: "Merge", sub: "when ready", color: colors.amber },
    ]}
  />
);
