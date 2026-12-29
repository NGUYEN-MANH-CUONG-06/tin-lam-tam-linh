import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GRATITUDE_CATEGORY,
  GRATITUDE_MAX_CHARS,
  GRATITUDE_PROMPTS,
  countSavedGratitudeWishes,
  getGratitudeLampCaption,
} from "../src/data/gratitudeData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("gratitudeData helpers count matching wishes and expose prompts cleanly", () => {
  assert.equal(GRATITUDE_CATEGORY, "Tri ân & Tưởng niệm");
  assert.equal(GRATITUDE_MAX_CHARS, 500);
  assert.equal(GRATITUDE_PROMPTS.length, 4);
  assert.equal(
    countSavedGratitudeWishes([
      { category: "Tri ân & Tưởng niệm" },
      { category: "Bình an" },
      { category: "Tri ân & Tưởng niệm" },
      { category: "Tri ân gia tiên" },
    ]),
    2,
  );
  assert.equal(getGratitudeLampCaption(false), "Một nén hương lòng · Tĩnh tâm");
  assert.equal(getGratitudeLampCaption(true), "Tâm đăng đang tỏa ấm");
});

test("GratitudeScreen artwork, UX, BE idempotency, and App wiring uphold Screen 5 contracts", () => {
  assert.equal(fs.existsSync(path.join(FE_ROOT, "public/images/gratitude-tam-dang.jpg")), true);

  const tsx = readFe("src/screens/GratitudeScreen.tsx");
  const css = readFe("src/styles/GratitudeScreen.css");
  const app = readFe("src/App.tsx");

  for (const banned of [
    "/images/ancestor_portrait.jpg",
    "🕯️",
    "🕊️",
    "✨",
    "恩",
    "vô vi",
    "Vô vi",
    "6000",
    "gratitude-seal-badge",
    "gratitude-btn-sheen",
  ]) {
    assert.equal(tsx.includes(banned), false, `GratitudeScreen.tsx must not contain ${banned}`);
  }

  assert.equal(css.includes("gratitude-sheen"), false);
  assert.equal(css.includes("gratitude-seal-badge"), false);

  assert.match(tsx, /<img[\s\S]*?\/images\/gratitude-tam-dang\.jpg/);
  assert.match(tsx, /SchoolSupportNotice/);
  assert.match(tsx, /submitLockRef/);
  assert.match(tsx, /crypto\.randomUUID\(\)/);
  assert.match(tsx, /onGoToDiary/);
  assert.match(tsx, /onBackToHome/);
  assert.match(tsx, /tltl-btn-primary/);
  assert.match(tsx, /tltl-btn-secondary/);

  assert.match(app, /pendingGratitude/);
  assert.match(app, /savedGratitudeCount=/);
  assert.match(app, /onDraftChange=\{rememberGratitude\}/);
  assert.match(app, /initialSaveMode=/);
  assert.match(app, /initialRequestId=/);
});
