import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/**
 * Fonts are bundled in public/fonts (SIL Open Font License), so rendering
 * never needs the network. loadFont() delays rendering until they are ready.
 */
let loaded = false;
export const ensureFonts = () => {
  if (loaded) return;
  loaded = true;
  loadFont({ family: "Inter", url: staticFile("fonts/Inter.woff2"), weight: "100 900" });
  loadFont({ family: "JetBrains Mono", url: staticFile("fonts/JetBrainsMono.woff2"), weight: "100 800" });
};
