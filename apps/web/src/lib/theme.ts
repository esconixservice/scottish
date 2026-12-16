/**
 * The few places that need literal colours outside CSS: the viewport
 * theme-color, and fallbacks for SVG charts and the WebGL intro before CSS
 * variables are readable. Mirrors the tokens in globals.css; keep them in sync.
 */
export const THEME_COLOR_INK = "#0a0a0a";

export const PALETTE = {
  felt: "#0b7a3e",
  feltDark: "#075c2e",
  feltBright: "#56a77b",
  olive: "#5e6b2a",
  oliveDark: "#3e471c",
  yellow: "#f5c518",
  muted: "#a8a8a8",
  white: "#ffffff",
  ink: "#0a0a0a",
  danger: "#e5484d",
  woodDark: "#3b1f12",
  wood: "#5a2e18",
  maple: "#e3c48f",
  brass: "#c9a24a",
  pearl: "#ece6d6",
  chalkBlue: "#2f6fd1",
  lampWarm: "#ffe9c4",
  ledPurple: "#7b3fe4",
} as const;
