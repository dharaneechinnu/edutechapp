import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { AIBrain, Background, Camera, Flash, ScreenShake } from "../../components";
import { colors, fonts } from "../../config/theme";
import { Sfx } from "../SceneContext";
import { Appear, Card, Flyer, Heading, RecapOutro, Stamp, TypeText, pill, ramp, useBeats } from "../shared/kit";
import { Stage } from "../shared/Stage";
import { CHUNKS, MAP, NOISE_DOTS, QUESTION } from "./data";

const ChatRow: React.FC<{ who: "user" | "bot"; children: React.ReactNode; at: number }> = ({ who, children, at }) => (
  <Appear at={at} from={who === "user" ? "right" : "left"} style={{ position: "relative", display: "flex", justifyContent: who === "user" ? "flex-end" : "flex-start", marginBottom: 22 }}>
    <div
      style={{
        maxWidth: 660,
        padding: "20px 26px",
        borderRadius: 28,
        borderBottomRightRadius: who === "user" ? 8 : 28,
        borderBottomLeftRadius: who === "bot" ? 8 : 28,
        background: who === "user" ? `linear-gradient(135deg, ${colors.purple}, ${colors.blue})` : colors.navyLight,
        border: who === "bot" ? `2px solid ${colors.violet}66` : "none",
        fontFamily: fonts.sans,
        fontWeight: 600,
        fontSize: 36,
        lineHeight: 1.3,
        color: colors.text,
      }}
    >
      {children}
    </div>
  </Appear>
);

/** Scene 1: the support bot confidently invents a refund policy. */
export const HookScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const stamp = at(0, 0.55);
  return (
    <AbsoluteFill>
      <Background hueA={colors.red} hueB={colors.purple} />
      <ScreenShake hits={[stamp + 1]} strength={20}>
        <Camera keys={[{ frame: 0, scale: 1.2, y: 200 }, { frame: 40, scale: 1, y: 0 }]}>
          <Card title="Support bot" color={colors.violet} style={{ left: 70, top: 250, width: 940, height: 520 }}>
            <div style={{ position: "absolute", left: 26, right: 26, top: 80 }}>
              <ChatRow who="user" at={4}>What's your refund policy?</ChatRow>
              <ChatRow who="bot" at={22}>
                <TypeText text="Refunds within 30 days, no questions asked!" start={26} cps={34} caret={frame < 70} />
              </ChatRow>
            </div>
          </Card>
          <Appear at={stamp + 18} style={{ left: 0, right: 0, top: 690, display: "flex", justifyContent: "center" }}>
            <div style={pill(colors.green, 30)}>Real policy: 14 days</div>
          </Appear>
        </Camera>
        <Stamp text="Made up" at={stamp} style={{ left: 330, top: 470 }} size={84} />
        <Stage arjun={frame >= stamp ? "shocked" : "neutral"} tokki="thinking" tokkiEnterAt={line(1).from - 12} arjunLook={[0.3, -0.8]} />
      </ScreenShake>
      <Flash at={stamp} color={colors.red} />
      <Sfx at={stamp} sound="impact" volume={0.7} />
      <Sfx at={line(1).from - 12} sound="whoosh" volume={0.5} />
    </AbsoluteFill>
  );
};

const TRAINING = ["Books", "Wikipedia", "Code", "Forums", "News"];
const PRIVATE = ["refund-policy.pdf", "handbook.docx"];

/** Scene 2: the model only knows its training data, your docs bounce off. */
export const MemoryScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const { fps } = useVideoConfig();
  const docsAt = at(0, 0.55);
  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.blue} />
      <Heading text="It only knows its training data" color={colors.violet} at={2} />
      <AIBrain size={360} intensity={0.5} label="LLM" style={{ left: 540 - 180, top: 360 }} />
      {TRAINING.map((t, i) => (
        <Flyer key={t} from={[90 + (i % 2) * 120, 380 + i * 80]} to={[540, 540]} start={6 + i * 9} duration={26} arc={60} color={colors.cyan} size={26}>
          {t}
        </Flyer>
      ))}
      {PRIVATE.map((d, i) => {
        const start = docsAt + i * 12;
        const p = frame - start;
        if (p < 0) return null;
        // fly in, hit the brain, bounce back out
        const s = spring({ frame: p, fps, config: { damping: 9, stiffness: 120 } });
        const hit = p > 14;
        const x = hit ? interpolate(p, [14, 40], [690, 740], { extrapolateRight: "clamp" }) : interpolate(p, [0, 14], [1100, 690], { extrapolateRight: "clamp" });
        const y = 430 + i * 160 + (hit ? Math.sin(Math.min(1, (p - 14) / 20) * Math.PI) * -40 : 0);
        return (
          <React.Fragment key={d}>
            <div style={{ position: "absolute", left: x - 10, top: y, transform: `rotate(${hit ? 10 : 0}deg) scale(${0.7 + 0.3 * s})`, ...pill(colors.amber, 24) }}>{d}</div>
            {hit ? (
              <div style={{ position: "absolute", left: x + 60, top: y - 70, fontFamily: fonts.sans, fontWeight: 900, fontSize: 70, color: colors.red, opacity: ramp(frame, start + 14, start + 20), textShadow: `0 0 20px ${colors.red}` }}>?</div>
            ) : null}
            <Sfx at={start + 14} sound="blip" volume={0.5} />
          </React.Fragment>
        );
      })}
      <Stamp text="Never seen" at={docsAt + 36} color={colors.amber} rotate={-6} size={50} style={{ left: 560, top: 300 }} />
      <Stage arjun={frame >= line(1).from ? "frustrated" : "thinking"} tokki="thinking" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
    </AbsoluteFill>
  );
};

/** The vector map used in scenes 3 and 4. */
const VectorMap: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  /** Chunk dots that have landed (0..1 each). */
  landed: number[];
  /** Which chunk dots are highlighted. */
  lit?: boolean[];
  showNoise?: number;
  children?: React.ReactNode;
}> = ({ x, y, w, h, landed, lit, showNoise = 0, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 30, border: `3px solid ${colors.blue}88`, background: `${colors.navy}CC`, boxShadow: `0 0 40px ${colors.blue}33`, overflow: "hidden" }}>
    <svg width={w} height={h} style={{ position: "absolute", inset: 0 }}>
      {new Array(8).fill(0).map((_, i) => (
        <line key={`v${i}`} x1={(i * w) / 8} y1={0} x2={(i * w) / 8} y2={h} stroke={colors.blue} strokeOpacity={0.12} />
      ))}
      {new Array(8).fill(0).map((_, i) => (
        <line key={`h${i}`} x1={0} y1={(i * h) / 8} x2={w} y2={(i * h) / 8} stroke={colors.blue} strokeOpacity={0.12} />
      ))}
      {NOISE_DOTS.map(([nx, ny], i) => (
        <circle key={i} cx={nx * w} cy={ny * h} r={9} fill={colors.dim} opacity={showNoise} />
      ))}
      {CHUNKS.map((c, i) => {
        const p = landed[i] ?? 0;
        if (p <= 0) return null;
        const on = lit?.[i];
        return (
          <g key={c.text} opacity={Math.min(1, p * 2)}>
            {on ? <circle cx={MAP[i][0] * w} cy={MAP[i][1] * h} r={34} fill={c.color} opacity={0.25} /> : null}
            <circle cx={MAP[i][0] * w} cy={MAP[i][1] * h} r={on ? 18 : 14 * p} fill={c.color} />
          </g>
        );
      })}
    </svg>
    {children}
  </div>
);

/** Scene 3: split the docs into chunks and turn each into a vector. */
export const ChunksScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const split = at(0, 0.3);
  const embed = at(0, 0.62);
  const similar = line(2).from;
  const map = { x: 530, y: 330, w: 480, h: 440 };
  const landed = CHUNKS.map((_, i) => ramp(frame, embed + i * 6 + 20, embed + i * 6 + 26));
  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.cyan} showCode={false} />
      <Heading text="Chunk it. Turn it into numbers." color={colors.cyan} />
      {/* the document, splitting into chunks */}
      <div style={{ position: "absolute", left: 70, top: 330, width: 400 }}>
        {CHUNKS.map((c, i) => {
          const gap = ramp(frame, split + i * 3, split + i * 3 + 14) * 18;
          const vec = frame >= embed + i * 6;
          return (
            <div
              key={c.text}
              style={{
                marginTop: i ? gap : 0,
                padding: "14px 18px",
                borderRadius: i === 0 ? "22px 22px 8px 8px" : i === CHUNKS.length - 1 ? "8px 8px 22px 22px" : 8,
                background: frame >= split ? `${c.color}26` : colors.navyLight,
                border: `2px solid ${frame >= split ? c.color : colors.violet + "55"}`,
                fontFamily: vec ? fonts.mono : fonts.sans,
                fontWeight: 700,
                fontSize: vec ? 22 : 26,
                color: colors.text,
                height: 88,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
              }}
            >
              {vec ? c.vector : c.text}
            </div>
          );
        })}
      </div>
      {CHUNKS.map((c, i) => (
        <Flyer key={c.text} from={[440, 374 + i * 106]} to={[map.x + MAP[i][0] * map.w, map.y + MAP[i][1] * map.h]} start={embed + i * 6} duration={20} arc={40} color={c.color} size={20}>
          {c.short}
        </Flyer>
      ))}
      <VectorMap {...map} landed={landed} lit={frame >= similar ? CHUNKS.map((c) => c.topic === "refund") : undefined}>
        {frame >= similar ? (
          <div
            style={{
              position: "absolute",
              left: MAP[0][0] * map.w - 110,
              top: MAP[0][1] * map.h - 100,
              width: 230,
              height: 210,
              borderRadius: "50%",
              border: `4px dashed ${colors.green}`,
              opacity: ramp(frame, similar, similar + 10),
            }}
          />
        ) : null}
      </VectorMap>
      <Appear at={similar + 8} style={{ left: map.x, width: map.w, top: map.y + map.h + 14, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.green, 24)}>similar meaning = close together</div>
      </Appear>
      <Stage arjun={frame >= line(1).from ? "confused" : "thinking"} tokki={frame >= similar ? "happy" : "neutral"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={split} sound="click" volume={0.5} />
      <Sfx at={embed} sound="whoosh" volume={0.45} />
      <Sfx at={similar} sound="ding" volume={0.4} />
    </AbsoluteFill>
  );
};

/** Scene 4: the question becomes a vector; the nearest chunks light up. */
export const SearchScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const drop = 10;
  const radar = at(0, 0.5);
  const map = { x: 90, y: 360, w: 900, h: 420 };
  const qx = map.x + QUESTION[0] * map.w;
  const qy = map.y + QUESTION[1] * map.h;
  const near = CHUNKS.map((c) => c.topic === "refund");
  const r = ramp(frame, radar, radar + 24);
  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.purple} showCode={false} />
      <Heading text="Search by meaning" color={colors.cyan} />
      <Appear at={2} style={{ left: 0, right: 0, top: 290, display: "flex", justifyContent: "center" }}>
        <div style={pill(colors.amber, 30)}>"How do refunds work?"</div>
      </Appear>
      <VectorMap {...map} landed={CHUNKS.map(() => 1)} lit={frame >= radar + 14 ? near : undefined} showNoise={0.8}>
        <svg width={map.w} height={map.h} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
          <circle cx={QUESTION[0] * map.w} cy={QUESTION[1] * map.h} r={r * 190} fill="none" stroke={colors.amber} strokeWidth={5} opacity={1 - r * 0.6} />
          {CHUNKS.map((c, i) =>
            near[i] ? (
              <line
                key={c.text}
                x1={QUESTION[0] * map.w}
                y1={QUESTION[1] * map.h}
                x2={QUESTION[0] * map.w + (MAP[i][0] * map.w - QUESTION[0] * map.w) * ramp(frame, radar + 14, radar + 24)}
                y2={QUESTION[1] * map.h + (MAP[i][1] * map.h - QUESTION[1] * map.h) * ramp(frame, radar + 14, radar + 24)}
                stroke={colors.green}
                strokeWidth={5}
                strokeDasharray="10 8"
              />
            ) : null,
          )}
        </svg>
        {CHUNKS.map((c, i) =>
          near[i] && frame >= radar + 20 ? (
            <div key={c.text} style={{ position: "absolute", left: MAP[i][0] * map.w + 24, top: MAP[i][1] * map.h - 18, ...pill(c.color, 20), opacity: ramp(frame, radar + 20, radar + 28) }}>
              {c.short}
            </div>
          ) : null,
        )}
      </VectorMap>
      <Flyer from={[540, 320]} to={[qx, qy]} start={drop} duration={18} arc={-20} color={colors.amber} size={20}>
        ?
      </Flyer>
      {frame >= drop + 18 ? <div style={{ position: "absolute", left: qx - 16, top: qy - 16, width: 32, height: 32, transform: "rotate(45deg)", background: colors.amber, boxShadow: `0 0 24px ${colors.amber}` }} /> : null}
      <Stage arjun={frame >= line(1).from ? "excited" : "thinking"} arjunJump={frame >= line(1).from ? -Math.abs(Math.sin((frame - line(1).from) / 4)) * 14 : 0} tokki="happy" arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={drop + 18} sound="pop" volume={0.5} />
      <Sfx at={radar} sound="rise" volume={0.4} />
      <Sfx at={radar + 20} sound="ding" volume={0.4} />
    </AbsoluteFill>
  );
};

/** Scene 5: retrieved chunks go into the prompt; the answer cites its source. */
export const AugmentScene: React.FC = () => {
  const { frame, at, line } = useBeats();
  const paste = at(0, 0.25);
  const rule = at(0, 0.65);
  const answer = at(2, 0.25);
  const book = line(1).from;
  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.green} />
      <Card title="Prompt" color={colors.violet} style={{ left: 70, top: 240, width: 940, height: 330 }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 26, color: colors.muted, marginBottom: 10 }}>CONTEXT</div>
        <div style={{ display: "flex", gap: 14, height: 62 }}>
          {CHUNKS.filter((c) => c.topic === "refund").map((c, i) => (frame >= paste + 16 + i * 8 ? <div key={c.text} style={pill(c.color, 24)}>{c.text}</div> : <div key={c.text} />))}
        </div>
        <div style={{ fontFamily: fonts.mono, fontSize: 26, color: colors.muted, margin: "16px 0 8px" }}>QUESTION</div>
        <div style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 34 }}>How do refunds work?</div>
        <div style={{ marginTop: 14, fontFamily: fonts.mono, fontWeight: 700, fontSize: 26, color: colors.amber, opacity: ramp(frame, rule, rule + 8) }}>
          <TypeText text="Answer using ONLY this context." start={rule} cps={40} caret={false} />
        </div>
      </Card>
      {CHUNKS.filter((c) => c.topic === "refund").map((c, i) => (
        <Flyer key={c.text} from={[i ? 900 : 180, 900]} to={[i ? 640 : 270, 360]} start={paste + i * 8} duration={16} arc={120} color={c.color} size={22}>
          {c.short}
        </Flyer>
      ))}
      {frame >= answer ? (
        <Card title="Answer" color={colors.green} style={{ left: 70, top: 600, width: 940, opacity: ramp(frame, answer, answer + 8), transform: `translateY(${(1 - ramp(frame, answer, answer + 10)) * 40}px)` }}>
          <div style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 36 }}>
            <TypeText text="Refunds are accepted within 14 days." start={answer + 4} cps={36} />
          </div>
          <div style={{ marginTop: 12, ...pill(colors.cyan, 22), display: "inline-block", opacity: ramp(frame, answer + 36, answer + 44) }}>source: refund-policy.pdf, p.2</div>
        </Card>
      ) : null}
      <Stamp text="Open book" at={book + 6} color={colors.cyan} rotate={8} size={52} style={{ left: 580, top: 470 }} />
      <Stage arjun={frame >= book ? "excited" : "thinking"} tokki={frame >= answer ? "excited" : "happy"} arjunLook={[0.6, -0.8]} tokkiLook={[-0.7, -0.8]} />
      <Sfx at={paste} sound="whoosh" volume={0.45} />
      <Sfx at={book + 6} sound="pop" volume={0.5} />
      <Sfx at={answer} sound="typing" volume={0.4} />
      <Sfx at={answer + 36} sound="ding" volume={0.45} />
    </AbsoluteFill>
  );
};

export const OutroScene: React.FC = () => (
  <RecapOutro
    title="Retrieve. Augment. Generate."
    highlight={["Retrieve.", "Augment.", "Generate."]}
    items={[
      { title: "Retrieve", sub: "closest chunks", color: colors.cyan },
      { title: "Augment", sub: "into the prompt", color: colors.violet },
      { title: "Generate", sub: "with sources", color: colors.green },
    ]}
  />
);
