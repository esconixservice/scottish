"use client";

import { useEffect, useRef } from "react";

/** Ball diameter in CSS pixels (md and up: 112). */
const SIZE = 96;
const SIZE_MD = 112;
/** One full turn takes this long. */
const TURN_MS = 1700;
/** The tilted axis the ball turns about, so the 8 rolls over the top and round the back, not just sideways. */
const AXIS = normalize([0.55, 1, 0.35]);
/** Angular radius of the white spot round the 8. */
const SPOT_RADIUS = 0.46;
const SPOT_COS = Math.cos(SPOT_RADIUS);
const SPOT_SIN = Math.sin(SPOT_RADIUS);
/** Half-width of the soft edge round the spot, in cosine units (about a pixel at this size). */
const SPOT_EDGE = 0.008;
/** The lamp: upper left, in front. */
const LIGHT = normalize([-0.45, 0.6, 0.75]);
const HALF = normalize([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const GLYPH = 64;

type Vec = [number, number, number];

function normalize([x, y, z]: Vec): Vec {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** The "8" as an alpha mask, sampled where the spot faces the viewer. */
function glyphMask(): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = GLYPH;
  canvas.height = GLYPH;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#000";
  context.font = `800 ${GLYPH * 0.62}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("8", GLYPH / 2, GLYPH / 2 + GLYPH * 0.04);
  const { data } = context.getImageData(0, 0, GLYPH, GLYPH);
  const mask = new Uint8ClampedArray(GLYPH * GLYPH);
  for (let index = 0; index < mask.length; index += 1) mask[index] = data[index * 4 + 3]!;
  return mask;
}

/**
 * The loading 8-ball, turning in 3D: a real sphere drawn per pixel on a small
 * canvas (three.js is what is loading, so it can't draw this). Each frame the
 * view direction of every pixel is rotated back into the ball's own frame to
 * find whether it lands on the black body, the white spot or the 8, then lit
 * by a fixed lamp with a soft highlight.
 */
export function EightBallLoader({ visible }: { visible: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const css = window.matchMedia("(min-width: 768px)").matches ? SIZE_MD : SIZE;
    const size = Math.round(css * Math.min(window.devicePixelRatio || 1, 2));
    canvas.width = size;
    canvas.height = size;
    const image = context.createImageData(size, size);
    const pixels = image.data;
    const glyph = glyphMask();
    const radius = size / 2;
    const [ax, ay, az] = AXIS;
    const start = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      // Rotate view directions back by the ball's current angle (Rodrigues' formula, axis fixed).
      const angle = -(((now - start) % TURN_MS) / TURN_MS) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let py = 0; py < size; py += 1) {
        const y = -(py + 0.5 - radius) / radius;
        for (let px = 0; px < size; px += 1) {
          const x = (px + 0.5 - radius) / radius;
          const offset = (py * size + px) * 4;
          const rr = x * x + y * y;
          if (rr >= 1) {
            pixels[offset + 3] = 0;
            continue;
          }
          const z = Math.sqrt(1 - rr);
          // Point on the ball in its own (rotating) frame.
          const dot = ax * x + ay * y + az * z;
          const cx = ay * z - az * y;
          const cy = az * x - ax * z;
          const cz = ax * y - ay * x;
          const ox = x * cos + cx * sin + ax * dot * (1 - cos);
          const oy = y * cos + cy * sin + ay * dot * (1 - cos);
          const oz = z * cos + cz * sin + az * dot * (1 - cos);

          // Black body, white spot facing +z, and the 8 printed on the spot.
          let albedo = 0.045;
          if (oz > SPOT_COS - SPOT_EDGE) {
            // Blend across the spot's edge so it stays smooth while it turns.
            const edge = Math.min(1, (oz - SPOT_COS + SPOT_EDGE) / (SPOT_EDGE * 2));
            let spot = 0.93;
            const gx = Math.floor(((ox / SPOT_SIN) * 0.5 + 0.5) * GLYPH);
            const gy = Math.floor(((-oy / SPOT_SIN) * 0.5 + 0.5) * GLYPH);
            if (gx >= 0 && gy >= 0 && gx < GLYPH && gy < GLYPH) spot -= (glyph[gy * GLYPH + gx]! / 255) * 0.9;
            albedo += (spot - albedo) * edge;
          }

          // Fixed lamp: soft diffuse plus a glossy highlight; the rim fades for a round edge.
          const diffuse = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
          const specular = Math.max(0, x * HALF[0] + y * HALF[1] + z * HALF[2]) ** 60;
          const shade = albedo * (0.28 + 0.85 * diffuse) + specular * 0.9 + 0.05 * (1 - z) ** 3;
          const value = Math.min(255, Math.round(shade * 255));
          pixels[offset] = value;
          pixels[offset + 1] = value;
          pixels[offset + 2] = value;
          pixels[offset + 3] = Math.round(Math.min(1, (1 - Math.sqrt(rr)) * radius * 1.5) * 255);
        }
      }
      context.putImageData(image, 0, 0);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="relative">
        <canvas ref={canvasRef} aria-hidden className="block size-24 rounded-full shadow-[0_0_60px_-10px_color-mix(in_srgb,var(--felt-green)_70%,transparent)] md:size-28" />
        {/* Contact shadow on the cloth. */}
        <span aria-hidden className="absolute -bottom-4 left-1/2 h-3 w-20 -translate-x-1/2 rounded-full bg-ink/70 blur-md" />
      </div>
    </div>
  );
}
