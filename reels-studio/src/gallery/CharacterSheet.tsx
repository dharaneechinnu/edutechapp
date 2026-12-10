import React from "react";
import { AbsoluteFill } from "remotion";
import { Background, Developer, Robot, type DevExpression, type RobotExpression } from "../components";
import { colors, fonts } from "../config/theme";
import { ensureFonts } from "../config/fonts";

ensureFonts();

const DEV: Array<[DevExpression, string?]> = [
  ["neutral"],
  ["frustrated"],
  ["confused"],
  ["shocked"],
  ["happy"],
  ["excited"],
  ["thinking"],
  ["neutral", "talking"],
  ["frustrated", "facepalm"],
];
const BOT: RobotExpression[] = ["neutral", "happy", "excited", "surprised", "thinking"];

/** Every character expression on one frame, for checking the artwork. */
export const CharacterSheet: React.FC = () => (
  <AbsoluteFill>
    <Background showCode={false} />
    <div style={{ position: "absolute", inset: 40, display: "flex", flexWrap: "wrap", gap: 20, alignContent: "flex-start" }}>
      {DEV.map(([e, extra], i) => (
        <div key={i} style={{ width: 316, textAlign: "center", color: colors.text, fontFamily: fonts.mono, fontSize: 22 }}>
          <Developer size={250} expression={e} talking={extra === "talking"} pose={extra === "facepalm" ? "facepalm" : i === 5 ? "thumbsUp" : "none"} />
          <div>
            {e}
            {extra ? ` + ${extra}` : ""}
          </div>
        </div>
      ))}
      {BOT.map((e) => (
        <div key={e} style={{ width: 190, textAlign: "center", color: colors.text, fontFamily: fonts.mono, fontSize: 22 }}>
          <Robot size={160} expression={e} still />
          <div>{e}</div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);
