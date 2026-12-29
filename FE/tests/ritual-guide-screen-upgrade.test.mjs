import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildRitualOccasionOptions,
  buildRitualRegionOptions,
  getRitualChecklistSummary,
  normalizeRitualSearch,
  selectRelatedRituals,
} from "../src/data/ritualGuideHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

function mockRitual(overrides = {}) {
  return {
    id: overrides.id ?? "r1",
    title: overrides.title ?? "Nghi lễ mẫu",
    tagOnImage: "",
    stepsCount: "3 bước",
    timeEstimate: "15 phút",
    desc: overrides.desc ?? "Mô tả ngắn",
    image: "",
    tagPill: "",
    actionText: "Xem hướng dẫn",
    occasion: overrides.occasion ?? "Rằm",
    region: overrides.region ?? "Thích ứng đa vùng",
    detail: overrides.detail,
  };
}

test("ritualGuideHelpers normalizes Vietnamese search, builds occasion/region counts, summarizes checklists, and ranks related rituals", () => {
  assert.equal(normalizeRitualSearch("  Cúng   Động   Thổ  "), "cung dong tho");

  const catalog = [
    mockRitual({ id: "a", occasion: "Rằm", region: "Thích ứng đa vùng" }),
    mockRitual({ id: "b", occasion: "Rằm", region: "Bắc Bộ" }),
    mockRitual({ id: "c", occasion: "Động thổ", region: "Nam Bộ" }),
    mockRitual({ id: "d", occasion: "Khai trương", region: "Nam Bộ" }),
  ];

  const occasions = buildRitualOccasionOptions(catalog);
  assert.equal(occasions.find((o) => o.key === "all")?.count, 4);
  assert.equal(occasions.find((o) => o.key === "Rằm")?.count, 2);
  assert.equal(occasions.find((o) => o.key === "Động thổ")?.count, 1);
  assert.equal(occasions.find((o) => o.key === "Khai trương")?.count, 1);

  const regions = buildRitualRegionOptions(catalog);
  assert.equal(regions.find((r) => r.key === "all")?.count, 4);
  assert.equal(regions.find((r) => r.key === "Nam Bộ")?.count, 2);

  const storeMap = new Map([
    [
      "tltl-ritual-checklist-an@example.com-chk-1",
      JSON.stringify(["c1", "legacy-removed"]),
    ],
  ]);
  const storage = { getItem: (key) => storeMap.get(key) ?? null };
  const withChecklist = mockRitual({
    id: "chk-1",
    detail: {
      fullTitle: "Lễ Rằm",
      subtitle: "",
      heroImage: "",
      heroCaption: "",
      heroArtCredit: "",
      meaningTitle: "",
      meaningParagraphs: [],
      meaningQuote: "",
      checklists: [
        { id: "c1", label: "Mục 1" },
        { id: "c2", label: "Mục 2" },
      ],
      safetyTip: "",
      offeringAdvice: "",
      offerings: [],
      steps: [],
      regionalDetails: [],
      fireSafetyRules: [],
      closingQuote: "",
    },
  });
  assert.deepEqual(
    getRitualChecklistSummary(withChecklist, "An@Example.COM", storage),
    { total: 2, completed: 1, status: "in-progress" },
  );

  const related = selectRelatedRituals(catalog[0], catalog, 2);
  assert.deepEqual(
    related.map((r) => r.id),
    ["b", "c"],
  );
});

test("RitualGuideScreen, RitualDetailScreen, RitualGuideScreen.css, and App uphold Screen 15 contracts", () => {
  const guideSource = readFe("src/screens/RitualGuideScreen.tsx");
  const detailSource = readFe("src/screens/RitualDetailScreen.tsx");
  const cssSource = readFe("src/styles/RitualGuideScreen.css");
  const appSource = readFe("src/App.tsx");

  for (const token of [
    "ritual-masthead",
    "useReadingBookmarks",
    "getRitualChecklistSummary",
    "animate-pulse",
    "Đã lưu",
    "Đặt lại lọc",
    "ritual-card-fallback-media",
  ]) {
    assert.equal(
      guideSource.includes(token),
      true,
      `RitualGuideScreen.tsx missing required token: ${token}`,
    );
  }
  assert.equal(guideSource.includes("hover:border-line"), false);

  for (const token of [
    "selectRelatedRituals",
    "animate-pulse",
    "onGoToAncestorAltar",
    "onGoToGoodDay",
    "onGoToZen",
    "onGoToExperience",
    "onGoToRegionalExperience",
    "Thực hành tiếp nối",
  ]) {
    assert.equal(
      detailSource.includes(token),
      true,
      `RitualDetailScreen.tsx missing required token: ${token}`,
    );
  }
  for (const banned of [
    "⛩",
    "🌊",
    "🚣",
    "const relatedRituals: RitualGuideItem[] = [];",
  ]) {
    assert.equal(
      detailSource.includes(banned),
      false,
      `RitualDetailScreen.tsx must not contain ${banned}`,
    );
  }

  assert.equal(cssSource.includes(".ritual-masthead"), true);
  assert.equal(cssSource.includes(".ritual-continuation-grid"), true);
  assert.equal(appSource.includes("onGoToCalendar={() => navigateTo(\"calendar\")}"), true);
  assert.equal(appSource.includes("currentUserEmail={displayUser?.email}"), true);
});
