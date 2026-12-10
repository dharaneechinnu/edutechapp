import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { progress } from "../../../animations";
import { Background, BrowserWindow, Confetti, Flash, ScreenShake } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { FAST_SECONDS, POSTS, SLOW_SECONDS } from "../data";
import { Stage } from "../../shared/Stage";

const TITLES = ["Why my page was slow", "N+1 queries, explained", "select_related 101", "Indexes vs joins"];

/** Scene 6: the page snaps in, and the before/after numbers. */
export const ResultScene: React.FC = () => {
  const { frame, line } = useScene();
  const { fps } = useVideoConfig();
  const whoa = line(0).from;
  const loaded = progress(frame, 2, 10);
  const stats = line(1).from;

  return (
    <AbsoluteFill>
      <Background hueA={colors.green} hueB={colors.cyan} />
      <ScreenShake hits={[whoa + 1]} strength={14}>
        <BrowserWindow url="myblog.dev/posts" width={940} height={330} loading={loaded} accent={colors.green} style={{ left: 70, top: 240 }}>
          {TITLES.slice(0, 3).map((t, i) => {
            const s = spring({ frame: frame - 6 - i * 3, fps, config: { damping: 12, stiffness: 200 } });
            return (
              <div
                key={t}
                style={{
                  position: "absolute",
                  left: 30,
                  right: 30,
                  top: 22 + i * 80,
                  height: 66,
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  transform: `translateX(${(1 - s) * 200}px)`,
                  opacity: s,
                }}
              >
                <div style={{ width: 54, height: 54, borderRadius: 27, background: [colors.pink, colors.amber, colors.cyan][i] }} />
                <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 34, color: colors.text }}>{t}</div>
                <div style={{ marginLeft: "auto", fontFamily: fonts.mono, fontSize: 22, color: colors.muted }}>by Arjun</div>
              </div>
            );
          })}
          <div style={{ position: "absolute", right: 24, top: 8, fontFamily: fonts.mono, fontWeight: 800, fontSize: 28, color: colors.green }}>
            {FAST_SECONDS}s
          </div>
        </BrowserWindow>

        {/* before / after */}
        <div style={{ position: "absolute", left: 70, right: 70, top: 610, display: "flex", flexDirection: "column", gap: 18 }}>
          {[
            { label: "Before", q: POSTS + 1, s: SLOW_SECONDS, color: colors.red, at: stats },
            { label: "After", q: 1, s: FAST_SECONDS, color: colors.green, at: stats + 10 },
          ].map((row) => {
            const grow = spring({ frame: frame - row.at, fps, config: { damping: 18, stiffness: 90 } });
            return (
              <div key={row.label} style={{ display: "flex", alignItems: "center", gap: 18, opacity: Math.min(1, grow * 2) }}>
                <div style={{ width: 130, fontFamily: fonts.sans, fontWeight: 900, fontSize: 34, color: row.color }}>{row.label}</div>
                <div style={{ flex: 1, height: 52, borderRadius: 14, background: "#ffffff12", overflow: "hidden" }}>
                  <div style={{ width: `${(row.s / SLOW_SECONDS) * 100 * grow}%`, minWidth: 14, height: "100%", background: row.color, boxShadow: `0 0 20px ${row.color}` }} />
                </div>
                <div style={{ width: 340, fontFamily: fonts.mono, fontWeight: 800, fontSize: 28, whiteSpace: "nowrap", color: colors.text, textAlign: "right" }}>
                  {row.q} {row.q === 1 ? "query" : "queries"} · {row.s}s
                </div>
              </div>
            );
          })}
        </div>

        <Stage
          arjun={frame >= whoa ? "excited" : "happy"}
          arjunJump={frame >= whoa ? -Math.abs(Math.sin((frame - whoa) / 4)) * 30 * interpolate(frame, [whoa, whoa + 40], [1, 0], { extrapolateRight: "clamp" }) : 0}
          tokki="excited"
          tokkiArmsUp={progress(frame, whoa, whoa + 10)}
        />
      </ScreenShake>
      <Flash at={whoa} color={colors.green} />
      <Confetti at={whoa} x={540} y={420} />
      <Sfx at={whoa} sound="ding" volume={0.6} />
      <Sfx at={whoa} sound="pop" volume={0.5} />
    </AbsoluteFill>
  );
};
