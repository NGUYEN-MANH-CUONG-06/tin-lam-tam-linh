import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatEmptyCreateLabel,
  formatSignalDraftCardSummary,
  formatSignalResultRange,
  getSignalHeatmapTier,
  sumSignalStatusCounts,
} from "../src/admin/signalAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("getSignalHeatmapTier classifies empty and 3 density levels accurately", () => {
  assert.equal(getSignalHeatmapTier(0), "empty");
  assert.equal(getSignalHeatmapTier(-2), "empty");
  assert.equal(getSignalHeatmapTier(1), "tier-1");
  assert.equal(getSignalHeatmapTier(2), "tier-2");
  assert.equal(getSignalHeatmapTier(3), "tier-3");
  assert.equal(getSignalHeatmapTier(10), "tier-3");
});

test("sumSignalStatusCounts, formatSignalDraftCardSummary, and formatSignalResultRange are accurate", () => {
  assert.equal(sumSignalStatusCounts(null), 0);
  assert.equal(
    sumSignalStatusCounts({
      DRAFT: 56,
      IN_REVIEW: 0,
      APPROVED: 1,
      PUBLISHED: 52,
      HIDDEN: 0,
      REVOKED: 0,
    }),
    109,
  );

  assert.equal(
    formatSignalDraftCardSummary({ DRAFT: 12, APPROVED: 0, HIDDEN: 0, REVOKED: 0 }),
    "12 bản nháp",
  );
  assert.equal(
    formatSignalDraftCardSummary({ DRAFT: 56, APPROVED: 1, HIDDEN: 2, REVOKED: 1 }),
    "56 bản nháp · 1 đã duyệt chờ công khai · 2 đã ẩn · 1 thu hồi cũ",
  );

  assert.equal(formatSignalResultRange(1, 25, 109, 25), "Hiển thị 1–25 / 109 mục");
  assert.equal(formatSignalResultRange(5, 25, 109, 9), "Hiển thị 101–109 / 109 mục");
  assert.equal(formatSignalResultRange(1, 25, 0, 0), "0 mục");
});

test("formatEmptyCreateLabel never leaks raw [all · all]", () => {
  assert.equal(
    formatEmptyCreateLabel("peaceful", "work", "An yên", "Công việc"),
    "Soạn cho [An yên · Công việc]",
  );
  assert.equal(
    formatEmptyCreateLabel("peaceful", "all", "An yên", "all"),
    "Soạn cho cảm xúc An yên",
  );
  assert.equal(
    formatEmptyCreateLabel("all", "work", "all", "Công việc"),
    "Soạn cho ngữ cảnh Công việc",
  );
  assert.equal(
    formatEmptyCreateLabel("all", "all", "all", "all"),
    "Soạn lời chiêm nghiệm mới",
  );
});

test("Screen 29 SignalAdminPanel and admin.css satisfy upgrade contracts", () => {
  const signalPanel = readFe("src/admin/SignalAdminPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!signalPanel.includes("💡"), "SignalAdminPanel.tsx should not use raw lightbulb emoji");
  assert.ok(!signalPanel.includes("🎯"), "SignalAdminPanel.tsx should not use raw target emoji");
  assert.ok(!signalPanel.includes("Soạn cho [{moodName(mood)} · {contextName(contextKey)}]"), "Empty state create label must not emit raw [all · all]");

  for (const required of [
    "!canReview &&",
    "admin-signal-heat-legend",
    "getSignalHeatmapTier",
    "formatSignalDraftCardSummary",
    "formatSignalResultRange",
    "admin-result-context-bar",
    "signal-table-kind-row",
    "Xem chi tiết",
    "tabAllCount",
  ]) {
    assert.ok(signalPanel.includes(required), `SignalAdminPanel.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".admin-content-deck.admin-signal-deck",
    ".matrix-cell-btn.is-covered.is-tier-3",
    ".admin-signal-heat-legend",
    "html:not(.dark) .matrix-cell-btn.is-covered.is-tier-3",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
