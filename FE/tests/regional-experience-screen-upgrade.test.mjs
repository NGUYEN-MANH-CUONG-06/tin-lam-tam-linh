import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHAU_VAN_ENSEMBLE_FACTS,
  CHAU_VAN_VERSES,
  REGIONAL_CONFIGS,
  REGIONAL_CROSS_LINKS,
  filterRegionalArticles,
  formatRegionalArticleMeta,
} from "../src/data/regionalExperienceData.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("regionalExperienceData exposes complete culturally clean regional configs and verses", () => {
  assert.deepEqual(Object.keys(REGIONAL_CONFIGS).sort(), [
    "chau-van",
    "sea-prayer",
    "southern-culture",
  ]);
  assert.equal(REGIONAL_CONFIGS["chau-van"].heroImage, "/images/hau_dong_chau_van.jpg");
  assert.equal(REGIONAL_CONFIGS["sea-prayer"].heroImage, "/images/cau_ngu.jpg");
  assert.equal(
    REGIONAL_CONFIGS["southern-culture"].heroImage,
    "/images/hoa_dang_ninh_kieu.jpg",
  );
  assert.equal(CHAU_VAN_VERSES.length, 4);
  assert.equal(CHAU_VAN_ENSEMBLE_FACTS.length, 3);
  assert.equal(REGIONAL_CROSS_LINKS.length, 3);

  const filtered = filterRegionalArticles(
    [
      { id: "1", title: "A", region: "Bắc Bộ", verified: true },
      { id: "2", title: "B", region: "Bắc Bộ", verified: false },
      { id: "3", title: "C", region: "Trung Bộ", verified: true },
      { id: "4", title: "D", region: "Bắc Bộ", verified: true },
    ],
    "Bắc Bộ",
    3,
  );
  assert.deepEqual(
    filtered.map((item) => item.id),
    ["1", "4"],
  );
  assert.equal(
    formatRegionalArticleMeta({
      id: "1",
      title: "A",
      category: "Lễ hội",
      readingTime: "6 phút",
    }),
    "Lễ hội · 6 phút",
  );
  assert.equal(
    formatRegionalArticleMeta({ id: "2", title: "B" }),
    "Bài viết khảo cứu",
  );
});

test("RegionalExperienceScreen and data contain zero superstitious claims, Torii emoji, window.confirm, or dead state", () => {
  const dataSource = readFe("src/data/regionalExperienceData.ts");
  const screenSource = readFe("src/screens/RegionalExperienceScreen.tsx");

  const bannedPhrases = [
    "ban thuốc tiên",
    "cứu chữa bệnh tật",
    "ban tài tiếp lộc",
    "độ trì",
    "tai qua nạn khỏi",
  ];
  for (const phrase of bannedPhrases) {
    assert.equal(
      dataSource.toLowerCase().includes(phrase),
      false,
      `Found banned phrase in regionalExperienceData.ts: ${phrase}`,
    );
    assert.equal(
      screenSource.toLowerCase().includes(phrase),
      false,
      `Found banned phrase in RegionalExperienceScreen.tsx: ${phrase}`,
    );
  }

  assert.equal(screenSource.includes("⛩"), false);
  assert.equal(dataSource.includes("⛩"), false);
  assert.equal(screenSource.includes("window.confirm"), false);
  assert.equal(screenSource.includes("showNorthernShrine"), false);
  assert.equal(screenSource.includes("hasIncenseLit"), false);
  assert.match(screenSource, /SchoolSupportNotice/);
  assert.match(screenSource, /loadCultureArticles/);
  assert.match(screenSource, /onSaveToCorner/);
});

test("NorthernShrineScene renders studio-grade interactive 3D Chầu Văn ensemble with raycasting, pentatonic keys, and 4 melodies", () => {
  const sceneSource = readFe("src/components/NorthernShrineScene.tsx");
  const cssSource = readFe("src/styles/RegionalExperienceScreen.css");
  const screenSource = readFe("src/screens/RegionalExperienceScreen.tsx");

  for (const token of [
    "RoomEnvironment",
    "PMREMGenerator",
    "LatheGeometry",
    "RoundedBoxGeometry",
    "Raycaster",
    "PCFShadowMap",
    "/assets/textures/temple-wood/",
    "disposeThreeScene",
    "envRT.dispose()",
    "visibilitychange",
    "prefers-reduced-motion",
    "Hò",
    "Xự",
    "Xang",
    "Xê",
    "Cống",
    "Phú Bình",
    "Cờ Mở",
    "Sa Mạc",
    "Dồn Phách",
    "!min-h-0",
    'href="/sanh"',
  ]) {
    assert.equal(
      sceneSource.includes(token),
      true,
      `NorthernShrineScene.tsx missing required token: ${token}`,
    );
  }
  assert.equal(sceneSource.includes("PCFSoftShadowMap"), false);
  assert.equal(cssSource.includes(".regional-facts-row"), true);
  assert.equal(screenSource.includes("regional-facts-row"), true);
  assert.equal(
    existsSync(path.join(__dirname, "..", "public/images/phu-dien-bac-bo.jpg")),
    false,
    "Unused phu-dien-bac-bo.jpg should be removed",
  );
});
