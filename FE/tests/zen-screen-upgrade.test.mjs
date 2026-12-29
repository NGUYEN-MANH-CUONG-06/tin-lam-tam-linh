import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_ZEN_PREFS,
  ZEN_DURATIONS,
  ZEN_SCENES,
  computeBreathSnapshot,
  getZenPrefsKey,
  loadZenPrefs,
  saveZenPrefs,
} from "../src/data/zenSessionData.ts";
import { clearPersonalStorage } from "../src/lib/clearPersonalStorage.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("computeBreathSnapshot calculates gentle (4-4-6) and deep (4-7-8) phases accurately", () => {
  assert.deepEqual(computeBreathSnapshot(0, "gentle"), {
    phase: "inhale",
    label: "Hít vào nhẹ nhàng",
    phaseRemaining: 4,
    phaseDuration: 4,
  });
  assert.deepEqual(computeBreathSnapshot(5, "gentle"), {
    phase: "hold",
    label: "Giữ nhẹ hơi thở",
    phaseRemaining: 3,
    phaseDuration: 4,
  });
  assert.deepEqual(computeBreathSnapshot(10, "gentle"), {
    phase: "exhale",
    label: "Thở ra chậm rãi",
    phaseRemaining: 4,
    phaseDuration: 6,
  });
  // Wrap-around on 14s cycle
  assert.equal(computeBreathSnapshot(14, "gentle").phase, "inhale");

  // Deep 19s cycle
  assert.equal(computeBreathSnapshot(4, "deep").phase, "hold");
  assert.equal(computeBreathSnapshot(10, "deep").phaseRemaining, 1);
  assert.equal(computeBreathSnapshot(11, "deep").phase, "exhale");
  assert.equal(computeBreathSnapshot(19, "deep").phase, "inhale");
});

test("zen prefs validate fields and clearPersonalStorage removes account zen prefs", () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  assert.deepEqual(loadZenPrefs("An@Example.com", mockStorage), DEFAULT_ZEN_PREFS);
  saveZenPrefs(
    "An@Example.com",
    { duration: 600, breathPattern: "deep", sceneId: "lantern", isLampLit: true },
    mockStorage,
  );
  assert.deepEqual(loadZenPrefs("an@example.com", mockStorage), {
    duration: 600,
    breathPattern: "deep",
    sceneId: "lantern",
    isLampLit: true,
  });

  mockStorage.setItem(getZenPrefsKey("bad@example.com"), JSON.stringify({ duration: 999, sceneId: "invalid" }));
  assert.deepEqual(loadZenPrefs("bad@example.com", mockStorage), DEFAULT_ZEN_PREFS);

  const prevLs = globalThis.localStorage;
  const prevSs = globalThis.sessionStorage;
  const prevWin = globalThis.window;
  const lsMap = new Map([[getZenPrefsKey("an@example.com"), "{}"]]);
  globalThis.localStorage = {
    getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
    setItem: (k, v) => lsMap.set(k, v),
    removeItem: (k) => lsMap.delete(k),
    key: (i) => Array.from(lsMap.keys())[i] ?? null,
    get length() { return lsMap.size; },
  };
  globalThis.sessionStorage = {
    removeItem: () => {},
    key: () => null,
    length: 0,
  };
  globalThis.window = { dispatchEvent: () => true };
  try {
    clearPersonalStorage("an@example.com");
    assert.equal(lsMap.has(getZenPrefsKey("an@example.com")), false);
  } finally {
    globalThis.localStorage = prevLs;
    globalThis.sessionStorage = prevSs;
    globalThis.window = prevWin;
  }
});

test("ZenScreen upholds Screen 3 UX, audio, BE proverb, and Design System contracts", () => {
  assert.deepEqual([...ZEN_DURATIONS], [60, 180, 300, 600]);
  assert.equal(ZEN_SCENES.length, 3);

  const screen = readFe("src/screens/ZenScreen.tsx");
  assert.equal(screen.includes("🕯️"), false);
  assert.equal(screen.includes("🪔"), false);
  assert.equal(screen.includes("Gõ chuông tổng hợp"), false);
  assert.equal(screen.includes("01. Thả lỏng"), false);
  assert.match(screen, /\/audio\/meditation-bowl\.mp3/);
  assert.match(screen, /loadDailyProverb/);
  assert.match(screen, /onGoToMood/);
  assert.match(screen, /tltl-btn-primary/);
  assert.match(screen, /Thỉnh chuông/);
});
