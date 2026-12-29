import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getHumanFootPose,
  getHumanUpperPose,
} from "../src/prototypes/sanh-goc/three-gait-utils.js";

const FE_ROOT = path.resolve(import.meta.dirname, "..");

function readFe(relPath) {
  return fs.readFileSync(path.join(FE_ROOT, relPath), "utf8");
}

test("three-gait-utils bends forward when bowing and strides forward at stance start", () => {
  const bowPose = getHumanUpperPose({ kneelBlend: 1, bowAmount: 1 });
  assert.ok(bowPose.torsoLean > 0, "expected positive forward torsoLean");
  assert.ok(bowPose.headCounter < 0, "expected negative headCounter when bowing forward");

  const startStance = getHumanFootPose({ mode: "walk", phase: 0, blend: 1 });
  const lateStance = getHumanFootPose({ mode: "walk", phase: 3.5, blend: 1 });
  assert.ok(startStance.hipRotationX < 0, "expected planted foot forward (+Z) at stance start");
  assert.ok(
    lateStance.hipRotationX > startStance.hipRotationX,
    "expected planted leg to push backward during stance",
  );
});

test("sanh.html and sanh-ui.js break WebGL context-lost deadlock and avoid unnecessary audio download", () => {
  const html = readFe("sanh.html");
  const ui = readFe("src/prototypes/sanh-goc/sanh-ui.js");

  assert.match(html, /id="loaderFallback"[\s\S]*?id="saverBootBtn"/);
  assert.match(ui, /saverBootBtn\.addEventListener\('click'/);
  assert.match(ui, /window\.__SANH_SYNCED_ACCOUNT__\s*=/);
  assert.match(ui, /removeUnlockListeners\(\)/);
  assert.equal(
    /soundToggleBtn\.addEventListener\('click'[\s\S]{0,120}audio\.unlock\(\)/.test(ui),
    false,
  );
});

test("temple-audio.js deduplicates great bell synth fallback and cancels stale xam timer", () => {
  const audio = readFe("src/prototypes/sanh-goc/temple-audio.js");

  assert.match(audio, /let synthFallbackTriggered = false;/);
  assert.match(audio, /let fortuneRevealTimer = 0;/);
  assert.match(audio, /if \(fortuneRevealTimer\)\s*\{\s*clearTimeout\(fortuneRevealTimer\);/);
});

test("temple-3d.js honors saver mode, fixes animation/disposal/BFS/hit-proxy bugs", () => {
  const source = readFe("src/prototypes/sanh-goc/temple-3d.js");

  assert.match(source, /const useLightForest =\s*performanceMode === 'saver'/);
  assert.match(source, /const compactGarden =\s*performanceMode === 'saver'/);
  assert.match(source, /window\.__TEMPLE_BUDDHA_MODEL_SOURCE__ = 'procedural-saver'/);
  assert.match(source, /disposeThreeSceneResources\(model\)/);
  assert.match(source, /disposeThreeSceneResources\(gltf\.scene\)/);
  assert.match(source, /const MAX_BFS_NODES = 1200;/);
  assert.match(source, /avatar\.leftFoot\.position\.y = -0\.24;/);
  assert.equal(source.includes("avatar.leftFoot.position.y = -0.24 + leftFootPose.footLift;"), false);
  assert.match(source, /if \(blend === 0 && avatar\.kneelBlend === 0 && avatar\.bowAmount === 0\)/);
});

test("sanh.css provides 44px color swatch buttons and scrollable credits dialogs", () => {
  const css = readFe("src/prototypes/sanh-goc/sanh.css");

  assert.match(css, /\.colorOptions button\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/);
  assert.match(css, /\.credits-dialog\s*\{[^}]*overflow-y:\s*auto;/);
});
