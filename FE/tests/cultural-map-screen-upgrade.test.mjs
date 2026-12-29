import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanSpiritualRelevance,
  countHeritageByRegion,
  filterMapHeritageSites,
  formatHeritageSourceHost,
  groupHeritageByMapProvince,
  normalizeMapSearchText,
} from "../src/data/culturalMapData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("culturalMapData helpers normalize, group, count, filter post-merger provinces, and parse source URLs", () => {
  assert.equal(normalizeMapSearchText("  Quảng   Ngãi — Đảo Lý Sơn  "), "quang ngai — dao ly son");
  assert.equal(
    cleanSpiritualRelevance("Lễ hội truyền thống", "tín ngưỡng / lễ hội truyền thống / cộng đồng"),
    "Lễ hội truyền thống · tín ngưỡng · cộng đồng",
  );
  assert.equal(
    cleanSpiritualRelevance("Lễ hội truyền thống", "lễ hội truyền thống"),
    "Lễ hội truyền thống · Di sản tâm linh",
  );

  const sample = [
    {
      name: "Lễ hội Gò Đống Đa",
      category: "Lễ hội truyền thống",
      spiritual_relevance: "lịch sử",
      region: "Bắc Bộ",
      province_legacy: "Hà Nội",
      province_current: "Hà Nội",
    },
    {
      name: "Lễ hội Yên Tử",
      category: "Lễ hội truyền thống",
      spiritual_relevance: "tâm linh",
      region: "Bắc Bộ",
      province_legacy: "Quảng Ninh",
      province_current: "Quảng Ninh",
    },
    {
      name: "Nghệ thuật Bài chòi",
      category: "Di sản",
      spiritual_relevance: "dân gian",
      region: "Trung Bộ",
      province_legacy: "Quảng Nam",
      province_current: "Đà Nẵng",
    },
  ];
  const resolveProvince = (legacy) => (legacy === "Quảng Nam" ? "Quảng Nam (bản đồ)" : legacy);
  const grouped = groupHeritageByMapProvince(sample, resolveProvince);
  assert.equal(grouped["Quảng Nam (bản đồ)"].length, 1);
  assert.deepEqual(countHeritageByRegion(sample), { "Bắc Bộ": 2, "Trung Bộ": 1 });

  const filteredByMergedProvince = filterMapHeritageSites(sample, {
    regionTitle: "Trung Bộ",
    selectedMapProvince: "Quảng Nam (bản đồ)",
    searchQuery: "da nang",
    resolveProvince,
  });
  assert.equal(filteredByMergedProvince.length, 1);
  assert.equal(filteredByMergedProvince[0].name, "Nghệ thuật Bài chòi");

  assert.equal(formatHeritageSourceHost("https://www.dsvh.gov.vn/abc"), "dsvh.gov.vn");
  assert.equal(formatHeritageSourceHost("http://example.com"), "");
  assert.equal(formatHeritageSourceHost("not-a-url"), "");
});

test("CulturalMapScreen and CulturalMapScreen.css uphold Screen 11 contracts", () => {
  const screen = readFe("src/screens/CulturalMapScreen.tsx");
  const css = readFe("src/styles/CulturalMapScreen.css");

  for (const banned of [
    "geometryGaps",
    "Ba miền · Một dòng chảy",
    "trên một bản đồ",
    "@/src/components/ui/button",
    "@/src/components/ui/card",
  ]) {
    assert.equal(screen.includes(banned), false, `CulturalMapScreen.tsx must not contain ${banned}`);
  }

  for (const required of [
    "map-page-title",
    "map-archipelago-title",
    "map-search-input",
    "groupHeritageByMapProvince",
    "filterMapHeritageSites",
    "loadCultureArticles",
    "tltl-btn-primary",
    "tltl-btn-secondary",
    "Quần đảo Hoàng Sa",
    "Quần đảo Trường Sa",
    "getMapProvinceName",
  ]) {
    assert.match(screen, new RegExp(required));
  }

  assert.match(
    css,
    /\.map-page-title:focus,\s*\.map-page-title:focus-visible\s*\{\s*outline:\s*none;/,
  );
  assert.match(css, /\.dark\s+\.map-archipelago-title/);
});
