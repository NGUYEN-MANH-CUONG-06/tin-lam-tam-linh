import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  countRitualOrigins,
  countUsableRitualChecklists,
  filterRitualRows,
  formatRitualOccasionLabel,
  getRitualChecklistFilterLabel,
  getRitualOriginFilterLabel,
  isGroupAuthoredRitualRow,
  normalizeRitualRegion,
} from "../src/admin/ritualAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("formatRitualOccasionLabel avoids duplicating Dịp and handles empty values", () => {
  assert.equal(formatRitualOccasionLabel("Dịp gia đình"), "Dịp gia đình");
  assert.equal(formatRitualOccasionLabel("Rằm"), "Dịp Rằm");
  assert.equal(formatRitualOccasionLabel("Tết Nguyên Đán"), "Tết Nguyên Đán");
  assert.equal(formatRitualOccasionLabel("Ngày giỗ"), "Ngày giỗ");
  assert.equal(formatRitualOccasionLabel("Lễ Vu Lan"), "Lễ Vu Lan");
  assert.equal(formatRitualOccasionLabel("Quanh năm"), "Quanh năm");
  assert.equal(formatRitualOccasionLabel(""), "Quanh năm");
  assert.equal(formatRitualOccasionLabel(null), "Quanh năm");
});

test("countUsableRitualChecklists matches BE checklist validity rules", () => {
  assert.equal(countUsableRitualChecklists(null), 0);
  assert.equal(countUsableRitualChecklists("invalid"), 0);
  assert.equal(countUsableRitualChecklists([]), 0);
  assert.equal(
    countUsableRitualChecklists([
      { id: "c1", label: "Hương trầm" },
      { id: "   ", label: "Bỏ qua" },
      { id: "c2", label: "   " },
      { id: "c3", label: "Hoa tươi" },
      null,
    ]),
    2,
  );
});

test("isGroupAuthoredRitualRow, countRitualOrigins, labels, and filterRitualRows work accurately without mutating", () => {
  const rows = [
    {
      occasion: "Rằm",
      region: "NORTH",
      content_provenance: { contentType: "GROUP_AUTHORED" },
      checklists: [{ id: "1", label: "Nến" }],
    },
    {
      occasion: "Tết Nguyên Đán",
      region: "NATIONWIDE",
      content_provenance: { contentType: "SOURCE_BACKED" },
      checklists: [],
    },
    {
      occasion: "Dịp gia đình",
      region: "SOUTH",
      content_provenance: { contentType: "GROUP_AUTHORED" },
      checklists: [{ id: "2", label: "Trà" }, { id: "3", label: "Hoa" }],
    },
  ];
  const snapshot = rows.map((r) => r.occasion);

  assert.equal(isGroupAuthoredRitualRow(rows[0]), true);
  assert.equal(isGroupAuthoredRitualRow(rows[1]), false);
  assert.equal(normalizeRitualRegion("Miền Trung"), "CENTRAL");
  assert.equal(getRitualOriginFilterLabel("group"), "Nhóm biên soạn");
  assert.equal(getRitualChecklistFilterLabel("missing"), "Thiếu checklist");

  assert.deepEqual(countRitualOrigins(rows), {
    all: 3,
    group: 2,
    external: 1,
  });

  assert.deepEqual(
    filterRitualRows(rows, { origin: "group", checklist: "all", region: "all" }).map((r) => r.occasion),
    ["Rằm", "Dịp gia đình"],
  );
  assert.deepEqual(
    filterRitualRows(rows, { origin: "all", checklist: "missing", region: "all" }).map((r) => r.occasion),
    ["Tết Nguyên Đán"],
  );
  assert.deepEqual(
    filterRitualRows(rows, { origin: "all", checklist: "ready", region: "SOUTH" }).map((r) => r.occasion),
    ["Dịp gia đình"],
  );

  assert.deepEqual(rows.map((r) => r.occasion), snapshot);
});

test("Screen 27 AdminApp and admin.css satisfy ritual guide upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!adminApp.includes("chu chuẩn"), "AdminApp.tsx should fix 'chu chuẩn' typo");
  assert.ok(adminApp.includes("chuẩn mực"), "AdminApp.tsx should use 'chuẩn mực'");
  assert.ok(!adminApp.includes("🏮 Dịp:"), "AdminApp.tsx should not use raw lantern emoji in ritual occasion badge");
  assert.ok(!adminApp.includes("window.confirm"), "AdminApp.tsx should not use window.confirm");

  for (const required of [
    "is-ritual-header",
    "card-ritual-meta-row",
    "admin-ritual-subbar",
    "card-ritual-check-pill",
    "card-ritual-media-pill",
    "formatRitualOccasionLabel",
    "countUsableRitualChecklists",
    "filterRitualRows",
    "isGroupAuthoredRitualRow",
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".card-top-bar.is-ritual-header",
    ".card-ritual-meta-row",
    ".card-ritual-check-pill",
    ".admin-ritual-subbar",
    "html:not(.dark) .admin-ritual-subbar",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
