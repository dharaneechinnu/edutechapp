import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { Background, Flash, ImpactText, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Flyer, Heading, Node, RecapOutro, Stamp, Wire, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";

const BUZZ = ["REST", "endpoint", "GET /users", "JSON", "API key", "200 OK"];

/** Scene 1: buzzwords swirl around a confused Arjun. */
export const HookScene: React.FC = () => {
  const { frame, line } = useBeats();
  const sign = line(1).from + 6;
  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.pink} />
      {BUZZ.map((b, i) => {
        const a = (i / BUZZ.length) * Math.PI * 2 + frame / 40;
        const r = 330 + Math.sin(frame / 15 + i) * 30;
        const fade = frame < sign ? ramp(frame, i * 4, i * 4 + 10) : 1 - ramp(frame, sign, sign + 10);
        return (
          <div key={b} style={{ position: "absolute", left: 540 + Math.cos(a) * r, top: 520 + Math.sin(a) * r * 0.55, transform: "translate(-50%, -50%)", opacity: fade, ...pill([colors.cyan, colors.violet, colors.pink, colors.amber][i % 4], 28) }}>
            {b}
          </div>
        );
      })}
      {frame < sign ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 380, textAlign: "center", fontFamily: fonts.sans, fontWeight: 900, fontSize: 260, color: colors.amber, textShadow: `0 0 40px ${colors.amber}`, transform: `rotate(${Math.sin(frame / 6) * 8}deg)`, opacity: ramp(frame, 10, 20) }}>
          ?
        </div>
      ) : (
        <Appear at={sign} from="scale" style={{ left: 140, right: 140, top: 340 }}>
          <div style={{ padding: "40px 20px", borderRadius: 40, border: `6px solid ${colors.pink}`, boxShadow: `0 0 60px ${colors.pink}, inset 0 0 40px ${colors.pink}55`, textAlign: "center", fontFamily: fonts.sans, fontWeight: 900, fontSize: 90, letterSpacing: 6, color: colors.text, textShadow: `0 0 30px ${colors.pink}` }}>
            RESTAURANT
            <div style={{ fontFamily: fonts.mono, fontSize: 30, letterSpacing: 2, color: colors.pink, marginTop: 6 }}>open 24/7 · serves JSON</div>
          </div>
        </Appear>
      )}
      <Stage arjun={frame >= sign ? "happy" : "confused"} tokki="happy" tokkiEnterAt={line(1).from - 12} arjunLook={[0.2, -0.8]} />
      <Sfx at={line(1).from - 12} sound="whoosh" volume={0.5} />
      <Sfx at={sign} sound="ding" volume={0.5} />
    </AbsoluteFill>
  );
};

/** Scene 2: customer → waiter → kitchen, and back. */
export const WaiterScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const order = at(0, 0.45);
  const dish = at(0, 0.78);
  const roles = [at(1, 0.15), at(1, 0.45), at(1, 0.75)];
  const nodes = [
    { x: 180, label: "You", role: "your app", color: colors.violet, icon: "@" },
    { x: 540, label: "Waiter", role: "the API", color: colors.pink, icon: "API" },
    { x: 900, label: "Kitchen", role: "the server", color: colors.amber, icon: "{ }" },
  ];
  return (
    <AbsoluteFill>
      <Background hueA={colors.pink} hueB={colors.amber} showCode={false} />
      <Heading text="You never enter the kitchen" color={colors.pink} />
      <Wire from={[280, 420]} to={[440, 420]} at={6} color={colors.violet} />
      <Wire from={[640, 420]} to={[800, 420]} at={10} color={colors.pink} />
      {nodes.map((n, i) => (
        <React.Fragment key={n.label}>
          <Node label={n.label} icon={n.icon} color={n.color} x={n.x} y={330} w={230} active={i === 1 && frame >= order && frame < dish + 30} />
          <Appear at={roles[i]} from="down" style={{ left: n.x - 140, width: 280, top: 560, display: "flex", justifyContent: "center" }}>
            <div style={pill(n.color, 28)}>{n.role}</div>
          </Appear>
          <Sfx at={roles[i]} sound="pop" volume={0.4} />
        </React.Fragment>
      ))}
      <Flyer from={[180, 500]} to={[540, 500]} start={order} duration={16} arc={50} color={colors.violet} size={24}>
        1 pizza
      </Flyer>
      <Flyer from={[540, 500]} to={[900, 500]} start={order + 16} duration={16} arc={50} color={colors.pink} size={24}>
        1 pizza
      </Flyer>
      <Flyer from={[900, 680]} to={[180, 680]} start={dish} duration={30} arc={-60} color={colors.amber} size={30}>
        PIZZA
      </Flyer>
      <Stage arjun={frame >= line(1).from ? "excited" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={order} sound="send" volume={0.45} />
      <Sfx at={dish} sound="whoosh" volume={0.45} />
    </AbsoluteFill>
  );
};

const PARTS = [
  { k: "METHOD", v: "GET", color: colors.green },
  { k: "URL", v: "api.myblog.dev/posts/42", color: colors.cyan },
  { k: "HEADERS", v: "Authorization: Bearer …", color: colors.violet },
  { k: "BODY", v: "(empty for GET)", color: colors.amber },
];

/** Scene 3: the parts of a request. */
export const RequestScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const lit = [at(0, 0.3), at(0, 0.52), at(0, 0.7), at(0, 0.85)];
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.violet} showCode={false} />
      <Heading text="The order = a request" color={colors.cyan} />
      <Card title="request" color={colors.cyan} style={{ left: 70, top: 330, width: 940 }}>
        {PARTS.map((p, i) => {
          const on = frame >= lit[i];
          return (
            <div key={p.k} style={{ display: "flex", alignItems: "center", gap: 20, padding: "14px 16px", marginTop: 8, borderRadius: 18, background: on ? `${p.color}22` : "transparent", border: `2px solid ${on ? p.color : "transparent"}`, transform: `translateX(${on ? 0 : -10}px)`, opacity: on ? 1 : 0.35 }}>
              <div style={{ width: 170, fontFamily: fonts.mono, fontWeight: 800, fontSize: 26, color: p.color }}>{p.k}</div>
              <div style={{ fontFamily: fonts.mono, fontWeight: 600, fontSize: 30, color: colors.text, whiteSpace: "nowrap" }}>{p.v}</div>
            </div>
          );
        })}
      </Card>
      <Stamp text="Order up!" at={line(1).from + 4} color={colors.pink} rotate={-8} size={56} style={{ left: 600, top: 270 }} />
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      {lit.map((l) => (
        <Sfx key={l} at={l} sound="click" volume={0.5} />
      ))}
      <Sfx at={line(1).from + 4} sound="pop" volume={0.5} />
    </AbsoluteFill>
  );
};

const CODES = [
  { code: "200", text: "OK", color: colors.green, f: 0.36 },
  { code: "201", text: "Created", color: colors.cyan, f: 0.36 },
  { code: "404", text: "Not found", color: colors.amber, f: 0.55 },
  { code: "500", text: "Server error", color: colors.red, f: 0.75 },
];

/** Scene 4: status codes and JSON; 500 sets the kitchen on fire. */
export const ResponseScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const json = at(0, 0.08);
  const fire = at(0, 0.82);
  const known = line(1).from + 6;
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.red} showCode={false} />
      <ScreenShake hits={[fire + 1, known + 1]} strength={18}>
        <Appear at={json} style={{ left: 70, right: 70, top: 240 }}>
          <Card title="response · JSON" color={colors.green} style={{ position: "relative", padding: "16px 24px" }}>
            <div style={{ fontFamily: fonts.mono, fontSize: 28, lineHeight: 1.4, color: colors.text }}>
              {'{ "id": 42, "title": "Hello API", "likes": 128 }'}
            </div>
          </Card>
        </Appear>
        <div style={{ position: "absolute", left: 70, top: 390, width: 940, display: "flex", gap: 20 }}>
          {CODES.map((c) => {
            const on = frame >= at(0, c.f);
            const isFire = c.code === "500" && frame >= fire;
            const big = c.code === "404" && frame >= known;
            return (
              <div
                key={c.code}
                style={{
                  width: 220,
                  height: 150,
                  boxSizing: "border-box",
                  borderRadius: 26,
                  padding: "14px 22px",
                  border: `4px solid ${on ? c.color : colors.dim}`,
                  background: isFire ? `linear-gradient(0deg, ${colors.red}88, ${colors.amber}33)` : `${colors.navy}DD`,
                  boxShadow: on ? `0 0 ${isFire ? 50 + Math.sin(frame) * 20 : 30}px ${c.color}88` : "none",
                  opacity: on ? 1 : 0.35,
                  transform: `scale(${big ? 1.06 + Math.sin(frame / 3) * 0.02 : 1}) rotate(${isFire ? Math.sin(frame * 1.3) * 1.5 : 0}deg)`,
                }}
              >
                <div style={{ fontFamily: fonts.mono, fontWeight: 900, fontSize: 64, color: c.color, lineHeight: 1 }}>{c.code}</div>
                <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 25, color: colors.text, marginTop: 10, whiteSpace: "nowrap" }}>{c.text}</div>
              </div>
            );
          })}
        </div>
        <Appear at={fire + 4} style={{ left: 740, top: 560 }}>
          <div style={pill(colors.red, 24)}>kitchen on fire!</div>
        </Appear>
        <Stage arjun={frame >= known ? "frustrated" : frame >= fire ? "shocked" : "thinking"} tokki={frame >= fire ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      </ScreenShake>
      <ImpactText text="404" at={known} hold={30} color={colors.amber} fontSize={200} top={420} rotate={6} />
      <Flash at={fire} color={colors.red} />
      <Sfx at={json} sound="pop" volume={0.45} />
      {CODES.map((c, i) => (i === 1 ? null : <Sfx key={c.code} at={at(0, c.f)} sound="click" volume={0.45} />))}
      <Sfx at={fire} sound="glitch" volume={0.5} />
      <Sfx at={known} sound="impact" volume={0.55} />
    </AbsoluteFill>
  );
};

const CLIENTS = [
  { label: "Website", x: 200, y: 280, color: colors.violet },
  { label: "Mobile app", x: 200, y: 600, color: colors.cyan },
  { label: "Partners", x: 880, y: 280, color: colors.amber },
  { label: "Smartwatch", x: 880, y: 600, color: colors.green },
];

/** Scene 5: one API serving many apps. */
export const ManyScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const show = [at(0, 0.35), at(0, 0.5), at(0, 0.72), at(0, 0.85)];
  return (
    <AbsoluteFill>
      <Background hueA={colors.violet} hueB={colors.cyan} />
      <Heading text="One API, many apps" color={colors.violet} />
      {CLIENTS.map((c, i) => {
        if (frame < show[i]) return null;
        const t = ((frame - show[i]) % 30) / 30;
        return (
          <React.Fragment key={c.label}>
            <Wire from={[c.x, c.y + 60]} to={[540, 500]} at={show[i]} color={c.color} />
            <div style={{ position: "absolute", left: interpolate(t, [0, 1], [c.x, 540]) - 10, top: interpolate(t, [0, 1], [c.y + 60, 500]) - 10, width: 20, height: 20, borderRadius: 10, background: c.color, boxShadow: `0 0 16px ${c.color}` }} />
            <Node label={c.label} color={c.color} x={c.x} y={c.y} w={260} />
            <Sfx at={show[i]} sound="pop" volume={0.4} />
          </React.Fragment>
        );
      })}
      <Node label="API" sub="api.myblog.dev" icon="{ }" color={colors.pink} x={540} y={420} w={290} active />
      <Stage arjun={frame >= line(1).from ? "excited" : "happy"} tokki="excited" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Request in, response out"
    highlight={["Request", "response"]}
    hueA={colors.pink}
    hueB={colors.violet}
    items={[
      { title: "Request", sub: "method + URL", color: colors.cyan },
      { title: "API", sub: "the waiter", color: colors.pink },
      { title: "Response", sub: "status + JSON", color: colors.green },
    ]}
  />
);
