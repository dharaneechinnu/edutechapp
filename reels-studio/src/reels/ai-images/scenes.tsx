import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background, Flash, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Heading, RecapOutro, Stamp, TypeText, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";
import { LOOKS, NoisyImage } from "./CatAstronaut";

const PromptBar: React.FC<{ text: string; start: number; top?: number }> = ({ text, start, top = 240 }) => (
  <Card color={colors.violet} style={{ left: 120, top, width: 840, padding: "14px 24px" }}>
    <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 34, color: colors.text }}>
      <span style={{ color: colors.violet }}>prompt › </span>
      <TypeText text={text} start={start} cps={16} />
    </div>
  </Card>
);

/** Scene 1: a cat astronaut appears out of static, then goes back to noise. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const gen = at(0, 0.45);
  const back = line(1).from + 6;
  const noise = frame < back ? 1 - ramp(frame, gen, gen + 36) : ramp(frame, back, back + 24);
  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.pink} />
      <PromptBar text="a cat astronaut" start={4} />
      <NoisyImage size={400} noise={noise} style={{ left: 340, top: 340 }} />
      <Appear at={back + 20} style={{ left: 0, right: 0, top: 765, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.amber, 30)}>it started as pure noise</div>
      </Appear>
      <Stage arjun={frame >= gen + 30 ? "shocked" : "thinking"} tokki="happy" tokkiEnterAt={line(1).from - 12} arjunLook={[0.4, -0.8]} />
      <Sfx at={4} sound="typing" volume={0.45} />
      <Sfx at={gen} sound="rise" volume={0.45} />
      <Sfx at={gen + 36} sound="ding" volume={0.5} />
      <Sfx at={back} sound="glitch" volume={0.4} />
    </AbsoluteFill>
  );
};

const STEPS = [0, 0.25, 0.5, 0.75, 1];

/** Scene 2: training adds noise, step by step, until only static is left. */
export const NoiseScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const shows = STEPS.map((_, i) => at(0, 0.3 + i * 0.13));
  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.purple} showCode={false} />
      <Heading text="Training: add noise, step by step" color={colors.sky} size={50} />
      <Appear at={6} style={{ left: 0, right: 0, top: 320, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.sky, 26)}>× millions of images</div>
      </Appear>
      {STEPS.map((n, i) => {
        const x = 40 + i * 205;
        const y = i % 2 ? 560 : 420;
        if (frame < shows[i]) return null;
        return (
          <React.Fragment key={n}>
            <Appear at={shows[i]} from="scale" style={{ left: x, top: y }}>
              <NoisyImage size={180} noise={n} seed={i + 1} glow={n === 1 ? colors.dim : colors.sky} style={{ position: "relative" }} />
              <div style={{ textAlign: "center", fontFamily: fonts.mono, fontWeight: 700, fontSize: 22, color: colors.muted, marginTop: 6 }}>{n === 1 ? "static" : `step ${n * 1000}`}</div>
            </Appear>
            <Sfx at={shows[i]} sound="click" volume={0.4} />
          </React.Fragment>
        );
      })}
      <Stage arjun={frame >= line(1).from ? "confused" : "thinking"} tokki="neutral" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
    </AbsoluteFill>
  );
};

/** Scene 3: the model learns the reverse: remove a little noise at a time. */
export const DenoiseScene: React.FC = () => {
  const { frame, at, end, line } = useBeats();
  const start = at(0, 0.3);
  const stop = end(1) - 6;
  const p = ramp(frame, start, stop);
  const step = Math.round(50 * (1 - p));
  const tick = Math.floor((frame - start) / 6);
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.purple} showCode={false} />
      <Heading text="Then learn the reverse" color={colors.cyan} />
      <NoisyImage size={400} noise={1 - p} glow={colors.cyan} style={{ left: 340, top: 330 }} />
      <div style={{ position: "absolute", left: 70, top: 420, width: 240, textAlign: "center" }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 24, letterSpacing: 3, color: colors.muted }}>STEP</div>
        <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: 96, color: colors.cyan, textShadow: `0 0 24px ${colors.cyan}` }}>{step}</div>
      </div>
      {frame >= start && p < 1 ? (
        <div style={{ position: "absolute", left: 780, top: 440 + (tick % 2) * 30, ...pill(colors.red, 26), opacity: 1 - ((frame - start) % 6) / 6, transform: `translateX(${((frame - start) % 6) * 8}px)` }}>− noise</div>
      ) : null}
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={start} sound="rise" volume={0.45} />
    </AbsoluteFill>
  );
};

/** Scene 4: the words steer each step: "cat" brings the cat, "astronaut" the helmet. */
export const PromptScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const catAt = at(0, 0.3);
  const astroAt = at(0, 0.62);
  const wheel = line(1).from + 8;
  const catP = ramp(frame, catAt, catAt + 30);
  const helmetP = ramp(frame, astroAt, astroAt + 24);
  const noise = interpolate(frame, [0, catAt, catAt + 30, astroAt + 24], [1, 0.85, 0.35, 0], { extrapolateRight: "clamp" });
  const chip = (word: string, on: boolean, color: string) => (
    <span style={{ ...pill(on ? color : colors.dim, 34), boxShadow: on ? `0 0 40px ${color}` : "none", transform: `scale(${on ? 1.08 : 1})`, display: "inline-block" }}>{word}</span>
  );
  return (
    <AbsoluteFill>
      <Background hueA={colors.amber} hueB={colors.cyan} showCode={false} />
      <ScreenShake hits={[wheel + 1]} strength={14}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 250, display: "flex", justifyContent: "center", gap: 24, alignItems: "center" }}>
          <span style={{ fontFamily: fonts.mono, fontSize: 34, color: colors.muted }}>a</span>
          {chip("cat", frame >= catAt, colors.amber)}
          {chip("astronaut", frame >= astroAt, colors.cyan)}
        </div>
        <NoisyImage size={360} noise={noise} cat={0.35 + 0.65 * catP} helmet={helmetP} glow={frame >= astroAt ? colors.cyan : colors.amber} style={{ left: 360, top: 330 }} />
        <Appear at={catAt + 6} style={{ left: 60, top: 450 }}>
          <div style={pill(colors.amber, 24)}>fur + ears</div>
        </Appear>
        <Appear at={astroAt + 6} style={{ left: 770, top: 450 }}>
          <div style={pill(colors.cyan, 24)}>helmet</div>
        </Appear>
        <Stamp text="Steering wheel" at={wheel} color={colors.amber} rotate={-7} size={48} style={{ left: 220, top: 640 }} />
        <Stage arjun={frame >= wheel ? "excited" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      </ScreenShake>
      <Sfx at={catAt} sound="pop" volume={0.5} />
      <Sfx at={astroAt} sound="pop" volume={0.5} />
      <Sfx at={wheel} sound="impact" volume={0.5} />
    </AbsoluteFill>
  );
};

const SEEDS = [7, 42, 1337];

/** Scene 5: different starting noise, different cat. */
export const SeedsScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const go = at(0, 0.35);
  return (
    <AbsoluteFill>
      <Background hueA={colors.pink} hueB={colors.violet} />
      <Heading text="Same prompt, new noise" color={colors.pink} />
      {SEEDS.map((s, i) => {
        const p = ramp(frame, go + i * 10, go + i * 10 + 34);
        return (
          <div key={s} style={{ position: "absolute", left: 50 + i * 335, top: 360 }}>
            <NoisyImage size={310} noise={1 - p} look={LOOKS[i + 1]} seed={s} glow={[colors.pink, colors.violet, colors.cyan][i]} style={{ position: "relative" }} />
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <span style={{ ...pill([colors.pink, colors.violet, colors.cyan][i], 24), display: "inline-block" }}>seed {s}</span>
            </div>
            <Sfx at={go + i * 10 + 34} sound="ding" volume={0.35} />
          </div>
        );
      })}
      <Flash at={go + 54} color={colors.pink} length={6} />
      <Stage arjun={frame >= line(1).from ? "excited" : "happy"} tokki="excited" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={go} sound="rise" volume={0.4} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="From static to art"
    highlight={["static", "art"]}
    hueA={colors.pink}
    hueB={colors.cyan}
    items={[
      { title: "Noise", sub: "start here", color: colors.dim },
      { title: "Denoise", sub: "step by step", color: colors.cyan },
      { title: "Steer", sub: "with words", color: colors.amber },
    ]}
  />
);
