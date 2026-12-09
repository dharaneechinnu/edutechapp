import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { caretOn } from "../animations";
import { colors, fonts } from "../config/theme";

const KEYWORDS = new Set(["def", "return", "while", "for", "in", "if", "not", "import", "from", "const", "let", "function", "await", "async"]);
const TOKEN = /(#.*$)|("[^"]*"?|'[^']*'?)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*(?=\())|(\b[A-Za-z_]\w*\b)|([^\w#"']+)/g;

/** Tiny syntax colouring: comments, strings, numbers, calls, keywords. */
const highlight = (line: string): React.ReactNode[] =>
  [...line.matchAll(TOKEN)].map((m, i) => {
    const [text, comment, str, num, call, word] = m;
    const color = comment
      ? colors.dim
      : str
        ? colors.green
        : num
          ? colors.amber
          : call
            ? colors.sky
            : word && KEYWORDS.has(word)
              ? colors.pink
              : colors.text;
    return (
      <span key={i} style={{ color }}>
        {text}
      </span>
    );
  });

/**
 * Editor window that types code in, character by character.
 * `charsPerSecond` controls speed; typing starts at `delay`.
 */
export const CodeEditor: React.FC<{
  code: string;
  filename?: string;
  delay?: number;
  charsPerSecond?: number;
  width?: number;
  fontSize?: number;
  /** Line numbers (1-based) to highlight. */
  activeLine?: number;
  style?: React.CSSProperties;
}> = ({ code, filename = "main.py", delay = 0, charsPerSecond = 40, width = 900, fontSize = 34, activeLine, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const visible = Math.max(0, Math.floor(((frame - delay) / fps) * charsPerSecond));
  const shown = code.slice(0, visible);
  const lines = shown.split("\n");
  const done = visible >= code.length;
  return (
    <div
      style={{
        position: "absolute",
        width,
        borderRadius: 30,
        overflow: "hidden",
        background: "#0A0F2Ce6",
        border: `2px solid ${colors.purple}88`,
        boxShadow: `0 0 60px ${colors.purple}44, 0 30px 60px rgba(0,0,0,0.5)`,
        ...style,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "18px 24px", background: "#121845", borderBottom: `1px solid ${colors.purple}44` }}>
        {[colors.red, colors.amber, colors.green].map((c) => (
          <div key={c} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />
        ))}
        <div style={{ marginLeft: 18, fontFamily: fonts.mono, fontSize: 24, color: colors.muted }}>{filename}</div>
      </div>
      <div style={{ padding: "24px 28px", fontFamily: fonts.mono, fontSize, lineHeight: 1.55, whiteSpace: "pre" }}>
        {code.split("\n").map((_, i) => {
          const text = lines[i];
          const isActive = activeLine === i + 1;
          return (
            <div key={i} style={{ display: "flex", background: isActive ? `${colors.cyan}1F` : "transparent", borderRadius: 8 }}>
              <span style={{ width: fontSize * 1.4, color: colors.dim, flexShrink: 0 }}>{i + 1}</span>
              <span>
                {text !== undefined ? highlight(text) : null}
                {i === lines.length - 1 && (!done || caretOn(frame, fps)) ? <span style={{ color: colors.cyan }}>▌</span> : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
