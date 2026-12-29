import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  ArrowRight,
  Music,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { disposeThreeScene } from "./threeSceneUtils";
import { Button } from "./ui/button";

export interface NorthernShrineSceneProps {
  activeVerseId?: string;
  soundEnabled?: boolean;
  onStartEnsembleAudio?: () => void;
}

type InstrumentId = "dan-nguyet" | "trong-chau" | "phach-tre" | "canh-dong";
type CameraPreset = "overview" | "dan-nguyet" | "trong-chau" | "percussion";
type MelodyId = "phu-binh" | "co-mo" | "sa-mac" | "don-phach";

interface InstrumentMeta {
  id: InstrumentId;
  name: string;
  role: string;
}

interface PentatonicNote {
  label: string;
  key: string;
  freq: number;
}

interface MelodyStep {
  noteIdx?: number;
  drum?: "tam" | "tang";
  phach?: boolean;
  gong?: boolean;
}

interface MelodyPreset {
  id: MelodyId;
  label: string;
  tempoLabel: string;
  bpm: number;
  steps: MelodyStep[];
}

const INSTRUMENTS: Record<InstrumentId, InstrumentMeta> = {
  "dan-nguyet": {
    id: "dan-nguyet",
    name: "Đàn nguyệt",
    role: "Trục giai điệu ngũ cung trầm ấm với 2 dây tơ và cần đàn phím cao.",
  },
  "trong-chau": {
    id: "trong-chau",
    name: "Trống chầu",
    role: "Nhấn tiếng Tùng – Cắc giữ mạch cảm xúc và điểm nhịp chuyển làn điệu.",
  },
  "phach-tre": {
    id: "phach-tre",
    name: "Phách tre & bàn phách",
    role: "Gõ tiết tấu đều đặn, dẫn nhịp khoan thai đến dồn dập cho cung văn.",
  },
  "canh-dong": {
    id: "canh-dong",
    name: "Cảnh đồng (Thanh la)",
    role: "Ngân tiếng kim sáng mở đầu câu ca và làm điểm nhấn kết đoạn.",
  },
};

const PENTATONIC_NOTES: PentatonicNote[] = [
  { label: "Hò", key: "1", freq: 293.66 },
  { label: "Xự", key: "2", freq: 349.23 },
  { label: "Xang", key: "3", freq: 392.0 },
  { label: "Xê", key: "4", freq: 440.0 },
  { label: "Cống", key: "5", freq: 523.25 },
];

const MELODY_PRESETS: MelodyPreset[] = [
  {
    id: "phu-binh",
    label: "Phú Bình",
    tempoLabel: "Thanh thoát · 84 BPM",
    bpm: 84,
    steps: [
      { noteIdx: 0, drum: "tam", phach: true, gong: true },
      { noteIdx: 2, phach: true },
      { noteIdx: 3, drum: "tang", phach: true },
      { noteIdx: 4, phach: true },
      { noteIdx: 3, drum: "tam", phach: true },
      { noteIdx: 2, phach: true },
      { noteIdx: 1, drum: "tang", phach: true },
      { noteIdx: 0, phach: true },
    ],
  },
  {
    id: "co-mo",
    label: "Cờ Mở",
    tempoLabel: "Dõng dạc · 102 BPM",
    bpm: 102,
    steps: [
      { noteIdx: 0, drum: "tam", gong: true },
      { noteIdx: 0, phach: true },
      { noteIdx: 2, drum: "tang", phach: true },
      { noteIdx: 3 },
      { noteIdx: 4, drum: "tam", phach: true },
      { noteIdx: 3, phach: true },
      { noteIdx: 2, drum: "tang" },
      { noteIdx: 0, drum: "tam", phach: true },
    ],
  },
  {
    id: "sa-mac",
    label: "Sa Mạc",
    tempoLabel: "Trầm bổng · 72 BPM",
    bpm: 72,
    steps: [
      { noteIdx: 2, gong: true, phach: true },
      { noteIdx: 1 },
      { noteIdx: 0, drum: "tam", phach: true },
      { noteIdx: 2 },
      { noteIdx: 3, phach: true },
      { noteIdx: 1, drum: "tang" },
      { noteIdx: 0, phach: true },
      { noteIdx: 2, drum: "tam" },
    ],
  },
  {
    id: "don-phach",
    label: "Dồn Phách",
    tempoLabel: "Rộn rã · 126 BPM",
    bpm: 126,
    steps: [
      { noteIdx: 0, drum: "tam", phach: true, gong: true },
      { noteIdx: 2, phach: true },
      { noteIdx: 3, drum: "tang", phach: true },
      { noteIdx: 4, phach: true },
      { noteIdx: 4, drum: "tam", phach: true },
      { noteIdx: 3, phach: true },
      { noteIdx: 2, drum: "tang", phach: true },
      { noteIdx: 1, phach: true },
    ],
  },
];

const VERSE_TO_MELODY: Record<string, MelodyId> = {
  "co-bo": "phu-binh",
  "quan-de-tam": "co-mo",
  "chua-thac-bo": "sa-mac",
  "co-chin": "don-phach",
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { position: [number, number, number]; target: [number, number, number] }
> = {
  overview: { position: [0.16, 1.52, 3.42], target: [0.02, 0.42, -0.02] },
  "dan-nguyet": { position: [-1.15, 1.08, 1.65], target: [-0.64, 0.52, -0.14] },
  "trong-chau": { position: [0.16, 0.94, 1.38], target: [0.08, 0.3, 0.16] },
  percussion: { position: [1.46, 0.96, 1.52], target: [0.74, 0.33, 0.06] },
};

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, "rgba(10, 4, 2, 0.68)");
  grad.addColorStop(0.5, "rgba(10, 4, 2, 0.28)");
  grad.addColorStop(1, "rgba(10, 4, 2, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createBrickFloorTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bCtx = b.getContext("2d")!;

  ctx.fillStyle = "#2b1d15";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#2d2d2d";
  bCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  const gap = 6;
  for (let r = 0; r < tiles; r += 1) {
    for (let col = 0; col < tiles; col += 1) {
      const seed = Math.sin(r * 13.7 + col * 29.1) * 0.5 + 0.5;
      const tone = Math.floor(seed * 20) - 6;
      const x = col * step + gap / 2;
      const y = r * step + gap / 2;
      const w = step - gap;

      const grad = ctx.createRadialGradient(
        x + w * 0.5,
        y + w * 0.45,
        w * 0.08,
        x + w * 0.5,
        y + w * 0.5,
        w * 0.72,
      );
      grad.addColorStop(
        0,
        `rgb(${88 + tone}, ${38 + Math.floor(tone * 0.45)}, ${26 + Math.floor(tone * 0.3)})`,
      );
      grad.addColorStop(
        1,
        `rgb(${64 + tone}, ${28 + Math.floor(tone * 0.4)}, ${19 + Math.floor(tone * 0.28)})`,
      );
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, w);
      bCtx.fillStyle = "#c8c8c8";
      bCtx.fillRect(x, y, w, w);

      // Subtle patina flecks
      for (let i = 0; i < 18; i += 1) {
        const px = x + ((i * 53 + r * 17 + col * 23) % w);
        const py = y + ((i * 37 + r * 31 + col * 11) % w);
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(18, 8, 4, 0.14)" : "rgba(190, 130, 90, 0.05)";
        ctx.fillRect(px, py, 3 + (i % 9), 1 + (i % 2));
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

function createSedgeMatTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bCtx = b.getContext("2d")!;

  // Richer aged golden-straw base (not washed-out white!)
  const baseGrad = ctx.createRadialGradient(256, 256, 40, 256, 256, 360);
  baseGrad.addColorStop(0, "#b8965d");
  baseGrad.addColorStop(1, "#8d6d3b");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  // Fine woven horizontal straw strands
  for (let y = 0; y < size; y += 3) {
    const shade = (Math.sin(y * 0.7) * 0.5 + 0.5) * 0.16;
    ctx.fillStyle =
      y % 6 === 0
        ? `rgba(245, 224, 175, ${shade.toFixed(3)})`
        : "rgba(62, 42, 16, 0.22)";
    ctx.fillRect(0, y, size, 1.8);
    bCtx.fillStyle = y % 6 === 0 ? "#d2d2d2" : "#444444";
    bCtx.fillRect(0, y, size, 1.6);
  }
  // Vertical cotton warp threads
  for (let x = 0; x < size; x += 20) {
    ctx.fillStyle = "rgba(66, 44, 16, 0.24)";
    ctx.fillRect(x, 0, 2, size);
    bCtx.fillStyle = "#525252";
    bCtx.fillRect(x, 0, 2, size);
  }

  // Aged crimson woven border + inner gold stripe
  ctx.strokeStyle = "#6c1714";
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, size - 22, size - 22);
  ctx.strokeStyle = "#91261e";
  ctx.lineWidth = 5;
  ctx.strokeRect(36, 36, size - 72, size - 72);
  ctx.strokeStyle = "rgba(186, 138, 56, 0.42)";
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 46, size - 92, size - 92);

  // Traditional corner key-fret (hồi văn) accents
  const drawFret = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = "#6e1915";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(0, 0);
    ctx.lineTo(28, 0);
    ctx.lineTo(28, 16);
    ctx.lineTo(14, 16);
    ctx.lineTo(14, 8);
    ctx.stroke();
    ctx.restore();
  };
  drawFret(58, 58, 1, 1);
  drawFret(size - 58, 58, -1, 1);
  drawFret(58, size - 58, 1, -1);
  drawFret(size - 58, size - 58, -1, -1);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  return { map, bumpMap };
}

function createSpruceSoundboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const g = ctx.createRadialGradient(256, 256, 45, 256, 256, 270);
  g.addColorStop(0, "#d5ab72");
  g.addColorStop(0.65, "#bd8d52");
  g.addColorStop(1, "#8c5c2d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 3) {
    const wave = Math.sin(x * 0.16) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(74, 42, 16, ${(0.06 + wave * 0.1).toFixed(3)})`;
    ctx.fillRect(x, 0, 1.5, size);
  }

  // Carved dark soundhole rosette + gold inlay ring
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = "rgba(62, 30, 12, 0.72)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(215, 168, 66, 0.8)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(62, 30, 12, 0.4)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI * 2) / 12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28);
    ctx.lineTo(cx + Math.cos(a) * 39, cy + Math.sin(a) * 39);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDrumheadTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bCtx = b.getContext("2d")!;

  // Aged ivory-ochre mottled cowhide
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, "#dfcaa0");
  grad.addColorStop(0.68, "#c7ab7c");
  grad.addColorStop(0.92, "#9a7a4f");
  grad.addColorStop(1, "#5c3e24");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 520; i += 1) {
    const px = (i * 97) % size;
    const py = (i * 173) % size;
    const rad = 2 + (i % 9);
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(105, 72, 34, 0.055)" : "rgba(255, 244, 212, 0.045)";
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
    bCtx.fillStyle =
      i % 2 === 0 ? "rgba(100,100,100,0.24)" : "rgba(160,160,160,0.2)";
    bCtx.beginPath();
    bCtx.arc(px, py, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Hand-painted vermilion circular medallion ring
  ctx.strokeStyle = "rgba(132, 26, 20, 0.72)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(256, 256, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(132, 26, 20, 0.35)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(256, 256, 130, 0, Math.PI * 2);
  ctx.stroke();

  // Dark aged leather binding edge
  ctx.strokeStyle = "rgba(58, 28, 16, 0.78)";
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.arc(256, 256, 244, 0, Math.PI * 2);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  return { map, bumpMap };
}

function createHammeredGongTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const bCtx = b.getContext("2d")!;

  // Two-tone antique bronze: gleaming golden boss fading to dark aged rim
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
  grad.addColorStop(0, "#f5d67f");
  grad.addColorStop(0.28, "#d49f3a");
  grad.addColorStop(0.62, "#875d24");
  grad.addColorStop(0.92, "#4f3414");
  grad.addColorStop(1, "#3a250e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let r = 14; r < 126; r += 8) {
    ctx.strokeStyle =
      r % 16 === 0 ? "rgba(255, 224, 150, 0.14)" : "rgba(28, 16, 6, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();

    bCtx.strokeStyle = r % 16 === 0 ? "#aeaeae" : "#5c5c5c";
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.arc(128, 128, r, 0, Math.PI * 2);
    bCtx.stroke();
  }
  for (let i = 0; i < 180; i += 1) {
    const a = i * 2.399;
    const rad = Math.sqrt(i / 180) * 116;
    const px = 128 + Math.cos(a) * rad;
    const py = 128 + Math.sin(a) * rad;
    bCtx.fillStyle =
      i % 2 === 0 ? "rgba(220,220,220,0.34)" : "rgba(52,52,52,0.34)";
    bCtx.beginPath();
    bCtx.arc(px, py, 3.2, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  return { map, bumpMap };
}

function createBambooTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#754f22");
  g.addColorStop(0.5, "#be914d");
  g.addColorStop(1, "#6b471e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = "rgba(68, 38, 12, 0.14)";
    ctx.fillRect(x, 0, 1, h);
  }
  [74, 176].forEach((ny) => {
    ctx.fillStyle = "rgba(58, 32, 10, 0.72)";
    ctx.fillRect(0, ny, w, 6);
    ctx.fillStyle = "rgba(225, 190, 120, 0.4)";
    ctx.fillRect(0, ny + 6, w, 3);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function tagInstrument(root: THREE.Object3D, id: InstrumentId) {
  root.traverse((obj) => {
    obj.userData.instrumentId = id;
  });
}

function findInstrumentId(obj: THREE.Object3D | null): InstrumentId | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const id = cur.userData?.instrumentId;
    if (
      id === "dan-nguyet" ||
      id === "trong-chau" ||
      id === "phach-tre" ||
      id === "canh-dong"
    ) {
      return id;
    }
    cur = cur.parent;
  }
  return null;
}

export default function NorthernShrineScene({
  activeVerseId,
  soundEnabled = true,
  onStartEnsembleAudio,
}: NorthernShrineSceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const melodyTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stepRef = useRef(0);
  const flashTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const applyPresetRef = useRef<(preset: CameraPreset) => void>(() => {});
  const animTriggersRef = useRef<{
    pluckDan: (stringIdx: number) => void;
    hitDrum: (kind: "tam" | "tang") => void;
    hitPhach: () => void;
    hitGong: () => void;
  }>({
    pluckDan: () => {},
    hitDrum: () => {},
    hitPhach: () => {},
    hitGong: () => {},
  });

  const [activePreset, setActivePreset] = useState<CameraPreset>("overview");
  const [selectedInstrument, setSelectedInstrument] =
    useState<InstrumentId>("dan-nguyet");
  const [melodyId, setMelodyId] = useState<MelodyId>(
    (activeVerseId && VERSE_TO_MELODY[activeVerseId]) || "phu-binh",
  );
  const [isPlayingMelody, setIsPlayingMelody] = useState(false);
  const [activeKeys, setActiveKeys] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (activeVerseId && VERSE_TO_MELODY[activeVerseId]) {
      setMelodyId(VERSE_TO_MELODY[activeVerseId]);
    }
  }, [activeVerseId]);

  const flashKey = useCallback((keyId: string) => {
    setActiveKeys((prev) => ({ ...prev, [keyId]: true }));
    if (flashTimersRef.current[keyId]) {
      clearTimeout(flashTimersRef.current[keyId]);
    }
    flashTimersRef.current[keyId] = setTimeout(() => {
      setActiveKeys((prev) => ({ ...prev, [keyId]: false }));
    }, 240);
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (!soundEnabledRef.current) return null;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctx) return null;
        audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playDanNguyetNote = useCallback(
    (noteIdx: number) => {
      const note = PENTATONIC_NOTES[noteIdx] ?? PENTATONIC_NOTES[0];
      setSelectedInstrument("dan-nguyet");
      flashKey(`dan-${noteIdx}`);
      animTriggersRef.current.pluckDan(noteIdx % 2);

      const ctx = ensureAudioContext();
      if (!ctx) return;

      const duration = 1.65;
      const sampleRate = ctx.sampleRate;
      const totalSamples = Math.floor(sampleRate * duration);
      const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
      const out = buffer.getChannelData(0);

      const period = Math.max(8, Math.round(sampleRate / note.freq));
      const ring = new Float32Array(period);
      for (let i = 0; i < period; i += 1) {
        ring[i] = (Math.random() * 2 - 1) * 0.72;
      }

      let cursor = 0;
      const damping = 0.994;
      for (let i = 0; i < totalSamples; i += 1) {
        const nextIdx = (cursor + 1) % period;
        const sample = ring[cursor];
        out[i] = sample;
        ring[cursor] = ((sample + ring[nextIdx]) * 0.5) * damping;
        cursor = nextIdx;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const bodyEq = ctx.createBiquadFilter();
      bodyEq.type = "peaking";
      bodyEq.frequency.setValueAtTime(620, ctx.currentTime);
      bodyEq.Q.setValueAtTime(1.4, ctx.currentTime);
      bodyEq.gain.setValueAtTime(5.5, ctx.currentTime);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(3200, ctx.currentTime);

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      source.connect(bodyEq);
      bodyEq.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(ctx.destination);
      source.start(now);
    },
    [ensureAudioContext, flashKey],
  );

  const playTrongChau = useCallback(
    (kind: "tam" | "tang" = "tam") => {
      setSelectedInstrument("trong-chau");
      flashKey("trong-chau");
      animTriggersRef.current.hitDrum(kind);

      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (kind === "tam") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(168, now);
        osc.frequency.exponentialRampToValueAtTime(68, now + 0.16);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);

        const len = Math.floor(ctx.sampleRate * 0.045);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(520, now);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.14, now);
        noise.connect(lp);
        lp.connect(ng);
        ng.connect(ctx.destination);
        noise.start(now);
      } else {
        const len = Math.floor(ctx.sampleRate * 0.04);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.18));
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1150, now);
        bp.Q.setValueAtTime(5.0, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28, now);
        noise.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        noise.start(now);
      }
    },
    [ensureAudioContext, flashKey],
  );

  const playPhachTre = useCallback(() => {
    setSelectedInstrument("phach-tre");
    flashKey("phach-tre");
    animTriggersRef.current.hitPhach();

    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1850, now);
    bp.Q.setValueAtTime(4.6, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.055);
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.0005, now + 0.07);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }, [ensureAudioContext, flashKey]);

  const playCanhDong = useCallback(() => {
    setSelectedInstrument("canh-dong");
    flashKey("canh-dong");
    animTriggersRef.current.hitGong();

    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const partials = [
      { freq: 418, gain: 0.14, decay: 2.2 },
      { freq: 642, gain: 0.09, decay: 1.75 },
      { freq: 912, gain: 0.055, decay: 1.3 },
      { freq: 1290, gain: 0.025, decay: 0.9 },
    ];
    partials.forEach(({ freq, gain, decay }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + decay + 0.04);
    });
  }, [ensureAudioContext, flashKey]);

  const stopMelody = useCallback(() => {
    if (melodyTimerRef.current !== null) {
      clearInterval(melodyTimerRef.current);
      melodyTimerRef.current = null;
    }
    setIsPlayingMelody(false);
  }, []);

  const currentMelody =
    MELODY_PRESETS.find((m) => m.id === melodyId) ?? MELODY_PRESETS[0];

  const triggerInstrumentFrom3D = useCallback(
    (id: InstrumentId) => {
      if (id === "dan-nguyet") {
        playDanNguyetNote(stepRef.current % PENTATONIC_NOTES.length);
        stepRef.current += 1;
      } else if (id === "trong-chau") {
        playTrongChau(stepRef.current % 2 === 0 ? "tam" : "tang");
        stepRef.current += 1;
      } else if (id === "phach-tre") {
        playPhachTre();
      } else {
        playCanhDong();
      }
    },
    [playCanhDong, playDanNguyetNote, playPhachTre, playTrongChau],
  );

  useEffect(() => {
    if (!isPlayingMelody) {
      if (melodyTimerRef.current !== null) {
        clearInterval(melodyTimerRef.current);
        melodyTimerRef.current = null;
      }
      return;
    }

    let idx = 0;
    const playStep = () => {
      const step = currentMelody.steps[idx % currentMelody.steps.length];
      if (step.noteIdx !== undefined) playDanNguyetNote(step.noteIdx);
      if (step.drum) playTrongChau(step.drum);
      if (step.phach) playPhachTre();
      if (step.gong) playCanhDong();
      idx += 1;
    };

    playStep();
    const stepMs = Math.round((60 / currentMelody.bpm) * 1000);
    melodyTimerRef.current = setInterval(playStep, stepMs);

    return () => {
      if (melodyTimerRef.current !== null) {
        clearInterval(melodyTimerRef.current);
        melodyTimerRef.current = null;
      }
    };
  }, [
    isPlayingMelody,
    currentMelody,
    playCanhDong,
    playDanNguyetNote,
    playPhachTre,
    playTrongChau,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= "1" && e.key <= "5") {
        playDanNguyetNote(Number(e.key) - 1);
      } else if (e.key === "j" || e.key === "J") {
        playTrongChau("tam");
      } else if (e.key === "k" || e.key === "K") {
        playPhachTre();
      } else if (e.key === "l" || e.key === "L") {
        playCanhDong();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [playCanhDong, playDanNguyetNote, playPhachTre, playTrongChau]);

  useEffect(() => {
    const timers = flashTimersRef.current;
    return () => {
      stopMelody();
      Object.values(timers).forEach(clearTimeout);
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopMelody]);

  const trigger3DRef = useRef(triggerInstrumentFrom3D);
  useEffect(() => {
    trigger3DRef.current = triggerInstrumentFrom3D;
  }, [triggerInstrumentFrom3D]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let contextLost = false;
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setError("Thiết bị chưa hỗ trợ WebGL để hiển thị Chiếu nhạc cụ 3D.");
      return;
    }

    setError("");
    const width = host.clientWidth || 640;
    const height = host.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.setAttribute(
      "aria-label",
      "Chiếu nhạc cụ Chầu văn 3D: đàn nguyệt, trống chầu, phách tre và cảnh đồng",
    );
    host.appendChild(canvas);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#130a06");
    scene.fog = new THREE.FogExp2("#130a06", 0.095);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.44;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 30);
    camera.position.set(...CAMERA_PRESETS.overview.position);

    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.minDistance = 1.15;
    controls.maxDistance = 4.9;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.16;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.update();

    let transitioning = false;
    const desiredCamPos = new THREE.Vector3(...CAMERA_PRESETS.overview.position);
    const desiredTarget = new THREE.Vector3(...CAMERA_PRESETS.overview.target);
    const stopTransition = () => {
      transitioning = false;
      controls.autoRotate = false;
    };
    controls.addEventListener("start", stopTransition);

    applyPresetRef.current = (preset: CameraPreset) => {
      const cfg = CAMERA_PRESETS[preset];
      desiredCamPos.set(...cfg.position);
      desiredTarget.set(...cfg.target);
      transitioning = true;
      setActivePreset(preset);
    };

    // Cinematic chiaroscuro museum lighting
    scene.add(new THREE.HemisphereLight("#ffe4c2", "#1e1008", 0.3));

    const keySpot = new THREE.SpotLight(
      "#ffdfad",
      22,
      11,
      Math.PI / 3.4,
      0.78,
      1.6,
    );
    keySpot.position.set(0.45, 3.6, 2.0);
    keySpot.target.position.set(0.05, 0.32, 0.0);
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.set(2048, 2048);
    keySpot.shadow.bias = -0.0003;
    keySpot.shadow.normalBias = 0.02;
    keySpot.shadow.radius = 3.0;
    scene.add(keySpot, keySpot.target);

    const rimLight = new THREE.DirectionalLight("#ffb970", 0.95);
    rimLight.position.set(-2.3, 2.1, -1.7);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight("#fff0d8", 0.18);
    fillLight.position.set(2.4, 1.5, 2.4);
    scene.add(fillLight);

    // Real local PBR textures
    const loader = new THREE.TextureLoader();
    const loadTex = (path: string, isColor: boolean, rx = 1, ry = 1) => {
      const tex = loader.load(path, () => {
        if (disposed) tex.dispose();
      });
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      return tex;
    };

    const woodDiff = loadTex("/assets/textures/temple-wood/wood_diff.jpg", true);
    const woodNorm = loadTex("/assets/textures/temple-wood/wood_normal.jpg", false);
    const woodRough = loadTex("/assets/textures/temple-wood/wood_rough.jpg", false);

    const stoneDiff = loadTex("/assets/textures/courtyard/stone_diff.jpg", true, 2, 1);
    const stoneNorm = loadTex("/assets/textures/courtyard/stone_normal.jpg", false, 2, 1);
    const stoneRough = loadTex("/assets/textures/courtyard/stone_rough.jpg", false, 2, 1);

    const limWoodMat = new THREE.MeshStandardMaterial({
      color: "#431f12",
      map: woodDiff,
      normalMap: woodNorm,
      roughnessMap: woodRough,
      roughness: 0.62,
      metalness: 0.06,
    });

    const rosewoodMat = new THREE.MeshPhysicalMaterial({
      color: "#471d10",
      map: woodDiff,
      normalMap: woodNorm,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.56,
      clearcoatRoughness: 0.24,
    });

    const antiqueLacquerMat = new THREE.MeshPhysicalMaterial({
      color: "#56100c",
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.42,
      clearcoatRoughness: 0.34,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: "#cfa042",
      metalness: 0.92,
      roughness: 0.28,
    });

    const stoneMat = new THREE.MeshStandardMaterial({
      color: "#737677",
      map: stoneDiff,
      normalMap: stoneNorm,
      roughnessMap: stoneRough,
      roughness: 0.9,
      metalness: 0.04,
    });

    const ivoryMat = new THREE.MeshStandardMaterial({
      color: "#eadcc3",
      roughness: 0.4,
      metalness: 0.04,
    });

    const contactTex = createContactShadowTexture();
    const addContactShadow = (
      x: number,
      z: number,
      sx: number,
      sz: number,
      y = 0.0175,
      opacity = 0.72,
    ) => {
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(x, y, z);
      scene.add(decal);
    };

    // Architectural temple floor & wall grounding
    const { map: floorMap, bumpMap: floorBump } = createBrickFloorTextures();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({
        map: floorMap,
        bumpMap: floorBump,
        bumpScale: 0.015,
        roughness: 0.74,
        metalness: 0.08,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 4.4),
      new THREE.MeshStandardMaterial({
        color: "#221109",
        map: woodDiff,
        normalMap: woodNorm,
        roughness: 0.88,
      }),
    );
    backdrop.position.set(0, 2.2, -1.96);
    backdrop.receiveShadow = true;
    scene.add(backdrop);

    // Baseboard timber beam (chân tường) hiding harsh wall/floor seam
    const baseboard = new THREE.Mesh(
      new RoundedBoxGeometry(9.5, 0.24, 0.14, 2, 0.02),
      limWoodMat,
    );
    baseboard.position.set(0, 0.12, -1.92);
    baseboard.receiveShadow = true;
    scene.add(baseboard);

    // Recessed vertical timber wall panels (đố gỗ)
    for (let i = -3; i <= 3; i += 1) {
      const rib = new THREE.Mesh(
        new RoundedBoxGeometry(0.11, 4.2, 0.08, 2, 0.02),
        limWoodMat,
      );
      rib.position.set(i * 1.12, 2.1, -1.91);
      rib.receiveShadow = true;
      scene.add(rib);
    }

    // Flanking ironwood temple columns on carved blue-stone bases
    [-1.82, 1.82].forEach((cx) => {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.175, 4.0, 28),
        limWoodMat,
      );
      col.position.set(cx, 2.08, -1.65);
      col.castShadow = true;
      col.receiveShadow = true;
      scene.add(col);

      const lowerStone = new THREE.Mesh(
        new RoundedBoxGeometry(0.46, 0.11, 0.46, 2, 0.02),
        stoneMat,
      );
      lowerStone.position.set(cx, 0.055, -1.65);
      lowerStone.receiveShadow = true;
      scene.add(lowerStone);

      const lotusStone = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.21, 0),
            new THREE.Vector2(0.22, 0.06),
            new THREE.Vector2(0.18, 0.14),
            new THREE.Vector2(0.16, 0.16),
          ],
          24,
        ),
        stoneMat,
      );
      lotusStone.position.set(cx, 0.11, -1.65);
      scene.add(lotusStone);
    });

    // Twin warm hanging red-silk wooden lanterns bathing the background wall
    const lanternPivots: THREE.Group[] = [];
    const lanternLights: THREE.PointLight[] = [];
    [-1.48, 1.48].forEach((lx) => {
      const lPivot = new THREE.Group();
      lPivot.position.set(lx, 2.25, -1.35);

      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.44, 8),
        brassMat,
      );
      cord.position.y = -0.22;
      lPivot.add(cord);

      const bodyY = -0.58;
      const silk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.1, 0.28, 6),
        new THREE.MeshStandardMaterial({
          color: "#ff9b42",
          emissive: new THREE.Color("#e85d15"),
          emissiveIntensity: 1.15,
          roughness: 0.65,
        }),
      );
      silk.position.y = bodyY;
      lPivot.add(silk);

      const topCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.14, 0.055, 6),
        antiqueLacquerMat,
      );
      topCap.position.y = bodyY + 0.16;
      lPivot.add(topCap);

      const botCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.06, 0.05, 6),
        antiqueLacquerMat,
      );
      botCap.position.y = bodyY - 0.16;
      lPivot.add(botCap);

      const tassel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.024, 0.2, 8),
        antiqueLacquerMat,
      );
      tassel.position.y = bodyY - 0.28;
      lPivot.add(tassel);

      scene.add(lPivot);
      lanternPivots.push(lPivot);

      const glow = new THREE.PointLight("#ff8636", 2.2, 4.5, 1.8);
      glow.position.set(lx, 1.65, -1.25);
      scene.add(glow);
      lanternLights.push(glow);
    });

    // Woven aged golden-straw sedge mat (Chiếu cói viền đỏ)
    addContactShadow(0.05, 0.04, 3.42, 2.28, 0.002, 0.56);
    const { map: matMap, bumpMap: matBump } = createSedgeMatTextures();
    const sedgeMat = new THREE.Mesh(
      new RoundedBoxGeometry(3.15, 0.016, 2.05, 2, 0.006),
      new THREE.MeshStandardMaterial({
        map: matMap,
        bumpMap: matBump,
        bumpScale: 0.02,
        roughness: 0.96,
        metalness: 0.01,
      }),
    );
    sedgeMat.position.set(0.05, 0.008, 0.04);
    sedgeMat.receiveShadow = true;
    scene.add(sedgeMat);

    const interactiveGroups: THREE.Object3D[] = [];

    // =====================================================
    // 1. ĐÀN NGUYỆT (Aged honey spruce, silk tassel, sleek neck)
    // =====================================================
    addContactShadow(-0.62, -0.16, 0.72, 0.46, 0.0175, 0.72);
    const danGroup = new THREE.Group();
    danGroup.position.set(-0.62, 0.016, -0.16);
    danGroup.rotation.y = 0.42;

    const standBase = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.04, 0.28, 2, 0.01),
      limWoodMat,
    );
    standBase.position.y = 0.02;
    standBase.castShadow = true;
    standBase.receiveShadow = true;
    danGroup.add(standBase);

    [-0.14, 0.14].forEach((sx) => {
      const arm = new THREE.Mesh(
        new RoundedBoxGeometry(0.04, 0.18, 0.16, 2, 0.008),
        limWoodMat,
      );
      arm.position.set(sx, 0.11, -0.02);
      arm.castShadow = true;
      danGroup.add(arm);
    });

    const danBodyHolder = new THREE.Group();
    danBodyHolder.position.set(0, 0.25, 0.01);
    danBodyHolder.rotation.x = -0.22;

    const bodyRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.245, 0.088, 48),
      rosewoodMat,
    );
    bodyRim.rotation.x = Math.PI / 2;
    bodyRim.castShadow = true;
    bodyRim.receiveShadow = true;
    danBodyHolder.add(bodyRim);

    const spruceTex = createSpruceSoundboardTexture();
    const soundboard = new THREE.Mesh(
      new THREE.CircleGeometry(0.236, 48),
      new THREE.MeshStandardMaterial({
        map: spruceTex,
        roughness: 0.46,
        metalness: 0.03,
      }),
    );
    soundboard.position.z = 0.045;
    danBodyHolder.add(soundboard);

    const soundboardRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.238, 0.012, 10, 48),
      rosewoodMat,
    );
    soundboardRing.position.z = 0.044;
    danBodyHolder.add(soundboardRing);

    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: "#f4cf6e",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.085, 36),
      pulseRingMat,
    );
    pulseRing.position.z = 0.048;
    danBodyHolder.add(pulseRing);

    const bridge = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.022, 0.02, 2, 0.004),
      limWoodMat,
    );
    bridge.position.set(0, -0.1, 0.054);
    danBodyHolder.add(bridge);

    // Sleeker neck (0.64) so headstock & silk tassel sit harmoniously inside frame
    const neck = new THREE.Mesh(
      new RoundedBoxGeometry(0.044, 0.64, 0.036, 2, 0.008),
      rosewoodMat,
    );
    neck.position.set(0, 0.52, 0.004);
    neck.castShadow = true;
    danBodyHolder.add(neck);

    for (let f = 0; f < 8; f += 1) {
      const fy = 0.275 + f * 0.06;
      const fret = new THREE.Mesh(
        new RoundedBoxGeometry(0.042, 0.011, 0.024, 1, 0.003),
        ivoryMat,
      );
      fret.position.set(0, fy, 0.031);
      danBodyHolder.add(fret);

      if (f === 1 || f === 3 || f === 5 || f === 7) {
        const inlay = new THREE.Mesh(
          new THREE.CircleGeometry(0.0055, 10),
          ivoryMat,
        );
        inlay.position.set(0, fy - 0.03, 0.023);
        danBodyHolder.add(inlay);
      }
    }

    // Carved scroll headstock
    const head = new THREE.Mesh(
      new RoundedBoxGeometry(0.068, 0.135, 0.044, 2, 0.014),
      rosewoodMat,
    );
    head.position.set(0, 0.88, 0.004);
    head.castShadow = true;
    danBodyHolder.add(head);

    const headScroll = new THREE.Mesh(
      new THREE.TorusGeometry(0.034, 0.012, 10, 20),
      brassMat,
    );
    headScroll.position.set(0, 0.965, 0.004);
    danBodyHolder.add(headScroll);

    // Hanging crimson silk tassel (tua đỏ) from left peg
    const tasselCord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, 0.085, 6),
      antiqueLacquerMat,
    );
    tasselCord.position.set(-0.075, 0.81, 0.012);
    danBodyHolder.add(tasselCord);

    const tasselKnot = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 8, 8),
      brassMat,
    );
    tasselKnot.position.set(-0.075, 0.768, 0.012);
    danBodyHolder.add(tasselKnot);

    const danTassel = new THREE.Mesh(
      new THREE.ConeGeometry(0.018, 0.095, 10),
      new THREE.MeshStandardMaterial({ color: "#8c1614", roughness: 0.78 }),
    );
    danTassel.position.set(-0.075, 0.715, 0.012);
    danBodyHolder.add(danTassel);

    const pegProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.013, 0.0),
      new THREE.Vector2(0.011, 0.016),
      new THREE.Vector2(0.007, 0.026),
      new THREE.Vector2(0.009, 0.07),
      new THREE.Vector2(0.015, 0.09),
      new THREE.Vector2(0.0, 0.095),
    ];
    [-1, 1].forEach((side) => {
      [0.845, 0.91].forEach((py) => {
        const peg = new THREE.Mesh(
          new THREE.LatheGeometry(pegProfile, 16),
          brassMat,
        );
        peg.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        peg.position.set(side * 0.024, py, 0.004);
        danBodyHolder.add(peg);
      });
    });

    const stringMeshes: THREE.Mesh[] = [];
    [-0.013, 0.013].forEach((sx) => {
      const str = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.94, 8),
        new THREE.MeshStandardMaterial({
          color: "#f2e2b8",
          metalness: 0.75,
          roughness: 0.24,
        }),
      );
      str.position.set(sx, 0.37, 0.06);
      danBodyHolder.add(str);
      stringMeshes.push(str);
    });

    danGroup.add(danBodyHolder);
    tagInstrument(danGroup, "dan-nguyet");
    scene.add(danGroup);
    interactiveGroups.push(danGroup);

    // =====================================================
    // 2. TRỐNG CHẦU (Oxblood lacquer, medallion head, grounded sticks)
    // =====================================================
    addContactShadow(0.08, 0.16, 0.62, 0.56, 0.0175, 0.76);
    const drumGroup = new THREE.Group();
    drumGroup.position.set(0.08, 0.016, 0.16);

    [-0.14, 0.14].forEach((cz) => {
      const crossA = new THREE.Mesh(
        new RoundedBoxGeometry(0.36, 0.036, 0.032, 2, 0.008),
        limWoodMat,
      );
      crossA.position.set(0, 0.11, cz);
      crossA.rotation.z = 0.56;
      crossA.castShadow = true;
      drumGroup.add(crossA);

      const crossB = new THREE.Mesh(
        new RoundedBoxGeometry(0.36, 0.036, 0.032, 2, 0.008),
        limWoodMat,
      );
      crossB.position.set(0, 0.11, cz);
      crossB.rotation.z = -0.56;
      crossB.castShadow = true;
      drumGroup.add(crossB);
    });

    const drumTiltGroup = new THREE.Group();
    drumTiltGroup.position.set(0, 0.275, 0);
    drumTiltGroup.rotation.x = 0.22;

    const drumProfile = [
      new THREE.Vector2(0.185, -0.155),
      new THREE.Vector2(0.215, -0.09),
      new THREE.Vector2(0.228, 0.0),
      new THREE.Vector2(0.215, 0.09),
      new THREE.Vector2(0.185, 0.155),
      new THREE.Vector2(0.175, 0.155),
      new THREE.Vector2(0.175, -0.155),
    ];
    const drumShell = new THREE.Mesh(
      new THREE.LatheGeometry(drumProfile, 40),
      antiqueLacquerMat,
    );
    drumShell.castShadow = true;
    drumShell.receiveShadow = true;
    drumTiltGroup.add(drumShell);

    const { map: skinMap, bumpMap: skinBump } = createDrumheadTexture();
    const drumHead = new THREE.Mesh(
      new THREE.CircleGeometry(0.186, 40),
      new THREE.MeshStandardMaterial({
        map: skinMap,
        bumpMap: skinBump,
        bumpScale: 0.006,
        roughness: 0.78,
        metalness: 0.02,
      }),
    );
    drumHead.rotation.x = -Math.PI / 2;
    drumHead.position.y = 0.156;
    drumHead.receiveShadow = true;
    drumTiltGroup.add(drumHead);

    const tackGeo = new THREE.SphereGeometry(0.0085, 8, 8);
    [0.125, -0.125].forEach((ty) => {
      for (let i = 0; i < 20; i += 1) {
        const a = (i * Math.PI * 2) / 20;
        const tack = new THREE.Mesh(tackGeo, brassMat);
        tack.position.set(Math.cos(a) * 0.205, ty, Math.sin(a) * 0.205);
        drumTiltGroup.add(tack);
      }
    });

    // Grounded drumsticks resting naturally on the rear drumhead rim!
    const buildRestingDrumstick = (side: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.145, 0.168, -0.055);
      pivot.rotation.y = side * 0.42;
      pivot.rotation.x = 0.03;

      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0085, 0.012, 0.27, 12),
        rosewoodMat,
      );
      stick.rotation.x = Math.PI / 2;
      stick.position.z = 0.065;
      stick.castShadow = true;
      pivot.add(stick);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), ivoryMat);
      tip.position.z = 0.202;
      pivot.add(tip);

      drumTiltGroup.add(pivot);
      return pivot;
    };
    const stickLeft = buildRestingDrumstick(-1);
    const stickRight = buildRestingDrumstick(1);

    drumGroup.add(drumTiltGroup);
    tagInstrument(drumGroup, "trong-chau");
    scene.add(drumGroup);
    interactiveGroups.push(drumGroup);

    // =====================================================
    // 3. PHÁCH TRE & BÀN PHÁCH (Ebony block, brass caps, coin clappers)
    // =====================================================
    addContactShadow(0.68, 0.34, 0.5, 0.3, 0.0175, 0.72);
    const phachGroup = new THREE.Group();
    phachGroup.position.set(0.68, 0.016, 0.34);
    phachGroup.rotation.y = -0.35;

    const phachBlock = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.055, 0.13, 3, 0.012),
      limWoodMat,
    );
    phachBlock.position.y = 0.032;
    phachBlock.castShadow = true;
    phachBlock.receiveShadow = true;
    phachGroup.add(phachBlock);

    // Subtle brass corner caps
    [-0.145, 0.145].forEach((bx) => {
      const cap = new THREE.Mesh(
        new RoundedBoxGeometry(0.034, 0.058, 0.134, 1, 0.006),
        brassMat,
      );
      cap.position.set(bx, 0.032, 0);
      phachGroup.add(cap);
    });

    const bambooTex = createBambooTexture();
    const bambooMat = new THREE.MeshStandardMaterial({
      map: bambooTex,
      roughness: 0.44,
      metalness: 0.04,
    });
    const beaterProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.014, 0.006),
      new THREE.Vector2(0.016, 0.1),
      new THREE.Vector2(0.018, 0.115),
      new THREE.Vector2(0.015, 0.13),
      new THREE.Vector2(0.014, 0.24),
      new THREE.Vector2(0.011, 0.27),
      new THREE.Vector2(0.0, 0.275),
    ];

    const buildBeater = (offsetZ: number, withCoins: boolean) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.14, 0.072, offsetZ);
      const mesh = new THREE.Mesh(
        new THREE.LatheGeometry(beaterProfile, 16),
        bambooMat,
      );
      mesh.rotation.z = Math.PI / 2;
      mesh.position.x = 0.0;
      mesh.castShadow = true;
      pivot.add(mesh);

      // Authentic stack of 3 antique brass coins pinned onto front phách tiền beater
      if (withCoins) {
        [0, 0.005, 0.01].forEach((cy) => {
          const coin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.016, 0.016, 0.003, 18),
            brassMat,
          );
          coin.position.set(-0.14, 0.017 + cy, 0);
          pivot.add(coin);
        });
      }

      phachGroup.add(pivot);
      return pivot;
    };
    const beaterFront = buildBeater(0.025, true);
    const beaterBack = buildBeater(-0.028, false);

    tagInstrument(phachGroup, "phach-tre");
    scene.add(phachGroup);
    interactiveGroups.push(phachGroup);

    // =====================================================
    // 4. CẢNH ĐỒNG / THANH LA (Curved arch beam, two-tone bronze gong, hooked mallet)
    // =====================================================
    addContactShadow(0.78, -0.22, 0.78, 0.44, 0.0175, 0.74);
    const gongRoot = new THREE.Group();
    gongRoot.position.set(0.78, 0.016, -0.22);
    gongRoot.rotation.y = -0.5;

    [-0.25, 0.25].forEach((fx) => {
      const foot = new THREE.Mesh(
        new RoundedBoxGeometry(0.085, 0.048, 0.36, 2, 0.012),
        antiqueLacquerMat,
      );
      foot.position.set(fx, 0.024, 0);
      foot.castShadow = true;
      gongRoot.add(foot);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.027, 0.68, 16),
        antiqueLacquerMat,
      );
      post.position.set(fx, 0.38, 0);
      post.castShadow = true;
      gongRoot.add(post);
    });

    // Curved traditional Vietnamese arched crossbar (xà cong)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 0.77, 0),
      new THREE.Vector3(-0.22, 0.72, 0),
      new THREE.Vector3(0, 0.735, 0),
      new THREE.Vector3(0.22, 0.72, 0),
      new THREE.Vector3(0.38, 0.77, 0),
    ]);
    const archCrossbar = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve, 28, 0.024, 12, false),
      antiqueLacquerMat,
    );
    archCrossbar.castShadow = true;
    gongRoot.add(archCrossbar);

    [-0.39, 0.39].forEach((gx) => {
      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 12, 10),
        brassMat,
      );
      finial.position.set(gx, 0.775, 0);
      gongRoot.add(finial);
    });

    const gongSwing = new THREE.Group();
    gongSwing.position.set(0, 0.72, 0);

    const cordMat = new THREE.MeshStandardMaterial({
      color: "#801815",
      roughness: 0.74,
    });
    [-0.12, 0.12].forEach((cx) => {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0045, 0.19, 8),
        cordMat,
      );
      cord.position.set(cx, -0.095, 0);
      gongSwing.add(cord);
    });

    const { map: gongMap, bumpMap: gongBump } = createHammeredGongTextures();
    const gongMat = new THREE.MeshStandardMaterial({
      map: gongMap,
      bumpMap: gongBump,
      bumpScale: 0.014,
      metalness: 0.9,
      roughness: 0.3,
    });
    const gongProfile = [
      new THREE.Vector2(0.0, 0.042),
      new THREE.Vector2(0.048, 0.036),
      new THREE.Vector2(0.072, 0.012),
      new THREE.Vector2(0.185, 0.01),
      new THREE.Vector2(0.205, 0.002),
      new THREE.Vector2(0.208, -0.025),
      new THREE.Vector2(0.195, -0.025),
      new THREE.Vector2(0.185, -0.002),
      new THREE.Vector2(0.06, 0.0),
      new THREE.Vector2(0.0, 0.005),
    ];
    const gongDisc = new THREE.Mesh(
      new THREE.LatheGeometry(gongProfile, 48),
      gongMat,
    );
    gongDisc.rotation.x = Math.PI / 2;
    gongDisc.position.set(0, -0.34, 0);
    gongDisc.castShadow = true;
    gongSwing.add(gongDisc);
    gongRoot.add(gongSwing);

    // Small curved wooden hook attached to right upright post so mallet never floats!
    const hook = new THREE.Mesh(
      new THREE.TorusGeometry(0.025, 0.006, 8, 12, Math.PI),
      brassMat,
    );
    hook.rotation.x = Math.PI / 2;
    hook.position.set(0.25, 0.38, 0.035);
    gongRoot.add(hook);

    const malletPivot = new THREE.Group();
    malletPivot.position.set(0.25, 0.38, 0.048);
    malletPivot.rotation.z = 0.08;
    const malletHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.01, 0.23, 10),
      rosewoodMat,
    );
    malletHandle.position.y = -0.105;
    malletPivot.add(malletHandle);
    const malletHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 14, 12),
      antiqueLacquerMat,
    );
    malletHead.position.set(0, 0.01, 0);
    malletPivot.add(malletHead);
    gongRoot.add(malletPivot);

    tagInstrument(gongRoot, "canh-dong");
    scene.add(gongRoot);
    interactiveGroups.push(gongRoot);

    const animState = {
      stringVib: [0, 0],
      stringPhase: 0,
      rosettePulse: 0,
      drumLeftStrike: 0,
      drumRightStrike: 0,
      phachStrike: 0,
      gongMallet: 0,
      gongSwingVel: 0,
      gongSwingAngle: 0,
    };

    animTriggersRef.current = {
      pluckDan: (sIdx) => {
        animState.stringVib[sIdx] = 1;
        animState.rosettePulse = 1;
      },
      hitDrum: (kind) => {
        if (kind === "tam") animState.drumLeftStrike = 1;
        else animState.drumRightStrike = 1;
      },
      hitPhach: () => {
        animState.phachStrike = 1;
      },
      hitGong: () => {
        animState.gongMallet = 1;
        animState.gongSwingVel = -1.6;
      },
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHitInstrument = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveGroups, true);
      for (const hit of hits) {
        const id = findInstrumentId(hit.object);
        if (id) return id;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hitId = getHitInstrument(e.clientX, e.clientY);
      if (hitId) {
        trigger3DRef.current(hitId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const hitId = getHitInstrument(e.clientX, e.clientY);
      canvas.style.cursor = hitId ? "pointer" : "grab";
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointermove", onPointerMove);

    let rafId: number | null = null;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed || contextLost) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (transitioning) {
        const alpha = Math.min(1, dt * 5.2);
        camera.position.lerp(desiredCamPos, alpha);
        controls.target.lerp(desiredTarget, alpha);
        if (
          camera.position.distanceTo(desiredCamPos) < 0.018 &&
          controls.target.distanceTo(desiredTarget) < 0.018
        ) {
          camera.position.copy(desiredCamPos);
          controls.target.copy(desiredTarget);
          transitioning = false;
        }
      }

      // Gentle breathing lanterns
      if (!reducedMotion) {
        lanternPivots.forEach((lp, idx) => {
          lp.rotation.z = Math.sin(elapsed * 0.85 + idx * 1.6) * 0.022;
        });
        lanternLights.forEach((ll, idx) => {
          ll.intensity = 2.1 + Math.sin(elapsed * 2.4 + idx * 1.9) * 0.22;
        });
      }

      // Đàn nguyệt string vibration & rosette pulse
      animState.stringPhase += dt * 78;
      stringMeshes.forEach((mesh, idx) => {
        if (animState.stringVib[idx] > 0.01) {
          const amp = animState.stringVib[idx] * (reducedMotion ? 0.002 : 0.009);
          mesh.position.x =
            (idx === 0 ? -0.013 : 0.013) + Math.sin(animState.stringPhase) * amp;
          animState.stringVib[idx] = Math.max(0, animState.stringVib[idx] - dt * 1.9);
        } else {
          mesh.position.x = idx === 0 ? -0.013 : 0.013;
        }
      });

      if (animState.rosettePulse > 0.01) {
        const s = 1 + (1 - animState.rosettePulse) * 1.6;
        pulseRing.scale.set(s, s, 1);
        pulseRingMat.opacity = animState.rosettePulse * 0.55;
        animState.rosettePulse = Math.max(0, animState.rosettePulse - dt * 2.2);
      } else {
        pulseRingMat.opacity = 0;
      }

      // Trống chầu grounded sticks lift & tap drumhead
      if (animState.drumLeftStrike > 0.01) {
        const lift = Math.sin(animState.drumLeftStrike * Math.PI);
        stickLeft.rotation.x = 0.03 - lift * 0.42;
        stickLeft.position.y = 0.168 + lift * 0.05;
        animState.drumLeftStrike = Math.max(0, animState.drumLeftStrike - dt * 4.5);
      } else {
        stickLeft.rotation.x = 0.03;
        stickLeft.position.y = 0.168;
      }
      if (animState.drumRightStrike > 0.01) {
        const lift = Math.sin(animState.drumRightStrike * Math.PI);
        stickRight.rotation.x = 0.03 - lift * 0.42;
        stickRight.position.y = 0.168 + lift * 0.05;
        animState.drumRightStrike = Math.max(0, animState.drumRightStrike - dt * 4.5);
      } else {
        stickRight.rotation.x = 0.03;
        stickRight.position.y = 0.168;
      }

      // Phách tre beaters lift & snap
      if (animState.phachStrike > 0.01) {
        const lift = Math.sin(animState.phachStrike * Math.PI) * 0.36;
        beaterFront.rotation.z = lift;
        beaterBack.rotation.z = lift * 0.65;
        animState.phachStrike = Math.max(0, animState.phachStrike - dt * 5.2);
      } else {
        beaterFront.rotation.z = 0;
        beaterBack.rotation.z = 0;
      }

      // Cảnh đồng hooked mallet swings inward to tap boss & gong swings
      if (animState.gongMallet > 0.01) {
        const s = Math.sin(animState.gongMallet * Math.PI);
        malletPivot.rotation.z = 0.08 + s * 1.18;
        malletPivot.position.x = 0.25 - s * 0.08;
        animState.gongMallet = Math.max(0, animState.gongMallet - dt * 3.8);
      } else {
        malletPivot.rotation.z = 0.08;
        malletPivot.position.x = 0.25;
      }
      const springK = 22;
      const damping = 3.2;
      const accel =
        -springK * animState.gongSwingAngle - damping * animState.gongSwingVel;
      animState.gongSwingVel += accel * dt;
      animState.gongSwingAngle += animState.gongSwingVel * dt;
      gongSwing.rotation.x = reducedMotion ? 0 : animState.gongSwingAngle;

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

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      stopLoop();
      setError("Cảnh 3D tạm dừng do mất kết nối đồ họa. Hãy tải lại trang.");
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
    window.addEventListener("resize", handleResize);

    animate();

    return () => {
      disposed = true;
      stopLoop();
      controls.removeEventListener("start", stopTransition);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      document.removeEventListener("visibilitychange", handleVisibility);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      disposeThreeScene(scene);
      envRT.dispose();
      renderer.dispose();
      if (host.contains(canvas)) {
        host.removeChild(canvas);
      }
    };
  }, []);

  const info = INSTRUMENTS[selectedInstrument];

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-[#130a06] shadow-lg">
        <div
          ref={hostRef}
          className="h-[340px] w-full cursor-grab active:cursor-grabbing sm:h-[420px] md:h-[460px]"
        />

        {/* Top Left Compact Badge */}
        <div className="pointer-events-none absolute top-3 left-3 max-w-[54%] sm:max-w-none">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-[11px] font-medium text-stone-100 backdrop-blur-md">
            <Music className="h-3.5 w-3.5 shrink-0 text-[#f3cf7a]" />
            <span className="truncate">
              Chiếu nhạc cụ 3D · Chạm nhạc cụ để gõ, kéo để xoay
            </span>
          </span>
        </div>

        {/* Top Right Compact Camera Presets */}
        <div
          className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5"
          role="group"
          aria-label="Góc nhìn chiếu nhạc cụ 3D"
        >
          {(
            [
              ["overview", "Toàn chiếu"],
              ["dan-nguyet", "Đàn nguyệt"],
              ["trong-chau", "Trống chầu"],
              ["percussion", "Phách & Cảnh"],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyPresetRef.current(preset)}
              className={`inline-flex h-8 !min-h-0 cursor-pointer items-center rounded-full border px-2.5 text-[11px] font-semibold backdrop-blur-md transition-colors ${
                activePreset === preset
                  ? "border-[#e5b842]/70 bg-[#7a1b24]/92 text-white"
                  : "border-white/15 bg-black/55 text-stone-200 hover:bg-black/75"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => applyPresetRef.current("overview")}
            aria-label="Đặt lại góc nhìn"
            title="Đặt lại góc nhìn"
            className="inline-flex h-8 w-8 !min-h-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/55 text-stone-200 backdrop-blur-md transition-colors hover:bg-black/75"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom Left Subtle Active Instrument Info Chip */}
        <div className="pointer-events-none absolute right-3 bottom-14 left-3 max-w-md sm:right-auto sm:bottom-3">
          <div className="rounded-xl border border-white/12 bg-black/58 px-3.5 py-2 text-stone-100 backdrop-blur-md">
            <p className="text-xs font-bold text-[#f3cf7a]">{info.name}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-stone-200/95">
              {info.role}
            </p>
          </div>
        </div>

        {/* Bottom Right Auto-play CTA */}
        <div className="absolute right-3 bottom-3">
          <Button
            type="button"
            size="sm"
            aria-pressed={isPlayingMelody}
            onClick={() => {
              setIsPlayingMelody((prev) => {
                const next = !prev;
                if (next) onStartEnsembleAudio?.();
                return next;
              });
            }}
            className={`h-9 !min-h-0 cursor-pointer gap-1.5 rounded-full border px-4 text-xs font-semibold backdrop-blur-md transition-all ${
              isPlayingMelody
                ? "border-[#e5b842]/70 bg-[#7a1b24]/92 text-white hover:bg-[#8d212b]"
                : "border-white/20 bg-black/68 text-stone-100 hover:bg-black/85"
            }`}
          >
            {isPlayingMelody ? (
              <>
                <Pause className="h-3.5 w-3.5 text-[#f3cf7a]" />
                <span>Tạm dừng</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#f3cf7a]" />
                <span>Dạo thử làn điệu</span>
              </>
            )}
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="absolute inset-0 flex items-center justify-center bg-[#130a06]/92 p-6 text-center text-sm text-stone-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* Tactile Instrument Console Below */}
      <div className="shrine-console">
        <div className="shrine-console-row">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Chọn làn điệu chầu văn"
          >
            <span className="mr-1 text-[11px] font-semibold text-muted">
              Làn điệu:
            </span>
            {MELODY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={melodyId === preset.id}
                onClick={() => setMelodyId(preset.id)}
                className={`shrine-melody-pill ${
                  melodyId === preset.id ? "shrine-melody-pill--active" : ""
                }`}
              >
                {preset.label}
              </button>
            ))}
            <span className="ml-1 hidden text-[11px] text-muted sm:inline">
              {currentMelody.tempoLabel}
            </span>
          </div>

          <a href="/sanh" className="shrine-sanh-link">
            <span>Dạo Sảnh Chùa 3D</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="shrine-console-keys">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Gảy 5 cung ngũ cung đàn nguyệt"
          >
            <span className="mr-1 text-[11px] font-semibold text-muted">
              Đàn nguyệt:
            </span>
            {PENTATONIC_NOTES.map((note, idx) => (
              <button
                key={note.label}
                type="button"
                onClick={() => {
                  onStartEnsembleAudio?.();
                  playDanNguyetNote(idx);
                }}
                className={`shrine-key-btn ${
                  activeKeys[`dan-${idx}`] ? "shrine-key-btn--hit" : ""
                }`}
              >
                <span>{note.label}</span>
                <kbd className="shrine-key-kbd">{note.key}</kbd>
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Bộ gõ chầu văn"
          >
            <button
              type="button"
              onClick={() => {
                onStartEnsembleAudio?.();
                playTrongChau("tam");
              }}
              className={`shrine-key-btn ${
                activeKeys["trong-chau"] ? "shrine-key-btn--hit" : ""
              }`}
            >
              <span>Trống chầu</span>
              <kbd className="shrine-key-kbd">J</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onStartEnsembleAudio?.();
                playPhachTre();
              }}
              className={`shrine-key-btn ${
                activeKeys["phach-tre"] ? "shrine-key-btn--hit" : ""
              }`}
            >
              <span>Phách tre</span>
              <kbd className="shrine-key-kbd">K</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                onStartEnsembleAudio?.();
                playCanhDong();
              }}
              className={`shrine-key-btn ${
                activeKeys["canh-dong"] ? "shrine-key-btn--hit" : ""
              }`}
            >
              <span>Cảnh đồng</span>
              <kbd className="shrine-key-kbd">L</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
