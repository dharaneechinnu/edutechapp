import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, caretOn, springIn } from "../animations";
import { colors, fonts } from "../config/theme";

/** A glowing phone frame; put chat UI inside. */
export const Phone: React.FC<{
  children?: React.ReactNode;
  width?: number;
  height?: number;
  title?: string;
  style?: React.CSSProperties;
}> = ({ children, width = 640, height = 1040, title = "AI Assistant", style }) => (
  <div
    style={{
      position: "absolute",
      width,
      height,
      borderRadius: 72,
      padding: 18,
      background: `linear-gradient(145deg, #2A2F6B, #0A0E2E)`,
      boxShadow: `0 0 0 3px ${colors.purple}88, 0 0 80px ${colors.purple}55, 0 40px 80px rgba(0,0,0,0.6)`,
      ...style,
    }}
  >
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        borderRadius: 56,
        overflow: "hidden",
        background: `linear-gradient(180deg, #0C1240, #070A24)`,
      }}
    >
      <div style={{ position: "absolute", top: 14, left: "50%", width: 150, height: 34, marginLeft: -75, borderRadius: 20, background: "#000" }} />
      <div
        style={{
          position: "absolute",
          top: 70,
          left: 0,
          right: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          fontFamily: fonts.sans,
          fontWeight: 700,
          fontSize: 30,
          color: colors.text,
        }}
      >
        <div style={{ width: 18, height: 18, borderRadius: 9, background: colors.green, boxShadow: `0 0 14px ${colors.green}` }} />
        {title}
      </div>
      <div style={{ position: "absolute", top: 128, left: 30, right: 30, height: 2, background: `${colors.purple}44` }} />
      {children}
    </div>
  </div>
);

/** Chat message that pops in from its side. */
export const ChatBubble: React.FC<{
  from: "user" | "ai";
  delay?: number;
  children: React.ReactNode;
  top: number;
  fontSize?: number;
}> = ({ from, delay = 0, children, top, fontSize = 34 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = springIn(frame, fps, delay, SPRINGS.pop);
  const isUser = from === "user";
  return (
    <div
      style={{
        position: "absolute",
        top,
        [isUser ? "right" : "left"]: 30,
        maxWidth: "80%",
        padding: "22px 28px",
        borderRadius: 34,
        [isUser ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 8,
        background: isUser ? `linear-gradient(135deg, ${colors.purple}, ${colors.blue})` : colors.navyLight,
        border: isUser ? "none" : `2px solid ${colors.cyan}66`,
        color: colors.text,
        fontFamily: fonts.sans,
        fontWeight: 600,
        fontSize,
        lineHeight: 1.3,
        transform: `scale(${s}) translateY(${interpolate(s, [0, 1], [30, 0])}px)`,
        transformOrigin: isUser ? "100% 100%" : "0% 100%",
        opacity: Math.min(1, s * 1.5),
        boxShadow: isUser ? `0 0 30px ${colors.purple}66` : `0 0 24px ${colors.cyan}33`,
      } as React.CSSProperties}
    >
      {children}
    </div>
  );
};

/** Text box at the bottom of the chat with a typing caret and a send button. */
export const ChatInputBar: React.FC<{
  text: string;
  placeholder?: string;
  focused?: boolean;
  /** 0..1 press animation of the send button. */
  sendPress?: number;
}> = ({ text, placeholder = "Ask anything…", focused = true, sendPress = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        left: 24,
        right: 24,
        bottom: 34,
        height: 110,
        borderRadius: 55,
        background: "#11184A",
        border: `2px solid ${focused ? colors.violet : colors.dim}`,
        boxShadow: focused ? `0 0 30px ${colors.violet}55` : "none",
        display: "flex",
        alignItems: "center",
        padding: "0 18px 0 36px",
        fontFamily: fonts.sans,
        fontSize: 34,
        fontWeight: 500,
      }}
    >
      <div style={{ flex: 1, color: text ? colors.text : colors.dim, whiteSpace: "nowrap", overflow: "hidden" }}>
        {text || placeholder}
        {focused && caretOn(frame, fps) ? <span style={{ color: colors.cyan, fontWeight: 300 }}>|</span> : null}
      </div>
      <div
        style={{
          width: 78,
          height: 78,
          borderRadius: 39,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: text ? `linear-gradient(135deg, ${colors.purple}, ${colors.blue})` : colors.navyLight,
          transform: `scale(${1 - sendPress * 0.18})`,
          boxShadow: text ? `0 0 ${20 + sendPress * 40}px ${colors.violet}` : "none",
        }}
      >
        <svg width={38} height={38} viewBox="0 0 24 24">
          <path d="M12 19V5M5 12l7-7 7 7" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
};
