"use client";

import { useState } from "react";
import { PALETTE } from "@/lib/theme";

export type ThemeColors = { [K in keyof typeof PALETTE]: string };

const TOKENS: Record<keyof ThemeColors, string> = {
  felt: "--felt-green",
  feltDark: "--felt-green-dark",
  feltBright: "--felt-green-bright",
  olive: "--olive",
  oliveDark: "--olive-dark",
  yellow: "--yellow",
  muted: "--text-muted",
  white: "--white",
  ink: "--black",
  danger: "--danger",
  woodDark: "--wood-dark",
  wood: "--wood",
  maple: "--maple",
  brass: "--brass",
  pearl: "--pearl",
  chalkBlue: "--chalk-blue",
  lampWarm: "--lamp-warm",
  ledPurple: "--led-purple",
};

/** Resolves the palette tokens to concrete colours (for SVG charts and WebGL materials). */
export function readThemeColors(): ThemeColors {
  if (typeof window === "undefined") return { ...PALETTE };
  const probe = document.createElement("span");
  document.body.appendChild(probe);
  const resolve = (name: string, fallback: string) => {
    // Derived tokens are color-mix() expressions; let the browser resolve them to rgb().
    probe.style.color = `var(${name}, ${fallback})`;
    const value = getComputedStyle(probe).color;
    // Canvas and WebGL need rgb(); some browsers report color-mix() tokens as color(srgb ...).
    return value.startsWith("rgb") ? value : fallback;
  };
  const colors = Object.fromEntries(
    (Object.keys(TOKENS) as (keyof ThemeColors)[]).map((key) => [key, resolve(TOKENS[key], PALETTE[key])]),
  ) as ThemeColors;
  probe.remove();
  return colors;
}

/** Reads the palette tokens from CSS so SVG charts use exactly the theme colours. Charts render client-only. */
export function useThemeColors(): ThemeColors {
  const [colors] = useState(readThemeColors);
  return colors;
}
