import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatContentResultRange,
  getContentFilterLabel,
  getPublicVisibilityStatus,
} from "../src/admin/contentCardPresentation.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("contentCardPresentation helpers report accurate public visibility, result range, and filter labels", () => {
  assert.deepEqual(
    getPublicVisibilityStatus({ editorial_status: "DRAFT", active: true }),
    { label: "Chưa công khai", variant: "hidden" },
  );
  assert.deepEqual(
    getPublicVisibilityStatus({ editorial_status: "IN_REVIEW", active: true }),
    { label: "Chưa công khai", variant: "hidden" },
  );
  assert.deepEqual(
    getPublicVisibilityStatus({ editorial_status: "PUBLISHED", active: true }),
    { label: "Đang công khai", variant: "published" },
  );
  assert.deepEqual(
    getPublicVisibilityStatus({ editorial_status: "HIDDEN", active: false }),
    { label: "Đã ẩn", variant: "hidden" },
  );

  assert.equal(formatContentResultRange(1, 25, 507, 25), "Hiển thị 1–25 / 507 mục");
  assert.equal(formatContentResultRange(21, 25, 507, 7), "Hiển thị 501–507 / 507 mục");
  assert.equal(formatContentResultRange(1, 25, 0, 0), "0 mục");

  assert.equal(getContentFilterLabel("all"), "Tất cả");
  assert.equal(getContentFilterLabel("DRAFT"), "Bản nháp");
  assert.equal(getContentFilterLabel("IN_REVIEW"), "Chờ duyệt");
  assert.equal(getContentFilterLabel("APPROVED"), "Đã duyệt");
  assert.equal(getContentFilterLabel("PUBLISHED"), "Đang công khai");
  assert.equal(getContentFilterLabel("HIDDEN"), "Đã ẩn");
  assert.equal(getContentFilterLabel("REVOKED"), "Đã thu hồi");
  assert.equal(getContentFilterLabel("needs_source"), "Chưa có URL nguồn");
});

test("Screen 24 AdminApp, AdminCharts, and admin.css satisfy content library upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCharts = readFe("src/admin/AdminCharts.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!adminApp.includes("window.confirm"), "AdminApp.tsx should not use window.confirm");
  for (const required of [
    "applyContentFilter",
    "getPublicVisibilityStatus",
    "formatContentResultRange",
    "confirmPublishXam",
    "Nhóm biên soạn",
    'contentStats.statuses.REVOKED > 0 || activeFilter === "REVOKED"',
    "admin-result-context-bar",
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  const deckIdx = adminCharts.indexOf("ContentSectionAnalyticsDeck");
  assert.ok(deckIdx >= 0);
  assert.ok(adminCharts.slice(deckIdx).includes('unit="mục"'));

  for (const requiredCss of [
    "html:not(.dark) .deck-progress",
    "flex-wrap: wrap;",
    "text-overflow: ellipsis;",
    ".admin-result-context-bar",
    ".admin-xam-publish-confirm",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
