import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { random01 } from "../animations";
import { colors, fonts } from "../config/theme";

const SNIPPETS = [
  "softmax(logits)",
  "tokens = tokenize(prompt)",
  "for layer in model:",
  "attention(Q, K, V)",
  "next_id = argmax(p)",
  "embed[token_id]",
  "while not done:",
  "return response",
  "{ role: 'user' }",
  "<|endoftext|>",
  "x = layer_norm(x)",
  "p = model(context)",
];

/** Faint lines of code drifting through the background. */
export const FloatingCode: React.FC<{ opacity?: number; seed?: number; palette?: string[] }> = ({ opacity = 0.16, seed = 7, palette = [colors.cyan, colors.violet, colors.sky] }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ opacity, pointerEvents: "none" }}>
      {SNIPPETS.map((text, i) => {
        const depth = 0.5 + random01(seed + i * 7) * 0.8;
        const x = random01(seed + i * 13) * (width - 300);
        const baseY = random01(seed + i * 17) * height;
        const y = (((baseY - frame * 0.8 * depth) % (height + 100)) + height + 100) % (height + 100) - 50;
        return (
          <div
            key={text}
            style={{
              position: "absolute",
              left: x,
              top: y,
              fontFamily: fonts.mono,
              fontSize: 22 + depth * 14,
              color: palette[i % palette.length],
              filter: `blur(${(1.3 - depth) * 2.5}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {text}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
