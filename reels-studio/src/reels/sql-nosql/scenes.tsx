import React from "react";
import { AbsoluteFill } from "remotion";
import { Background, Flash, ImpactText, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Heading, RecapOutro, Stamp, Wire, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";

const TAKES = [
  { t: "SQL is ancient!", x: 90, y: 560, c: colors.cyan },
  { t: "NoSQL can't do joins!", x: 520, y: 600, c: colors.green },
  { t: "Just use Mongo", x: 140, y: 680, c: colors.green },
  { t: "Postgres forever", x: 580, y: 700, c: colors.cyan },
];

/** Scene 1: SQL vs NoSQL, the internet is fighting. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const vs = 8;
  const calm = line(1).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.green} />
      <ScreenShake hits={[vs + 1]} strength={22}>
        <Appear at={2} from="left" style={{ left: 60, top: 300 }}>
          <div style={{ ...pill(colors.cyan, 80), padding: "20px 40px" }}>SQL</div>
        </Appear>
        <Appear at={4} from="right" style={{ right: 60, top: 300 }}>
          <div style={{ ...pill(colors.green, 80), padding: "20px 40px" }}>NoSQL</div>
        </Appear>
        {TAKES.map((k, i) => {
          const a = at(0, 0.35 + i * 0.12);
          if (frame < a) return null;
          const out = 1 - ramp(frame, calm, calm + 10);
          return (
            <div key={k.t} style={{ position: "absolute", left: k.x, top: k.y, transform: `rotate(${(i % 2 ? 4 : -4) + Math.sin(frame / 3 + i) * 2}deg) scale(${ramp(frame, a, a + 6)})`, opacity: out, ...pill(k.c, 28) }}>
              {k.t}
            </div>
          );
        })}
        <Stage arjun={frame >= calm ? "happy" : "confused"} tokki="happy" tokkiEnterAt={calm - 12} arjunLook={[0.4, -0.8]} />
      </ScreenShake>
      <ImpactText text="VS" at={vs} hold={line(1).from - vs} color={colors.amber} fontSize={190} top={270} rotate={-6} />
      <Flash at={vs} color={colors.amber} />
      <Sfx at={vs} sound="impact" volume={0.6} />
      {TAKES.map((_, i) => (
        <Sfx key={i} at={at(0, 0.35 + i * 0.12)} sound="pop" volume={0.35} />
      ))}
      <Sfx at={calm - 12} sound="whoosh" volume={0.5} />
    </AbsoluteFill>
  );
};

const Table: React.FC<{ name: string; cols: string[]; rows: string[][]; color: string; x: number; y: number; w: number; at: number; hl?: number; frame: number }> = ({ name, cols, rows, color, x, y, w, at, hl, frame }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, borderRadius: 22, overflow: "hidden", border: `3px solid ${color}`, boxShadow: `0 0 30px ${color}44`, background: `${colors.navy}EE`, opacity: ramp(frame, at, at + 8) }}>
    <div style={{ padding: "10px 16px", background: `${color}33`, fontFamily: fonts.mono, fontWeight: 800, fontSize: 26, color }}>{name}</div>
    <div style={{ display: "flex", fontFamily: fonts.mono, fontWeight: 700, fontSize: 21, color: colors.muted, borderBottom: `2px solid ${color}55` }}>
      {cols.map((c, i) => (
        <div key={c} style={{ flex: i === 0 ? 0.6 : 1, padding: "8px 12px", color: i === hl ? colors.amber : undefined }}>{c}</div>
      ))}
    </div>
    {rows.map((r, j) => (
      <div key={j} style={{ display: "flex", fontFamily: fonts.mono, fontSize: 22, color: colors.text, opacity: ramp(frame, at + 8 + j * 5, at + 14 + j * 5) }}>
        {r.map((v, i) => (
          <div key={i} style={{ flex: i === 0 ? 0.6 : 1, padding: "8px 12px", color: i === hl ? colors.amber : undefined, whiteSpace: "nowrap", overflow: "hidden" }}>{v}</div>
        ))}
      </div>
    ))}
  </div>
);

/** Scene 2: tables, rows, fixed columns, linked by keys. */
export const SqlScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const keys = at(0, 0.75);
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.blue} showCode={false} />
      <Heading text="SQL: tables + keys" color={colors.cyan} />
      <Table name="users" cols={["id", "name"]} rows={[["1", "Asha"], ["2", "Ravi"], ["3", "Meera"]]} color={colors.cyan} x={60} y={330} w={430} at={at(0, 0.1)} hl={frame >= keys ? 0 : undefined} frame={frame} />
      <Table name="enrollments" cols={["user_id", "course"]} rows={[["1", "Python"], ["1", "SQL"], ["3", "React"]]} color={colors.blue} x={550} y={330} w={470} at={at(0, 0.3)} hl={frame >= keys ? 0 : undefined} frame={frame} />
      <Wire from={[200, 520]} to={[640, 520]} at={keys} color={colors.amber} />
      <Appear at={keys + 10} style={{ left: 0, right: 0, top: 640, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.amber, 28)}>user_id → users.id (foreign key)</div>
      </Appear>
      <Stamp text="Spreadsheets++" at={line(1).from + 6} color={colors.cyan} rotate={-6} size={46} style={{ left: 300, top: 720 }} />
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={at(0, 0.1)} sound="pop" volume={0.4} />
      <Sfx at={at(0, 0.3)} sound="pop" volume={0.4} />
      <Sfx at={keys} sound="click" volume={0.5} />
    </AbsoluteFill>
  );
};

const Doc: React.FC<{ fields: [string, string, boolean?][]; x: number; y: number; at: number; frame: number; rotate?: number }> = ({ fields, x, y, at, frame, rotate = 0 }) => (
  <Appear at={at} style={{ left: x, top: y, transform: `rotate(${rotate}deg)` }}>
    <div style={{ width: 440, padding: "16px 20px", borderRadius: 24, background: `${colors.navy}F0`, border: `3px solid ${colors.green}`, boxShadow: `0 0 30px ${colors.green}44`, fontFamily: fonts.mono, fontSize: 24, lineHeight: 1.45, color: colors.text }}>
      <div style={{ color: colors.green }}>{"{"}</div>
      {fields.map(([k, v, isNew]) => (
        <div key={k} style={{ paddingLeft: 24, color: isNew ? colors.amber : colors.text, fontWeight: isNew ? 800 : 500, opacity: isNew ? ramp(frame, at, at + 6) : 1 }}>
          <span style={{ color: isNew ? colors.amber : colors.sky }}>"{k}"</span>: {v}
        </div>
      ))}
      <div style={{ color: colors.green }}>{"}"}</div>
    </div>
  </Appear>
);

/** Scene 3: NoSQL documents, each with its own shape. */
export const NosqlScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const changing = line(2).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.cyan} showCode={false} />
      <Heading text="NoSQL: flexible documents" color={colors.green} />
      <Doc x={60} y={320} at={at(0, 0.25)} frame={frame} rotate={-2} fields={[["name", '"Asha"'], ["courses", '["Python", "SQL"]']]} />
      <Doc x={570} y={360} at={at(0, 0.5)} frame={frame} rotate={2} fields={[["name", '"Ravi"'], ["streak", "12"], ["badges", '["night owl"]']]} />
      {frame >= changing + 10 ? (
        <Doc x={300} y={560} at={changing + 10} frame={frame} fields={[["name", '"Meera"'], ["avatar", '"m.png"', true]]} />
      ) : null}
      <Appear at={at(0, 0.75)} style={{ left: 120, top: 560 }}>
        {frame < changing + 10 ? <div style={pill(colors.amber, 26)}>different fields, no problem</div> : null}
      </Appear>
      <Stage arjun={frame >= line(1).from ? "confused" : "thinking"} tokki={frame >= changing ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={at(0, 0.25)} sound="pop" volume={0.4} />
      <Sfx at={at(0, 0.5)} sound="pop" volume={0.4} />
      <Sfx at={changing + 10} sound="ding" volume={0.45} />
    </AbsoluteFill>
  );
};

const ROWS = [
  { k: "Relationships", sql: 1, no: 0.45, f: 0.1 },
  { k: "Transactions", sql: 1, no: 0.5, f: 0.25 },
  { k: "Flexible data", sql: 0.45, no: 1, f: 0.6 },
  { k: "Massive scale", sql: 0.6, no: 1, f: 0.78 },
];

/** Scene 4: where each one shines. */
export const CompareScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.green} showCode={false} />
      <Heading text="Where each one shines" color={colors.text} />
      <div style={{ position: "absolute", left: 360, top: 320, width: 660, display: "flex", justifyContent: "space-around", fontFamily: fonts.mono, fontWeight: 800, fontSize: 30 }}>
        <span style={{ color: colors.cyan }}>SQL</span>
        <span style={{ color: colors.green }}>NoSQL</span>
      </div>
      {ROWS.map((r, i) => {
        const a = at(0, r.f);
        const on = frame >= a;
        const bar = (v: number, c: string) => (
          <div style={{ width: 300, height: 34, borderRadius: 17, background: "#ffffff12", overflow: "hidden" }}>
            <div style={{ width: `${v * 100 * ramp(frame, a, a + 14)}%`, height: "100%", borderRadius: 17, background: c, boxShadow: v === 1 ? `0 0 20px ${c}` : "none", opacity: v === 1 ? 1 : 0.5 }} />
          </div>
        );
        return (
          <div key={r.k} style={{ position: "absolute", left: 50, top: 380 + i * 96, width: 980, height: 80, display: "flex", alignItems: "center", gap: 24, borderRadius: 20, padding: "0 16px", boxSizing: "border-box", background: on ? `${colors.navyLight}CC` : "transparent", opacity: on ? 1 : 0.35 }}>
            <div style={{ width: 280, fontFamily: fonts.sans, fontWeight: 800, fontSize: 32, color: colors.text }}>{r.k}</div>
            {bar(r.sql, colors.cyan)}
            {bar(r.no, colors.green)}
            <Sfx at={a} sound="click" volume={0.4} />
          </div>
        );
      })}
      <Stamp text="Data > hype" at={line(1).from + 10} color={colors.amber} rotate={-8} size={56} style={{ left: 330, top: 540 }} />
      <Stage arjun={frame >= line(1).from ? "happy" : "thinking"} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={line(1).from + 10} sound="impact" volume={0.45} />
    </AbsoluteFill>
  );
};

const ENT = [
  { t: "users", x: 200, y: 340, c: colors.cyan },
  { t: "courses", x: 860, y: 340, c: colors.violet },
  { t: "progress", x: 530, y: 560, c: colors.amber },
];

/** Scene 5: a learning app's data is related, so: Postgres. */
export const VerdictScene: React.FC = () => {
  const { frame, at } = useBeats();
  const ents = [at(1, 0.05), at(1, 0.15), at(1, 0.25)];
  const pg = at(1, 0.72);
  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.cyan} />
      <Heading text="For a learning app?" color={colors.sky} />
      <Wire from={[200, 380]} to={[530, 600]} at={ents[2] + 6} color={colors.amber} />
      <Wire from={[860, 380]} to={[530, 600]} at={ents[2] + 10} color={colors.amber} />
      <Wire from={[200, 380]} to={[860, 380]} at={ents[2] + 14} color={colors.violet} />
      {ENT.map((e, i) => (
        <Appear key={e.t} at={ents[i]} from="scale" style={{ left: e.x - 130, width: 260, top: e.y - 40, display: "flex", justifyContent: "center" }}>
          <div style={pill(e.c, 36)}>{e.t}</div>
        </Appear>
      ))}
      <Appear at={ents[2] + 20} style={{ left: 0, right: 0, top: 460, display: "flex", justifyContent: "center" }}>
        <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 28, color: colors.muted }}>all related</div>
      </Appear>
      <ImpactText text="POSTGRES" at={pg} hold={200} color={colors.cyan} fontSize={140} top={650} rotate={-3} />
      <Stage arjun={frame >= pg ? "excited" : "thinking"} tokki={frame >= pg ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      {ents.map((e) => (
        <Sfx key={e} at={e} sound="pop" volume={0.4} />
      ))}
      <Sfx at={pg} sound="impact" volume={0.6} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Pick by your data"
    highlight={["data"]}
    hueA={colors.cyan}
    hueB={colors.green}
    items={[
      { title: "SQL", sub: "structured + related", color: colors.cyan },
      { title: "NoSQL", sub: "flexible + huge", color: colors.green },
    ]}
  />
);
