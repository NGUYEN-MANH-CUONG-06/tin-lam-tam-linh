import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyPrayerLanguage,
  countPrayerLanguages,
  extractPrayerLocator,
  filterPrayerRows,
  getPrayerLanguageFilterLabel,
  getPrayerLinkFilterLabel,
  hasLinkedRitual,
  normalizePrayerRegion,
} from "../src/admin/prayerAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("classifyPrayerLanguage normalizes raw NOM/MODERN codes and preserves rich Vietnamese labels", () => {
  assert.deepEqual(classifyPrayerLanguage("NOM"), {
    group: "han-nom",
    label: "Hán Nôm",
  });
  assert.deepEqual(classifyPrayerLanguage("HAN_NOM"), {
    group: "han-nom",
    label: "Hán Nôm",
  });
  assert.deepEqual(classifyPrayerLanguage("CLASSICAL"), {
    group: "han-nom",
    label: "Hán Nôm",
  });
  assert.deepEqual(classifyPrayerLanguage("Hán Nôm cổ"), {
    group: "han-nom",
    label: "Hán Nôm cổ",
  });
  assert.deepEqual(classifyPrayerLanguage("MODERN"), {
    group: "quoc-ngu",
    label: "Quốc ngữ chuẩn",
  });
  assert.deepEqual(classifyPrayerLanguage("Quốc ngữ chuẩn"), {
    group: "quoc-ngu",
    label: "Quốc ngữ chuẩn",
  });
  assert.deepEqual(classifyPrayerLanguage(""), {
    group: "quoc-ngu",
    label: "Quốc ngữ chuẩn",
  });
  assert.deepEqual(classifyPrayerLanguage(null), {
    group: "quoc-ngu",
    label: "Quốc ngữ chuẩn",
  });
});

test("extractPrayerLocator and hasLinkedRitual handle nested metadata and blank values", () => {
  assert.equal(
    extractPrayerLocator({ editorial_metadata: { sourceLocator: "Trang 42" } }),
    "Trang 42",
  );
  assert.equal(
    extractPrayerLocator({
      editorial_metadata: { provenance: { source_locator: "Quyển 2, mục 3" } },
    }),
    "Quyển 2, mục 3",
  );
  assert.equal(extractPrayerLocator({ editorial_metadata: {} }), "");
  assert.equal(extractPrayerLocator({}), "");

  assert.equal(hasLinkedRitual({ ritual_id: "ritual-123" }), true);
  assert.equal(hasLinkedRitual({ ritual_id: "   " }), false);
  assert.equal(hasLinkedRitual({ ritual_id: null }), false);
  assert.equal(normalizePrayerRegion("Miền Nam"), "SOUTH");
  assert.equal(getPrayerLanguageFilterLabel("han-nom"), "Hán Nôm");
  assert.equal(getPrayerLinkFilterLabel("unlinked"), "Chưa gắn nghi lễ");
});

test("countPrayerLanguages and filterPrayerRows filter accurately without mutating input", () => {
  const rows = [
    {
      title: "Bài 1",
      language_style: "NOM",
      ritual_id: "r1",
      region: "NORTH",
    },
    {
      title: "Bài 2",
      language_style: "Quốc ngữ chuẩn",
      ritual_id: null,
      region: "NATIONWIDE",
    },
    {
      title: "Bài 3",
      language_style: "HAN_NOM",
      ritual_id: "r2",
      region: "SOUTH",
    },
  ];
  const snapshot = rows.map((r) => r.title);

  assert.deepEqual(countPrayerLanguages(rows), {
    all: 3,
    quocNgu: 1,
    hanNom: 2,
  });
  assert.deepEqual(
    filterPrayerRows(rows, {
      language: "han-nom",
      link: "all",
      region: "all",
    }).map((r) => r.title),
    ["Bài 1", "Bài 3"],
  );
  assert.deepEqual(
    filterPrayerRows(rows, {
      language: "all",
      link: "unlinked",
      region: "all",
    }).map((r) => r.title),
    ["Bài 2"],
  );
  assert.deepEqual(
    filterPrayerRows(rows, {
      language: "han-nom",
      link: "linked",
      region: "SOUTH",
    }).map((r) => r.title),
    ["Bài 3"],
  );
  assert.deepEqual(rows.map((r) => r.title), snapshot);
});

test("Screen 28 AdminApp and admin.css satisfy prayer catalog upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!adminApp.includes("📜"), "AdminApp.tsx should not use raw scroll emoji");
  assert.ok(!adminApp.includes("🏮"), "AdminApp.tsx should not use raw lantern emoji");
  assert.ok(!adminApp.includes("window.confirm"), "AdminApp.tsx should not use window.confirm");

  for (const required of [
    "is-prayer-header",
    "card-prayer-meta-row",
    "admin-prayer-subbar",
    "card-prayer-link-pill",
    "card-prayer-locator-pill",
    "Hồ sơ đối chiếu văn khấn",
    "classifyPrayerLanguage",
    "filterPrayerRows",
    "hasLinkedRitual",
    "review-prayer-name",
    'data-approval={reviewSection === "prayers"',
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".card-top-bar.is-prayer-header",
    ".card-prayer-meta-row",
    ".card-prayer-link-pill",
    ".admin-prayer-subbar",
    "html:not(.dark) .admin-prayer-subbar",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
