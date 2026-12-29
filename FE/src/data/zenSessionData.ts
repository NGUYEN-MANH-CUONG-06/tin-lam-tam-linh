export const ZEN_DURATIONS = [60, 180, 300, 600] as const;
export type ZenDuration = (typeof ZEN_DURATIONS)[number];

export type BreathPatternId = "gentle" | "deep";
export interface BreathPattern {
  id: BreathPatternId;
  label: string;
  inhale: number;
  hold: number;
  exhale: number;
}

export const ZEN_BREATH_PATTERNS: Record<BreathPatternId, BreathPattern> = {
  gentle: {
    id: "gentle",
    label: "Nhẹ nhàng (4–4–6)",
    inhale: 4,
    hold: 4,
    exhale: 6,
  },
  deep: {
    id: "deep",
    label: "Thư giãn sâu (4–7–8)",
    inhale: 4,
    hold: 7,
    exhale: 8,
  },
};

export type ZenSceneId = "temple" | "sanctuary" | "lantern";
export interface ZenSceneOption {
  id: ZenSceneId;
  label: string;
  image: string;
  objectPosition: string;
  verifiedRegistry: boolean;
}

export const ZEN_SCENES: ZenSceneOption[] = [
  {
    id: "temple",
    label: "Hiên chùa ven hồ",
    image: "/images/temple_bac_bo.jpg",
    objectPosition: "50% 45%",
    verifiedRegistry: true,
  },
  {
    id: "sanctuary",
    label: "Phòng trà thiền viện",
    image: "/images/zen_meditation.jpg",
    objectPosition: "50% 50%",
    verifiedRegistry: true,
  },
  {
    id: "lantern",
    label: "Hồ hoa đăng đêm",
    image: "/images/experience-hoa-dang.jpg",
    objectPosition: "50% 50%",
    verifiedRegistry: false,
  },
];

export interface BreathSnapshot {
  phase: "inhale" | "hold" | "exhale";
  label: string;
  phaseRemaining: number;
  phaseDuration: number;
}

export function computeBreathSnapshot(
  elapsedSeconds: number,
  patternId: BreathPatternId,
): BreathSnapshot {
  const pattern = ZEN_BREATH_PATTERNS[patternId] ?? ZEN_BREATH_PATTERNS.gentle;
  const total = pattern.inhale + pattern.hold + pattern.exhale;
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  const pos = safeElapsed % total;

  if (pos < pattern.inhale) {
    return {
      phase: "inhale",
      label: "Hít vào nhẹ nhàng",
      phaseRemaining: pattern.inhale - pos,
      phaseDuration: pattern.inhale,
    };
  }
  if (pos < pattern.inhale + pattern.hold) {
    return {
      phase: "hold",
      label: "Giữ nhẹ hơi thở",
      phaseRemaining: pattern.inhale + pattern.hold - pos,
      phaseDuration: pattern.hold,
    };
  }
  return {
    phase: "exhale",
    label: "Thở ra chậm rãi",
    phaseRemaining: total - pos,
    phaseDuration: pattern.exhale,
  };
}

export interface ZenPreferences {
  duration: ZenDuration;
  breathPattern: BreathPatternId;
  sceneId: ZenSceneId;
  isLampLit: boolean;
}

export const DEFAULT_ZEN_PREFS: ZenPreferences = {
  duration: 180,
  breathPattern: "gentle",
  sceneId: "temple",
  isLampLit: false,
};

export function getZenPrefsKey(email?: string): string {
  const account = email?.trim().toLowerCase() || "guest";
  return `tltl-zen-prefs:${account}`;
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadZenPrefs(
  email?: string,
  storage?: Pick<Storage, "getItem"> | null,
): ZenPreferences {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return { ...DEFAULT_ZEN_PREFS };
  try {
    const raw = target.getItem(getZenPrefsKey(email));
    if (!raw) return { ...DEFAULT_ZEN_PREFS };
    const parsed = JSON.parse(raw) as Partial<ZenPreferences> | null;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_ZEN_PREFS };

    const duration = ZEN_DURATIONS.includes(parsed.duration as ZenDuration)
      ? (parsed.duration as ZenDuration)
      : DEFAULT_ZEN_PREFS.duration;
    const breathPattern: BreathPatternId =
      parsed.breathPattern === "gentle" || parsed.breathPattern === "deep"
        ? parsed.breathPattern
        : DEFAULT_ZEN_PREFS.breathPattern;
    const sceneId: ZenSceneId = ZEN_SCENES.some((s) => s.id === parsed.sceneId)
      ? (parsed.sceneId as ZenSceneId)
      : DEFAULT_ZEN_PREFS.sceneId;
    const isLampLit = typeof parsed.isLampLit === "boolean"
      ? parsed.isLampLit
      : DEFAULT_ZEN_PREFS.isLampLit;

    return { duration, breathPattern, sceneId, isLampLit };
  } catch {
    return { ...DEFAULT_ZEN_PREFS };
  }
}

export function saveZenPrefs(
  email: string | undefined,
  prefs: ZenPreferences,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return;
  try {
    target.setItem(getZenPrefsKey(email), JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable or full.
  }
}
