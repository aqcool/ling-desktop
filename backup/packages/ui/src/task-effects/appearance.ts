// agy-powertools 色板与动效，MIT 许可见 AGY-LICENSE.txt。
export const palettes = {
  gemini: ["#4285f4", "#9b72cb", "#eb4335", "#fa8c33", "#fabc05", "#34a853"],
  aurora: ["#29e09e", "#26bdfa", "#7561fa", "#db70fa"],
  colorful: ["#33d170", "#2e94f2", "#ad57f2", "#fa57a3", "#fa9e38"],
  neon: ["#00d6fa", "#4766ff", "#d133fa", "#fa3394"],
  accent: [
    "var(--color-icon-blue)",
    "color-mix(in srgb,var(--color-icon-blue) 72%,white)",
    "var(--color-icon-blue)",
  ],
  mint: ["#0d9488", "#10b981", "#34d399", "#10b981"],
};
export type Palette = keyof typeof palettes;
export interface BeamAppearance {
  composerPalette: Palette;
  sidebarPalette: Palette | "sync";
  composerSpeed: number;
  sidebarSpeed: number;
  thickness: number;
}
function palette(value: unknown): Palette {
  return typeof value === "string" && Object.hasOwn(palettes, value)
    ? (value as Palette)
    : "gemini";
}
function scale(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 25 && value <= 200
    ? value
    : 100;
}
export function parseBeamAppearance(value: unknown): BeamAppearance {
  const options = (value && typeof value === "object" ? value : {}) as Partial<BeamAppearance>;
  return {
    composerPalette: palette(options.composerPalette),
    sidebarPalette:
      options.sidebarPalette && options.sidebarPalette !== "sync"
        ? palette(options.sidebarPalette)
        : "sync",
    composerSpeed: scale(options.composerSpeed),
    sidebarSpeed: scale(options.sidebarSpeed),
    thickness: scale(options.thickness),
  };
}
