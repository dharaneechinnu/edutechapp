/** Global video format for every reel: Instagram Reels / Shorts / TikTok. */
export const VIDEO = {
  width: 1080,
  height: 1920,
  fps: 30,
} as const;

/**
 * Reels apps draw their own UI over the top and bottom of the frame.
 * Keep important content inside this box.
 */
export const SAFE_AREA = {
  top: 230,
  bottom: 1560,
  left: 70,
  right: 1010,
} as const;
