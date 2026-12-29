import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const FE_ROOT = path.resolve(import.meta.dirname, "..");

function readFe(relPath) {
  return fs.readFileSync(path.join(FE_ROOT, relPath), "utf8");
}

test("SanctuaryScene resolves loading deadlock, depth sorting, context loss, and single bell chime", () => {
  const source = readFe("src/components/SanctuaryScene.tsx");

  assert.match(
    source,
    /if \(!sceneWasRevealed && pendingInitialModelLoads\.size === 0\)\s*\{\s*revealSceneWhenReady\(\);\s*\}/,
  );
  assert.match(source, /depthTest:\s*true/);
  assert.equal(source.includes("depthTest: false"), false);
  assert.match(source, /const handleContextLost = \(event: Event\) => \{\s*event\.preventDefault\(\);/);
  assert.match(source, /addEventListener\(\s*"webglcontextrestored"/);
  assert.equal((source.match(/playIncenseBellSound\(\)/g) ?? []).length, 2);
});

test("createDigitalDecoration guards boiled-chicken disposal and disposes all material textures", () => {
  const source = readFe("src/components/createDigitalDecoration.ts");

  assert.match(source, /"boiled-chicken"[\s\S]*?if \(group\.userData\.disposed\)/);
  assert.match(source, /value instanceof THREE\.Texture/);
  assert.match(source, /disposeReplaced\(mat\)/);
});

test("CentralSeaScene keeps boats upright, drops 16 per-lantern PointLights, and disposes water target", () => {
  const source = readFe("src/components/CentralSeaScene.tsx");

  assert.equal(source.includes("group.rotation.x = -0.4"), false);
  assert.equal(source.includes('new THREE.PointLight("#f59e0b", 1.8, 5)'), false);
  assert.match(source, /addEventListener\("webglcontextlost"/);
  assert.match(source, /renderTarget\?\.dispose\?\.\(\)/);
});

test("SouthernRiverScene disposes async GLTF loads and untracked scene resources", () => {
  const source = readFe("src/components/SouthernRiverScene.tsx");

  assert.match(source, /waterRippleGeometry\.dispose\(\)/);
  assert.match(source, /lanternReflectionTexture\.dispose\(\)/);
  assert.match(source, /disposeObjectTree\(lotusTemplate\)/);
  assert.match(source, /renderTarget\?\.dispose\?\.\(\)/);
  assert.ok((source.match(/disposeObjectTree\(gltf\.scene\)/g) ?? []).length >= 4);
});

test("SignalResultScreen uses valid seeded slug, aria target, copy error UI, and Dark Mode CSS", () => {
  const tsx = readFe("src/screens/SignalResultScreen.tsx");
  const css = readFe("src/styles/SignalResultScreen.css");

  assert.equal(tsx.includes("bai-choi-hoi-an"), false);
  assert.match(tsx, /articleId:\s*"dien-hon-chen"/);
  assert.match(tsx, /id="reflection-scroll-title"/);
  assert.match(tsx, /copyState === "error"/);
  assert.match(css, /\.dark \.signal-save-btn\s*\{/);
  assert.match(css, /\.dark \.signal-save-btn--saved\s*\{/);
});

test("MoodCheckInScreen uses study icon key and accessible radiogroup", () => {
  const source = readFe("src/screens/MoodCheckInScreen.tsx");

  assert.match(source, /\bstudy:\s*<UserCheck/);
  assert.equal(/\bself:\s*<UserCheck/.test(source), false);
  assert.match(source, /role="radiogroup"/);
  assert.match(source, /role="radio"/);
});

test("XinXamScreen guide text matches button label and index.html includes anti-FOUC theme script", () => {
  const xam = readFe("src/screens/XinXamScreen.tsx");
  const html = readFe("index.html");

  assert.equal(xam.includes("Thành tâm lắc ống xăm"), false);
  assert.match(html, /localStorage\.getItem\("tltl-theme"\)/);
});
