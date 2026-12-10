import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { keyframes } from "../../../animations";
import { Background, BrowserWindow, Camera, ScreenShake, Spinner } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { Sfx, useScene } from "../../SceneContext";
import { Stage } from "../../shared/Stage";

/** Scene 1: Arjun stares at a page that will not load. Tokki flies in to help. */
export const SlowScene: React.FC = () => {
  const { frame, line } = useScene();
  const ugh = line(0).from;
  const tokkiIn = line(1).from - 10;
  // Loading bar crawls, stalls, crawls: it never finishes.
  const loading = keyframes(frame, [
    [0, 0.05],
    [40, 0.22],
    [80, 0.26],
    [120, 0.34],
    [200, 0.37],
  ]);
  const seconds = Math.min(9.9, frame / 30 + 1.2);
  const shimmer = (frame * 12) % 1400;

  return (
    <AbsoluteFill>
      <Background hueA={colors.red} hueB={colors.purple} />
      <ScreenShake hits={[ugh + 2]} strength={18}>
        <Camera keys={[{ frame: 0, scale: 1.25, y: 260 }, { frame: 45, scale: 1, y: 0 }]}>
          <BrowserWindow url="myblog.dev/posts" width={940} height={520} loading={loading} accent={colors.red} style={{ left: 70, top: 250 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ position: "absolute", left: 40, right: 40, top: 30 + i * 100, height: 76, display: "flex", gap: 22, alignItems: "center" }}>
                <div style={{ width: 70, height: 70, borderRadius: 35, background: "#1C2460" }} />
                <div style={{ flex: 1 }}>
                  <div style={{ height: 22, width: `${70 - i * 8}%`, borderRadius: 11, background: "#1C2460", marginBottom: 14 }} />
                  <div style={{ height: 16, width: `${50 + i * 6}%`, borderRadius: 8, background: "#161D52" }} />
                </div>
              </div>
            ))}
            <div style={{ position: "absolute", inset: 0, background: `linear-gradient(100deg, transparent ${shimmer - 300}px, #ffffff12 ${shimmer - 150}px, transparent ${shimmer}px)` }} />
            <Spinner size={150} color={colors.red} style={{ left: 395, top: 120 }} />
            <div
              style={{
                position: "absolute",
                right: 28,
                bottom: 22,
                padding: "8px 18px",
                borderRadius: 14,
                background: `${colors.red}26`,
                border: `2px solid ${colors.red}`,
                fontFamily: fonts.mono,
                fontWeight: 800,
                fontSize: 34,
                color: colors.red,
                textShadow: `0 0 12px ${colors.red}`,
              }}
            >
              {seconds.toFixed(1)}s
            </div>
          </BrowserWindow>
          <div
            style={{
              position: "absolute",
              top: 800,
              left: 0,
              right: 0,
              textAlign: "center",
              fontFamily: fonts.mono,
              fontWeight: 800,
              fontSize: 40,
              letterSpacing: 6,
              color: colors.red,
              opacity: interpolate(Math.sin(frame / 4), [-1, 1], [0.35, 1]),
              textShadow: `0 0 20px ${colors.red}`,
            }}
          >
            {frame < ugh ? "LOADING…" : ""}
          </div>
        </Camera>
        <Stage arjun="frustrated" tokki="happy" tokkiEnterAt={tokkiIn} tokkiWaving={frame > tokkiIn + 10 && frame < tokkiIn + 60} arjunLook={[0.2, -0.8]} />
      </ScreenShake>
      <Sfx at={tokkiIn} sound="whoosh" volume={0.6} />
    </AbsoluteFill>
  );
};
