import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background, Flash, ImpactText, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Flyer, Heading, Node, RecapOutro, Stamp, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";
import { HASHES, LEAKED } from "./data";

/** Hex digest shown in two short lines, revealed left to right. */
const Digest: React.FC<{ hex: string; p?: number; color?: string; size?: number; match?: number }> = ({ hex, p = 1, color = colors.cyan, size = 24, match }) => {
  const n = Math.floor(hex.length * p);
  return (
    <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: size, lineHeight: 1.35, color, wordBreak: "break-all" }}>
      {hex.split("").map((ch, i) => (
        <span key={i} style={{ opacity: i < n ? 1 : 0.12, color: match !== undefined && i < match * hex.length ? colors.green : undefined }}>
          {ch}
        </span>
      ))}
    </div>
  );
};

/** Scene 1: the leaked table, passwords in plain text. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const leak = 6;
  const readable = line(1).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.red} hueB={colors.purple} />
      <ScreenShake hits={[leak + 1]} strength={22}>
        <Card title="users · leaked.sql" color={colors.red} style={{ left: 70, top: 260, width: 940, padding: "16px 24px" }}>
          <div style={{ display: "flex", fontFamily: fonts.mono, fontWeight: 700, fontSize: 24, color: colors.muted, padding: "4px 10px" }}>
            <div style={{ flex: 1 }}>email</div>
            <div style={{ width: 330, color: frame >= readable ? colors.red : undefined }}>password</div>
          </div>
          {LEAKED.map((r, i) => (
            <div key={r.email} style={{ display: "flex", fontFamily: fonts.mono, fontSize: 28, color: colors.text, padding: "8px 10px", borderRadius: 10, opacity: ramp(frame, 4 + i * 4, 10 + i * 4) }}>
              <div style={{ flex: 1 }}>{r.email}</div>
              <div style={{ width: 330, fontWeight: 800, color: frame >= readable ? colors.red : colors.text, background: frame >= readable ? `${colors.red}22` : "transparent", borderRadius: 8, paddingLeft: 6, textShadow: frame >= readable ? `0 0 14px ${colors.red}` : "none" }}>{r.password}</div>
            </div>
          ))}
        </Card>
        <Stamp text="Leaked" at={leak} style={{ left: 560, top: 600 }} size={70} rotate={-10} />
        <Stage arjun={frame >= at(0, 0.5) ? "shocked" : "frustrated"} tokki="thinking" tokkiEnterAt={readable - 12} arjunLook={[0.3, -0.8]} />
      </ScreenShake>
      <Flash at={leak} color={colors.red} />
      <Sfx at={leak} sound="glitch" volume={0.6} />
      <Sfx at={readable - 12} sound="whoosh" volume={0.5} />
      <Sfx at={readable + 6} sound="impact" volume={0.45} />
    </AbsoluteFill>
  );
};

/** Scene 2: password → one-way hash function → fingerprint. No way back. */
export const HashScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const feed = at(0, 0.3);
  const out = feed + 22;
  const back = line(1).from + 6;
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.purple} showCode={false} />
      <Heading text="Store a hash, not the password" color={colors.cyan} size={50} />
      <Appear at={4} style={{ left: 70, top: 340 }}>
        <div style={pill(colors.amber, 34)}>sunshine99</div>
      </Appear>
      <Node label="SHA-256" sub="one-way" icon="#" color={colors.violet} x={760} y={310} w={300} active={frame >= feed && frame < out + 10} />
      <Flyer from={[200, 370]} to={[640, 370]} start={feed} duration={18} color={colors.amber} size={26}>
        sunshine99
      </Flyer>
      {frame >= out ? (
        <Card title="fingerprint" color={colors.cyan} style={{ left: 70, top: 520, width: 940, padding: "14px 24px" }}>
          <Digest hex={HASHES.sunshine} p={ramp(frame, out, out + 24)} size={30} />
        </Card>
      ) : null}
      {frame >= back ? (
        <>
          <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
            <path d={`M 640 470 Q 420 460 ${interpolate(ramp(frame, back, back + 14), [0, 1], [640, 300])} 420`} stroke={colors.red} strokeWidth={6} fill="none" strokeDasharray="12 10" />
          </svg>
          <Stamp text="No way back" at={back + 14} color={colors.red} rotate={-6} size={50} style={{ left: 250, top: 420 }} />
        </>
      ) : null}
      <Stage arjun={frame >= line(1).from ? "confused" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={feed} sound="send" volume={0.45} />
      <Sfx at={out} sound="typing" volume={0.4} />
      <Sfx at={back + 14} sound="impact" volume={0.5} />
    </AbsoluteFill>
  );
};

/** Scene 3: at login, hash what they typed and compare fingerprints. */
export const LoginScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const typed = at(0, 0.08);
  const hash = at(0, 0.35);
  const compare = at(0, 0.55);
  const match = at(0, 0.8);
  const dots = Math.min(10, Math.max(0, Math.floor((frame - typed) / 2)));
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.cyan} showCode={false} />
      <Heading text="Logging in" color={colors.green} />
      <Card color={colors.violet} style={{ left: 200, top: 320, width: 680, padding: "14px 24px" }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 24, color: colors.muted }}>password</div>
        <div style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 40, letterSpacing: 8, color: colors.text }}>{"*".repeat(dots)}</div>
      </Card>
      {frame >= hash ? (
        <div style={{ position: "absolute", left: 70, top: 480, width: 940 }}>
          <div style={{ fontFamily: fonts.mono, fontSize: 22, color: colors.muted }}>hash(typed)</div>
          <Digest hex={HASHES.sunshine} p={ramp(frame, hash, hash + 16)} size={24} match={ramp(frame, compare, match)} />
          <div style={{ fontFamily: fonts.mono, fontSize: 22, color: colors.muted, marginTop: 14 }}>stored in database</div>
          <Digest hex={HASHES.sunshine} p={ramp(frame, compare - 6, compare)} size={24} color={colors.violet} match={ramp(frame, compare, match)} />
        </div>
      ) : null}
      <Stamp text="Match" at={match} color={colors.green} rotate={-8} size={60} style={{ left: 620, top: 650 }} />
      <Stage arjun={frame >= line(1).from ? "excited" : "thinking"} tokki={frame >= match ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={typed} sound="typing" volume={0.4} />
      <Sfx at={compare} sound="rise" volume={0.35} />
      <Sfx at={match} sound="ding" volume={0.55} />
    </AbsoluteFill>
  );
};

const USERS = [
  { who: "asha", salt: "x9Qa", salted: HASHES.ashaSalted },
  { who: "ravi", salt: "k2Rm", salted: HASHES.raviSalted },
];

/** Scene 4: same password, same hash, until each user gets a salt. */
export const SaltScene: React.FC = () => {
  const { frame, at } = useBeats();
  const same = at(0, 0.6);
  const salt = at(1, 0.15);
  const differ = at(1, 0.62);
  return (
    <AbsoluteFill>
      <Background hueA={colors.amber} hueB={colors.pink} showCode={false} />
      <Heading text={frame >= salt ? "Add salt" : "Same password = same hash?"} color={colors.amber} size={50} />
      {USERS.map((u, i) => {
        const y = 330 + i * 230;
        const salted = frame >= differ;
        return (
          <div key={u.who} style={{ position: "absolute", left: 70, top: y, width: 940 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <div style={{ width: 110, fontFamily: fonts.sans, fontWeight: 800, fontSize: 32, color: colors.text }}>{u.who}</div>
              {frame >= salt ? <div style={{ ...pill(colors.pink, 28), transform: `scale(${ramp(frame, salt + i * 6, salt + i * 6 + 8)})` }}>{u.salt}</div> : null}
              {frame >= salt ? <span style={{ fontFamily: fonts.mono, fontSize: 30, color: colors.muted }}>+</span> : null}
              <div style={pill(colors.amber, 28)}>123456</div>
            </div>
            <Card color={salted ? colors.green : frame >= same ? colors.red : colors.cyan} style={{ position: "relative", marginTop: 12, padding: "10px 18px" }}>
              <Digest hex={salted ? u.salted : HASHES.plain123456} size={22} color={salted ? colors.green : frame >= same ? colors.red : colors.cyan} />
            </Card>
          </div>
        );
      })}
      {frame >= same && frame < differ ? <Stamp text="Identical!" at={same} color={colors.red} rotate={-6} size={50} style={{ left: 560, top: 520 }} /> : null}
      <Stamp text="Unique" at={differ} color={colors.green} rotate={6} size={56} style={{ left: 620, top: 520 }} />
      <Stage arjun={frame >= differ ? "happy" : frame >= same ? "shocked" : "thinking"} tokki={frame >= differ ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={same} sound="glitch" volume={0.4} />
      <Sfx at={salt} sound="pop" volume={0.45} />
      <Sfx at={differ} sound="ding" volume={0.5} />
    </AbsoluteFill>
  );
};

/** Scene 5: a slow hash barely costs one login, but billions of guesses take years. */
export const SlowScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const one = at(0, 0.35);
  const many = at(0, 0.65);
  const yearsP = ramp(frame, many + 6, many + 40);
  return (
    <AbsoluteFill>
      <Background hueA={colors.violet} hueB={colors.red} showCode={false} />
      <Heading text="bcrypt: slow on purpose" color={colors.violet} />
      <Appear at={one} from="left" style={{ left: 70, top: 330, width: 940 }}>
        <Card color={colors.green} style={{ position: "relative", padding: "16px 26px" }}>
          <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 32, color: colors.text }}>You logging in once</div>
          <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: 64, color: colors.green }}>0.25 s</div>
        </Card>
      </Appear>
      <Appear at={many} from="right" style={{ left: 70, top: 540, width: 940 }}>
        <Card color={colors.red} style={{ position: "relative", padding: "16px 26px" }}>
          <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 32, color: colors.text }}>Attacker trying 1 billion guesses</div>
          <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: 64, color: colors.red }}>{(7.9 * yearsP).toFixed(1)} years</div>
          <div style={{ fontFamily: fonts.mono, fontSize: 20, color: colors.muted }}>at 0.25 s per guess, one machine</div>
        </Card>
      </Appear>
      <ImpactText text="Clever." at={line(1).from + 16} hold={30} color={colors.cyan} fontSize={130} top={450} rotate={-5} />
      <Stage arjun={frame >= line(1).from ? "excited" : frame >= many + 30 ? "shocked" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={one} sound="pop" volume={0.45} />
      <Sfx at={many} sound="rise" volume={0.45} />
      <Sfx at={many + 40} sound="impact" volume={0.5} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Hash it. Salt it. Make it slow."
    highlight={["Hash", "Salt", "slow."]}
    hueA={colors.violet}
    hueB={colors.green}
    items={[
      { title: "Hash", sub: "one-way", color: colors.cyan },
      { title: "Salt", sub: "per user", color: colors.pink },
      { title: "Slow", sub: "bcrypt / Argon2", color: colors.violet },
    ]}
  />
);
