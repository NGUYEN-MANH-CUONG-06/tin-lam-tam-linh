import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CENTRAL_SEA_FACTS,
  REGIONAL_CONFIGS,
  formatSeaPrayerWishContent,
} from "../src/data/regionalExperienceData.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("regionalExperienceData provides accurate Central Sea attribution, facts, and safe wish formatting", () => {
  assert.equal(CENTRAL_SEA_FACTS.length, 3);
  assert.equal(
    REGIONAL_CONFIGS["sea-prayer"].heroCredit.includes("Wikimedia"),
    false,
    "cau_ngu.jpg folk illustration must not claim Wikimedia photo attribution",
  );

  const formatted = formatSeaPrayerWishContent(
    "Cầu cho người thân nơi xa",
    "  Chúc gia đình luôn bình an  ",
  );
  assert.equal(
    formatted,
    "[Lời cầu ra biển · Cầu cho người thân nơi xa]: Chúc gia đình luôn bình an",
  );

  const longFormatted = formatSeaPrayerWishContent(
    "Cầu tâm an tĩnh tại",
    "a".repeat(1200),
  );
  assert.equal(longFormatted.length <= 1000, true);
});

test("CentralSeaScene exposes all 3 camera presets, wish-lantern release, audio coordination, and preserves audit-wave4 invariants", () => {
  const sceneSource = readFe("src/components/CentralSeaScene.tsx");
  const cssSource = readFe("src/styles/RegionalExperienceScreen.css");
  const screenSource = readFe("src/screens/RegionalExperienceScreen.tsx");

  for (const token of [
    "Toàn cảnh",
    "Thuyền vạn chài",
    "Thuyền thúng",
    "releaseSignal",
    "onStartSceneSound",
    "PCFShadowMap",
    "/models/pink-lotus.glb",
    "visibilitychange",
    "prefers-reduced-motion",
    "!min-h-0",
    "renderTarget?.dispose?.()",
  ]) {
    assert.equal(
      sceneSource.includes(token),
      true,
      `CentralSeaScene.tsx missing required token: ${token}`,
    );
  }
  assert.equal(sceneSource.includes("PCFSoftShadowMap"), false);
  assert.equal(sceneSource.includes("group.rotation.x = -0.4"), false);
  assert.equal(
    sceneSource.includes('new THREE.PointLight("#f59e0b", 1.8, 5)'),
    false,
  );
  assert.match(sceneSource, /addEventListener\("webglcontextlost"/);

  assert.equal(cssSource.includes(".regional-audio-info"), true);
  assert.equal(cssSource.includes(".regional-facts-grid-3"), true);
  assert.equal(screenSource.includes("releaseSignal={seaReleaseCount}"), true);
  assert.equal(
    screenSource.includes("onStartSceneSound={stopAudioSynthesizer}"),
    true,
  );
});
