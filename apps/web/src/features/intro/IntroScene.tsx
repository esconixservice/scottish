"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ThemeColors } from "@/hooks/use-theme-colors";
import { BilliardTable } from "./BilliardTable";
import { BALL_RADIUS, BALL_START, pathLength, pointAlong, SHOT_PATH } from "./table-geometry";

/**
 * The 3D intro: a glossy black 8-ball on a pool table under a hanging
 * snooker lamp, the cue lined up behind it. On "strike" the cue draws back
 * (250 ms) and strikes (120 ms) with a flash, a puff of felt dust and a small
 * camera shake; the ball rolls down the left rail, spinning with the distance
 * it covers, and drops into the far corner pocket. 200 ms later the page is
 * revealed.
 *
 * Loaded only through next/dynamic({ ssr: false }), so three.js stays out of
 * the main bundle. Every colour comes from the CSS tokens. Units are ball
 * diameters (see table-geometry.ts).
 */

export interface IntroSceneProps {
  colors: ThemeColors;
  /** Flip to true to play the shot. */
  striking: boolean;
  /** The cue hits the ball. */
  onImpact: () => void;
  /** The ball is potted: start revealing the page. */
  onExit: () => void;
  onReady: () => void;
}

const PULLBACK_MS = 250;
const STRIKE_MS = 120;
const IMPACT_AT = PULLBACK_MS + STRIKE_MS;
const ROLL_MS = 1500;
const DROP_MS = 220;
const EXIT_AFTER_POT_MS = 200;
const SHAKE_MS = 160;
const DUST_MS = 520;
const DUST_COUNT = 22;

/** The cue: a real one is about 26 balls long. Tip just behind the ball, butt raised 6°. */
const CUE_GAP = 0.18;
const CUE_PULLBACK = 1.6;
const CUE_ELEVATION = THREE.MathUtils.degToRad(6);

/** The hanging lamp over the ball, about a metre above the table. */
const LAMP_HEIGHT = 15;

const SHOT_LENGTH = pathLength(SHOT_PATH);
const UP = new THREE.Vector3(0, 1, 0);
const START = new THREE.Vector3(BALL_START.x, BALL_RADIUS, BALL_START.z);
const FIRST_LEG = pointAlong(SHOT_PATH, 0).direction;
const AIM = new THREE.Vector3(FIRST_LEG.x, 0, FIRST_LEG.z).normalize();

/** Scratch vectors for the frame loop (one scene at a time), so nothing is allocated per frame. */
const LOOK = new THREE.Vector3();
const OFFSET = new THREE.Vector3();
const AXIS = new THREE.Vector3();

type Dust = { points: THREE.Points; positions: Float32Array; velocities: THREE.Vector3[] };

/** Felt dust kicked up at the contact point: mostly up and back towards the cue, spread sideways. */
function makeDust(color: string): Dust {
  const contact = START.clone().addScaledVector(AIM, -BALL_RADIUS * 0.8);
  const side = new THREE.Vector3().crossVectors(UP, AIM);
  const positions = new Float32Array(DUST_COUNT * 3);
  const velocities = Array.from({ length: DUST_COUNT }, (_, index) => {
    positions[index * 3] = contact.x + (Math.random() - 0.5) * 0.3;
    positions[index * 3 + 1] = 0.05 + Math.random() * 0.1;
    positions[index * 3 + 2] = contact.z + (Math.random() - 0.5) * 0.3;
    return AIM.clone()
      .multiplyScalar(-(0.4 + Math.random() * 0.9))
      .addScaledVector(side, (Math.random() - 0.5) * 1.6)
      .add(new THREE.Vector3(0, 0.5 + Math.random() * 0.9, 0));
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color, size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.visible = false;
  return { points, positions, velocities };
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInQuad = (t: number) => t * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Camera framing for the screen's shape: low behind the near-left corner,
 * looking down the left rail, so the near corner pocket and rail frame the
 * bottom and the felt recedes into the dark. Portrait phones sit higher with
 * a wider lens so the ball, cue and near pockets still fit.
 */
const WIDE = { position: new THREE.Vector3(-12.6, 5.4, 38.5), target: new THREE.Vector3(-8.2, 0.6, 2.5), fov: 30 };
const TALL = { position: new THREE.Vector3(-12.2, 6.2, 36.5), target: new THREE.Vector3(-10.4, 0.5, 1.5), fov: 46 };
function framing(aspect: number) {
  const t = clamp01((aspect - 0.46) / (1.6 - 0.46));
  return {
    position: TALL.position.clone().lerp(WIDE.position, t),
    target: TALL.target.clone().lerp(WIDE.target, t),
    fov: THREE.MathUtils.lerp(TALL.fov, WIDE.fov, t),
  };
}

/** Equirectangular 8-ball: black, white circle and a crisp "8", facing u = 0.5. */
function makeBallTexture(colors: ThemeColors): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d")!;
  context.fillStyle = colors.ink;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = colors.white;
  context.beginPath();
  context.arc(512, 256, 88, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = colors.ink;
  context.font = "700 128px 'Helvetica Neue', Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("8", 512, 262);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A soft round shadow that follows the ball (cheaper than a contact-shadow pass, and it can travel). */
function makeBlobTexture(colors: ThemeColors): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const ink = new THREE.Color(colors.ink);
  const rgb = `${Math.round(ink.r * 255)}, ${Math.round(ink.g * 255)}, ${Math.round(ink.b * 255)}`;
  gradient.addColorStop(0, `rgba(${rgb}, 0.85)`);
  gradient.addColorStop(0.45, `rgba(${rgb}, 0.45)`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Cue({ colors, cueRef }: { colors: ThemeColors; cueRef: RefObject<THREE.Group | null> }) {
  // Segments along local +Z from the tip: chalked tip, brass ferrule, maple shaft, brass joint, dark butt.
  const parts = [
    { length: 0.14, from: 0.112, to: 0.112, material: <meshStandardMaterial color={colors.chalkBlue} roughness={0.95} /> },
    { length: 0.32, from: 0.114, to: 0.116, material: <meshPhysicalMaterial color={colors.brass} metalness={0.9} roughness={0.25} /> },
    { length: 12.6, from: 0.116, to: 0.165, material: <meshPhysicalMaterial color={colors.maple} roughness={0.38} clearcoat={0.5} clearcoatRoughness={0.2} /> },
    { length: 0.26, from: 0.168, to: 0.17, material: <meshPhysicalMaterial color={colors.brass} metalness={0.9} roughness={0.22} /> },
    { length: 12.4, from: 0.17, to: 0.255, material: <meshPhysicalMaterial color={colors.woodDark} roughness={0.3} clearcoat={0.9} clearcoatRoughness={0.08} /> },
  ];
  const centers = parts.reduce<number[]>((list, part, index) => [...list, (index ? list[index - 1]! + parts[index - 1]!.length / 2 : 0) + part.length / 2], []);
  return (
    <group ref={cueRef}>
      {parts.map((part, index) => (
        // Cylinders stand on Y; rotated onto +Z, the "top" radius faces the butt.
        <mesh key={index} position={[0, 0, centers[index]!]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[part.to, part.from, part.length, 28]} />
          {part.material}
        </mesh>
      ))}
    </group>
  );
}

function Shot({ colors, striking, onImpact, onExit }: Omit<IntroSceneProps, "onReady">) {
  const ball = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const cue = useRef<THREE.Group>(null);
  const dustHolder = useRef<THREE.Group>(null);
  const dust = useRef<Dust | null>(null);
  const flash = useRef<THREE.PointLight>(null);
  const appliedFrame = useRef<ReturnType<typeof framing> | null>(null);
  const size = useThree((state) => state.size);

  const ballTexture = useMemo(() => makeBallTexture(colors), [colors]);
  const blobTexture = useMemo(() => makeBlobTexture(colors), [colors]);
  useEffect(
    () => () => {
      ballTexture.dispose();
      blobTexture.dispose();
    },
    [ballTexture, blobTexture],
  );

  const frame = useMemo(() => framing(size.width / Math.max(1, size.height)), [size.width, size.height]);

  // Cue tip rests just behind the ball at its centre height; the butt rises back towards the camera.
  const cueRest = useMemo(() => START.clone().addScaledVector(AIM, -(BALL_RADIUS + CUE_GAP)), []);
  const buttDirection = useMemo(
    () => AIM.clone().multiplyScalar(-Math.cos(CUE_ELEVATION)).add(new THREE.Vector3(0, Math.sin(CUE_ELEVATION), 0)).normalize(),
    [],
  );

  // Built outside render (it is random), added under a group, disposed with the scene.
  useEffect(() => {
    const holder = dustHolder.current;
    if (!holder) return;
    const created = makeDust(colors.feltBright);
    holder.add(created.points);
    dust.current = created;
    return () => {
      holder.remove(created.points);
      created.points.geometry.dispose();
      (created.points.material as THREE.Material).dispose();
      dust.current = null;
    };
  }, [colors.feltBright]);

  const timeline = useRef({ start: null as number | null, impacted: false, potted: false, exited: false, travelled: 0 });

  useEffect(() => {
    if (!cue.current) return;
    cue.current.position.copy(cueRest);
    cue.current.lookAt(cueRest.clone().add(buttDirection));
  }, [cueRest, buttDirection]);

  useEffect(() => {
    if (striking && timeline.current.start === null) timeline.current.start = performance.now();
  }, [striking]);

  useFrame((state, delta) => {
    const { camera } = state;
    const clock = state.clock.elapsedTime;
    const t = timeline.current;
    const look = LOOK;
    const offset = OFFSET;
    const axis = AXIS;

    // The screen's shape changed (or first frame): set the lens for it.
    if (appliedFrame.current !== frame && camera instanceof THREE.PerspectiveCamera) {
      appliedFrame.current = frame;
      camera.fov = frame.fov;
      camera.updateProjectionMatrix();
    }

    // Breathing: the camera drifts about a degree, slowly, the whole time.
    look.copy(frame.target).add(offset.set(Math.sin(clock * 0.31) * 0.7, Math.sin(clock * 0.23) * 0.35, 0));
    camera.position.copy(frame.position).add(offset.set(Math.sin(clock * 0.19) * 0.25, Math.sin(clock * 0.27) * 0.12, 0));

    if (t.start === null) {
      // The ball turns gently so the 8 drifts in and out of the light.
      if (ball.current) {
        ball.current.rotation.y = -Math.PI / 2 + Math.sin(clock * 0.55) * 0.42;
        ball.current.rotation.x = -0.32 + Math.sin(clock * 0.37) * 0.05;
      }
      camera.lookAt(look);
      return;
    }

    const elapsed = performance.now() - t.start;

    // Cue: draw back (ease out), strike through the contact point (ease in), follow through a little.
    let cueOffset: number;
    if (elapsed < PULLBACK_MS) cueOffset = easeOutCubic(elapsed / PULLBACK_MS) * CUE_PULLBACK;
    else if (elapsed < IMPACT_AT) cueOffset = CUE_PULLBACK - easeInQuad((elapsed - PULLBACK_MS) / STRIKE_MS) * (CUE_PULLBACK + CUE_GAP);
    else cueOffset = -CUE_GAP - Math.min(0.35, ((elapsed - IMPACT_AT) / 180) * 0.35);
    cue.current?.position.copy(cueRest).addScaledVector(buttDirection, cueOffset);

    if (!t.impacted && elapsed >= IMPACT_AT) {
      t.impacted = true;
      onImpact();
      if (dust.current) dust.current.points.visible = true;
    }

    if (t.impacted && ball.current) {
      const sinceImpact = elapsed - IMPACT_AT;
      const u = clamp01(sinceImpact / ROLL_MS);
      // Fast off the cue, slowing on the cloth, still rolling as it reaches the pocket.
      const travelled = SHOT_LENGTH * (1.5 * u - 0.5 * u * u);
      const step = travelled - t.travelled;
      t.travelled = travelled;
      const { point, direction } = pointAlong(SHOT_PATH, travelled);

      // Roll without sliding: spin about (up × direction) by distance / radius.
      if (step > 0) {
        axis.crossVectors(UP, offset.set(direction.x, 0, direction.z)).normalize();
        ball.current.rotateOnWorldAxis(axis, step / BALL_RADIUS);
      }

      // Over the pocket's last ball-length it tips over the edge; then it drops out of sight.
      const dip = clamp01(travelled - (SHOT_LENGTH - 1));
      const fall = u >= 1 ? easeInQuad(clamp01((sinceImpact - ROLL_MS) / DROP_MS)) : 0;
      const y = BALL_RADIUS - dip * dip * 0.45 - fall * 2.2;
      ball.current.position.set(point.x, y, point.z);
      ball.current.visible = y > -1.4;
      if (blob.current) {
        blob.current.position.set(point.x, 0.012, point.z);
        (blob.current.material as THREE.MeshBasicMaterial).opacity = 1 - dip;
      }

      if (!t.potted && u >= 1 && sinceImpact - ROLL_MS >= DROP_MS) t.potted = true;
      if (t.potted && !t.exited && sinceImpact >= ROLL_MS + DROP_MS + EXIT_AFTER_POT_MS) {
        t.exited = true;
        onExit();
      }

      // Impact: a flash at the contact point and a short camera shake.
      if (flash.current) flash.current.intensity = Math.max(0, 30 * (1 - sinceImpact / 140));
      const shake = sinceImpact < SHAKE_MS ? 0.08 * (1 - sinceImpact / SHAKE_MS) : 0;
      camera.position.add(offset.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));

      // Follow the ball a little so the pot reads, without losing the near pockets.
      look.add(offset.set(point.x - START.x, 0, point.z - START.z).multiplyScalar(0.32 * easeOutCubic(u)));

      // Felt dust: drifts up and out from the contact point, settling and fading.
      const puff = dust.current;
      if (puff?.points.visible) {
        const age = sinceImpact / DUST_MS;
        if (age >= 1) puff.points.visible = false;
        else {
          const seconds = Math.min(delta, 1 / 30);
          puff.velocities.forEach((velocity, index) => {
            puff.positions[index * 3] = puff.positions[index * 3]! + velocity.x * seconds;
            puff.positions[index * 3 + 1] = puff.positions[index * 3 + 1]! + velocity.y * seconds;
            puff.positions[index * 3 + 2] = puff.positions[index * 3 + 2]! + velocity.z * seconds;
            velocity.y -= 1.6 * seconds;
          });
          puff.points.geometry.attributes.position!.needsUpdate = true;
          (puff.points.material as THREE.PointsMaterial).opacity = 0.55 * (1 - age);
        }
      }
    }
    camera.lookAt(look);
  });

  return (
    <>
      <mesh ref={ball} position={START} castShadow>
        <sphereGeometry args={[BALL_RADIUS, 64, 48]} />
        <meshPhysicalMaterial map={ballTexture} roughness={0.1} metalness={0} clearcoat={1} clearcoatRoughness={0.05} envMapIntensity={1.2} />
      </mesh>

      <mesh ref={blob} position={[START.x, 0.012, START.z]} rotation-x={-Math.PI / 2} renderOrder={1}>
        <planeGeometry args={[1.5, 1.5]} />
        <meshBasicMaterial map={blobTexture} transparent depthWrite={false} />
      </mesh>

      <Cue colors={colors} cueRef={cue} />

      <group ref={dustHolder} />

      <pointLight ref={flash} position={cueRest.toArray()} color={colors.white} intensity={0} distance={4} />
    </>
  );
}

/** The hanging lamps: a warm spot straight down on the ball, its pool fading to near-black, and a dimmer one further along. */
function Lamps({ colors, compact }: { colors: ThemeColors; compact: boolean }) {
  const target = useMemo(() => new THREE.Object3D(), []);
  const farTarget = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <primitive object={target} position={[START.x + 1, 0, START.z - 2]} />
      <spotLight
        position={[START.x + 1, LAMP_HEIGHT, START.z - 2]}
        target={target}
        angle={0.62}
        penumbra={0.9}
        intensity={560}
        decay={2}
        distance={60}
        color={colors.lampWarm}
        castShadow
        shadow-mapSize={compact ? [512, 512] : [1024, 1024]}
        shadow-bias={-0.0002}
        shadow-camera-near={6}
        shadow-camera-far={24}
      />
      {/* Enough light at the far end to see the pot. */}
      <primitive object={farTarget} position={[-6, 0, -19]} />
      <spotLight position={[-6, LAMP_HEIGHT, -19]} target={farTarget} angle={0.7} penumbra={1} intensity={220} decay={2} distance={60} color={colors.lampWarm} />
    </>
  );
}

function SceneContents({ colors, striking, onImpact, onExit }: Omit<IntroSceneProps, "onReady">) {
  const { size } = useThree();
  const compact = size.width < 768;
  return (
    <>
      {/* A dark room: just enough fill to read the rails and edges. */}
      <hemisphereLight args={[colors.lampWarm, colors.ink, 0.22]} />
      {/* The club's purple LED strips, from behind the far end: a faint rim on the far edges. */}
      <directionalLight position={[4, 5, -60]} intensity={0.35} color={colors.ledPurple} />
      <Lamps colors={colors} compact={compact} />
      <BilliardTable colors={colors} compact={compact} />
      <Shot colors={colors} striking={striking} onImpact={onImpact} onExit={onExit} />

      {/* Reflections come from these light panels, so no HDR file is downloaded. */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={4} color={colors.lampWarm} position={[START.x, 12, START.z]} rotation-x={Math.PI / 2} scale={[6, 2.5, 1]} />
        {/* A wide, dim warm ceiling so the polished rails read as wood, not black glass. */}
        <Lightformer form="rect" intensity={0.5} color={colors.lampWarm} position={[0, 20, 0]} rotation-x={Math.PI / 2} scale={[60, 60, 1]} />
        <Lightformer form="rect" intensity={0.12} color={colors.ledPurple} position={[0, 3, -50]} scale={[40, 0.6, 1]} />
      </Environment>
    </>
  );
}

export default function IntroScene({ colors, striking, onImpact, onExit, onReady }: IntroSceneProps) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      camera={{ fov: WIDE.fov, near: 0.5, far: 140, position: WIDE.position.toArray() }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1;
        scene.background = new THREE.Color(colors.ink);
        scene.fog = new THREE.Fog(colors.ink, 30, 85);
        // Wait one frame so the first visible frame is fully drawn.
        requestAnimationFrame(onReady);
      }}
    >
      <SceneContents colors={colors} striking={striking} onImpact={onImpact} onExit={onExit} />
    </Canvas>
  );
}
