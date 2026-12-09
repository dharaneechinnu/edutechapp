import React, { useMemo } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { colors } from "../config/theme";

type Props = {
  width?: number;
  height?: number;
  layers?: number[];
  /**
   * Position of the activation wave in layers (0 = input layer,
   * layers.length - 1 = output). Values above that fade the glow.
   */
  wave: number;
  style?: React.CSSProperties;
};

/** Layered network whose nodes and connections light up as a signal passes. */
export const NeuralNetwork: React.FC<Props> = ({ width = 900, height = 620, layers = [4, 6, 7, 6, 4], wave, style }) => {
  const frame = useCurrentFrame();
  const nodes = useMemo(
    () =>
      layers.map((count, l) =>
        new Array(count).fill(0).map((_, i) => ({
          x: 60 + (l * (width - 120)) / (layers.length - 1),
          y: height / 2 + (i - (count - 1) / 2) * Math.min(90, (height - 80) / count),
        })),
      ),
    [layers, width, height],
  );
  const layerColor = (l: number) => [colors.violet, colors.purple, colors.blue, colors.sky, colors.cyan][l % 5];

  return (
    <svg width={width} height={height} style={{ position: "absolute", overflow: "visible", ...style }}>
      <defs>
        <filter id="nnGlow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {nodes.slice(0, -1).map((layer, l) =>
        layer.map((a, i) =>
          nodes[l + 1].map((b, j) => {
            const local = wave - l; // 0..1 while the signal crosses this gap
            const active = local > 0 && local < 1.6 ? interpolate(local, [0, 0.4, 1.6], [0, 1, 0.15]) : local >= 1.6 ? 0.15 : 0;
            const seeded = ((i * 7 + j * 13 + l * 5) % 10) / 10;
            const strong = seeded > 0.45;
            return (
              <line
                key={`${l}-${i}-${j}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={strong ? layerColor(l + 1) : colors.dim}
                strokeOpacity={0.12 + active * (strong ? 0.75 : 0.25)}
                strokeWidth={strong ? 2.5 + active * 2 : 1.5}
              />
            );
          }),
        ),
      )}
      {/* travelling sparks */}
      {nodes.slice(0, -1).map((layer, l) => {
        const local = wave - l;
        if (local <= 0 || local >= 1) return null;
        return layer.map((a, i) => {
          const b = nodes[l + 1][(i * 3 + l) % nodes[l + 1].length];
          return (
            <circle
              key={`s${l}-${i}`}
              cx={a.x + (b.x - a.x) * local}
              cy={a.y + (b.y - a.y) * local}
              r={7}
              fill="#fff"
              filter="url(#nnGlow)"
            />
          );
        });
      })}
      {nodes.map((layer, l) =>
        layer.map((n, i) => {
          const lit = interpolate(wave - l, [-0.2, 0.1, 1.4], [0, 1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const shimmer = 0.85 + 0.15 * Math.sin((frame + i * 9 + l * 17) / 6);
          const c = layerColor(l);
          return (
            <g key={`n${l}-${i}`}>
              <circle cx={n.x} cy={n.y} r={20 + lit * 6} fill={c} opacity={0.15 + lit * 0.35 * shimmer} filter="url(#nnGlow)" />
              <circle cx={n.x} cy={n.y} r={15} fill={colors.navy} stroke={c} strokeWidth={4} />
              <circle cx={n.x} cy={n.y} r={8 * lit} fill="#fff" opacity={lit} />
            </g>
          );
        }),
      )}
    </svg>
  );
};
