"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ThemeColors } from "@/hooks/use-theme-colors";
import {
  BED_HALF_X,
  BED_HALF_Z,
  CUSHION_TOP,
  cushionOutlines,
  DIAMONDS,
  OUTER_HALF_X,
  OUTER_HALF_Z,
  type Point,
  POCKETS,
  pocketedRectangle,
  pocketRim,
  RAIL_DEPTH,
  RAIL_TOP,
} from "./table-geometry";

/**
 * A pool table built from plain geometry (no model files): green baize with
 * pocket cut-outs, cushions with angled jaws, a polished wood rail frame, six
 * pockets with dark liners and brass rims, and brass diamond sights.
 * Dimensions come from table-geometry.ts (units: ball diameters).
 */

const BEVEL = 0.06;
/** Leather pocket liners reach this far below the felt. */
const POCKET_DEPTH = 2.4;

/**
 * Plan-view points to a three.js shape. Shapes are laid flat with rotation-x
 * = -90°, which maps shape (x, y) to world (x, -y); so y = -z here.
 */
function toShape(points: readonly Point[]): THREE.Shape {
  return new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.z)));
}
function toPath(points: readonly Point[]): THREE.Path {
  return new THREE.Path(points.map((p) => new THREE.Vector2(p.x, -p.z)));
}

/** Baize: the felt colour with fine grain, a faint weave and darker edges. One big canvas, not tiled, so the edges can darken. */
function makeFeltTexture(colors: ThemeColors, compact: boolean): THREE.CanvasTexture {
  const width = compact ? 512 : 1024;
  const height = width * 2;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = colors.felt;
  context.fillRect(0, 0, width, height);
  // Edges darker: a soft vignette towards the cushions.
  const shade = context.createRadialGradient(width / 2, height / 2, width * 0.35, width / 2, height / 2, height * 0.62);
  shade.addColorStop(0, "transparent");
  shade.addColorStop(1, colors.feltDark);
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      // Grain plus a faint diagonal twill, like woven wool.
      const jitter = (Math.random() - 0.5) * 8 + (((x + y) & 3) === 0 ? 3 : 0);
      data[index] = Math.max(0, Math.min(255, data[index]! + jitter));
      data[index + 1] = Math.max(0, Math.min(255, data[index + 1]! + jitter));
      data[index + 2] = Math.max(0, Math.min(255, data[index + 2]! + jitter));
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // ShapeGeometry UVs are plan coordinates: map the bed rectangle onto 0..1.
  texture.repeat.set(1 / (2 * BED_HALF_X), 1 / (2 * BED_HALF_Z));
  texture.offset.set(0.5, 0.5);
  return texture;
}

/** Small tiling grain (near white): multiplied by a material colour for the cushion cloth, and the felt's fine weave as a bump map. */
function makeGrainTexture(repeat = 3): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(size, size);
  for (let index = 0; index < image.data.length; index += 4) {
    const value = 228 + Math.floor((Math.random() - 0.5) * 36);
    image.data[index] = value;
    image.data[index + 1] = value;
    image.data[index + 2] = value;
    image.data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

/** Wood grain from the dark to the lighter wood token, running along the table. */
function makeWoodTexture(colors: ThemeColors): THREE.CanvasTexture {
  const width = 256;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const dark = new THREE.Color(colors.woodDark);
  const light = new THREE.Color(colors.wood);
  const mixed = new THREE.Color();
  for (let x = 0; x < width; x += 1) {
    // Bands of varying width with a little wobble: long-grain timber.
    const band = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(x * 0.037) * 3.1) * Math.sin(x * 0.053 + 1.3);
    mixed.copy(dark).lerp(light, Math.min(1, Math.max(0, band)));
    context.fillStyle = `#${mixed.getHexString()}`;
    context.fillRect(x, 0, 1, height);
  }
  const image = context.getImageData(0, 0, width, height);
  for (let index = 0; index < image.data.length; index += 4) {
    const jitter = (Math.random() - 0.5) * 10;
    image.data[index] = Math.max(0, Math.min(255, image.data[index]! + jitter));
    image.data[index + 1] = Math.max(0, Math.min(255, image.data[index + 1]! + jitter));
    image.data[index + 2] = Math.max(0, Math.min(255, image.data[index + 2]! + jitter));
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // Extrude UVs are plan coordinates (about ±28): a few repeats across the frame.
  texture.repeat.set(0.09, 0.03);
  return texture;
}

/** A vertical ribbon along a polyline: the leather liner inside a pocket's rail opening. */
function ribbonGeometry(points: readonly Point[], bottom: number, top: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  points.forEach((p, index) => {
    positions.push(p.x, bottom, p.z, p.x, top, p.z);
    if (index > 0) {
      const a = (index - 1) * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function BilliardTable({ colors, compact }: { colors: ThemeColors; compact: boolean }) {
  const geometry = useMemo(() => {
    const bed = new THREE.ShapeGeometry(toShape(pocketedRectangle(BED_HALF_X, BED_HALF_Z, POCKETS, "cut")), 24);

    const frame = toShape([
      { x: -OUTER_HALF_X, z: -OUTER_HALF_Z },
      { x: OUTER_HALF_X, z: -OUTER_HALF_Z },
      { x: OUTER_HALF_X, z: OUTER_HALF_Z },
      { x: -OUTER_HALF_X, z: OUTER_HALF_Z },
    ]);
    frame.holes.push(toPath(pocketedRectangle(BED_HALF_X, BED_HALF_Z, POCKETS, "merge")));
    const rail = new THREE.ExtrudeGeometry(frame, {
      depth: RAIL_DEPTH + RAIL_TOP - 2 * BEVEL,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 3,
      curveSegments: 24,
    });

    const cushions = cushionOutlines().map(
      (outline) =>
        new THREE.ExtrudeGeometry(toShape(outline), {
          depth: CUSHION_TOP - 2 * BEVEL,
          bevelEnabled: true,
          bevelThickness: BEVEL,
          bevelSize: BEVEL * 0.8,
          bevelSegments: 3,
        }),
    );

    const pockets = POCKETS.map((pocket) => {
      const rim = pocketRim(pocket);
      const rimCurve = new THREE.CatmullRomCurve3(rim.map((p) => new THREE.Vector3(p.x, RAIL_TOP + 0.02, p.z)));
      return {
        pocket,
        // A hair inside the rail opening, so the liner never fights the wood for the same pixels.
        liner: ribbonGeometry(
          rim.map((p) => ({ x: pocket.x + (p.x - pocket.x) * 0.97, z: pocket.z + (p.z - pocket.z) * 0.97 })),
          -0.02,
          RAIL_TOP + 0.01,
        ),
        trim: new THREE.TubeGeometry(rimCurve, 48, 0.07, 8, false),
      };
    });
    const well = new THREE.CylinderGeometry(1, 0.92, POCKET_DEPTH, 40, 1, true);
    const wellFloor = new THREE.CircleGeometry(0.95, 32);
    const diamond = new THREE.CircleGeometry(0.17, 4);
    return { bed, rail, cushions, pockets, well, wellFloor, diamond };
  }, []);

  const textures = useMemo(
    // The weave tiles about once per ball, so it stays fine where the cloth is close to the camera.
    () => ({ felt: makeFeltTexture(colors, compact), grain: makeGrainTexture(), weave: makeGrainTexture(1.2), wood: makeWoodTexture(colors) }),
    [colors, compact],
  );

  useEffect(
    () => () => {
      geometry.bed.dispose();
      geometry.rail.dispose();
      geometry.cushions.forEach((item) => item.dispose());
      geometry.pockets.forEach((item) => {
        item.liner.dispose();
        item.trim.dispose();
      });
      geometry.well.dispose();
      geometry.wellFloor.dispose();
      geometry.diamond.dispose();
    },
    [geometry],
  );
  useEffect(
    () => () => {
      textures.felt.dispose();
      textures.grain.dispose();
      textures.weave.dispose();
      textures.wood.dispose();
    },
    [textures],
  );

  const cushionColor = useMemo(() => new THREE.Color(colors.felt).lerp(new THREE.Color(colors.feltDark), 0.45), [colors]);
  const sheenColor = useMemo(() => new THREE.Color(colors.feltBright), [colors]);

  return (
    <group>
      {/* Felt bed, with the pockets cut out. */}
      <mesh geometry={geometry.bed} rotation-x={-Math.PI / 2} receiveShadow>
        <meshPhysicalMaterial map={textures.felt} bumpMap={textures.weave} bumpScale={0.25} roughness={0.9} metalness={0} sheen={0.35} sheenRoughness={0.8} sheenColor={sheenColor} />
      </mesh>

      {/* Cushions: felt-covered, slightly darker, bevelled so the nose catches the lamp. */}
      {geometry.cushions.map((cushion, index) => (
        <mesh key={index} geometry={cushion} rotation-x={-Math.PI / 2} position-y={BEVEL} receiveShadow castShadow>
          <meshPhysicalMaterial color={cushionColor} map={textures.grain} roughness={0.88} sheen={0.3} sheenRoughness={0.8} sheenColor={sheenColor} />
        </mesh>
      ))}

      {/* Rail frame: polished wood with a clear coat that reflects the lamp softly. */}
      <mesh geometry={geometry.rail} rotation-x={-Math.PI / 2} position-y={-RAIL_DEPTH + BEVEL} receiveShadow>
        <meshPhysicalMaterial map={textures.wood} roughness={0.42} metalness={0} clearcoat={0.6} clearcoatRoughness={0.12} />
      </mesh>

      {/* Pockets: black wells below the felt, leather liners in the rail, brass rims on top. */}
      {geometry.pockets.map(({ pocket, liner, trim }) => (
        <group key={`${pocket.x},${pocket.z}`}>
          <mesh geometry={geometry.well} position={[pocket.x, -POCKET_DEPTH / 2, pocket.z]} scale={[pocket.radius, 1, pocket.radius]}>
            <meshBasicMaterial color={colors.ink} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={geometry.wellFloor} position={[pocket.x, -POCKET_DEPTH + 0.01, pocket.z]} rotation-x={-Math.PI / 2} scale={pocket.radius}>
            <meshBasicMaterial color={colors.ink} />
          </mesh>
          <mesh geometry={liner}>
            <meshStandardMaterial color={colors.ink} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={trim}>
            <meshPhysicalMaterial color={colors.brass} metalness={0.9} roughness={0.28} clearcoat={0.4} />
          </mesh>
        </group>
      ))}

      {/* Diamond sights inlaid in the rail tops, long axis along the rail. */}
      {DIAMONDS.map((point) => {
        const onLongRail = Math.abs(point.x) > BED_HALF_X;
        return (
          <mesh
            key={`${point.x},${point.z}`}
            geometry={geometry.diamond}
            position={[point.x, RAIL_TOP + 0.004, point.z]}
            rotation={[-Math.PI / 2, 0, onLongRail ? 0 : Math.PI / 2]}
            scale={[0.55, 1, 1]}
          >
            <meshPhysicalMaterial color={colors.brass} metalness={0.85} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} />
          </mesh>
        );
      })}
    </group>
  );
}
