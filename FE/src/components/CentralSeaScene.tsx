import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Water } from "three/examples/jsm/objects/Water.js";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import { disposeThreeScene } from "./threeSceneUtils";

export interface CentralSeaSceneProps {
  releaseSignal?: number;
  externalAudioActive?: boolean;
  onStartSceneSound?: () => void;
}

type TimeMode = "dawn" | "day" | "sunset";
type ViewPreset = "overview" | "boat" | "basket";

/**
 * Generates a mathematically tileable ocean normal map using strictly
 * integer periodic wave vectors (kx, ky) so UV wrapping produces zero seam.
 */
function createProceduralWaterNormalTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  // Integer wave harmonics: (kx, ky, amplitude, phase)
  const waves: Array<[number, number, number, number]> = [
    // Broad rolling coastal swells
    [0, 2, 0.42, 0.3],
    [1, 2, 0.36, 1.4],
    [-2, 1, 0.32, 2.7],
    [2, 3, 0.24, 0.9],
    [-1, 3, 0.22, 4.1],
    // Medium cross-sea chop
    [-4, 2, 0.16, 1.8],
    [3, -4, 0.15, 3.6],
    [5, 1, 0.13, 5.2],
    [-3, 5, 0.11, 2.1],
    [1, -6, 0.1, 0.5],
    [4, 5, 0.085, 4.8],
    // Fine wind-driven surface ripples
    [7, -3, 0.092, 1.1],
    [-6, 5, 0.084, 3.2],
    [8, 2, 0.07, 5.7],
    [-5, -8, 0.065, 2.4],
    [9, -4, 0.057, 0.7],
    [-4, 10, 0.049, 4.5],
    [11, 3, 0.041, 1.9],
  ];

  const twoPi = Math.PI * 2;
  const slopeStrength = 0.155;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      let dhdu = 0;
      let dhdv = 0;

      for (let i = 0; i < waves.length; i += 1) {
        const [kx, ky, amp, phase] = waves[i];
        const theta = twoPi * (kx * u + ky * v) + phase;
        // Mildly peaked Gerstner-like profile: sin(t) + 0.2 * sin(2t)
        const deriv = Math.cos(theta) + 0.4 * Math.cos(2 * theta);
        dhdu += amp * kx * deriv;
        dhdv += amp * ky * deriv;
      }

      let nx = -dhdu * slopeStrength;
      let ny = -dhdv * slopeStrength;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function createWovenBambooTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#b08446";
  ctx.fillRect(0, 0, 512, 512);

  const step = 16;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const over = ((x / step) + (y / step)) % 2 === 0;
      const grad = over
        ? ctx.createLinearGradient(x, y, x, y + step)
        : ctx.createLinearGradient(x, y, x + step, y);
      if (over) {
        grad.addColorStop(0, "#4d3111");
        grad.addColorStop(0.24, "#c69956");
        grad.addColorStop(0.55, "#d8ad66");
        grad.addColorStop(0.82, "#a5773b");
        grad.addColorStop(1, "#4d3111");
      } else {
        grad.addColorStop(0, "#40270d");
        grad.addColorStop(0.26, "#ae8041");
        grad.addColorStop(0.55, "#c1924e");
        grad.addColorStop(0.82, "#8e622d");
        grad.addColorStop(1, "#40270d");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, step, step);
    }
  }

  // Crisp dark contact lines between woven bamboo strips
  ctx.strokeStyle = "rgba(32, 18, 6, 0.52)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 3);
  return texture;
}

function createBoatHullTexture(
  bandHex: string,
  trimHex: string,
  baseHex = "#4f3522",
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  // Base seasoned timber
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal plank seams & tonal variation symmetric around V=0.5 (keel)
  for (let y = 0; y < 512; y += 14) {
    const shade = ((y * 37) % 19) - 9;
    ctx.fillStyle = `rgba(${shade > 0 ? 255 : 0}, ${shade > 0 ? 225 : 0}, ${shade > 0 ? 190 : 0}, ${Math.abs(shade) * 0.008})`;
    ctx.fillRect(0, y, 512, 13);
    ctx.fillStyle = "rgba(18, 10, 6, 0.28)";
    ctx.fillRect(0, y + 13, 512, 1.5);
  }

  // Painted coastal hull bands (mirrored top/bottom for port & starboard sheer)
  const paintSymBand = (yStart: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, yStart, 512, height);
    ctx.fillRect(0, 512 - yStart - height, 512, height);
  };

  paintSymBand(48, 86, bandHex); // Cerulean/teal traditional upper hull band
  paintSymBand(14, 24, trimHex); // Vermilion-gold gunwale accent stripe
  paintSymBand(34, 12, "#e8d5ab"); // Thin cream pinstripe

  // Subtle dark waterline grime along the lower belly near V=0.5
  const bottomGrad = ctx.createLinearGradient(0, 150, 0, 362);
  bottomGrad.addColorStop(0, "rgba(16, 22, 20, 0)");
  bottomGrad.addColorStop(0.32, "rgba(12, 20, 18, 0.42)");
  bottomGrad.addColorStop(0.5, "rgba(10, 16, 15, 0.65)");
  bottomGrad.addColorStop(0.68, "rgba(12, 20, 18, 0.42)");
  bottomGrad.addColorStop(1, "rgba(16, 22, 20, 0)");
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, 150, 512, 212);

  // Subtle vertical weathered streaks
  for (let x = 0; x < 512; x += 28) {
    ctx.fillStyle = "rgba(255, 244, 220, 0.03)";
    ctx.fillRect(x, 0, 6, 512);
    ctx.fillStyle = "rgba(10, 8, 6, 0.045)";
    ctx.fillRect(x + 12, 0, 5, 512);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function createSailCanvasTexture(
  baseHex: string,
  seamHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, baseHex);
  bgGrad.addColorStop(0.68, baseHex);
  bgGrad.addColorStop(1, accentHex);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Woven sailcloth linen grain
  for (let i = 0; i < 512; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? "rgba(255,250,235,0.06)" : "rgba(50,30,15,0.04)";
    ctx.fillRect(i, 0, 2, 512);
    ctx.fillRect(0, i, 512, 2);
  }

  // Horizontal stitched panel seams matching bamboo battens
  ctx.strokeStyle = seamHex;
  ctx.lineWidth = 5;
  for (let b = 1; b <= 4; b += 1) {
    const y = (b / 5) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(40, 22, 10, 0.25)";
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(0, y + 6);
    ctx.lineTo(512, y + 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = seamHex;
    ctx.lineWidth = 5;
  }

  // Vertical cloth panel stitching
  ctx.strokeStyle = "rgba(65, 38, 18, 0.16)";
  ctx.lineWidth = 2;
  for (let p = 1; p < 5; p += 1) {
    const x = (p / 5) * 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Subtle stitched patches near lower wind edge for lived-in authenticity
  ctx.fillStyle = "rgba(92, 56, 28, 0.14)";
  ctx.fillRect(300, 326, 74, 58);
  ctx.fillStyle = "rgba(255, 240, 200, 0.08)";
  ctx.fillRect(112, 198, 58, 44);

  // Subtle edge rope border
  ctx.strokeStyle = "rgba(58, 36, 18, 0.42)";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 502);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createCandleGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "rgba(255, 250, 220, 0.95)");
  grad.addColorStop(0.22, "rgba(255, 204, 102, 0.65)");
  grad.addColorStop(0.55, "rgba(245, 132, 42, 0.2)");
  grad.addColorStop(1, "rgba(245, 132, 42, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createWakeRippleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  const rings: Array<[number, number, number]> = [
    [half * 0.48, 7, 0.28],
    [half * 0.66, 5.5, 0.22],
    [half * 0.84, 4, 0.14],
  ];

  rings.forEach(([radius, lineWidth, alpha]) => {
    const grad = ctx.createRadialGradient(
      half,
      half,
      Math.max(0, radius - lineWidth * 1.4),
      half,
      half,
      radius + lineWidth * 1.4,
    );
    grad.addColorStop(0, "rgba(255, 244, 224, 0)");
    grad.addColorStop(0.5, `rgba(255, 244, 224, ${alpha})`);
    grad.addColorStop(1, "rgba(255, 244, 224, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(half, half, radius + lineWidth * 1.4, 0, Math.PI * 2);
    ctx.fill();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFallbackLotusFlower(color: string): THREE.Group {
  const group = new THREE.Group();
  const petalMat = new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.42,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  const petalGeo = new THREE.SphereGeometry(0.11, 10, 8);
  petalGeo.scale(0.68, 1.35, 0.32);

  for (let p = 0; p < 8; p += 1) {
    const angle = (p / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(angle) * 0.14, 0.11, Math.sin(angle) * 0.14);
    petal.rotation.y = -angle;
    petal.rotation.z = 0.62;
    group.add(petal);
  }
  return group;
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  const geoms = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geoms.add(mesh.geometry);
    const list = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    list.forEach((m) => {
      mats.add(m);
      Object.values(m).forEach((v) => {
        if (v instanceof THREE.Texture) texs.add(v);
      });
    });
  });
  texs.forEach((t) => t.dispose());
  mats.forEach((m) => m.dispose());
  geoms.forEach((g) => g.dispose());
}

/** Parametric traditional Central Vietnamese ghe bầu hull equations */
const BOAT_STERN_X = -3.15;
const BOAT_BOW_X = 3.35;

function sampleBoatHullPoint(u: number, v: number): THREE.Vector3 {
  const x = THREE.MathUtils.lerp(BOAT_STERN_X, BOAT_BOW_X, u);
  // Wide flared belly amidships, flat transom at stern, graceful sharp stem at bow
  const sternWidth = 0.56;
  const maxWidth = 1.02;
  let halfBeam: number;
  if (u < 0.44) {
    const t = u / 0.44;
    halfBeam = THREE.MathUtils.lerp(
      sternWidth,
      maxWidth,
      Math.sin(t * Math.PI * 0.5),
    );
  } else {
    const t = (u - 0.44) / 0.56;
    halfBeam = maxWidth * Math.pow(Math.max(0, 1 - t), 0.72);
  }
  const keelY =
    -0.28 +
    0.4 * Math.pow(Math.max(0, 0.35 - u) / 0.35, 1.8) +
    0.66 * Math.pow(Math.max(0, u - 0.48) / 0.52, 2.1);
  const sheerY =
    0.64 +
    0.26 * Math.pow(Math.max(0, 0.45 - u) / 0.45, 1.6) +
    0.66 * Math.pow(Math.max(0, u - 0.42) / 0.58, 1.9);

  const absV = Math.abs(v);
  const z = Math.sin(v * Math.PI * 0.5) * halfBeam;
  const y = keelY + (sheerY - keelY) * Math.pow(absV, 1.38);
  return new THREE.Vector3(x, y, z);
}

function buildLoftedBoatHullGeometry(): THREE.BufferGeometry {
  const uSegs = 28;
  const vSegs = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uSegs; iu += 1) {
    const u = iu / uSegs;
    for (let iv = 0; iv <= vSegs; iv += 1) {
      const v = (iv / vSegs) * 2 - 1;
      const p = sampleBoatHullPoint(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, iv / vSegs);
    }
  }

  for (let iu = 0; iu < uSegs; iu += 1) {
    for (let iv = 0; iv < vSegs; iv += 1) {
      const a = iu * (vSegs + 1) + iv;
      const b = (iu + 1) * (vSegs + 1) + iv;
      const c = a + 1;
      const d = b + 1;
      // Outward winding for (+X) along u and (+Y/+Z) along v
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBoatDeckGeometry(): THREE.BufferGeometry {
  const uSegs = 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uSegs; iu += 1) {
    const u = iu / uSegs;
    const port = sampleBoatHullPoint(u, -0.94);
    const stbd = sampleBoatHullPoint(u, 0.94);
    const deckY = port.y - 0.14;
    positions.push(port.x, deckY, port.z * 0.94);
    uvs.push(u * 2, 0);
    positions.push(stbd.x, deckY, stbd.z * 0.94);
    uvs.push(u * 2, 1);
  }

  for (let iu = 0; iu < uSegs; iu += 1) {
    const a = iu * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSternTransomGeometry(): THREE.BufferGeometry {
  const vSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const topLeft = sampleBoatHullPoint(0, -1);
  const topRight = sampleBoatHullPoint(0, 1);
  const centerTopY = topLeft.y - 0.04;

  positions.push(BOAT_STERN_X, centerTopY, 0);
  uvs.push(0.5, 1);

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = (iv / vSegs) * 2 - 1;
    const p = sampleBoatHullPoint(0, v);
    positions.push(p.x, p.y, p.z);
    uvs.push((v + 1) * 0.5, Math.abs(v) * 0.6);
  }

  // Cap center-to-rim outward facing -X
  for (let iv = 1; iv <= vSegs; iv += 1) {
    indices.push(0, iv, iv + 1);
  }

  // Suppress unused variable checks cleanly while validating edge width
  if (topRight.z < topLeft.z) {
    indices.reverse();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a billowed Vietnamese bat-wing lug sail (buồm cánh dơi)
 * with curved wind belly and subtle bamboo-batten scalloping.
 */
function buildBillowedSailGeometry(
  luffBottom: THREE.Vector3,
  luffTop: THREE.Vector3,
  leechBottom: THREE.Vector3,
  leechTop: THREE.Vector3,
  bellyDepth: number,
  battenCount = 5,
): {
  geometry: THREE.BufferGeometry;
  battenCurves: THREE.Vector3[][];
} {
  const uSegs = 12;
  const vSegs = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sampleSail = (u: number, v: number): THREE.Vector3 => {
    const left = luffBottom.clone().lerp(luffTop, v);
    const right = leechBottom.clone().lerp(leechTop, v);
    // Slight curved roach outward along the trailing leech edge
    const roach = Math.sin(v * Math.PI) * 0.16 * u;
    const pt = left.lerp(right, u);
    pt.x += roach;
    // Wind belly curving toward +Z, gently tucked near battens for authentic lug-sail ribs
    const horizArc = Math.sin(u * Math.PI);
    const vertArc = 0.25 + 0.75 * Math.sin(v * Math.PI);
    const battenWave = Math.abs(Math.sin(v * Math.PI * battenCount));
    pt.z +=
      bellyDepth *
      horizArc *
      vertArc *
      (0.84 + 0.16 * battenWave);
    return pt;
  };

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const p = sampleSail(u, v);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, 1 - v);
    }
  }

  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const battenCurves: THREE.Vector3[][] = [];
  for (let b = 0; b <= battenCount; b += 1) {
    const v = b / battenCount;
    const pts: THREE.Vector3[] = [];
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const p = sampleSail(iu / uSegs, v);
      p.z += 0.018;
      pts.push(p);
    }
    battenCurves.push(pts);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, battenCurves };
}

interface BoatBuildOptions {
  hullTexture: THREE.CanvasTexture;
  deckTexture: THREE.Texture;
  deckNormal: THREE.Texture;
  bambooTexture: THREE.CanvasTexture;
  mainSailTexture: THREE.CanvasTexture;
  aftSailTexture: THREE.CanvasTexture;
  glowTexture: THREE.CanvasTexture;
  trimColor: string;
  isHero: boolean;
}

function buildCentralFishingBoat(opts: BoatBuildOptions): THREE.Group {
  const boatGroup = new THREE.Group();

  // Lofted curved wooden hull
  const hullMat = new THREE.MeshStandardMaterial({
    map: opts.hullTexture,
    normalMap: opts.deckNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.62,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const hullMesh = new THREE.Mesh(buildLoftedBoatHullGeometry(), hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  boatGroup.add(hullMesh);

  // Recessed timber deck
  const deckMat = new THREE.MeshStandardMaterial({
    color: "#8c653e",
    map: opts.deckTexture,
    normalMap: opts.deckNormal,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const deckMesh = new THREE.Mesh(buildBoatDeckGeometry(), deckMat);
  deckMesh.receiveShadow = true;
  boatGroup.add(deckMesh);

  // Stern transom cap
  const transomMesh = new THREE.Mesh(buildSternTransomGeometry(), hullMat);
  transomMesh.castShadow = true;
  transomMesh.receiveShadow = true;
  boatGroup.add(transomMesh);

  // Sculpted gunwale sheer rails & upturned bow stempost
  const railMat = new THREE.MeshStandardMaterial({
    color: opts.trimColor,
    roughness: 0.56,
    metalness: 0.05,
  });
  [-1, 1].forEach((side) => {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i += 1) {
      railPts.push(sampleBoatHullPoint(i / 18, side));
    }
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(railPts),
        24,
        0.05,
        8,
        false,
      ),
      railMat,
    );
    rail.castShadow = true;
    boatGroup.add(rail);
  });

  // Raised stempost finial at bow sheer tip
  const bowTip = sampleBoatHullPoint(1, 1);
  const stemPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.068, 0.62, 10),
    railMat,
  );
  stemPost.position.set(bowTip.x + 0.08, bowTip.y + 0.14, 0);
  stemPost.rotation.z = -0.32;
  stemPost.castShadow = true;
  boatGroup.add(stemPost);

  // Curved woven bamboo deck canopy (mui thuyền) arching straight upward (+Y)
  const canopyPoints: THREE.Vector3[] = [];
  const canopyMat = new THREE.MeshStandardMaterial({
    map: opts.bambooTexture,
    bumpMap: opts.bambooTexture,
    bumpScale: 0.035,
    color: "#9a7a4d",
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const canopyArc = new THREE.CylinderGeometry(
    0.72,
    0.74,
    1.78,
    18,
    1,
    true,
    0,
    Math.PI,
  );
  canopyArc.rotateZ(Math.PI / 2);
  const canopyMesh = new THREE.Mesh(canopyArc, canopyMat);
  canopyMesh.scale.set(1, 0.85, 0.98);
  canopyMesh.position.set(-1.35, 0.68, 0);
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;
  boatGroup.add(canopyMesh);

  // Bamboo reinforcement ribs over the canopy
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: "#3f2614",
    map: opts.deckTexture,
    roughness: 0.8,
  });
  [-2.16, -1.62, -1.08, -0.54].forEach((rx) => {
    canopyPoints.length = 0;
    for (let a = 0; a <= 10; a += 1) {
      const theta = (a / 10) * Math.PI;
      canopyPoints.push(
        new THREE.Vector3(
          rx,
          0.69 + Math.sin(theta) * 0.62,
          Math.cos(theta) * 0.72,
        ),
      );
    }
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(canopyPoints),
        14,
        0.025,
        6,
        false,
      ),
      darkWoodMat,
    );
    boatGroup.add(rib);
  });

  // Rudder blade extending from stern
  const rudder = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.95, 0.055),
    darkWoodMat,
  );
  rudder.position.set(BOAT_STERN_X - 0.14, 0.12, 0);
  rudder.rotation.z = 0.25;
  boatGroup.add(rudder);

  // Angled bow eyes (mắt thuyền) placed flush on the curved lofted hull cheeks
  const eyeWhiteGeo = new THREE.CircleGeometry(0.14, 20);
  eyeWhiteGeo.scale(1.25, 0.82, 1);
  const eyeWhiteMat = new THREE.MeshBasicMaterial({
    color: "#f8f4e8",
    side: THREE.DoubleSide,
  });
  const eyeRimGeo = new THREE.RingGeometry(0.135, 0.168, 20);
  eyeRimGeo.scale(1.25, 0.82, 1);
  const eyeRimMat = new THREE.MeshBasicMaterial({
    color: "#991b1b",
    side: THREE.DoubleSide,
  });
  const eyeBlackGeo = new THREE.CircleGeometry(0.068, 16);
  const eyeBlackMat = new THREE.MeshBasicMaterial({
    color: "#111827",
    side: THREE.DoubleSide,
  });

  [-1, 1].forEach((side) => {
    const pCenter = sampleBoatHullPoint(0.84, side * 0.78);
    const pU = sampleBoatHullPoint(0.86, side * 0.78);
    const pV = sampleBoatHullPoint(0.84, side * 0.84);
    const tU = pU.clone().sub(pCenter).normalize();
    const tV = pV.clone().sub(pCenter).normalize();
    const normal =
      side > 0
        ? new THREE.Vector3().crossVectors(tU, tV).normalize()
        : new THREE.Vector3().crossVectors(tV, tU).normalize();

    const eyeGroup = new THREE.Group();
    const white = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    const rim = new THREE.Mesh(eyeRimGeo, eyeRimMat);
    rim.position.z = 0.004;
    const pupil = new THREE.Mesh(eyeBlackGeo, eyeBlackMat);
    pupil.position.set(side > 0 ? -0.025 : 0.025, -0.016, 0.008);
    eyeGroup.add(white, rim, pupil);

    eyeGroup.position.copy(pCenter).addScaledVector(normal, 0.024);
    eyeGroup.lookAt(eyeGroup.position.clone().add(normal));
    boatGroup.add(eyeGroup);
  });

  // Main mast (slightly raked forward) & aft mizzen mast
  const mainMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.1, 4.55, 12),
    darkWoodMat,
  );
  mainMast.position.set(0.32, 2.75, 0);
  mainMast.rotation.z = -0.05;
  mainMast.castShadow = true;
  boatGroup.add(mainMast);

  const aftMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.072, 3.15, 10),
    darkWoodMat,
  );
  aftMast.position.set(-2.3, 2.15, 0);
  aftMast.rotation.z = 0.05;
  aftMast.castShadow = true;
  boatGroup.add(aftMast);

  // Pennant flag fluttering from main masthead
  const flagMat = new THREE.MeshStandardMaterial({
    color: "#9f1d24",
    side: THREE.DoubleSide,
    roughness: 0.75,
  });
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0.14);
  flagShape.quadraticCurveTo(0.34, 0.08, 0.62, 0.01);
  flagShape.quadraticCurveTo(0.34, -0.08, 0, -0.14);
  flagShape.closePath();
  const flagMesh = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), flagMat);
  flagMesh.position.set(0.45, 4.92, 0.02);
  flagMesh.rotation.y = 0.18;
  boatGroup.add(flagMesh);

  // Billowed main bat-wing sail with 5 bamboo battens & yards
  const mainSailMat = new THREE.MeshStandardMaterial({
    map: opts.mainSailTexture,
    emissive: new THREE.Color("#6b3b18"),
    emissiveMap: opts.mainSailTexture,
    emissiveIntensity: 0.18,
    roughness: 0.88,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const battenMat = new THREE.MeshStandardMaterial({
    color: "#6b4827",
    roughness: 0.82,
  });

  const mainSailData = buildBillowedSailGeometry(
    new THREE.Vector3(0.32, 1.32, 0.07),
    new THREE.Vector3(0.44, 4.55, 0.07),
    new THREE.Vector3(2.42, 1.56, 0.14),
    new THREE.Vector3(1.66, 4.86, 0.04),
    0.58,
    5,
  );
  const mainSailMesh = new THREE.Mesh(mainSailData.geometry, mainSailMat);
  mainSailMesh.castShadow = true;
  mainSailMesh.receiveShadow = true;
  boatGroup.add(mainSailMesh);

  mainSailData.battenCurves.forEach((pts, idx) => {
    const isSpar = idx === 0 || idx === mainSailData.battenCurves.length - 1;
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts),
        12,
        isSpar ? 0.036 : 0.019,
        6,
        false,
      ),
      isSpar ? darkWoodMat : battenMat,
    );
    boatGroup.add(rib);
  });

  // Billowed aft mizzen sail
  const aftSailMat = new THREE.MeshStandardMaterial({
    map: opts.aftSailTexture,
    emissive: new THREE.Color("#6b3b18"),
    emissiveMap: opts.aftSailTexture,
    emissiveIntensity: 0.18,
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const aftSailData = buildBillowedSailGeometry(
    new THREE.Vector3(-2.32, 1.34, -0.05),
    new THREE.Vector3(-2.38, 3.45, -0.05),
    new THREE.Vector3(-0.78, 1.48, 0.08),
    new THREE.Vector3(-1.12, 3.68, 0.02),
    0.34,
    4,
  );
  const aftSailMesh = new THREE.Mesh(aftSailData.geometry, aftSailMat);
  aftSailMesh.castShadow = true;
  boatGroup.add(aftSailMesh);

  aftSailData.battenCurves.forEach((pts, idx) => {
    const isSpar = idx === 0 || idx === aftSailData.battenCurves.length - 1;
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts),
        10,
        isSpar ? 0.028 : 0.016,
        6,
        false,
      ),
      isSpar ? darkWoodMat : battenMat,
    );
    boatGroup.add(rib);
  });

  // Taut rigging stays connecting masts to bow, stern & gunwales
  const rigMat = new THREE.LineBasicMaterial({
    color: "#2b211a",
    transparent: true,
    opacity: 0.72,
  });
  const addStay = (from: THREE.Vector3, to: THREE.Vector3) => {
    const stayGeo = new THREE.BufferGeometry().setFromPoints([from, to]);
    boatGroup.add(new THREE.Line(stayGeo, rigMat));
  };
  const mainMastHead = new THREE.Vector3(0.42, 4.92, 0);
  const aftMastHead = new THREE.Vector3(-2.38, 3.66, 0);
  addStay(mainMastHead, new THREE.Vector3(bowTip.x, bowTip.y + 0.35, 0));
  addStay(mainMastHead, new THREE.Vector3(-0.4, 0.68, 0.88));
  addStay(mainMastHead, new THREE.Vector3(-0.4, 0.68, -0.88));
  addStay(mainMastHead, aftMastHead);
  addStay(aftMastHead, new THREE.Vector3(BOAT_STERN_X + 0.1, 0.84, 0.52));
  addStay(aftMastHead, new THREE.Vector3(BOAT_STERN_X + 0.1, 0.84, -0.52));

  // Coiled rope & folded fishing net bundle on deck
  const ropeMat = new THREE.MeshStandardMaterial({
    color: "#9a7a4d",
    roughness: 0.94,
  });
  for (let ring = 0; ring < 3; ring += 1) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.2 - ring * 0.036, 0.03, 8, 18),
      ropeMat,
    );
    coil.rotation.x = Math.PI / 2;
    coil.position.set(1.48, 0.7 + ring * 0.028, -0.26);
    boatGroup.add(coil);
  }
  const netBundle = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshStandardMaterial({
      color: "#1e4b45",
      roughness: 0.96,
    }),
  );
  netBundle.scale.set(1.4, 0.48, 0.96);
  netBundle.position.set(-2.55, 0.78, 0.24);
  boatGroup.add(netBundle);

  // Bow storm lantern hung on stempost bracket with soft additive halo sprite
  const lanternPos = new THREE.Vector3(bowTip.x + 0.22, bowTip.y + 0.28, 0);
  const lanternArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6),
    darkWoodMat,
  );
  lanternArm.rotation.z = Math.PI / 2.6;
  lanternArm.position.set(bowTip.x + 0.12, bowTip.y + 0.42, 0);
  boatGroup.add(lanternArm);

  const lanternCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: "#3b2818", roughness: 0.7 }),
  );
  lanternCap.position.set(lanternPos.x, lanternPos.y + 0.11, 0);
  boatGroup.add(lanternCap);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.075, 0.18, 10),
    new THREE.MeshBasicMaterial({ color: "#ffe8a3" }),
  );
  lanternGlass.position.copy(lanternPos);
  boatGroup.add(lanternGlass);

  const bowGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: opts.glowTexture,
      color: "#ffbe55",
      transparent: true,
      opacity: opts.isHero ? 0.85 : 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  bowGlow.position.copy(lanternPos);
  bowGlow.scale.setScalar(opts.isHero ? 1.55 : 1.05);
  boatGroup.add(bowGlow);

  // Keep only 1 PointLight on the hero boat bow (distant boats use additive glow sprite)
  if (opts.isHero) {
    const lanternLight = new THREE.PointLight("#ffab40", 3.4, 15);
    lanternLight.position.copy(lanternPos);
    boatGroup.add(lanternLight);
  }

  return boatGroup;
}

export default function CentralSeaScene({
  releaseSignal = 0,
  externalAudioActive = false,
  onStartSceneSound,
}: CentralSeaSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState("");
  const [timeMode, setTimeMode] = useState<TimeMode>("dawn");
  const [currentView, setCurrentView] = useState<ViewPreset>("overview");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [releaseNotice, setReleaseNotice] = useState("");

  const audioContextRef = useRef<AudioContext | null>(null);
  const birdTimerRef = useRef<number | null>(null);
  const releaseNoticeTimerRef = useRef<number | null>(null);
  const lastReleaseSignalRef = useRef(0);

  const resetRef = useRef<() => void>(() => {});
  const switchTimeRef = useRef<((mode: TimeMode) => void) | null>(null);
  const setCameraViewRef = useRef<((view: ViewPreset) => void) | null>(null);
  const launchWishLanternRef = useRef<(() => void) | null>(null);

  const stopSceneSound = () => {
    if (birdTimerRef.current !== null) {
      window.clearInterval(birdTimerRef.current);
      birdTimerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setSoundEnabled(false);
  };

  useEffect(() => {
    if (externalAudioActive && audioContextRef.current) {
      stopSceneSound();
    }
  }, [externalAudioActive]);

  useEffect(() => {
    if (releaseSignal > 0 && releaseSignal !== lastReleaseSignalRef.current) {
      lastReleaseSignalRef.current = releaseSignal;
      launchWishLanternRef.current?.();
      setReleaseNotice("Hoa đăng mang lời chúc lành đang trôi ra khơi…");
      if (releaseNoticeTimerRef.current !== null) {
        window.clearTimeout(releaseNoticeTimerRef.current);
      }
      releaseNoticeTimerRef.current = window.setTimeout(() => {
        setReleaseNotice("");
      }, 6500);
    }
  }, [releaseSignal]);

  useEffect(() => {
    return () => {
      if (releaseNoticeTimerRef.current !== null) {
        window.clearTimeout(releaseNoticeTimerRef.current);
      }
    };
  }, []);

  const handleToggleSound = () => {
    if (audioContextRef.current) {
      stopSceneSound();
      return;
    }

    onStartSceneSound?.();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const context = new AudioCtx();
    audioContextRef.current = context;
    const buffer = context.createBuffer(
      1,
      context.sampleRate * 4,
      context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * 0.42;
    }

    const waves = context.createBufferSource();
    waves.buffer = buffer;
    waves.loop = true;
    const lowPass = context.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 460;
    const waveGain = context.createGain();
    waveGain.gain.value = 0.025;
    waves.connect(lowPass).connect(waveGain).connect(context.destination);
    waves.start();

    const swell = context.createOscillator();
    const swellDepth = context.createGain();
    swell.frequency.value = 0.1;
    swellDepth.gain.value = 0.015;
    swell.connect(swellDepth).connect(waveGain.gain);
    swell.start();

    const chirp = () => {
      for (let note = 0; note < 2; note += 1) {
        const start = context.currentTime + note * 0.24;
        const bird = context.createOscillator();
        const envelope = context.createGain();
        bird.type = "sine";
        bird.frequency.setValueAtTime(1250 + note * 90, start);
        bird.frequency.exponentialRampToValueAtTime(1780 + note * 60, start + 0.09);
        bird.frequency.exponentialRampToValueAtTime(1320 + note * 50, start + 0.22);
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(0.014, start + 0.035);
        envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.23);
        bird.connect(envelope).connect(context.destination);
        bird.start(start);
        bird.stop(start + 0.24);
      }
    };
    chirp();
    birdTimerRef.current = window.setInterval(chirp, 9200);
    void context.resume().catch(() => {});
    setSoundEnabled(true);
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let contextLost = false;
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setError("Thiết bị chưa hỗ trợ WebGL.");
      return;
    }

    setError("");

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(host.clientWidth || 640, host.clientHeight || 420);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMappingExposure = 0.94;

    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.setAttribute(
      "aria-label",
      "Cảnh biển miền Trung 3D: thuyền vạn chài, thuyền thúng và hoa đăng sen",
    );
    host.appendChild(canvas);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x263f52, 0.0056);

    const hemiLight = new THREE.HemisphereLight("#ffe8cb", "#153445", 1.5);
    scene.add(hemiLight);

    const sunlight = new THREE.DirectionalLight("#ffd5a6", 2.45);
    sunlight.position.set(-18, 16, -24);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.shadow.camera.left = -28;
    sunlight.shadow.camera.right = 28;
    sunlight.shadow.camera.top = 24;
    sunlight.shadow.camera.bottom = -16;
    sunlight.shadow.camera.near = 2;
    sunlight.shadow.camera.far = 110;
    sunlight.shadow.bias = -0.00025;
    scene.add(sunlight);

    const seaBounceFill = new THREE.DirectionalLight("#f7b277", 0.5);
    seaBounceFill.position.set(16, 6, 18);
    scene.add(seaBounceFill);

    const camera = new THREE.PerspectiveCamera(
      36,
      (host.clientWidth || 640) / (host.clientHeight || 420),
      0.1,
      2400,
    );
    camera.position.set(0.6, 3.4, 13.8);

    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 48;
    controls.maxPolarAngle = 1.49;
    controls.minPolarAngle = 0.72;
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(0.3, 1.35, -7.0);
    controls.update();

    const targetCameraPos = camera.position.clone();
    const targetControlsTarget = controls.target.clone();
    let isTransitioningCamera = false;

    const cancelTransition = () => {
      isTransitioningCamera = false;
    };
    controls.addEventListener("start", cancelTransition);

    setCameraViewRef.current = (view: ViewPreset) => {
      setCurrentView(view);
      isTransitioningCamera = true;
      if (view === "overview") {
        targetCameraPos.set(0.6, 3.4, 13.8);
        targetControlsTarget.set(0.3, 1.35, -7.0);
      } else if (view === "boat") {
        targetCameraPos.set(7.8, 2.35, 2.2);
        targetControlsTarget.set(2.6, 1.55, -3.2);
      } else {
        targetCameraPos.set(-0.8, 2.25, 8.2);
        targetControlsTarget.set(-3.5, 0.48, 4.8);
      }
    };

    resetRef.current = () => {
      setCameraViewRef.current?.("overview");
    };

    // Sky & seamless ocean Water
    const sky = new Sky();
    sky.scale.setScalar(10000);
    scene.add(sky);

    const skyUniforms = sky.material.uniforms;
    skyUniforms["turbidity"].value = 8.5;
    skyUniforms["rayleigh"].value = 2.8;
    skyUniforms["mieCoefficient"].value = 0.008;
    skyUniforms["mieDirectionalG"].value = 0.86;

    const sun = new THREE.Vector3();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    let environmentTarget: THREE.WebGLRenderTarget | null = null;

    const waterGeometry = new THREE.PlaneGeometry(1800, 1800);
    const waterNormals = createProceduralWaterNormalTexture();
    waterNormals.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy(),
    );
    const water = new Water(waterGeometry, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals,
      sunDirection: new THREE.Vector3(),
      sunColor: 0xffc685,
      waterColor: 0x0b3447,
      distortionScale: 1.65,
      fog: scene.fog !== undefined,
    });
    water.material.uniforms["size"].value = 3.2;
    water.rotation.x = -Math.PI / 2;
    scene.add(water);

    const updateSun = (elevation: number, azimuth: number) => {
      const phi = THREE.MathUtils.degToRad(90 - elevation);
      const theta = THREE.MathUtils.degToRad(azimuth);
      sun.setFromSphericalCoords(1, phi, theta);
      sky.material.uniforms["sunPosition"].value.copy(sun);
      water.material.uniforms["sunDirection"].value.copy(sun).normalize();
      sunlight.position.copy(sun).multiplyScalar(42);
      environmentTarget?.dispose();
      environmentTarget = pmremGenerator.fromScene(
        sky as unknown as THREE.Scene,
      );
      scene.environment = environmentTarget.texture;
    };

    const applyTimeMode = (mode: TimeMode) => {
      if (mode === "dawn") {
        skyUniforms["turbidity"].value = 8.5;
        skyUniforms["rayleigh"].value = 2.8;
        skyUniforms["mieCoefficient"].value = 0.008;
        updateSun(6.5, 158);
        water.material.uniforms["sunColor"].value.setHex(0xffc685);
        water.material.uniforms["waterColor"].value.setHex(0x0b3447);
        hemiLight.color.set("#ffe8cb");
        hemiLight.groundColor.set("#153445");
        hemiLight.intensity = 1.5;
        sunlight.color.set("#ffd09b");
        sunlight.intensity = 2.45;
        seaBounceFill.color.set("#f7b277");
        seaBounceFill.intensity = 0.5;
        renderer.toneMappingExposure = 0.94;
        if (scene.fog) {
          const fog = scene.fog as THREE.FogExp2;
          fog.color.set(0x263f52);
          fog.density = 0.0056;
        }
      } else if (mode === "day") {
        skyUniforms["turbidity"].value = 4.5;
        skyUniforms["rayleigh"].value = 1.8;
        skyUniforms["mieCoefficient"].value = 0.005;
        updateSun(30, 148);
        water.material.uniforms["sunColor"].value.setHex(0xfff5e4);
        water.material.uniforms["waterColor"].value.setHex(0x0c4c6b);
        hemiLight.color.set("#e7f2ff");
        hemiLight.groundColor.set("#1d4e61");
        hemiLight.intensity = 1.45;
        sunlight.color.set("#fffaf0");
        sunlight.intensity = 2.65;
        seaBounceFill.color.set("#dbeafe");
        seaBounceFill.intensity = 0.35;
        renderer.toneMappingExposure = 0.98;
        if (scene.fog) {
          const fog = scene.fog as THREE.FogExp2;
          fog.color.set(0x7aa5bd);
          fog.density = 0.0042;
        }
      } else {
        skyUniforms["turbidity"].value = 11.0;
        skyUniforms["rayleigh"].value = 3.4;
        skyUniforms["mieCoefficient"].value = 0.012;
        updateSun(2.8, 162);
        water.material.uniforms["sunColor"].value.setHex(0xff8243);
        water.material.uniforms["waterColor"].value.setHex(0x0a1e2e);
        hemiLight.color.set("#ffb499");
        hemiLight.groundColor.set("#1a2433");
        hemiLight.intensity = 1.55;
        sunlight.color.set("#ff894c");
        sunlight.intensity = 1.95;
        seaBounceFill.color.set("#f7b277");
        seaBounceFill.intensity = 0.65;
        renderer.toneMappingExposure = 0.94;
        if (scene.fog) {
          const fog = scene.fog as THREE.FogExp2;
          fog.color.set(0x4b3544);
          fog.density = 0.0062;
        }
      }
    };

    switchTimeRef.current = (mode: TimeMode) => {
      setTimeMode(mode);
      applyTimeMode(mode);
    };
    applyTimeMode("dawn");

    // Shared procedural & PBR textures
    const textureLoader = new THREE.TextureLoader();
    const woodDiff = textureLoader.load(
      "/assets/textures/temple-wood/wood_diff.jpg",
      () => {
        if (disposed) woodDiff.dispose();
      },
    );
    woodDiff.colorSpace = THREE.SRGBColorSpace;
    woodDiff.wrapS = THREE.RepeatWrapping;
    woodDiff.wrapT = THREE.RepeatWrapping;
    const woodNorm = textureLoader.load(
      "/assets/textures/temple-wood/wood_normal.jpg",
      () => {
        if (disposed) woodNorm.dispose();
      },
    );
    woodNorm.wrapS = THREE.RepeatWrapping;
    woodNorm.wrapT = THREE.RepeatWrapping;

    const wovenBambooTexture = createWovenBambooTexture();
    const glowTexture = createCandleGlowTexture();
    const wakeRippleTexture = createWakeRippleTexture();

    // Boat palette textures (distinct authentic Central Vietnamese fleet colors)
    const heroHullTex = createBoatHullTexture("#1f5a75", "#9b2a26", "#4b311f");
    const heroMainSailTex = createSailCanvasTexture(
      "#c98a4a",
      "#8d5628",
      "#a06232",
    );
    const heroAftSailTex = createSailCanvasTexture(
      "#bd7e42",
      "#7e4c23",
      "#92582c",
    );

    const fleetHullTeal = createBoatHullTexture("#285560", "#7d3528", "#473324");
    const fleetHullSlate = createBoatHullTexture("#344557", "#6f442c", "#3e2f24");
    const creamSailTex = createSailCanvasTexture(
      "#d9c396",
      "#9a8255",
      "#b9a173",
    );
    const sageSailTex = createSailCanvasTexture(
      "#b5a988",
      "#7b7054",
      "#96896b",
    );

    // 1 Hero boat + 3 smaller distant boats receding into the dawn mist
    const fishingBoats: Array<{
      group: THREE.Group;
      phase: number;
      amplitude: number;
    }> = [];

    const fleetSpec: Array<{
      x: number;
      z: number;
      scale: number;
      rotation: number;
      phase: number;
      hullTexture: THREE.CanvasTexture;
      mainSailTexture: THREE.CanvasTexture;
      aftSailTexture: THREE.CanvasTexture;
      trimColor: string;
      isHero: boolean;
    }> = [
      {
        x: 2.8,
        z: -3.2,
        scale: 1.18,
        rotation: -0.52,
        phase: 0,
        hullTexture: heroHullTex,
        mainSailTexture: heroMainSailTex,
        aftSailTexture: heroAftSailTex,
        trimColor: "#8b2420",
        isHero: true,
      },
      {
        x: -10.5,
        z: -17.5,
        scale: 0.72,
        rotation: 0.42,
        phase: 1.9,
        hullTexture: fleetHullTeal,
        mainSailTexture: creamSailTex,
        aftSailTexture: sageSailTex,
        trimColor: "#6d3226",
        isHero: false,
      },
      {
        x: 15.8,
        z: -26.0,
        scale: 0.58,
        rotation: -0.78,
        phase: 3.4,
        hullTexture: fleetHullSlate,
        mainSailTexture: sageSailTex,
        aftSailTexture: creamSailTex,
        trimColor: "#5e3d28",
        isHero: false,
      },
      {
        x: -2.2,
        z: -39.0,
        scale: 0.46,
        rotation: 0.25,
        phase: 4.9,
        hullTexture: fleetHullTeal,
        mainSailTexture: heroAftSailTex,
        aftSailTexture: creamSailTex,
        trimColor: "#5c3024",
        isHero: false,
      },
    ];

    const heroWakeRef: { current: THREE.Mesh | null } = { current: null };
    const wakeGeo = new THREE.PlaneGeometry(1, 1);

    fleetSpec.forEach((spec) => {
      const boat = buildCentralFishingBoat({
        hullTexture: spec.hullTexture,
        deckTexture: woodDiff,
        deckNormal: woodNorm,
        bambooTexture: wovenBambooTexture,
        mainSailTexture: spec.mainSailTexture,
        aftSailTexture: spec.aftSailTexture,
        glowTexture,
        trimColor: spec.trimColor,
        isHero: spec.isHero,
      });
      boat.position.set(spec.x, 0, spec.z);
      boat.rotation.y = spec.rotation;
      boat.scale.setScalar(spec.scale);
      scene.add(boat);
      fishingBoats.push({
        group: boat,
        phase: spec.phase,
        amplitude: spec.isHero ? 0.19 : 0.12 * spec.scale,
      });

      if (spec.isHero) {
        const wakeMat = new THREE.MeshBasicMaterial({
          map: wakeRippleTexture,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
        wakeMesh.rotation.x = -Math.PI / 2;
        wakeMesh.scale.set(8.4, 3.6, 1);
        const wakeGroup = new THREE.Group();
        wakeGroup.position.set(spec.x, 0.025, spec.z);
        wakeGroup.rotation.y = spec.rotation;
        wakeGroup.add(wakeMesh);
        scene.add(wakeGroup);
        heroWakeRef.current = wakeMesh;
      }
    });

    // Authentic Thuyền Thúng: outer tarred sơn dầu rái coat + inner woven bamboo
    const basketBoat = new THREE.Group();
    const outerProfile: THREE.Vector2[] = [];
    const innerProfile: THREE.Vector2[] = [];
    const rimRadius = 1.56;
    const rimHeight = 0.72;
    const shellThick = 0.055;

    for (let i = 0; i <= 14; i += 1) {
      const t = i / 14;
      const angle = t * (Math.PI * 0.5);
      const r = Math.max(0.015, Math.sin(angle) * rimRadius);
      const y = (1 - Math.cos(angle)) * rimHeight - 0.14;
      outerProfile.push(new THREE.Vector2(r, y));
    }
    for (let i = 14; i >= 0; i -= 1) {
      const t = i / 14;
      const angle = t * (Math.PI * 0.5);
      const r = Math.max(0.015, Math.sin(angle) * (rimRadius - shellThick));
      const y =
        (1 - Math.cos(angle)) * (rimHeight - shellThick * 0.7) -
        0.14 +
        shellThick;
      innerProfile.push(new THREE.Vector2(r, y));
    }

    const outerTarMat = new THREE.MeshPhysicalMaterial({
      color: "#1e1612",
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.24,
      bumpMap: wovenBambooTexture,
      bumpScale: 0.018,
    });
    const innerBambooMat = new THREE.MeshStandardMaterial({
      map: wovenBambooTexture,
      bumpMap: wovenBambooTexture,
      bumpScale: 0.07,
      color: "#c59855",
      roughness: 0.86,
      side: THREE.FrontSide,
    });

    const outerBasket = new THREE.Mesh(
      new THREE.LatheGeometry(outerProfile, 36),
      outerTarMat,
    );
    outerBasket.castShadow = true;
    outerBasket.receiveShadow = true;
    basketBoat.add(outerBasket);

    const innerBasket = new THREE.Mesh(
      new THREE.LatheGeometry(innerProfile, 36),
      innerBambooMat,
    );
    innerBasket.receiveShadow = true;
    basketBoat.add(innerBasket);

    const basketRim = new THREE.Mesh(
      new THREE.TorusGeometry(rimRadius - 0.025, 0.088, 12, 40),
      new THREE.MeshStandardMaterial({
        color: "#5d3f1e",
        map: wovenBambooTexture,
        roughness: 0.82,
      }),
    );
    basketRim.rotation.x = Math.PI / 2;
    basketRim.position.y = rimHeight - 0.14;
    basketRim.castShadow = true;
    basketBoat.add(basketRim);

    // Inner wooden floorboards (sàn nan)
    const slatMat = new THREE.MeshStandardMaterial({
      color: "#76512c",
      map: woodDiff,
      roughness: 0.85,
    });
    [-0.42, -0.21, 0, 0.21, 0.42].forEach((offset) => {
      const len = Math.sqrt(Math.max(0.05, 0.84 - offset * offset)) * 1.9;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.15), slatMat);
      slat.position.set(0, 0.02, offset);
      basketBoat.add(slat);
    });

    // Cross-bench plank seat (đòn ngồi)
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.05, 2.72),
      slatMat,
    );
    bench.position.set(-0.22, 0.42, 0);
    bench.castShadow = true;
    bench.receiveShadow = true;
    basketBoat.add(bench);

    // Sculpted paddle oar (mái chèo) resting across the rim
    const oarGroup = new THREE.Group();
    const oarShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.038, 2.35, 10),
      new THREE.MeshStandardMaterial({ color: "#a17543", roughness: 0.78 }),
    );
    oarShaft.rotation.z = Math.PI / 2;
    oarGroup.add(oarShaft);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0.038);
    bladeShape.quadraticCurveTo(0.32, 0.125, 0.62, 0.095);
    bladeShape.quadraticCurveTo(0.7, 0, 0.62, -0.095);
    bladeShape.quadraticCurveTo(0.32, -0.125, 0, -0.038);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const bladeMesh = new THREE.Mesh(
      bladeGeo,
      new THREE.MeshStandardMaterial({ color: "#8f6134", roughness: 0.8 }),
    );
    bladeMesh.position.set(1.02, 0.011, 0);
    bladeMesh.rotation.x = Math.PI / 2;
    oarGroup.add(bladeMesh);

    oarGroup.position.set(0.35, 0.69, 0.42);
    oarGroup.rotation.set(0.08, -0.58, 0.14);
    basketBoat.add(oarGroup);

    // Coiled mooring rope tucked beside bench
    const ropeCoilMat = new THREE.MeshStandardMaterial({
      color: "#8e7046",
      roughness: 0.94,
    });
    for (let ring = 0; ring < 2; ring += 1) {
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.16 - ring * 0.03, 0.026, 8, 16),
        ropeCoilMat,
      );
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0.78, 0.08 + ring * 0.025, -0.45);
      basketBoat.add(coil);
    }

    basketBoat.position.set(-3.5, 0, 4.8);
    basketBoat.rotation.y = 0.38;
    scene.add(basketBoat);

    const basketWake = new THREE.Mesh(
      wakeGeo,
      new THREE.MeshBasicMaterial({
        map: wakeRippleTexture,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    basketWake.rotation.x = -Math.PI / 2;
    basketWake.position.set(-3.5, 0.025, 4.8);
    basketWake.scale.set(4.2, 4.2, 1);
    scene.add(basketWake);

    // 2 shared cluster PointLights (no per-lantern PointLights!)
    const lanternClusterLightA = new THREE.PointLight("#f59e0b", 3.2, 22);
    lanternClusterLightA.position.set(-2.5, 1.3, 3.0);
    scene.add(lanternClusterLightA);
    const lanternClusterLightB = new THREE.PointLight("#fbbf24", 2.8, 22);
    lanternClusterLightB.position.set(2.2, 1.3, -1.5);
    scene.add(lanternClusterLightB);

    const lanterns: Array<{
      group: THREE.Group;
      lotusSlot: THREE.Group;
      baseX: number;
      baseZ: number;
      phase: number;
      flame: THREE.Mesh;
      glow: THREE.Sprite;
      isWish?: boolean;
      releaseTime?: number;
    }> = [];

    const lanternColors = ["#f472b6", "#fb7185", "#fde047", "#fed7aa", "#fbcfe8"];
    const baseGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.08, 12);
    const baseMat = new THREE.MeshStandardMaterial({
      color: "#3d2b1f",
      roughness: 0.9,
    });
    const candleGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.16, 10);
    const candleMat = new THREE.MeshStandardMaterial({
      color: "#fef08a",
      emissive: "#fde047",
      emissiveIntensity: 0.5,
    });
    const flameGeo = new THREE.ConeGeometry(0.048, 0.13, 8);
    const flameMat = new THREE.MeshBasicMaterial({ color: "#fff0b5" });

    const createLanternAssembly = (color: string, isWish = false) => {
      const lanternGroup = new THREE.Group();
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = 0.04;
      lanternGroup.add(baseMesh);

      const lotusSlot = new THREE.Group();
      lotusSlot.position.y = 0.06;
      lotusSlot.add(createFallbackLotusFlower(color));
      lanternGroup.add(lotusSlot);

      const candle = new THREE.Mesh(candleGeo, candleMat);
      candle.position.y = 0.14;
      lanternGroup.add(candle);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 0.27;
      lanternGroup.add(flame);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: isWish ? "#ffd166" : "#ffae42",
          transparent: true,
          opacity: isWish ? 0.9 : 0.68,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      glow.position.y = 0.28;
      glow.scale.setScalar(isWish ? 1.45 : 0.95);
      lanternGroup.add(glow);

      if (isWish) {
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.32, 0.58, 32),
          new THREE.MeshBasicMaterial({
            color: "#fde68a",
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.03;
        lanternGroup.add(halo);
      }
      return { lanternGroup, lotusSlot, flame, glow };
    };

    // Graceful leading S-curve of 16 lotus lanterns leading the eye toward the hero boat & horizon
    const sCurveCoords: Array<[number, number]> = [
      [-1.4, 7.6],
      [-0.3, 6.2],
      [-2.1, 3.0],
      [-0.6, 2.2],
      [0.8, 4.1],
      [2.1, 5.2],
      [3.9, 3.4],
      [0.5, 0.2],
      [-1.8, -1.6],
      [-4.6, -3.5],
      [1.4, -5.8],
      [-0.8, -7.8],
      [4.9, -8.2],
      [-3.1, -11.4],
      [2.6, -13.6],
      [-0.5, -16.2],
    ];

    sCurveCoords.forEach(([baseX, baseZ], i) => {
      const { lanternGroup, lotusSlot, flame, glow } = createLanternAssembly(
        lanternColors[i % lanternColors.length],
      );
      lanternGroup.position.set(baseX, 0, baseZ);
      const scale = i < 6 ? 1.05 : i < 12 ? 0.92 : 0.82;
      lanternGroup.scale.setScalar(scale);
      scene.add(lanternGroup);

      lanterns.push({
        group: lanternGroup,
        lotusSlot,
        baseX,
        baseZ,
        phase: i * 0.72,
        flame,
        glow,
      });
    });

    // Load real /models/pink-lotus.glb once and swap into lotus slots
    let lotusTemplate: THREE.Object3D | null = null;
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      "/models/pink-lotus.glb",
      (gltf) => {
        if (disposed) {
          disposeObjectSubtree(gltf.scene);
          return;
        }
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 0.62 / maxDim;
        gltf.scene.scale.setScalar(scale);
        gltf.scene.position.set(
          -center.x * scale,
          -box.min.y * scale,
          -center.z * scale,
        );
        lotusTemplate = gltf.scene;

        lanterns.forEach((lan) => {
          lan.lotusSlot.clear();
          lan.lotusSlot.add(gltf.scene.clone(true));
        });
      },
      undefined,
      () => {
        // Keep clean multi-petal procedural lotus fallback on error
      },
    );

    // User-triggered wish lantern launch
    launchWishLanternRef.current = () => {
      const { lanternGroup, lotusSlot, flame, glow } = createLanternAssembly(
        "#fde68a",
        true,
      );
      if (lotusTemplate) {
        lotusSlot.clear();
        lotusSlot.add(lotusTemplate.clone(true));
      }
      lanternGroup.position.set(0.2, 0.08, 7.6);
      lanternGroup.scale.setScalar(1.25);
      scene.add(lanternGroup);
      lanterns.push({
        group: lanternGroup,
        lotusSlot,
        baseX: 0.2,
        baseZ: 7.6,
        phase: Math.random() * Math.PI * 2,
        flame,
        glow,
        isWish: true,
        releaseTime: clock.elapsedTime,
      });
    };

    // Sweeping atmospheric Central Vietnam coastal headland (Sơn Trà / Mũi Điện style)
    const buildHeadlandMesh = (
      width: number,
      depth: number,
      segsX: number,
      segsZ: number,
      maxHeight: number,
      seedOffset: number,
      colors: {
        cliff: THREE.Color;
        scrub: THREE.Color;
        forest: THREE.Color;
        ridge: THREE.Color;
      },
      taperRight: boolean,
    ) => {
      const positions: number[] = [];
      const vertColors: number[] = [];
      const indices: number[] = [];

      const ridgeNoise = (x: number, z: number) => {
        const s = seedOffset;
        const n1 = Math.sin(x * 0.055 + s) * Math.cos(z * 0.09 - s * 0.7);
        const n2 = Math.sin(x * 0.13 - z * 0.16 + s * 1.4) * 0.48;
        const n3 = Math.cos(x * 0.27 + z * 0.31 - s * 2.1) * 0.24;
        const n4 = Math.sin(x * 0.52 - z * 0.48 + s * 0.5) * 0.12;
        return (n1 + n2 + n3 + n4) * 0.55;
      };

      const heightAt = (x: number, z: number) => {
        const nx = x / (width * 0.5);
        const nz = z / (depth * 0.5);
        // Taper gracefully into open sea on one end for sweeping horizon breathing room
        const sideEnvelope = taperRight
          ? THREE.MathUtils.smoothstep(nx, -1.0, -0.58) *
            (1 - THREE.MathUtils.smoothstep(nx, 0.35, 0.96))
          : 1 - Math.pow(Math.min(1, Math.abs(nx)), 2.2);
        const depthEnvelope = Math.max(0, 1 - nz * nz);
        const env = Math.pow(sideEnvelope * depthEnvelope, 0.72);
        const mass =
          0.62 +
          0.38 * Math.exp(-(((x + width * 0.24) / (width * 0.2)) ** 2)) +
          0.44 * Math.exp(-(((x - width * 0.06) / (width * 0.17)) ** 2)) +
          0.26 * Math.exp(-(((x - width * 0.32) / (width * 0.12)) ** 2));
        const detail = 1 + ridgeNoise(x, z) * 0.42;
        return -1.8 + maxHeight * env * mass * detail;
      };

      for (let row = 0; row <= segsZ; row += 1) {
        const z = (row / segsZ - 0.5) * depth;
        for (let col = 0; col <= segsX; col += 1) {
          const x = (col / segsX - 0.5) * width;
          const h = heightAt(x, z);
          positions.push(x, h, z);

          let c: THREE.Color;
          if (h < 1.8) {
            c = colors.cliff
              .clone()
              .lerp(colors.scrub, THREE.MathUtils.smoothstep(h, -0.4, 1.8));
          } else if (h < maxHeight * 0.55) {
            c = colors.scrub
              .clone()
              .lerp(
                colors.forest,
                THREE.MathUtils.smoothstep(h, 1.8, maxHeight * 0.55),
              );
          } else {
            c = colors.forest
              .clone()
              .lerp(
                colors.ridge,
                THREE.MathUtils.smoothstep(
                  h,
                  maxHeight * 0.55,
                  maxHeight * 0.92,
                ),
              );
          }
          vertColors.push(c.r, c.g, c.b);
        }
      }

      for (let row = 0; row < segsZ; row += 1) {
        for (let col = 0; col < segsX; col += 1) {
          const a = row * (segsX + 1) + col;
          const b = a + 1;
          const c = a + segsX + 1;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(vertColors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.96,
          metalness: 0,
        }),
      );
      return { mesh, heightAt };
    };

    const mainHeadland = buildHeadlandMesh(
      210,
      54,
      140,
      44,
      9.8,
      1.3,
      {
        cliff: new THREE.Color("#3e4146"),
        scrub: new THREE.Color("#3d4f44"),
        forest: new THREE.Color("#314642"),
        ridge: new THREE.Color("#52646b"),
      },
      true,
    );
    mainHeadland.mesh.position.set(-24, 0, -96);
    scene.add(mainHeadland.mesh);

    // Distant second ridge layer for atmospheric aerial depth
    const backRidge = buildHeadlandMesh(
      290,
      48,
      100,
      28,
      14.5,
      4.7,
      {
        cliff: new THREE.Color("#5b6878"),
        scrub: new THREE.Color("#627080"),
        forest: new THREE.Color("#6b7988"),
        ridge: new THREE.Color("#7c8998"),
      },
      false,
    );
    backRidge.mesh.position.set(16, 0, -142);
    scene.add(backRidge.mesh);

    // Distant coastal lighthouse perched gently on the headland cape
    const lhLocalX = 56;
    const lhLocalZ = 10;
    const lhY = Math.max(0.6, mainHeadland.heightAt(lhLocalX, lhLocalZ));
    const lighthouse = new THREE.Group();
    const lhTower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.38, 2.5, 10),
      new THREE.MeshStandardMaterial({ color: "#b8b6ad", roughness: 0.88 }),
    );
    lhTower.position.y = 1.25;
    lighthouse.add(lhTower);

    const lhCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.42, 10),
      new THREE.MeshStandardMaterial({ color: "#7a2320", roughness: 0.72 }),
    );
    lhCap.position.y = 2.71;
    lighthouse.add(lhCap);

    const lhBeacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: "#ffda7c",
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    lhBeacon.position.y = 2.45;
    lhBeacon.scale.setScalar(2.6);
    lighthouse.add(lhBeacon);

    lighthouse.position.set(-24 + lhLocalX, lhY - 0.15, -96 + lhLocalZ);
    scene.add(lighthouse);

    // Distant soaring seabirds silhouette
    const gulls: Array<{
      group: THREE.Group;
      radius: number;
      speed: number;
      angle: number;
      height: number;
      wingL: THREE.Mesh;
      wingR: THREE.Mesh;
    }> = [];

    for (let i = 0; i < 9; i += 1) {
      const gullGroup = new THREE.Group();
      const wingMat = new THREE.MeshBasicMaterial({
        color: "#e8eef2",
        side: THREE.DoubleSide,
      });
      const makeWing = (side: -1 | 1) => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(
            [
              0, 0, 0,
              side * 0.42, 0.14, 0.04,
              side * 0.92, -0.04, -0.05,
              side * 0.36, -0.08, -0.04,
            ],
            3,
          ),
        );
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        geometry.computeVertexNormals();
        const wing = new THREE.Mesh(geometry, wingMat);
        gullGroup.add(wing);
        return wing;
      };
      const wingL = makeWing(-1);
      const wingR = makeWing(1);
      gullGroup.scale.setScalar(0.85);
      scene.add(gullGroup);

      gulls.push({
        group: gullGroup,
        radius: 16 + Math.random() * 14,
        speed: 0.08 + Math.random() * 0.06,
        angle: (i / 9) * Math.PI * 2,
        height: 11 + Math.random() * 6,
        wingL,
        wingR,
      });
    }

    let rafId: number | null = null;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed || contextLost) return;
      rafId = requestAnimationFrame(animate);

      const delta = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;
      const motionScale = reducedMotion ? 0.25 : 1;

      if (isTransitioningCamera) {
        const alpha = Math.min(1, delta * 5.0);
        camera.position.lerp(targetCameraPos, alpha);
        controls.target.lerp(targetControlsTarget, alpha);
        if (
          camera.position.distanceTo(targetCameraPos) < 0.05 &&
          controls.target.distanceTo(targetControlsTarget) < 0.05
        ) {
          camera.position.copy(targetCameraPos);
          controls.target.copy(targetControlsTarget);
          isTransitioningCamera = false;
        }
      }

      water.material.uniforms["time"].value += delta * 0.52 * motionScale;

      fishingBoats.forEach(({ group, phase, amplitude }) => {
        group.position.y = Math.sin(time * 1.25 + phase) * amplitude * motionScale;
        group.rotation.z = Math.sin(time * 0.95 + phase) * 0.032 * motionScale;
        group.rotation.x = Math.cos(time * 1.15 + phase) * 0.018 * motionScale;
      });

      const heroWakePulse = 1 + Math.sin(time * 1.25) * 0.045 * motionScale;
      if (heroWakeRef.current) {
        heroWakeRef.current.scale.set(8.4 * heroWakePulse, 3.6 * heroWakePulse, 1);
        (heroWakeRef.current.material as THREE.MeshBasicMaterial).opacity =
          0.18 + Math.sin(time * 1.25 + 0.6) * 0.06 * motionScale;
      }

      basketBoat.position.y = Math.sin(time * 1.65 + 1) * 0.14 * motionScale;
      basketBoat.rotation.z = Math.sin(time * 1.35 + 1) * 0.05 * motionScale;
      basketBoat.rotation.x = Math.cos(time * 1.2 + 1) * 0.035 * motionScale;

      const basketWakePulse = 1 + Math.sin(time * 1.65 + 1) * 0.055 * motionScale;
      basketWake.scale.set(4.2 * basketWakePulse, 4.2 * basketWakePulse, 1);
      (basketWake.material as THREE.MeshBasicMaterial).opacity =
        0.19 + Math.sin(time * 1.65 + 1.4) * 0.06 * motionScale;

      // Gentle lighthouse beacon pulse
      const beaconPulse = 0.52 + 0.48 * Math.pow(Math.max(0, Math.sin(time * 1.8)), 4);
      (lhBeacon.material as THREE.SpriteMaterial).opacity = 0.25 + beaconPulse * 0.58;
      lhBeacon.scale.setScalar(2.2 + beaconPulse * 1.8);

      lanterns.forEach((lan) => {
        if (lan.isWish && lan.releaseTime !== undefined) {
          const age = Math.max(0, time - lan.releaseTime);
          lan.group.position.z = Math.max(-7.5, lan.baseZ - age * 0.95);
          lan.group.position.x =
            lan.baseX + Math.sin(age * 0.62 + lan.phase) * 0.85;
          lan.group.position.y =
            Math.sin(time * 1.8 + lan.phase) * 0.08 * motionScale + 0.06;
        } else {
          lan.group.position.y =
            Math.sin(time * 1.7 + lan.phase) * 0.085 * motionScale + 0.03;
          lan.group.position.x =
            lan.baseX + Math.sin(time * 0.35 + lan.phase) * 0.26 * motionScale;
          lan.group.position.z =
            lan.baseZ + Math.cos(time * 0.3 + lan.phase) * 0.18 * motionScale;
        }
        const flicker = 0.88 + Math.sin(time * 8 + lan.phase * 3) * 0.12;
        lan.flame.scale.set(1, flicker, 1);
        const glowScale = (lan.isWish ? 1.45 : 0.95) * (0.94 + flicker * 0.1);
        lan.glow.scale.setScalar(glowScale);
      });

      gulls.forEach((g) => {
        g.angle += g.speed * delta * motionScale;
        g.group.position.x = Math.cos(g.angle) * g.radius;
        g.group.position.z = Math.sin(g.angle) * (g.radius * 0.6) - 38;
        g.group.position.y = g.height + Math.sin(g.angle * 3) * 1.2;
        g.group.rotation.y = -g.angle + Math.PI / 2;
        const flap = Math.sin(time * 6.8 + g.radius) * 0.36 * motionScale;
        g.wingL.rotation.z = flap;
        g.wingR.rotation.z = -flap;
      });

      controls.update();
      renderer.render(scene, camera);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
      } else if (!disposed && !contextLost && rafId === null) {
        clock.getDelta();
        animate();
      }
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
      setError(
        "Cảnh 3D đã tạm ngừng do mất kết nối đồ họa. Hãy tải lại trang để mở lại cảnh.",
      );
    };

    const handleResize = () => {
      if (!host || !host.clientWidth || !host.clientHeight || disposed) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };

    canvas.addEventListener("webglcontextlost", handleContextLost);
    document.addEventListener("visibilitychange", handleVisibility);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(host);
    handleResize();

    animate();

    return () => {
      disposed = true;
      stopLoop();
      controls.removeEventListener("start", cancelTransition);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (birdTimerRef.current !== null) {
        window.clearInterval(birdTimerRef.current);
        birdTimerRef.current = null;
      }
      if (audioContextRef.current) {
        void audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      resizeObserver.disconnect();
      controls.dispose();
      environmentTarget?.dispose();
      pmremGenerator.dispose();
      if (lotusTemplate) disposeObjectSubtree(lotusTemplate);
      (water as unknown as { renderTarget?: THREE.WebGLRenderTarget }).renderTarget?.dispose?.();
      const waterNormal = water.material.uniforms?.["normalSampler"]?.value as
        | THREE.Texture
        | undefined;
      waterNormal?.dispose?.();
      disposeThreeScene(scene);
      renderer.dispose();
      if (host.contains(canvas)) {
        host.removeChild(canvas);
      }
    };
  }, []);

  const handleToggleTimeMode = () => {
    const next: TimeMode =
      timeMode === "dawn" ? "day" : timeMode === "day" ? "sunset" : "dawn";
    switchTimeRef.current?.(next);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-line bg-[#0c1f30] shadow-lg">
      <div
        ref={hostRef}
        className="h-[340px] w-full cursor-grab active:cursor-grabbing sm:h-[420px] md:h-[460px]"
      />

      {/* Top Left Compact Badge */}
      <div className="pointer-events-none absolute top-3 left-3 max-w-[54%] sm:max-w-none">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-medium text-stone-100 backdrop-blur-md">
          <Waves className="h-3.5 w-3.5 shrink-0 text-[#f3cf7a]" />
          <span className="truncate">
            Biển miền Trung 3D · Kéo xoay, cuộn thu phóng
          </span>
        </span>
      </div>

      {/* Top Right Compact Controls + All 3 Camera Views */}
      <div
        className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5"
        role="group"
        aria-label="Điều khiển cảnh biển miền Trung 3D"
      >
        {(
          [
            ["overview", "Toàn cảnh"],
            ["boat", "Thuyền vạn chài"],
            ["basket", "Thuyền thúng"],
          ] as const
        ).map(([view, label]) => (
          <button
            key={view}
            type="button"
            onClick={() => setCameraViewRef.current?.(view)}
            className={`inline-flex h-8 !min-h-0 cursor-pointer items-center rounded-full border px-2.5 text-[11px] font-semibold backdrop-blur-md transition-colors ${
              currentView === view
                ? "border-[#e5b842]/70 bg-[#7a1b24]/92 text-white"
                : "border-white/15 bg-black/55 text-stone-200 hover:bg-black/75"
            }`}
          >
            {label}
          </button>
        ))}

        <button
          type="button"
          onClick={handleToggleTimeMode}
          className="inline-flex h-8 !min-h-0 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 text-[11px] font-semibold text-stone-100 backdrop-blur-md transition-colors hover:bg-black/75"
        >
          {timeMode === "dawn" ? (
            <>
              <Sun className="h-3.5 w-3.5 text-[#f3cf7a]" />
              <span className="hidden sm:inline">Bình minh</span>
            </>
          ) : timeMode === "day" ? (
            <>
              <Sun className="h-3.5 w-3.5 text-yellow-300" />
              <span className="hidden sm:inline">Ban ngày</span>
            </>
          ) : (
            <>
              <Sunset className="h-3.5 w-3.5 text-orange-300" />
              <span className="hidden sm:inline">Hoàng hôn</span>
            </>
          )}
        </button>

        <button
          type="button"
          aria-label={
            soundEnabled
              ? "Tắt âm thanh sóng biển"
              : "Bật âm thanh sóng biển và hải âu"
          }
          aria-pressed={soundEnabled}
          onClick={handleToggleSound}
          className="inline-flex h-8 w-8 !min-h-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/55 text-stone-100 backdrop-blur-md transition-colors hover:bg-black/75"
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5 text-[#f3cf7a]" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => resetRef.current()}
          aria-label="Đặt lại góc nhìn"
          title="Đặt lại góc nhìn"
          className="inline-flex h-8 w-8 !min-h-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/55 text-stone-200 backdrop-blur-md transition-colors hover:bg-black/75"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Transient Wish Lantern Release Pill */}
      {releaseNotice && (
        <div
          role="status"
          className="pointer-events-none absolute bottom-3 left-3 rounded-full border border-[#e5b842]/55 bg-[#1a100c]/82 px-3.5 py-1.5 text-xs font-medium text-[#fce7a8] backdrop-blur-md"
        >
          {releaseNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="absolute inset-0 flex items-center justify-center bg-[#0c1f30]/92 p-6 text-center text-sm text-stone-200"
        >
          {error}
        </div>
      )}
    </div>
  );
}
