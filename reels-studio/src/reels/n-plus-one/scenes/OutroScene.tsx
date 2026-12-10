import React from "react";
import { AbsoluteFill, spring, useVideoConfig } from "remotion";
import { progress } from "../../../animations";
import { Background, KineticTitle } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { FIXES } from "../data";
import { Stage } from "../../shared/Stage";

/** Scene 7: the rule of thumb, the fix in each framework, and a thumbs up. */
export const OutroScene: React.FC = () => {
  const { frame, line, durationInFrames } = useScene();
  const { fps } = useVideoConfig();
  const thanks = line(1).from;
  const cta = Math.max(thanks + line(1).frames + 18, durationInFrames - 40);

  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.cyan} />
      <KineticTitle text="Never query inside a loop" highlight={["never", "loop"]} delay={4} fontSize={86} style={{ top: 250, left: 60, right: 60 }} />
      <div
        style={{
          position: "absolute",
          top: 470,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: fonts.mono,
          fontWeight: 700,
          fontSize: 28,
          letterSpacing: 2,
          color: colors.muted,
          opacity: progress(frame, 24, 36),
        }}
      >
        LOAD RELATED DATA IN ONE GO
      </div>
      <div style={{ position: "absolute", top: 530, left: 60, right: 60, display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
        {FIXES.map((f, i) => {
          const s = spring({ frame: frame - 30 - i * 5, fps, config: { damping: 11, stiffness: 200 } });
          return (
            <div
              key={f.code}
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 12,
                padding: "12px 20px",
                borderRadius: 18,
                background: `${f.color}1F`,
                border: `2px solid ${f.color}`,
                transform: `scale(${s})`,
                opacity: s,
              }}
            >
              <span style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 24, color: colors.muted }}>{f.stack}</span>
              <span style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 30, color: f.color }}>{f.code}</span>
            </div>
          );
        })}
      </div>

      {frame >= cta ? (
        <div style={{ position: "absolute", top: 860, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              padding: "16px 40px",
              borderRadius: 999,
              background: `linear-gradient(90deg, ${colors.purple}, ${colors.blue})`,
              fontFamily: fonts.sans,
              fontWeight: 800,
              fontSize: 38,
              color: colors.text,
              boxShadow: `0 0 ${30 + Math.sin(frame / 5) * 14}px ${colors.purple}`,
              transform: `scale(${spring({ frame: frame - cta, fps, config: { damping: 9 } })})`,
            }}
          >
            Follow for more dev fixes
          </div>
        </div>
      ) : null}

      <Stage
        arjun={frame >= thanks ? "excited" : "happy"}
        arjunPose={frame >= thanks ? "thumbsUp" : "none"}
        tokki={frame >= thanks ? "excited" : "happy"}
        tokkiWaving={frame >= cta}
        arjunLook={[0.5, -0.4]}
        clearLastAfter={10}
      />
      <Sfx at={thanks} sound="pop" volume={0.45} />
      <Sfx at={cta} sound="ding" volume={0.45} />
    </AbsoluteFill>
  );
};
