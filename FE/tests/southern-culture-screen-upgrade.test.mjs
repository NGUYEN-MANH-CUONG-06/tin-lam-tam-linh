import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  REGIONAL_CROSS_LINKS,
  SOUTHERN_CULTURE_FACTS,
  SOUTHERN_FOLK_VERSES,
  SOUTHERN_HIGHLIGHTS,
  formatSouthernLanternWishContent,
} from "../src/data/regionalExperienceData.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("regionalExperienceData provides verified Southern heritage photos, facts, ca dao, and safe lantern formatting", () => {
  assert.equal(SOUTHERN_HIGHLIGHTS.length, 3);
  assert.deepEqual(
    SOUTHERN_HIGHLIGHTS.map((item) => item.image),
    [
      "/images/mieu_ba_chua_xu.jpg",
      "/images/mekong_nam_bo.jpg",
      "/images/nui_ba_den.jpg",
    ],
  );
  assert.equal(SOUTHERN_CULTURE_FACTS.length, 3);
  assert.equal(SOUTHERN_FOLK_VERSES.length, 3);

  const northLink = REGIONAL_CROSS_LINKS.find((item) => item.kind === "chau-van");
  assert.ok(northLink);
  assert.equal(northLink.description.includes("chiếu nhạc cụ Chầu văn 3D"), true);
  assert.equal(northLink.description.includes("Phủ điện Bắc Bộ 3D"), false);

  assert.equal(
    formatSouthernLanternWishContent("  Chúc gia đình bình an  ", false),
    "[Hoa đăng Nam Bộ]: Chúc gia đình bình an",
  );
  assert.equal(
    formatSouthernLanternWishContent("  Cầu an lành  ", true),
    "[Hoa đăng Nam Bộ · Đèn Hoàng Gia]: Cầu an lành",
  );
  assert.equal(
    formatSouthernLanternWishContent("a".repeat(1200), true).length <= 1000,
    true,
  );
});

test("SouthernRiverScene, RegionalExperienceScreen, and App enforce Screen 14 upgrades and backward compatibility", () => {
  const riverSource = readFe("src/components/SouthernRiverScene.tsx");
  const screenSource = readFe("src/screens/RegionalExperienceScreen.tsx");
  const appSource = readFe("src/App.tsx");

  for (const token of [
    "Toàn cảnh sông",
    "Xuồng ba lá",
    "Dòng hoa đăng",
    "visibilitychange",
    "prefers-reduced-motion",
    "!min-h-0",
    "SchoolSupportNotice",
    "onGoToLogin",
    "Đăng nhập ngay",
    "border-line",
  ]) {
    assert.equal(
      riverSource.includes(token),
      true,
      `SouthernRiverScene.tsx missing required token: ${token}`,
    );
  }
  assert.equal(riverSource.includes("&#272;"), false);

  for (const token of [
    "onGoToMembership",
    "onWishReleased",
    "SOUTHERN_CULTURE_FACTS",
    "SOUTHERN_FOLK_VERSES",
    "onGoToLogin",
    "regional-heritage-grid-3",
    "regional-southern-verse-card",
  ]) {
    assert.equal(
      screenSource.includes(token),
      true,
      `RegionalExperienceScreen.tsx missing required token: ${token}`,
    );
  }
  assert.equal(
    appSource.includes('onGoToMembership={() => navigateTo("membership")}'),
    true,
  );
});
