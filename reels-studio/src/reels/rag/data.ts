import { colors } from "../../config/theme";

/** The company handbook, split into chunks. Two of them are about refunds. */
export const CHUNKS = [
  { text: "Refunds: within 14 days", short: "refunds", vector: "[0.82, 0.11, -0.4…]", color: colors.green, topic: "refund" },
  { text: "Shipping: 3 to 5 days", short: "shipping", vector: "[-0.3, 0.77, 0.05…]", color: colors.sky, topic: "other" },
  { text: "Returns: unused items", short: "returns", vector: "[0.79, 0.16, -0.3…]", color: colors.amber, topic: "refund" },
  { text: "Support: 9am to 6pm", short: "support", vector: "[0.02, -0.6, 0.91…]", color: colors.pink, topic: "other" },
] as const;

/** Where each chunk lands in the (2-D, illustrative) vector space, 0..1. */
export const MAP: [number, number][] = [
  [0.72, 0.28],
  [0.2, 0.7],
  [0.84, 0.46],
  [0.3, 0.22],
];

/** Where the question lands: right next to the refund chunks. */
export const QUESTION: [number, number] = [0.66, 0.5];

/** Other chunks from the docs, as faint background dots. */
export const NOISE_DOTS: [number, number][] = [
  [0.1, 0.15], [0.42, 0.1], [0.55, 0.82], [0.12, 0.45], [0.38, 0.58], [0.92, 0.85], [0.47, 0.35],
  [0.06, 0.86], [0.6, 0.12], [0.25, 0.92], [0.9, 0.12], [0.75, 0.75], [0.33, 0.4], [0.52, 0.62],
];
