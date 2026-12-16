"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { ThemeColors } from "@/hooks/use-theme-colors";
import { BilliardTable } from "./BilliardTable";
import { advanceTo, BallState, createBreak, FOOT_SPOT, HEAD_SPOT, seededRandom, strike } from "./break-physics";
import { BALL_RADIUS } from "./table-geometry";

/**
 * The 3D intro: the player's view of a break shot. The cue points straight
 * up the table at the cue ball; a full rack waits on the foot spot under the
 * hanging lamps. On "strike" the cue draws back (300 ms) and drives through
 * (100 ms) with a flash and a small shake; the cue ball runs up the table,
 * breaks the rack, and the balls spread, bounce off the cushions and drop
 * into pockets (break-physics.ts). The camera rises as if the player stands
 * up, and 1.3 s after the break the page is revealed.
 *
 * Loaded only through next/dynamic({ ssr: false }), so three.js stays out of
 * the main bundle. Units are ball diameters (see table-geometry.ts).
 */

export interface IntroSceneProps {
  colors: ThemeColors;
  /** Flip to true to play the shot. */
  striking: boolean;
  /** The cue hits the cue ball. */
  onImpact: () => void;
  /** The break has played out long enough: start revealing the page. */
  onExit: () => void;
  onReady: () => void;
}

/** The cue: about 26 balls long, tip resting just behind the cue ball, butt raised 4° towards the camera. */
const CUE_GAP = 0.18;
const CUE_BACKSWING = 1.7;
/** After the strike the tip stops a little past where the cue ball sat. */
const CUE_FOLLOW = 0.75;
const CUE_ELEVATION = THREE.MathUtils.degToRad(4);

const BACKSWING_MS = 300;
const STRIKE_MS = 100;
/** The strike accelerates (ease-in) from the backswing to the follow-through; it meets the ball on the way. */
const IMPACT_AT = BACKSWING_MS + STRIKE_MS * Math.sqrt((CUE_BACKSWING + CUE_GAP) / (CUE_BACKSWING + CUE_GAP + CUE_FOLLOW));
/** The page is revealed this long after the cue ball reaches the rack, while the balls still roll. */
const REVEAL_AFTER_BREAK = 1.3;
/** Whatever happens, reveal by then. */
const REVEAL_BY_MS = 4000;
const SHAKE_MS = 180;
/** The camera rises and pulls back over this long once the rack breaks. */
const RISE_SECONDS = 1.6;

/** Idle: two slow practice strokes, then a pause, over and over. */
const PRACTICE_CYCLE = 4.4;
const PRACTICE_START = 0.9;
const PRACTICE_STROKE = 1.25;
const PRACTICE_DEPTH = 0.55;

/** Hanging snooker lamps over the table: one above the rack (it casts the shadows), one over the cue ball. */
const LAMP_HEIGHT = 14;
const LAMP_Z = [FOOT_SPOT.z - 1, HEAD_SPOT.z - 2] as const;

/** Standard ball colours; the stripes 9–15 repeat 1–7 on a white band. */
const BALL_COLORS: Record<number, string> = {
  1: "#f2bd16",
  2: "#1c4fb8",
  3: "#cf2620",
  4: "#4b2a8f",
  5: "#ef7419",
  6: "#0f7444",
  7: "#7a1c22",
  8: "#0b0b0b",
};
const BALL_WHITE = "#f6f1e4";
const CUE_BALL_WHITE = "#f8f4ea";

const UP = new THREE.Vector3(0, 1, 0);
const AIM = new THREE.Vector3(0, 0, -1);
const CUE_BALL = new THREE.Vector3(HEAD_SPOT.x, BALL_RADIUS, HEAD_SPOT.z);
const CUE_REST = CUE_BALL.clone().addScaledVector(AIM, -(BALL_RADIUS + CUE_GAP));
const BUTT_DIRECTION = AIM.clone().multiplyScalar(-Math.cos(CUE_ELEVATION)).addScaledVector(UP, Math.sin(CUE_ELEVATION)).normalize();

/** Scratch objects for the frame loop (one scene at a time), so nothing is allocated per frame. */
const LOOK = new THREE.Vector3();
const OFFSET = new THREE.Vector3();
const AXIS = new THREE.Vector3();
const SPIN = new THREE.Quaternion();

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInQuad = (t: number) => t * t;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

type Framing = { position: THREE.Vector3; target: THREE.Vector3; risenPosition: THREE.Vector3; risenTarget: THREE.Vector3; fov: number };

/**
 * The player's eye: on the cue's line, behind and above the butt, looking
 * down the table. The cue rises from the bottom centre to the cue ball below
 * the middle of the frame; the rack sits above it, under the logo, with the
 * dark room behind the logo. A little higher than a real player's eye (about
 * nine balls above the cloth rather than two): any lower and the triangle
 * closes up into a single row of balls. Portrait screens sit closer and
 * steeper with a wider lens, so the whole far end still fits across. After
 * the break the camera lifts and draws back, like the player standing up to
 * watch.
 */
const WIDE = { position: new THREE.Vector3(0, 7.5, 27), target: new THREE.Vector3(0, 0, 5.8), fov: 44 };
const TALL = { position: new THREE.Vector3(0, 9, 20.5), target: new THREE.Vector3(0, 0, 6.6), fov: 44 };
/** Portrait: wide enough to show the far rail and both far corner pockets. */
const FAR_END_HALF_ANGLE = THREE.MathUtils.degToRad(19.5);
const RISE = new THREE.Vector3(0, 5, 4.5);
const RISE_LOOK = new THREE.Vector3(0, 0, -2.5);

function framing(aspect: number): Framing {
  const t = clamp01((aspect - 0.46) / (1.6 - 0.46));
  const position = TALL.position.clone().lerp(WIDE.position, t);
  const target = TALL.target.clone().lerp(WIDE.target, t);
  const fitWidth = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(FAR_END_HALF_ANGLE) / aspect));
  return {
    position,
    target,
    risenPosition: position.clone().add(RISE),
    risenTarget: target.clone().add(RISE_LOOK),
    fov: Math.max(THREE.MathUtils.lerp(TALL.fov, WIDE.fov, t), fitWidth),
  };
}

/**
 * Equirectangular ball skin: the colour (or a white ball with a coloured
 * band for 9–15) and a white number circle on two opposite sides, the first
 * facing +z (u = 0.25 on a three.js sphere). The 6 and 9 are underlined.
 */
function makeBallTexture(id: number, width: number): THREE.CanvasTexture {
  const height = width / 2;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const stripe = id > 8;
  const color = BALL_COLORS[stripe ? id - 8 : id]!;
  context.fillStyle = stripe ? BALL_WHITE : color;
  context.fillRect(0, 0, width, height);
  if (stripe) {
    context.fillStyle = color;
    context.fillRect(0, height * 0.28, width, height * 0.44);
  }
  // About 0.36 rad of the sphere: the same scale across and up an equirect map.
  const radius = width * 0.058;
  const label = String(id);
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const u of [0.25, 0.75]) {
    const cx = width * u;
    const cy = height / 2;
    context.fillStyle = BALL_WHITE;
    context.beginPath();
    context.arc(cx, cy, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#141414";
    context.font = `800 ${Math.round(radius * (label.length > 1 ? 1.05 : 1.25))}px 'Helvetica Neue', Arial, sans-serif`;
    context.fillText(label, cx, cy + radius * 0.06);
    if (id === 6 || id === 9) context.fillRect(cx - radius * 0.32, cy + radius * 0.62, radius * 0.64, Math.max(1, radius * 0.1));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A soft round shadow under each ball: grounds them where the lamp's shadow map doesn't reach. */
function makeContactTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.75)");
  gradient.addColorStop(0.4, "rgba(0, 0, 0, 0.35)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function Cue({ colors, cueRef }: { colors: ThemeColors; cueRef: RefObject<THREE.Group | null> }) {
  // Segments along local +Z from the tip: chalked tip, white ferrule, maple shaft, brass joint ring, dark butt, rubber bumper.
  const parts = [
    { length: 0.12, from: 0.108, to: 0.108, material: <meshStandardMaterial color={colors.chalkBlue} roughness={0.95} /> },
    { length: 0.42, from: 0.11, to: 0.112, material: <meshPhysicalMaterial color={colors.pearl} roughness={0.3} clearcoat={0.6} /> },
    { length: 12.6, from: 0.112, to: 0.165, material: <meshPhysicalMaterial color={colors.maple} roughness={0.36} clearcoat={0.5} clearcoatRoughness={0.2} /> },
    { length: 0.32, from: 0.168, to: 0.17, material: <meshPhysicalMaterial color={colors.brass} metalness={0.9} roughness={0.22} /> },
    { length: 12.2, from: 0.17, to: 0.25, material: <meshPhysicalMaterial color={colors.woodDark} roughness={0.3} clearcoat={0.9} clearcoatRoughness={0.08} /> },
    { length: 0.3, from: 0.25, to: 0.25, material: <meshStandardMaterial color={colors.ink} roughness={0.8} /> },
  ];
  const centers = parts.reduce<number[]>((list, part, index) => [...list, (index ? list[index - 1]! + parts[index - 1]!.length / 2 : 0) + part.length / 2], []);
  return (
    <group ref={cueRef}>
      {parts.map((part, index) => (
        // Cylinders stand on Y; rotated onto +Z, the "top" radius faces the butt.
        <mesh key={index} position={[0, 0, centers[index]!]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[part.to, part.from, part.length, 24]} />
          {part.material}
        </mesh>
      ))}
    </group>
  );
}

/** Where the cue tip is along its line (+ = drawn back towards the camera) while idling: two practice strokes, then still. */
function practiceOffset(seconds: number): number {
  const t = seconds % PRACTICE_CYCLE;
  const stroke = t - PRACTICE_START;
  if (stroke < 0 || stroke >= 2 * PRACTICE_STROKE) return 0;
  return PRACTICE_DEPTH * 0.5 * (1 - Math.cos((2 * Math.PI * stroke) / PRACTICE_STROKE));
}

function Shot({ colors, striking, onImpact, onExit, compact }: Omit<IntroSceneProps, "onReady"> & { compact: boolean }) {
  const [sim] = useState(createBreak);
  const balls = useRef<(THREE.Mesh | null)[]>([]);
  const contacts = useRef<(THREE.Mesh | null)[]>([]);
  const cue = useRef<THREE.Group>(null);
  const flash = useRef<THREE.PointLight>(null);
  const appliedFov = useRef(0);
  const size = useThree((state) => state.size);
  const frame = useMemo(() => framing(size.width / Math.max(1, size.height)), [size.width, size.height]);

  const resources = useMemo(() => {
    const sphere = new THREE.SphereGeometry(BALL_RADIUS, compact ? 32 : 48, compact ? 24 : 32);
    const contact = new THREE.PlaneGeometry(1.5, 1.5);
    const contactTexture = makeContactTexture();
    const contactMaterial = new THREE.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false });
    const textures = sim.balls.map((ball) => (ball.id === 0 ? null : makeBallTexture(ball.id, compact ? 512 : 1024)));
    const materials = sim.balls.map(
      (ball, index) =>
        new THREE.MeshPhysicalMaterial({
          color: ball.id === 0 ? CUE_BALL_WHITE : "#ffffff",
          map: textures[index] ?? null,
          roughness: 0.12,
          metalness: 0,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.1,
        }),
    );
    return { sphere, contact, contactTexture, contactMaterial, textures, materials };
  }, [compact, sim]);
  useEffect(
    () => () => {
      resources.sphere.dispose();
      resources.contact.dispose();
      resources.contactTexture.dispose();
      resources.contactMaterial.dispose();
      resources.textures.forEach((texture) => texture?.dispose());
      resources.materials.forEach((material) => material.dispose());
    },
    [resources],
  );

  // Racked balls rest a little turned, numbers mostly towards the player: no two quite alike.
  const restRotations = useMemo(() => {
    const random = seededRandom(7);
    return sim.balls.map((ball) =>
      ball.id === 0 ? new THREE.Euler() : new THREE.Euler(-0.45 + (random() - 0.5) * 0.5, (random() - 0.5) * 1.3, (random() - 0.5) * 0.5),
    );
  }, [sim]);

  const timeline = useRef({ start: null as number | null, from: null as number | null, struck: false, exited: false });

  useEffect(() => {
    if (striking && timeline.current.start === null) timeline.current.start = performance.now();
  }, [striking]);

  useFrame((state) => {
    const { camera, clock } = state;
    const seconds = clock.elapsedTime;
    const t = timeline.current;

    // The screen's shape changed (or first frame): set the lens for it.
    if (appliedFov.current !== frame.fov && camera instanceof THREE.PerspectiveCamera) {
      appliedFov.current = frame.fov;
      camera.fov = frame.fov;
      camera.updateProjectionMatrix();
    }

    // Cue: practice strokes while idle; on the shot, back (ease-out), then through the ball (ease-in) to a stop.
    let cueOffset = practiceOffset(seconds);
    const elapsed = t.start === null ? -1 : performance.now() - t.start;
    if (t.start !== null) {
      // The backswing starts from wherever the practice stroke was.
      t.from ??= cueOffset;
      if (elapsed < BACKSWING_MS) cueOffset = t.from + (CUE_BACKSWING - t.from) * easeOutCubic(elapsed / BACKSWING_MS);
      else cueOffset = CUE_BACKSWING - (CUE_BACKSWING + CUE_GAP + CUE_FOLLOW) * easeInQuad(clamp01((elapsed - BACKSWING_MS) / STRIKE_MS));
    }
    if (cue.current) {
      cue.current.position.copy(CUE_REST).addScaledVector(BUTT_DIRECTION, cueOffset);
      cue.current.lookAt(LOOK.copy(cue.current.position).add(BUTT_DIRECTION));
    }

    // Impact: start the simulation, flash, shake.
    if (t.start !== null && !t.struck && elapsed >= IMPACT_AT) {
      t.struck = true;
      strike(sim);
      onImpact();
    }
    const sinceImpact = t.struck ? (elapsed - IMPACT_AT) / 1000 : 0;
    if (t.struck) advanceTo(sim, Math.min(sinceImpact, sim.time + 0.05));

    // Balls: position from the simulation, rolling rotation from the distance moved, a short drop into a pocket.
    sim.balls.forEach((ball, index) => {
      const mesh = balls.current[index];
      const contact = contacts.current[index];
      if (!mesh || !contact) return;
      if (ball.state === BallState.Gone) {
        mesh.visible = false;
        contact.visible = false;
        return;
      }
      let { x, z } = ball;
      let y = BALL_RADIUS;
      if (ball.state === BallState.Sinking) {
        const slide = clamp01(ball.sink * 1.8);
        x = THREE.MathUtils.lerp(ball.captureX, ball.pocketX, slide);
        z = THREE.MathUtils.lerp(ball.captureZ, ball.pocketZ, slide);
        y = BALL_RADIUS - easeInQuad(ball.sink) * 2.4;
        contact.scale.setScalar(Math.max(0.001, 1 - ball.sink * 1.6));
      }
      const dx = x - mesh.position.x;
      const dz = z - mesh.position.z;
      const moved = Math.hypot(dx, dz);
      if (moved > 1e-6) {
        // Rolling without sliding: about (up × direction), by distance / radius.
        mesh.quaternion.premultiply(SPIN.setFromAxisAngle(AXIS.set(dz / moved, 0, -dx / moved), moved / BALL_RADIUS));
      }
      mesh.position.set(x, y, z);
      contact.position.set(x, 0.01, z);
    });

    if (flash.current) flash.current.intensity = t.struck ? Math.max(0, 25 * (1 - sinceImpact / 0.12)) : 0;

    // Reveal the page while the balls still roll.
    if (!t.exited && t.start !== null && ((sim.breakTime !== null && sim.time >= sim.breakTime + REVEAL_AFTER_BREAK) || elapsed >= REVEAL_BY_MS)) {
      t.exited = true;
      onExit();
    }

    // Camera: a slow breath while aiming; after the break, rise and draw back.
    const rise = sim.breakTime === null ? 0 : easeInOutCubic(clamp01((sim.time - sim.breakTime + 0.08) / RISE_SECONDS));
    camera.position.lerpVectors(frame.position, frame.risenPosition, rise);
    LOOK.lerpVectors(frame.target, frame.risenTarget, rise);
    const breath = 1 - rise;
    camera.position.y += Math.sin(seconds * 1.15) * 0.05 * breath;
    LOOK.y += Math.sin(seconds * 1.15 - 0.4) * 0.03 * breath;
    const shake = t.struck && sinceImpact * 1000 < SHAKE_MS ? 0.06 * (1 - (sinceImpact * 1000) / SHAKE_MS) : 0;
    if (shake > 0) camera.position.add(OFFSET.set(Math.sin(seconds * 97) * shake, Math.sin(seconds * 131 + 1) * shake, 0));
    camera.lookAt(LOOK);
  });

  return (
    <>
      {sim.balls.map((ball, index) => (
        <group key={ball.id}>
          <mesh
            ref={(mesh) => {
              balls.current[index] = mesh;
            }}
            geometry={resources.sphere}
            material={resources.materials[index]}
            position={[ball.x, BALL_RADIUS, ball.z]}
            rotation={restRotations[index]}
            castShadow
          />
          <mesh
            ref={(mesh) => {
              contacts.current[index] = mesh;
            }}
            geometry={resources.contact}
            material={resources.contactMaterial}
            position={[ball.x, 0.01, ball.z]}
            rotation-x={-Math.PI / 2}
            renderOrder={1}
          />
        </group>
      ))}

      <Cue colors={colors} cueRef={cue} />

      <pointLight ref={flash} position={CUE_BALL.clone().setY(BALL_RADIUS + 0.4).toArray()} color={colors.white} intensity={0} distance={5} />
    </>
  );
}

/** Snooker lamps: dark shades hanging over the table, warm light pooling on the felt and fading to the dark room. */
function Lamps({ colors, compact }: { colors: ThemeColors; compact: boolean }) {
  const targets = useMemo(() => LAMP_Z.map(() => new THREE.Object3D()), []);
  return (
    <>
      {LAMP_Z.map((z, index) => (
        <group key={z}>
          <primitive object={targets[index]!} position={[0, 0, z]} />
          <spotLight
            position={[0, LAMP_HEIGHT - 0.6, z]}
            target={targets[index]}
            angle={index === 0 ? 0.95 : 0.8}
            penumbra={0.85}
            intensity={index === 0 ? 520 : 360}
            decay={2}
            distance={60}
            color={colors.lampWarm}
            castShadow={index === 0}
            shadow-mapSize={compact ? [512, 512] : [1024, 1024]}
            shadow-bias={-0.0003}
            shadow-radius={4}
            shadow-camera-near={6}
            shadow-camera-far={24}
          />
          {/* The shade, its glowing mouth, and the drop rod: only the far one; the near one hangs above the player's head. */}
          {index === 0 && (
            <>
              <mesh position={[0, LAMP_HEIGHT, z]}>
                <cylinderGeometry args={[0.9, 2.6, 1.3, 32, 1, true]} />
                <meshStandardMaterial color={colors.oliveDark} roughness={0.5} metalness={0.4} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, LAMP_HEIGHT - 0.6, z]} rotation-x={Math.PI / 2}>
                <circleGeometry args={[2.5, 32]} />
                <meshBasicMaterial color={colors.lampWarm} toneMapped={false} />
              </mesh>
              <mesh position={[0, LAMP_HEIGHT + 10, z]}>
                <cylinderGeometry args={[0.05, 0.05, 20, 6]} />
                <meshStandardMaterial color={colors.ink} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </>
  );
}

/**
 * The club behind the table, after the real hall: an oak-panelled wall under a
 * dark bulkhead, beige downlights projecting soft pools of light down the
 * panels, the Scottish logo mounted on the wall as the club's sign, two
 * triangle racks and a cue rack either side. The lighting on the wall and the
 * sign is painted into their textures (no extra lights), and the room ignores
 * the fog so it stays readable at that distance.
 */
const WALL_Z = -46;
const WALL_HALF_WIDTH = 80;
/** The panels run from below the table (faded to black) up to the bulkhead. */
const WALL_BOTTOM = -14;
const SOFFIT_Y = 9.2;
const SOFFIT_DEPTH = 6;
const SOFFIT_TOP = 24;
/** Downlights along the bulkhead, every this many units, one centred over the sign. */
const DOWNLIGHT_STEP = 12;
const DOWNLIGHT_XS = Array.from({ length: 13 }, (_, index) => (index - 6) * DOWNLIGHT_STEP);
const WALL_PX_PER_UNIT = 16;

function makeWallTexture(): THREE.CanvasTexture {
  const unitsWide = WALL_HALF_WIDTH * 2;
  const unitsTall = SOFFIT_Y - WALL_BOTTOM;
  const width = unitsWide * WALL_PX_PER_UNIT;
  const height = Math.round(unitsTall * WALL_PX_PER_UNIT);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const random = seededRandom(11);
  const toX = (x: number) => (x + WALL_HALF_WIDTH) * WALL_PX_PER_UNIT;
  const toY = (y: number) => (SOFFIT_Y - y) * WALL_PX_PER_UNIT;

  // Vertical oak planks, each a slightly different tone, with fine grain and a dark seam.
  const plank = 2.2 * WALL_PX_PER_UNIT;
  for (let x = 0; x < width; x += plank) {
    context.fillStyle = `hsl(${26 + random() * 6} ${42 + random() * 12}% ${30 + random() * 7}%)`;
    context.fillRect(x, 0, plank, height);
    for (let line = 0; line < 7; line += 1) {
      const gx = x + random() * plank;
      context.strokeStyle = `rgba(40, 20, 8, ${0.08 + random() * 0.1})`;
      context.lineWidth = 0.6 + random() * 1.2;
      context.beginPath();
      context.moveTo(gx, 0);
      for (let y = 0; y <= height; y += 24) context.lineTo(gx + Math.sin(y * 0.02 + line) * 1.6, y);
      context.stroke();
    }
    context.fillStyle = "rgba(20, 10, 4, 0.55)";
    context.fillRect(x, 0, 1.5, height);
  }

  // The room is dim: darken everything, most towards the floor.
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(8, 6, 6, 0.35)");
  shade.addColorStop(toY(0) / height, "rgba(8, 6, 6, 0.6)");
  shade.addColorStop(toY(-6) / height, "rgba(8, 6, 6, 0.78)");
  shade.addColorStop(1, "rgba(8, 6, 6, 0.9)");
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.globalCompositeOperation = "lighter";
  // Each downlight projects a soft beige pool down the panels: a bright arc near the top fading into a long cone.
  for (const x of DOWNLIGHT_XS) {
    context.save();
    context.translate(toX(x), 0.6 * WALL_PX_PER_UNIT);
    context.scale(1, 2.6);
    const radius = 4.6 * WALL_PX_PER_UNIT;
    const pool = context.createRadialGradient(0, 0, 0, 0, 0, radius);
    pool.addColorStop(0, "rgba(240, 222, 192, 0.5)");
    pool.addColorStop(0.3, "rgba(232, 208, 172, 0.26)");
    pool.addColorStop(0.7, "rgba(220, 190, 150, 0.07)");
    pool.addColorStop(1, "rgba(220, 190, 150, 0)");
    context.fillStyle = pool;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The sign: the logo fixed flat to the panels, lit from the downlight above it, with a soft shadow below. */
const SIGN_WIDTH = 22;
const SIGN_Y = 4.4;
const SIGN_PADDING = 0.08;

function makeSignTextures(logo: HTMLImageElement): { sign: THREE.CanvasTexture; shadow: THREE.CanvasTexture } {
  const pad = Math.round(logo.naturalWidth * SIGN_PADDING);
  const width = logo.naturalWidth + pad * 2;
  const height = logo.naturalHeight + pad * 2;
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return [canvas, canvas.getContext("2d")!] as const;
  };

  // The logo, shaded like the wall around it: brightest at the top under the downlight, dimmer lower down.
  const [signCanvas, sign] = make();
  sign.drawImage(logo, pad, pad);
  sign.globalCompositeOperation = "source-atop";
  const light = sign.createLinearGradient(0, pad, 0, height - pad);
  light.addColorStop(0, "rgba(255, 240, 215, 0.1)");
  light.addColorStop(0.55, "rgba(0, 0, 0, 0.06)");
  light.addColorStop(1, "rgba(0, 0, 0, 0.22)");
  sign.fillStyle = light;
  sign.fillRect(0, 0, width, height);

  // Its shadow: the silhouette, blurred, drawn a little lower on the wall.
  const [shadowCanvas, shadow] = make();
  shadow.filter = `blur(${Math.round(pad * 0.18)}px)`;
  shadow.drawImage(logo, pad, pad);
  shadow.filter = "none";
  shadow.globalCompositeOperation = "source-in";
  shadow.fillStyle = "rgb(6, 3, 2)";
  shadow.fillRect(0, 0, width, height);

  const textures = { sign: new THREE.CanvasTexture(signCanvas), shadow: new THREE.CanvasTexture(shadowCanvas) };
  for (const texture of Object.values(textures)) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
  }
  return textures;
}

function Sign({ logo }: { logo: HTMLImageElement }) {
  const textures = useMemo(() => makeSignTextures(logo), [logo]);
  useEffect(
    () => () => {
      textures.sign.dispose();
      textures.shadow.dispose();
    },
    [textures],
  );
  const width = SIGN_WIDTH * (1 + SIGN_PADDING * 2);
  const height = width * (textures.sign.image.height / textures.sign.image.width);
  return (
    <>
      <mesh position={[0.12, SIGN_Y - 0.32, WALL_Z + 0.04]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={textures.shadow} transparent opacity={0.6} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, SIGN_Y, WALL_Z + 0.08]}>
        <planeGeometry args={[width, height]} />
        {/* Not tone-mapped, so the brand yellow stays true; the tint dims it to the room's light. */}
        <meshBasicMaterial map={textures.sign} color="#f2ece2" transparent toneMapped={false} depthWrite={false} fog={false} />
      </mesh>
    </>
  );
}

/** Racked cues on the wall: tip up, maple shafts into dark butts. */
const RACK_CUES = 7;

function CueRack({ x, colors }: { x: number; colors: ThemeColors }) {
  const bottom = -1.5;
  const height = 10.2;
  return (
    <group position={[x, 0, WALL_Z + 0.25]}>
      {/* Back board, top holder and bottom cup rail. */}
      <mesh position={[0, bottom + height / 2, 0]}>
        <boxGeometry args={[4.6, height + 0.6, 0.3]} />
        <meshStandardMaterial color={colors.woodDark} emissive={colors.woodDark} emissiveIntensity={0.25} roughness={0.6} fog={false} />
      </mesh>
      {[bottom + 0.4, bottom + height - 1.2].map((y) => (
        <mesh key={y} position={[0, y, 0.45]}>
          <boxGeometry args={[4.8, 0.45, 0.6]} />
          <meshStandardMaterial color={colors.woodDark} emissive={colors.woodDark} emissiveIntensity={0.35} roughness={0.5} fog={false} />
        </mesh>
      ))}
      {Array.from({ length: RACK_CUES }, (_, index) => {
        const cx = (index - (RACK_CUES - 1) / 2) * 0.6;
        return (
          <group key={index} position={[cx, 0, 0.5]}>
            <mesh position={[0, bottom + 2.2, 0]}>
              <cylinderGeometry args={[0.13, 0.15, 3.6, 10]} />
              <meshStandardMaterial color={index % 3 === 1 ? "#6e1a1a" : colors.ink} emissive="#3a1010" emissiveIntensity={0.4} roughness={0.4} fog={false} />
            </mesh>
            <mesh position={[0, bottom + 6.6, 0]}>
              <cylinderGeometry args={[0.07, 0.12, 5.2, 10]} />
              <meshStandardMaterial color={colors.maple} emissive={colors.maple} emissiveIntensity={0.3} roughness={0.45} fog={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** A wooden triangle rack hanging point up on a peg. */
function TriangleRack({ x, y, colors }: { x: number; y: number; colors: ThemeColors }) {
  return (
    <mesh position={[x, y, WALL_Z + 0.3]} rotation-z={Math.PI / 2}>
      <ringGeometry args={[0.95, 1.35, 3]} />
      <meshStandardMaterial color={colors.woodDark} emissive="#6a3a1c" emissiveIntensity={0.9} roughness={0.5} fog={false} />
    </mesh>
  );
}

function Room({ colors, logo }: { colors: ThemeColors; logo: HTMLImageElement | null }) {
  const wall = useMemo(() => makeWallTexture(), []);
  useEffect(() => () => wall.dispose(), [wall]);
  return (
    <>
      {/* Panelled back wall. */}
      <mesh position={[0, (SOFFIT_Y + WALL_BOTTOM) / 2, WALL_Z]}>
        <planeGeometry args={[WALL_HALF_WIDTH * 2, SOFFIT_Y - WALL_BOTTOM]} />
        <meshBasicMaterial map={wall} fog={false} />
      </mesh>
      {/* The bulkhead above it: front face and underside. */}
      <mesh position={[0, (SOFFIT_Y + SOFFIT_TOP) / 2, WALL_Z + SOFFIT_DEPTH]}>
        <planeGeometry args={[WALL_HALF_WIDTH * 2, SOFFIT_TOP - SOFFIT_Y]} />
        <meshBasicMaterial color="#17120f" fog={false} />
      </mesh>
      <mesh position={[0, SOFFIT_Y, WALL_Z + SOFFIT_DEPTH / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[WALL_HALF_WIDTH * 2, SOFFIT_DEPTH]} />
        <meshBasicMaterial color="#141016" side={THREE.DoubleSide} fog={false} />
      </mesh>
      {/* Downlights in the bulkhead's underside. */}
      {DOWNLIGHT_XS.map((x) => (
        <mesh key={x} position={[x, SOFFIT_Y - 0.01, WALL_Z + 1.6]} rotation-x={Math.PI / 2}>
          <circleGeometry args={[0.45, 20]} />
          <meshBasicMaterial color={colors.lampWarm} toneMapped={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      ))}
      {logo && <Sign logo={logo} />}
      {/* Racks and cues either side of the logo, clear of it on phones and desktops. */}
      <TriangleRack x={14} y={5.4} colors={colors} />
      <TriangleRack x={14} y={1.9} colors={colors} />
      <CueRack x={19.5} colors={colors} />
      <CueRack x={-19.5} colors={colors} />
    </>
  );
}

function SceneContents({ colors, striking, onImpact, onExit, logo }: Omit<IntroSceneProps, "onReady"> & { logo: HTMLImageElement | null }) {
  const { size } = useThree();
  const compact = size.width < 768;
  return (
    <>
      {/* A dark room: just enough fill to read the rails and edges. */}
      <hemisphereLight args={[colors.lampWarm, colors.ink, 0.2]} />
      {/* Soft light from the lit wall behind the far end: a faint warm rim on the far edges. */}
      <directionalLight position={[4, 5, -60]} intensity={0.3} color={colors.lampWarm} />
      <Lamps colors={colors} compact={compact} />
      <Room colors={colors} logo={logo} />
      <BilliardTable colors={colors} compact={compact} />
      <Shot colors={colors} striking={striking} onImpact={onImpact} onExit={onExit} compact={compact} />

      {/* Reflections come from these light panels, so no HDR file is downloaded: the lamps make the highlights on the balls. */}
      <Environment resolution={128} frames={1}>
        {LAMP_Z.map((z) => (
          <Lightformer key={z} form="circle" intensity={5} color={colors.lampWarm} position={[0, LAMP_HEIGHT, z]} rotation-x={Math.PI / 2} scale={4} />
        ))}
        {/* A wide, dim warm ceiling so the polished rails read as wood, not black glass. */}
        <Lightformer form="rect" intensity={0.45} color={colors.lampWarm} position={[0, 22, 0]} rotation-x={Math.PI / 2} scale={[70, 70, 1]} />
      </Environment>
    </>
  );
}

/** The wall sign's image: the same transparent logo the site uses. */
const LOGO_SRC = "/logo.png";

export default function IntroScene({ colors, striking, onImpact, onExit, onReady }: IntroSceneProps) {
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [created, setCreated] = useState(false);

  useEffect(() => {
    let live = true;
    const image = new Image();
    image.src = LOGO_SRC;
    // A missing logo shouldn't hold the intro: show the room without the sign.
    image
      .decode()
      .then(() => live && setLogo(image))
      .catch(() => live && setLogo(new Image()));
    return () => {
      live = false;
    };
  }, []);

  // Ready once the canvas exists and the sign's image is in, so the first visible frame has the sign on the wall.
  const ready = created && logo !== null;
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });
  useEffect(() => {
    if (!ready) return;
    // Wait one frame so the first visible frame is fully drawn.
    const frame = requestAnimationFrame(() => onReadyRef.current());
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      camera={{ fov: WIDE.fov, near: 0.3, far: 160, position: WIDE.position.toArray() }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1;
        scene.background = new THREE.Color(colors.ink);
        scene.fog = new THREE.Fog(colors.ink, 45, 100);
        setCreated(true);
      }}
    >
      <SceneContents colors={colors} striking={striking} onImpact={onImpact} onExit={onExit} logo={logo?.naturalWidth ? logo : null} />
    </Canvas>
  );
}
