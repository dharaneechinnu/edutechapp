import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { Background, BrowserWindow, Camera, Flash, ImpactText, ScreenShake, ServerIcon, SpeedLines } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Flyer, Heading, Node, RecapOutro, Stamp, TypeText, Wire, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";

const DOMAIN = "myblog.dev";
const IP = "104.21.48.7";

/** Simple padlock drawing. */
const Padlock: React.FC<{ size: number; color?: string; open?: number }> = ({ size, color = colors.green, open = 0 }) => (
  <svg width={size} height={size * 1.2} viewBox="0 0 100 120" style={{ overflow: "visible", filter: `drop-shadow(0 0 16px ${color})` }}>
    <path d={`M 28 ${52 - open * 14} V ${34 - open * 14} a 22 22 0 0 1 44 0 V 52`} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" />
    <rect x={12} y={50} width={76} height={62} rx={14} fill={color} />
    <circle cx={50} cy={76} r={8} fill={colors.bg} />
    <rect x={46} y={78} width={8} height={18} rx={3} fill={colors.bg} />
  </svg>
);

/** Scene 1: type a URL, smash Enter. What happens next? */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const { fps } = useVideoConfig();
  const enter = at(0, 0.42);
  const press = spring({ frame: frame - enter, fps, config: { damping: 8, stiffness: 300 } });
  const loaded = enter + 8;
  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.purple} />
      <ScreenShake hits={[enter + 1]} strength={16}>
        <Camera keys={[{ frame: 0, scale: 1.15, y: 160 }, { frame: 40, scale: 1, y: 0 }]}>
          <BrowserWindow url="" width={940} height={430} accent={colors.blue} style={{ left: 70, top: 240 }}>
            {frame >= loaded ? (
              <div style={{ position: "absolute", inset: 0, padding: 40, opacity: ramp(frame, loaded, loaded + 8) }}>
                <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: 64, color: colors.text }}>My Blog</div>
                {[80, 62, 72].map((w, i) => (
                  <div key={i} style={{ marginTop: 22, height: 24, width: `${w}%`, borderRadius: 12, background: [colors.purple, colors.blue, colors.cyan][i], opacity: 0.6 }} />
                ))}
              </div>
            ) : null}
          </BrowserWindow>
          <div style={{ position: "absolute", left: 182, top: 254, height: 44, display: "flex", alignItems: "center", fontFamily: fonts.mono, fontSize: 26, color: colors.text }}>
            <TypeText text={DOMAIN} start={4} cps={14} caret={frame < enter} />
          </div>
          {/* the Enter key */}
          <div style={{ position: "absolute", left: 540 - 150, top: 700, width: 300, height: 110, transform: `translateY(${frame >= enter ? (1 - press) * 18 : 0}px)` }}>
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 24,
                background: `linear-gradient(180deg, ${colors.navyLight}, ${colors.navy})`,
                border: `4px solid ${frame >= enter ? colors.cyan : colors.violet}`,
                boxShadow: frame >= enter ? `0 0 50px ${colors.cyan}` : `0 14px 0 ${colors.bgDeep}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: fonts.mono,
                fontWeight: 800,
                fontSize: 46,
                letterSpacing: 4,
                color: colors.text,
              }}
            >
              ENTER
            </div>
          </div>
        </Camera>
        <Appear at={line(1).from + 10} style={{ left: 0, right: 0, top: 610, display: "flex", justifyContent: "center" }}>
          <div style={pill(colors.amber, 34)}>SPEED-RUN: 4 steps</div>
        </Appear>
        <Stage arjun={frame >= enter ? "excited" : "thinking"} tokki="excited" tokkiEnterAt={line(1).from - 12} arjunLook={[0.3, -0.8]} />
      </ScreenShake>
      <Flash at={enter} color={colors.cyan} />
      <Sfx at={4} sound="typing" volume={0.45} />
      <Sfx at={enter} sound="impact" volume={0.6} />
      <Sfx at={line(1).from - 12} sound="whoosh" volume={0.5} />
    </AbsoluteFill>
  );
};

const BOOK = [
  ["google.com", "142.250.80.46"],
  ["github.com", "140.82.112.3"],
  [DOMAIN, IP],
  ["wikipedia.org", "208.80.154.224"],
];

/** Scene 2: DNS looks the name up and answers with an IP address. */
export const DnsScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const ask = at(0, 0.3);
  const book = line(1).from;
  const reply = at(2, 0.35);
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.blue} />
      <Heading text="Step 1: DNS lookup" color={colors.cyan} />
      <Node label="Browser" sub="you" icon="www" color={colors.violet} x={240} y={340} w={280} active={frame < reply} />
      <Node label="DNS" sub="name → address" icon="?" color={colors.cyan} x={840} y={340} w={280} active={frame >= ask && frame < reply + 20} />
      <Wire from={[380, 420]} to={[700, 420]} at={4} color={colors.cyan} />
      <Flyer from={[300, 520]} to={[800, 520]} start={ask} duration={22} arc={60} color={colors.violet} size={26}>
        {DOMAIN} ?
      </Flyer>
      {frame >= book ? (
        <Card title="Internet phone book" color={colors.cyan} style={{ left: 150, top: 560, width: 780, padding: "16px 24px", opacity: ramp(frame, book, book + 8) }}>
          {BOOK.map(([name, ip], i) => {
            const hit = name === DOMAIN && frame >= at(2, 0.1);
            return (
              <div key={name} style={{ display: "flex", justifyContent: "space-between", fontFamily: fonts.mono, fontSize: 26, padding: "4px 10px", borderRadius: 10, background: hit ? `${colors.green}33` : "transparent", color: hit ? colors.text : colors.muted, opacity: ramp(frame, book + i * 4, book + i * 4 + 6) }}>
                <span>{name}</span>
                <span style={{ color: hit ? colors.green : colors.dim }}>{ip}</span>
              </div>
            );
          })}
        </Card>
      ) : null}
      <Flyer from={[800, 520]} to={[540, 425]} start={reply} duration={22} arc={80} color={colors.green} size={30} stay>
        {IP}
      </Flyer>
      <Stage arjun={frame >= book ? "happy" : "thinking"} tokki={frame >= reply ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={ask} sound="send" volume={0.5} />
      <Sfx at={book} sound="pop" volume={0.45} />
      <Sfx at={reply} sound="ding" volume={0.5} />
    </AbsoluteFill>
  );
};

/** Scene 3: TCP handshake, then TLS wraps it in encryption. */
export const ConnectScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const { fps } = useVideoConfig();
  const shake = [at(0, 0.12), at(0, 0.24), at(0, 0.36)];
  const tls = at(0, 0.62);
  const lock = line(1).from;
  const tunnel = ramp(frame, tls, tls + 18);
  const lockS = spring({ frame: frame - lock, fps, config: { damping: 9, stiffness: 200 } });
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.blue} showCode={false} />
      <Heading text="Step 2: Connect + encrypt" color={colors.green} />
      <Node label="Browser" icon="www" color={colors.violet} x={170} y={360} w={240} />
      <ServerIcon size={170} label={IP} accent={colors.blue} style={{ left: 800, top: 340 }} />
      {/* the encrypted tunnel */}
      <div
        style={{
          position: "absolute",
          left: 300,
          top: 420,
          width: 480 * tunnel,
          height: 120,
          borderRadius: 60,
          border: `5px solid ${colors.green}`,
          background: `repeating-linear-gradient(90deg, ${colors.green}22 0 20px, transparent 20px 40px)`,
          backgroundPositionX: frame * 3,
          boxShadow: `0 0 40px ${colors.green}88`,
          opacity: tunnel,
        }}
      />
      {["SYN", "SYN-ACK", "ACK"].map((m, i) => (
        <Flyer key={m} from={i === 1 ? [780, 480] : [300, 480]} to={i === 1 ? [300, 480] : [780, 480]} start={shake[i]} duration={14} color={[colors.cyan, colors.amber, colors.cyan][i]} size={26}>
          {m}
        </Flyer>
      ))}
      <Appear at={shake[2] + 14} out={tls} style={{ left: 0, right: 0, top: 600, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.cyan, 30)}>handshake done</div>
      </Appear>
      <Appear at={tls + 10} style={{ left: 0, right: 0, top: 600, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.green, 30)}>TLS: nobody can read this</div>
      </Appear>
      {frame >= lock ? (
        <div style={{ position: "absolute", left: 540 - 60, top: 405, transform: `scale(${lockS}) rotate(${(1 - lockS) * -30}deg)` }}>
          <Padlock size={120} open={1 - lockS} />
        </div>
      ) : null}
      <Stage arjun={frame >= lock ? "excited" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      {shake.map((s) => (
        <Sfx key={s} at={s} sound="blip" volume={0.45} />
      ))}
      <Sfx at={tls} sound="rise" volume={0.4} />
      <Sfx at={lock} sound="click" volume={0.6} />
    </AbsoluteFill>
  );
};

const Code: React.FC<{ lines: string[]; color: string }> = ({ lines, color }) => (
  <div style={{ fontFamily: fonts.mono, fontSize: 26, lineHeight: 1.45, color: colors.text }}>
    {lines.map((l, i) => (
      <div key={i} style={{ color: i === 0 ? color : colors.muted, fontWeight: i === 0 ? 800 : 500 }}>
        {l}
      </div>
    ))}
  </div>
);

/** Scene 4: GET / → 200 OK + HTML. */
export const RequestScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const send = at(0, 0.08);
  const reply = at(0, 0.5);
  const ok = at(0, 0.58);
  const travel = (start: number, a: number, b: number) => interpolate(frame, [start, start + 18], [a, b], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Background hueA={colors.violet} hueB={colors.green} showCode={false} />
      <Heading text="Step 3: Ask for the page" color={colors.violet} />
      <SpeedLines from={ok} to={ok + 24} cx={540} cy={500} color={colors.green} />
      <ScreenShake hits={[ok + 1]} strength={20}>
        <Node label="Browser" icon="www" color={colors.violet} x={170} y={330} w={240} />
        <ServerIcon size={150} label="Server" accent={colors.blue} style={{ left: 830, top: 310 }} />
        {frame >= send ? (
          <Card color={colors.cyan} style={{ left: travel(send, 60, 330), top: 330, width: 420, padding: "16px 22px", opacity: frame < reply ? 1 : 1 - ramp(frame, reply, reply + 8) }}>
            <Code lines={["GET / HTTP/1.1", `Host: ${DOMAIN}`]} color={colors.cyan} />
          </Card>
        ) : null}
        {frame >= reply ? (
          <Card color={colors.green} style={{ left: travel(reply, 560, 70), top: 540, width: 560, padding: "16px 22px" }}>
            <Code lines={["HTTP/1.1 200 OK", "Content-Type: text/html", "<html><h1>My Blog</h1>…"]} color={colors.green} />
          </Card>
        ) : null}
        <Stage arjun={frame >= line(1).from ? "happy" : frame >= ok ? "excited" : "thinking"} tokki={frame >= ok ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      </ScreenShake>
      <ImpactText text="200 OK" at={ok} hold={40} color={colors.green} fontSize={170} top={370} rotate={-4} />
      <Sfx at={send} sound="send" volume={0.5} />
      <Sfx at={ok} sound="impact" volume={0.65} />
    </AbsoluteFill>
  );
};

const STAGES = [
  { title: "HTML", color: colors.amber },
  { title: "DOM tree", color: colors.cyan },
  { title: "Layout", color: colors.violet },
  { title: "Paint", color: colors.green },
];

const StageArt: React.FC<{ i: number; p: number }> = ({ i, p }) => {
  if (i === 0)
    return (
      <div style={{ fontFamily: fonts.mono, fontSize: 22, lineHeight: 1.4, color: colors.muted, whiteSpace: "pre" }}>
        {"<body>\n  <h1>My Blog</h1>\n  <p>Post…</p>\n</body>".slice(0, Math.floor(p * 48))}
      </div>
    );
  if (i === 1) {
    const nodes: [number, number, string][] = [[180, 24, "body"], [90, 104, "h1"], [270, 104, "p"]];
    return (
      <svg width={360} height={150} style={{ overflow: "visible" }}>
        {nodes.slice(1).map(([x, y], k) => (
          <line key={k} x1={180} y1={44} x2={180 + (x - 180) * p} y2={44 + (y - 44) * p} stroke={colors.cyan} strokeWidth={4} />
        ))}
        {nodes.map(([x, y, t], k) => (
          <g key={t} opacity={k === 0 || p > 0.5 ? 1 : 0}>
            <rect x={x - 50} y={y} width={100} height={40} rx={12} fill={colors.navy} stroke={colors.cyan} strokeWidth={3} />
            <text x={x} y={y + 28} textAnchor="middle" fontFamily="JetBrains Mono" fontSize={20} fill={colors.text}>{t}</text>
          </g>
        ))}
      </svg>
    );
  }
  if (i === 2)
    return (
      <div style={{ position: "relative", width: 360, height: 150 }}>
        {[[0, 0, 360, 40], [0, 54, 230, 96], [244, 54, 116, 96]].map(([x, y, w, h], k) => (
          <div key={k} style={{ position: "absolute", left: x, top: y, width: w * Math.min(1, p * 1.4), height: h, border: `3px dashed ${colors.violet}`, borderRadius: 10 }} />
        ))}
      </div>
    );
  return (
    <div style={{ position: "relative", width: 360, height: 150, opacity: p }}>
      <div style={{ height: 40, borderRadius: 10, background: `linear-gradient(90deg, ${colors.purple}, ${colors.blue})`, fontFamily: fonts.sans, fontWeight: 900, fontSize: 26, color: colors.text, paddingLeft: 12, lineHeight: "40px" }}>My Blog</div>
      <div style={{ display: "flex", gap: 14, marginTop: 14 }}>
        <div style={{ width: 230, height: 96, borderRadius: 10, background: `${colors.cyan}55` }} />
        <div style={{ width: 116, height: 96, borderRadius: 10, background: `${colors.pink}55` }} />
      </div>
    </div>
  );
};

/** Scene 5: HTML → DOM → layout → paint. */
export const RenderScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const starts = [at(0, 0.22), at(0, 0.4), at(0, 0.6), at(0, 0.8)];
  const wow = line(1).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.amber} hueB={colors.purple} showCode={false} />
      <Heading text="Step 4: Render" color={colors.amber} />
      <div style={{ position: "absolute", left: 60, top: 320, width: 960, display: "flex", flexWrap: "wrap", gap: 20 }}>
        {STAGES.map((s, i) => {
          const p = ramp(frame, starts[i], starts[i] + 20);
          const active = frame >= starts[i];
          return (
            <div key={s.title} style={{ width: 470, height: 220, boxSizing: "border-box", padding: "14px 20px", borderRadius: 26, background: `${colors.navy}DD`, border: `3px solid ${active ? s.color : colors.dim}`, boxShadow: active ? `0 0 30px ${s.color}66` : "none", opacity: active ? 1 : 0.35 }}>
              <div style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 24, color: s.color, marginBottom: 8 }}>
                {i + 1}. {s.title}
              </div>
              <StageArt i={i} p={p} />
            </div>
          );
        })}
      </div>
      <Stamp text="< 1 second" at={wow + 6} color={colors.cyan} rotate={-8} size={60} style={{ left: 300, top: 470 }} />
      <Stage arjun={frame >= wow ? "shocked" : "thinking"} tokki={frame >= wow ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      {starts.map((s) => (
        <Sfx key={s} at={s} sound="pop" volume={0.4} />
      ))}
      <Sfx at={wow + 6} sound="impact" volume={0.55} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Every click, every time"
    highlight={["click,", "time"]}
    hueA={colors.blue}
    hueB={colors.green}
    items={[
      { title: "DNS", sub: "name → IP", color: colors.cyan },
      { title: "Connect", sub: "TCP + TLS", color: colors.green },
      { title: "Request", sub: "GET → 200", color: colors.violet },
      { title: "Render", sub: "DOM → paint", color: colors.amber },
    ]}
  />
);
