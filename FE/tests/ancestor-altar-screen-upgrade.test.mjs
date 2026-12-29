import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ANCESTOR_TRIBUTE_CATEGORY,
  ANCESTOR_TRIBUTE_SUGGESTIONS,
  formatAltarOfferingSummary,
  formatAltarShareText,
  mergeRecentAltarPrayers,
} from "../src/data/ancestorAltarData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("ancestorAltarData helpers handle suggestions, offering summary, share text, and merging", () => {
  assert.equal(ANCESTOR_TRIBUTE_CATEGORY, "Tri ân gia tiên");
  assert.equal(ANCESTOR_TRIBUTE_SUGGESTIONS.length, 4);
  for (const suggestion of ANCESTOR_TRIBUTE_SUGGESTIONS) {
    assert.ok(suggestion.label.trim().length > 0);
    assert.ok(suggestion.text.trim().length > 0);
    assert.equal(/Mùa thi|độ trì/i.test(suggestion.label + suggestion.text), false);
    assert.equal(
      /\p{Extended_Pictographic}/u.test(suggestion.label + suggestion.text),
      false,
    );
  }

  assert.equal(
    formatAltarOfferingSummary([], { STICKY_RICE: "Đĩa xôi" }),
    "Nén tâm hương thanh tịnh",
  );
  assert.equal(
    formatAltarOfferingSummary(["STICKY_RICE", "WATERMELON", "UNKNOWN"], {
      STICKY_RICE: "Đĩa xôi",
      WATERMELON: "Dưa hấu",
    }),
    "Đĩa xôi, Dưa hấu",
  );

  const shareText = formatAltarShareText({
    content: "Con kính nhớ ông bà.",
    offeringLabel: "Đĩa xôi",
  });
  assert.match(shareText, /Lời tri ân gia tiên/);
  assert.match(shareText, /Dâng kính: Đĩa xôi/);
  assert.match(shareText, /Con kính nhớ ông bà\./);
  assert.match(shareText, /Tin Lắm Tâm Linh/);

  const merged = mergeRecentAltarPrayers(
    [
      {
        id: "s1",
        content: "Lời vừa gửi",
        offeringLabel: "Nén tâm hương thanh tịnh",
        timeLabel: "14:50",
        persisted: true,
      },
    ],
    [
      { id: "w-other", category: "Bình an", content: "Không phải gia tiên", createdAt: 900 },
      { id: "w-dup", category: ANCESTOR_TRIBUTE_CATEGORY, content: "Lời vừa gửi", createdAt: 800 },
      { id: "w1", category: ANCESTOR_TRIBUTE_CATEGORY, content: "Lời cũ 1", date: "28/12/2026", createdAt: 700 },
      { id: "w2", category: ANCESTOR_TRIBUTE_CATEGORY, content: "Lời cũ 2", date: "27/12/2026", createdAt: 600 },
    ],
    2,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "s1");
  assert.equal(merged[1].id, "w1");
});

test("AncestorAltarScreen, JadeDecorationControl, useJadeDecoration, SanctuaryScene, and App uphold Screen 9 contracts", () => {
  const screen = readFe("src/screens/AncestorAltarScreen.tsx");
  const css = readFe("src/styles/AncestorAltarScreen.css");
  const control = readFe("src/components/JadeDecorationControl.tsx");
  const hook = readFe("src/hooks/useJadeDecoration.ts");
  const scene = readFe("src/components/SanctuaryScene.tsx");
  const app = readFe("src/App.tsx");

  for (const banned of [
    "window.confirm",
    "Mùa thi & Vượt khó",
    "Nếp nhà Việt",
    "Về Trải nghiệm",
    "resumeOnGesture",
  ]) {
    assert.equal(screen.includes(banned), false, `AncestorAltarScreen.tsx must not contain ${banned}`);
  }
  assert.equal(
    /disabled=\{[\s\S]{0,260}selectedCodes\.length\s*===\s*0/.test(screen),
    false,
    "Submit button must allow offering-free serene incense tributes",
  );

  for (const required of [
    "SchoolSupportNotice",
    "altar-page-title",
    "tltl-btn-primary",
    "formatAltarShareText",
    "mergeRecentAltarPrayers",
    "onGoToMembership",
    "onGoToDiary",
  ]) {
    assert.match(screen, new RegExp(required));
  }

  assert.match(
    css,
    /\.altar-page-title:focus,\s*\.altar-page-title:focus-visible\s*\{\s*outline:\s*none;/,
  );
  assert.match(hook, /tltl:commerce-updated/);
  assert.match(control, /onGoToShop/);
  assert.match(control, /Mở Cửa hàng/);
  assert.match(scene, /data-audio-toggle/);
  assert.equal(scene.includes("3D Tương tác"), false);
  assert.match(
    app,
    /<AncestorAltarScreen[\s\S]*?onGoToMembership=\{\(\) => navigateTo\("membership"\)\}[\s\S]*?onGoToDiary=\{\(\) => navigateTo\("account"\)\}[\s\S]*?savedTributes=\{userCornerData\.wishes\}/,
  );
});
