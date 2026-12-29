import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LANTERN_QUICK_PROMPTS,
  formatRoyalLanternBalance,
  getRoyalLanternRequestKey,
  getWishCompanionContent,
} from "../src/data/wishScreenData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("formatRoyalLanternBalance returns accurate UI states for guest, loading, empty, and positive balance", () => {
  assert.deepEqual(formatRoyalLanternBalance(false, 2), {
    badge: "Cần đăng nhập",
    hint: "Đăng nhập để dùng Đèn Hoàng Gia trong kho. Đèn An Yên luôn miễn phí.",
    needsTopUp: false,
  });
  assert.deepEqual(formatRoyalLanternBalance(true, null), {
    badge: "Từ kho vật phẩm",
    hint: "Đèn Hoàng Gia dùng 1 lượt trong kho vật phẩm của bạn.",
    needsTopUp: false,
  });
  const empty = formatRoyalLanternBalance(true, 0);
  assert.equal(empty.badge, "Hết lượt trong kho");
  assert.equal(empty.needsTopUp, true);

  const positive = formatRoyalLanternBalance(true, 3);
  assert.equal(positive.badge, "Còn 3 lượt");
  assert.equal(positive.needsTopUp, false);
});

test("getWishCompanionContent and getRoyalLanternRequestKey align with Screen 4 assets and storage hygiene", () => {
  const journal = getWishCompanionContent("journal");
  const ephemeral = getWishCompanionContent("ephemeral");

  assert.equal(journal.image, "/images/do_paper_still_life.jpg");
  assert.equal(journal.verifiedRegistry, true);
  assert.equal(ephemeral.image, "/images/experience-hoa-dang.jpg");
  assert.equal(ephemeral.verifiedRegistry, false);
  assert.equal(LANTERN_QUICK_PROMPTS.length, 4);
  assert.equal(getRoyalLanternRequestKey("  An@Example.COM "), "tltl-royal-lantern-request:an@example.com");
});

test("WishScreen, WishScreen.css, and SouthernRiverScene enforce Screen 4 UX, BE inventory, and Design System contracts", () => {
  const wishTsx = readFe("src/screens/WishScreen.tsx");
  const wishCss = readFe("src/styles/WishScreen.css");
  const riverTsx = readFe("src/components/SouthernRiverScene.tsx");

  const bannedTokens = [
    "🕊️",
    "🏡",
    "🌟",
    "🌸",
    "🪷",
    "📖",
    "🛡",
    "♛",
    "👑",
    "🎓",
    "📚",
    "💼",
    "願",
    "安",
    "燈",
    "Trở về Hôm nay",
    "phục vụ thuyết trình nhanh",
  ];
  for (const token of bannedTokens) {
    assert.equal(wishTsx.includes(token), false, `WishScreen.tsx must not contain ${token}`);
    assert.equal(riverTsx.includes(token), false, `SouthernRiverScene.tsx must not contain ${token}`);
  }

  assert.equal((wishCss.match(/\.dark \.wish-parchment-box/g) ?? []).length, 1);
  assert.equal(wishCss.includes(".wishing-lotus-glow"), false);
  assert.equal(wishCss.includes(".wishing-silk-streamer"), false);

  assert.match(wishTsx, /tltl-btn-primary/);
  assert.match(wishTsx, /tltl-btn-secondary/);
  assert.match(wishTsx, /loadRoyalLanternCount/);
  assert.match(wishTsx, /useRoyalLantern/);
  assert.match(wishTsx, /onGoToMembership/);
  assert.match(riverTsx, /loadRoyalLanternCount/);
  assert.match(riverTsx, /LANTERN_QUICK_PROMPTS/);
  assert.match(riverTsx, /onGoToMembership/);
});
