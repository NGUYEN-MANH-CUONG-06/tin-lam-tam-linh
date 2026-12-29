import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  countArticlesByCategory,
  countArticlesByRegion,
  filterCultureArticles,
  formatCultureCatalogCountLabel,
  normalizeCultureSearchText,
} from "../src/data/cultureScreenData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("cultureScreenData helpers normalize Vietnamese text, filter, count, and format catalog counts", () => {
  assert.equal(
    normalizeCultureSearchText("  Đền   Hùng — Đất Tổ  "),
    "den hung — dat to",
  );

  const sample = [
    {
      title: "Giỗ Tổ Hùng Vương",
      subtitle: "Cội nguồn",
      excerpt: "Tín ngưỡng thờ cúng Hùng Vương tại Phú Thọ",
      region: "Bắc Bộ",
      category: "Lễ hội truyền thống",
    },
    {
      title: "Lễ hội Cầu ngư",
      subtitle: "Miền biển",
      excerpt: "Nét đẹp văn hóa vùng duyên hải",
      region: "Trung Bộ",
      category: "Lễ hội truyền thống",
    },
    {
      title: "Tục uống trà sen",
      subtitle: "Nếp xưa",
      excerpt: "Sự tinh tế trong sinh hoạt thường ngày",
      region: "Bắc Bộ",
      category: "Sinh hoạt văn hóa",
    },
  ];

  const byQuery = filterCultureArticles(sample, {
    region: "all",
    category: "all",
    searchQuery: "den hung",
  });
  assert.equal(byQuery.length, 0);

  const byAccentless = filterCultureArticles(sample, {
    region: "all",
    category: "all",
    searchQuery: "gio to",
  });
  assert.equal(byAccentless.length, 1);
  assert.equal(byAccentless[0].region, "Bắc Bộ");

  const regionCounts = countArticlesByRegion(sample, {
    category: "Lễ hội truyền thống",
    searchQuery: "",
  });
  assert.equal(regionCounts.all, 2);
  assert.equal(regionCounts["Bắc Bộ"], 1);
  assert.equal(regionCounts["Trung Bộ"], 1);
  assert.equal(regionCounts["Nam Bộ"], 0);

  const categoryCounts = countArticlesByCategory(sample, {
    region: "Bắc Bộ",
    searchQuery: "",
  });
  assert.equal(categoryCounts.all, 2);
  assert.equal(categoryCounts["Lễ hội truyền thống"], 1);
  assert.equal(categoryCounts["Sinh hoạt văn hóa"], 1);

  assert.equal(
    formatCultureCatalogCountLabel(17, true),
    "17 bài viết khác (cùng 1 chuyên đề nổi bật phía trên)",
  );
  assert.equal(formatCultureCatalogCountLabel(18, false), "18 bài viết");
});

test("CultureScreen, CultureScreen.css, and App uphold Screen 10 contracts", () => {
  const screen = readFe("src/screens/CultureScreen.tsx");
  const css = readFe("src/styles/CultureScreen.css");
  const app = readFe("src/App.tsx");

  for (const banned of [
    "KHO TÀNG TRI THỨC",
    "CÂU CHUYỆN VĂN HÓA VIỆT",
    "NGUYÊN TẮC BIÊN TẬP & BẢO TỒN DI SẢN",
    "RegionKey",
    "CultureCategoryKey",
    "bg-amber-600/90",
  ]) {
    assert.equal(screen.includes(banned), false, `CultureScreen.tsx must not contain ${banned}`);
  }

  for (const required of [
    "culture-page-title",
    "culture-featured-card",
    "culture-article-card",
    "culture-filter-chip",
    "culture-skeleton",
    "onGoToCultureMap",
    "formatCultureCatalogCountLabel",
    "Xóa từ khóa tìm kiếm",
    "UnverifiedImage",
    "canShowArticleImage",
  ]) {
    assert.match(screen, new RegExp(required));
  }

  assert.match(
    css,
    /\.culture-page-title:focus,\s*\.culture-page-title:focus-visible\s*\{\s*outline:\s*none;/,
  );
  assert.match(css, /\.dark\s+\.culture-article-card:hover/);
  assert.match(css, /\.dark\s+\.culture-skeleton/);
  assert.match(
    app,
    /<CultureScreen[\s\S]*?onGoToCultureMap=\{\(\) => navigateTo\("culture-map"\)\}/,
  );
});
