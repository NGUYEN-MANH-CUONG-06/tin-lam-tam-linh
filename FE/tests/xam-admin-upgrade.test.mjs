import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyXamFortune,
  countXamCatalogGroups,
  filterAndSortXamRows,
  formatXamCategoryLabel,
  formatXamCollectionLabel,
  formatXamStickLabel,
  getXamCatalogFilterLabel,
  getXamFortuneTierLabel,
  isOriginalXamRow,
} from "../src/admin/xamAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("isOriginalXamRow detects original TLTL catalog by metadata or xam_type prefix", () => {
  assert.equal(
    isOriginalXamRow({
      editorial_metadata: { systemId: "TLTL_ORIGINAL_100_V1" },
      xam_type: "anything",
    }),
    true,
  );
  assert.equal(
    isOriginalXamRow({ xam_type: "TLTL_ORIGINAL_100_V1:1.0.1-draft" }),
    true,
  );
  assert.equal(
    isOriginalXamRow({ xam_type: "CENTRAL:Bình an" }),
    false,
  );
  assert.equal(isOriginalXamRow({}), false);
});

test("formatXamCollectionLabel, formatXamCategoryLabel, and formatXamStickLabel format cleanly without duplication", () => {
  assert.equal(
    formatXamCollectionLabel("CENTRAL:Bình an"),
    "Miền Trung · Bình an",
  );
  assert.equal(
    formatXamCollectionLabel("NORTH:Công danh"),
    "Miền Bắc · Công danh",
  );
  assert.equal(
    formatXamCollectionLabel("SOUTH:Gia đạo"),
    "Miền Nam · Gia đạo",
  );
  assert.equal(
    formatXamCollectionLabel("NATIONWIDE:Chung"),
    "Toàn quốc · Chung",
  );
  assert.equal(
    formatXamCollectionLabel("TLTL_ORIGINAL_100_V1:1.0.1-draft"),
    "Nguyên tác TLTL (v1.0.1)",
  );
  assert.equal(formatXamCollectionLabel(""), "Kho truyền thống");

  assert.equal(
    formatXamCategoryLabel("Bình an", "Miền Trung · Bình an"),
    "",
  );
  assert.equal(formatXamCategoryLabel("Bình an", "Bình an"), "");
  assert.equal(
    formatXamCategoryLabel(
      "TLTL_ORIGINAL_100_V1",
      "Nguyên tác TLTL (v1.0.1)",
      { xam_type: "TLTL_ORIGINAL_100_V1:1.0.1-draft" },
    ),
    "",
  );
  assert.equal(
    formatXamCategoryLabel("Cầu tài", "Miền Nam · Gia đạo"),
    "Cầu tài",
  );

  assert.equal(formatXamStickLabel(7), "Thẻ #07");
  assert.equal(formatXamStickLabel(100), "Thẻ #100");
  assert.equal(formatXamStickLabel(null), "Thẻ #—");
});

test("classifyXamFortune maps traditional and original grades to accurate visual tiers", () => {
  for (const pos of ["Thượng Cát", "Đại Cát", "THUẬN"]) {
    assert.equal(classifyXamFortune(pos).tier, "positive");
    assert.equal(classifyXamFortune(pos).className, "fortune-top");
  }
  for (const mid of ["Bình", "Trung Bình"]) {
    assert.equal(classifyXamFortune(mid).tier, "balanced");
    assert.equal(classifyXamFortune(mid).className, "fortune-mid");
  }
  for (const low of ["Đại Hung", "Hạ Hạ", "CẨN TRỌNG", "Bất lợi"]) {
    assert.equal(classifyXamFortune(low).tier, "caution");
    assert.equal(classifyXamFortune(low).className, "fortune-low");
  }

  assert.equal(getXamCatalogFilterLabel("all"), "Tất cả bộ thẻ");
  assert.equal(getXamCatalogFilterLabel("original"), "Nguyên tác TLTL");
  assert.equal(getXamCatalogFilterLabel("traditional"), "Kho truyền thống");
  assert.equal(getXamFortuneTierLabel("all"), "Tất cả điềm");
  assert.equal(getXamFortuneTierLabel("caution"), "Hung / Hạ / Cẩn trọng");
});

test("countXamCatalogGroups and filterAndSortXamRows filter, sort by stick number, and do not mutate", () => {
  const rows = [
    {
      name: "Quẻ 8 Công việc",
      stick_number: 8,
      xam_type: "CENTRAL:Công việc",
      fortune_level: "Đại Hung",
    },
    {
      name: "Quẻ 2 Nguyên tác",
      stick_number: 2,
      xam_type: "TLTL_ORIGINAL_100_V1:1.0.1-draft",
      fortune_level: "THUẬN",
    },
    {
      name: "Quẻ 5 Bình an",
      stick_number: 5,
      xam_type: "CENTRAL:Bình an",
      fortune_level: "Bình",
    },
    {
      name: "Quẻ 1 Nguyên tác",
      stick_number: 1,
      xam_type: "TLTL_ORIGINAL_100_V1:1.0.1-draft",
      fortune_level: "CẨN TRỌNG",
    },
  ];
  const snapshot = rows.map((r) => r.name);

  assert.deepEqual(countXamCatalogGroups(rows), {
    all: 4,
    original: 2,
    traditional: 2,
  });

  const originalOnly = filterAndSortXamRows(rows, {
    catalog: "original",
    fortune: "all",
    sortMode: "default",
  });
  assert.deepEqual(
    originalOnly.map((r) => r.name),
    ["Quẻ 2 Nguyên tác", "Quẻ 1 Nguyên tác"],
  );

  const cautionOnly = filterAndSortXamRows(rows, {
    catalog: "all",
    fortune: "caution",
    sortMode: "default",
  });
  assert.deepEqual(
    cautionOnly.map((r) => r.name),
    ["Quẻ 8 Công việc", "Quẻ 1 Nguyên tác"],
  );

  const sortedByStick = filterAndSortXamRows(rows, {
    catalog: "all",
    fortune: "all",
    sortMode: "stick",
  });
  assert.deepEqual(
    sortedByStick.map((r) => r.stick_number),
    [1, 2, 5, 8],
  );

  assert.deepEqual(
    rows.map((r) => r.name),
    snapshot,
    "input rows must not be mutated",
  );
});

test("Screen 26 AdminApp and admin.css satisfy xam catalog upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!adminApp.includes("🎋"), "AdminApp.tsx should not use raw bamboo emoji");
  assert.ok(!adminApp.includes("✨"), "AdminApp.tsx should not use raw sparkle emoji");
  assert.ok(!adminApp.includes("window.confirm"), "AdminApp.tsx should not use window.confirm");

  for (const required of [
    "is-xam-header",
    "card-xam-meta-row",
    "admin-xam-subbar",
    "admin-xam-publish-trigger",
    "Hồ sơ đối chiếu thẻ xăm",
    "Nguyên tác nội bộ",
    "formatXamCollectionLabel",
    "classifyXamFortune",
    "filterAndSortXamRows",
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".card-top-bar.is-xam-header",
    ".card-xam-meta-row",
    ".admin-xam-subbar",
    ".admin-xam-publish-trigger",
    "html:not(.dark) .admin-xam-publish-trigger",
    "html:not(.dark) .admin-xam-subbar",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
