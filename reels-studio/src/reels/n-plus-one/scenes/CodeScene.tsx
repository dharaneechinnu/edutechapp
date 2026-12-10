import React from "react";
import { AbsoluteFill, interpolate, spring, useVideoConfig } from "remotion";
import { Background, CodeEditor, Flash, ImpactText, RollingCounter, ScreenShake, SpeedLines } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { SLOW_CODE } from "../data";
import { Stage } from "../../shared/Stage";

/** Scene 2: three tiny lines of code... and 51 queries. "Fifty-one?!" */
export const CodeScene: React.FC = () => {
  const { frame, line } = useScene();
  const { fps } = useVideoConfig();
  const reveal = line(1);
  const shock = line(2).from;
  const countStart = reveal.from + Math.round(reveal.frames * 0.35);
  const countEnd = reveal.from + Math.round(reveal.frames * 0.85);
  const jump = spring({ frame: frame - shock, fps, config: { damping: 7, stiffness: 200 } });
  const shocked = frame >= shock;

  return (
    <AbsoluteFill>
      <Background hueA={shocked ? colors.red : colors.purple} hueB={colors.blue} />
      {/* speed lines burst behind everything at the shock */}
      <SpeedLines from={shock} to={shock + 34} cx={540} cy={560} color={colors.amber} />
      <ScreenShake hits={[shock + 1]} strength={34}>
        <CodeEditor
          code={SLOW_CODE}
          filename="views.py"
          delay={line(0).from + 20}
          charsPerSecond={38}
          width={940}
          fontSize={36}
          activeLine={frame > reveal.from ? 3 : undefined}
          style={{ left: 70, top: 250, transform: `rotate(${frame > shock ? -2 : 0}deg)` }}
        />
        <div
          style={{
            position: "absolute",
            left: 70,
            top: 268,
            right: 70,
            textAlign: "right",
            fontFamily: fonts.sans,
            fontWeight: 800,
            fontSize: 28,
            color: colors.green,
            opacity: interpolate(frame, [line(0).from + 70, line(0).from + 80], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) * (frame < reveal.from ? 1 : 0),
          }}
        >
          only 3 lines
        </div>
        {frame >= countStart - 4 ? (
          <div
            style={{
              position: "absolute",
              left: 230,
              width: 620,
              top: 560,
              height: 210,
              borderRadius: 34,
              border: `3px solid ${colors.red}`,
              background: `${colors.red}1A`,
              boxShadow: `0 0 50px ${colors.red}66`,
              transform: `scale(${spring({ frame: frame - countStart + 4, fps, config: { damping: 10, stiffness: 200 } })})`,
            }}
          >
            <RollingCounter from={0} to={51} start={countStart} end={countEnd} label="Database queries" fontSize={120} style={{ left: 0, right: 0, top: 22 }} />
          </div>
        ) : null}
        <Stage
          arjun={shocked ? "shocked" : frame > reveal.from ? "confused" : "neutral"}
          arjunJump={shocked ? -60 * Math.sin(Math.min(1, jump) * Math.PI) : 0}
          tokki={frame > reveal.from ? "thinking" : "happy"}
          arjunLook={[0.2, -0.9]}
        />
      </ScreenShake>
      <ImpactText text="51?!" at={shock} hold={36} color={colors.red} fontSize={250} top={360} />
      <Flash at={shock} color={colors.red} />
      <Sfx at={countStart} sound="rise" volume={0.4} />
      <Sfx at={shock} sound="impact" volume={0.85} />
    </AbsoluteFill>
  );
};
