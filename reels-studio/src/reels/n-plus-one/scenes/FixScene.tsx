import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { progress } from "../../../animations";
import { Background, Database, RollingCounter, ServerIcon } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { LOOP_LINES, NEW_LINE, OLD_LINE } from "../data";
import { Stage } from "../../shared/Stage";

const APP_X = 250;
const DB_X = 830;

/** Scene 5: one changed line — select_related — and the 51 trips collapse into one. */
export const FixScene: React.FC = () => {
  const { frame, line } = useScene();
  const { fps } = useVideoConfig();
  const strikeAt = line(0).from + Math.round(line(0).frames * 0.45);
  const typeAt = strikeAt + 12;
  const typedChars = Math.max(0, Math.floor((frame - typeAt) * 1.6));
  const newText = NEW_LINE.slice(0, typedChars);
  const strike = progress(frame, strikeAt, strikeAt + 10);
  const sparkle = spring({ frame: frame - (typeAt + NEW_LINE.length / 1.6), fps, config: { damping: 10 } });
  const joinAt = line(2).from + 6;
  const out = progress(frame, joinAt, joinAt + 22);
  const back = progress(frame, joinAt + 26, joinAt + 50);

  const codeLine = (content: React.ReactNode, n: number, style?: React.CSSProperties) => (
    <div style={{ display: "flex", padding: "2px 10px", borderRadius: 8, ...style }}>
      <span style={{ width: 46, color: colors.dim }}>{n}</span>
      <span style={{ whiteSpace: "pre" }}>{content}</span>
    </div>
  );

  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.blue} />
      {/* editor with a live diff */}
      <div
        style={{
          position: "absolute",
          left: 50,
          right: 50,
          top: 250,
          borderRadius: 30,
          overflow: "hidden",
          background: "#0A0F2Cee",
          border: `2px solid ${colors.green}88`,
          boxShadow: `0 0 ${40 + sparkle * 40}px ${colors.green}55`,
          fontFamily: fonts.mono,
          fontSize: 31,
          lineHeight: 1.6,
          color: colors.text,
        }}
      >
        <div style={{ padding: "14px 24px", background: "#121845", fontSize: 22, color: colors.muted }}>views.py · 1 line changed</div>
        <div style={{ padding: "16px 14px" }}>
          {codeLine(
            <span style={{ position: "relative", color: strike > 0 ? colors.red : colors.text }}>
              {OLD_LINE}
              <span style={{ position: "absolute", left: 0, top: "52%", height: 4, width: `${strike * 100}%`, background: colors.red }} />
            </span>,
            1,
            { background: strike > 0 ? `${colors.red}1F` : "transparent", opacity: frame > typeAt + 40 ? 0.5 : 1 },
          )}
          {frame >= typeAt
            ? codeLine(
                <span style={{ color: colors.green }}>
                  {newText}
                  {typedChars < NEW_LINE.length ? "▌" : ""}
                </span>,
                1,
                { background: `${colors.green}22` },
              )
            : null}
          {LOOP_LINES.map((l, i) => codeLine(l, i + 2))}
        </div>
      </div>

      {/* one round trip with a JOIN */}
      <div style={{ opacity: progress(frame, line(1).from, line(1).from + 12) }}>
        <ServerIcon size={120} accent={colors.violet} style={{ left: APP_X - 60, top: 600 }} />
        <Database width={130} accent={colors.blue} style={{ left: DB_X - 65, top: 600 }} />
        {out > 0 && out < 1 ? (
          <div style={{ position: "absolute", left: interpolate(out, [0, 1], [APP_X + 70, DB_X - 80]), top: 650, transform: "translate(-50%, -50%)", ...pill(colors.green) }}>
            SELECT … JOIN author
          </div>
        ) : null}
        {back > 0 && back < 1 ? (
          <div style={{ position: "absolute", left: interpolate(back, [0, 1], [DB_X - 80, APP_X + 70]), top: 720, transform: "translate(-50%, -50%)", ...pill(colors.cyan), fontSize: 26 }}>
            50 posts + authors
          </div>
        ) : null}
        {frame >= joinAt + 50 ? (
          <RollingCounter from={51} to={1} start={joinAt + 50} end={joinAt + 80} label="queries" color={colors.green} fontSize={84} style={{ left: 380, width: 320, top: 600 }} />
        ) : null}
      </div>

      <Stage
        arjun={frame >= line(2).from ? "happy" : frame >= line(1).from ? "confused" : "thinking"}
        tokki={frame >= line(2).from ? "happy" : "neutral"}
        arjunLook={[0.3, -0.9]}
      />
      <Sfx at={strikeAt} sound="glitch" volume={0.35} />
      <Sfx at={typeAt} sound="typing" volume={0.45} />
      <Sfx at={joinAt} sound="send" volume={0.5} />
      <Sfx at={joinAt + 80} sound="ding" volume={0.55} />
    </AbsoluteFill>
  );
};

const pill = (color: string): React.CSSProperties => ({
  padding: "10px 22px",
  borderRadius: 16,
  background: `${color}33`,
  border: `3px solid ${color}`,
  boxShadow: `0 0 26px ${color}`,
  fontFamily: fonts.mono,
  fontWeight: 800,
  fontSize: 28,
  color: colors.text,
  whiteSpace: "nowrap",
});
