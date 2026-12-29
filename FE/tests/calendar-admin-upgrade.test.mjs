import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  countCalendarSystems,
  filterAndSortCalendarRows,
  formatCalendarDateBadge,
  getCalendarRegionFilterLabel,
  getCalendarSystemFilterLabel,
  normalizeCalendarRegion,
} from "../src/admin/calendarAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("formatCalendarDateBadge formats lunar, solar, and missing dates cleanly", () => {
  assert.deepEqual(formatCalendarDateBadge("LUNAR", 1, 7), {
    isLunar: true,
    dateLabel: "01/07",
    calendarLabel: "Âm lịch",
    compactLabel: "01/07 Âm lịch",
  });
  assert.deepEqual(formatCalendarDateBadge("SOLAR", 2, 9), {
    isLunar: false,
    dateLabel: "02/09",
    calendarLabel: "Dương lịch",
    compactLabel: "02/09 Dương lịch",
  });
  assert.deepEqual(formatCalendarDateBadge("lunar", "15", "9"), {
    isLunar: true,
    dateLabel: "15/09",
    calendarLabel: "Âm lịch",
    compactLabel: "15/09 Âm lịch",
  });
  assert.deepEqual(formatCalendarDateBadge("SOLAR", null, undefined), {
    isLunar: false,
    dateLabel: "—/—",
    calendarLabel: "Dương lịch",
    compactLabel: "—/— Dương lịch",
  });
});

test("region/system normalization, labels, and counts work accurately", () => {
  assert.equal(normalizeCalendarRegion("NORTH"), "NORTH");
  assert.equal(normalizeCalendarRegion("Miền Bắc"), "NORTH");
  assert.equal(normalizeCalendarRegion("CENTRAL"), "CENTRAL");
  assert.equal(normalizeCalendarRegion("Miền Trung"), "CENTRAL");
  assert.equal(normalizeCalendarRegion("SOUTH"), "SOUTH");
  assert.equal(normalizeCalendarRegion("Miền Nam"), "SOUTH");
  assert.equal(normalizeCalendarRegion("NATIONWIDE"), "NATIONWIDE");
  assert.equal(normalizeCalendarRegion(""), "NATIONWIDE");

  assert.equal(getCalendarRegionFilterLabel("all"), "Tất cả vùng");
  assert.equal(getCalendarRegionFilterLabel("NORTH"), "Miền Bắc");
  assert.equal(getCalendarRegionFilterLabel("CENTRAL"), "Miền Trung");
  assert.equal(getCalendarRegionFilterLabel("SOUTH"), "Miền Nam");
  assert.equal(getCalendarRegionFilterLabel("NATIONWIDE"), "Toàn quốc");

  assert.equal(getCalendarSystemFilterLabel("all"), "Tất cả lịch");
  assert.equal(getCalendarSystemFilterLabel("LUNAR"), "Âm lịch");
  assert.equal(getCalendarSystemFilterLabel("SOLAR"), "Dương lịch");

  const sample = [
    { calendar: "LUNAR" },
    { calendar: "SOLAR" },
    { calendar: "lunar" },
    { calendar: "OTHER" },
  ];
  assert.deepEqual(countCalendarSystems(sample), {
    all: 4,
    lunar: 2,
    solar: 2,
  });
});

test("filterAndSortCalendarRows filters, sorts chronologically with lunar-before-solar tiebreak, and does not mutate", () => {
  const rows = [
    { title: "Quốc khánh", calendar: "SOLAR", day: 2, month: 9, region: "NATIONWIDE" },
    { title: "Hội Lim", calendar: "LUNAR", day: 13, month: 1, region: "NORTH" },
    { title: "Ngày đầu năm Dương", calendar: "SOLAR", day: 1, month: 1, region: "NATIONWIDE" },
    { title: "Tết Nguyên Đán", calendar: "LUNAR", day: 1, month: 1, region: "NATIONWIDE" },
    { title: "Lễ hội sông nước", calendar: "SOLAR", day: 10, month: 6, region: "SOUTH" },
    { title: "Sự kiện thiếu ngày", calendar: "LUNAR", day: null, month: null, region: "CENTRAL" },
  ];
  const snapshot = rows.map((r) => r.title);

  const lunarOnly = filterAndSortCalendarRows(rows, {
    calendarSystem: "LUNAR",
    region: "all",
    sortMode: "default",
  });
  assert.deepEqual(
    lunarOnly.map((r) => r.title),
    ["Hội Lim", "Tết Nguyên Đán", "Sự kiện thiếu ngày"],
  );

  const solarNationwide = filterAndSortCalendarRows(rows, {
    calendarSystem: "SOLAR",
    region: "NATIONWIDE",
    sortMode: "default",
  });
  assert.deepEqual(
    solarNationwide.map((r) => r.title),
    ["Quốc khánh", "Ngày đầu năm Dương"],
  );

  const chronological = filterAndSortCalendarRows(rows, {
    calendarSystem: "all",
    region: "all",
    sortMode: "chronological",
  });
  assert.deepEqual(
    chronological.map((r) => r.title),
    [
      "Tết Nguyên Đán",
      "Ngày đầu năm Dương",
      "Hội Lim",
      "Lễ hội sông nước",
      "Quốc khánh",
      "Sự kiện thiếu ngày",
    ],
  );

  assert.deepEqual(
    rows.map((r) => r.title),
    snapshot,
    "input rows must not be mutated",
  );
});

test("Screen 25 AdminApp and admin.css satisfy calendar admin upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!adminApp.includes("🌙"), "AdminApp.tsx should not use raw moon emoji");
  assert.ok(!adminApp.includes("☀️"), "AdminApp.tsx should not use raw sun emoji");
  assert.ok(!adminApp.includes("window.confirm"), "AdminApp.tsx should not use window.confirm");

  for (const required of [
    "is-calendar-header",
    "card-calendar-meta-row",
    "admin-calendar-subbar",
    "Hồ sơ đối chiếu sự kiện lịch",
    "formatCalendarDateBadge",
    "filterAndSortCalendarRows",
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".card-top-bar.is-calendar-header",
    ".card-calendar-meta-row",
    ".admin-calendar-subbar",
    "html:not(.dark) .admin-calendar-subbar",
    "html:not(.dark) .admin-calendar-region-select",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
