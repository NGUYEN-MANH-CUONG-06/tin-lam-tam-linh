import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  filterPendingRecords,
  formatFailedReposNotice,
  resolveReviewSourceStatus,
  sortPendingByNewest,
} from "../src/admin/reviewQueueHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");
const readBe = (rel) => readFileSync(path.join(__dirname, "..", "..", "BE", rel), "utf8");

test("reviewQueueHelpers classifies provenance, sorts newest first, filters records, and formats failed repo notices", () => {
  assert.equal(resolveReviewSourceStatus({ source: "https://example.org/doc" }), "has-source");
  assert.equal(
    resolveReviewSourceStatus({
      source: null,
      content: { provenance: { contentType: "GROUP_AUTHORED" } },
    }),
    "group-authored",
  );
  assert.equal(
    resolveReviewSourceStatus({
      source: "",
      content_provenance: { contentType: "GROUP_AUTHORED" },
    }),
    "group-authored",
  );
  assert.equal(
    resolveReviewSourceStatus({
      editorial_metadata: { contentType: "GROUP_AUTHORED" },
    }),
    "group-authored",
  );
  assert.equal(resolveReviewSourceStatus({ source: "http://insecure.test" }), "needs-source");
  assert.equal(resolveReviewSourceStatus({ source: null }), "needs-source");

  const sorted = sortPendingByNewest([
    { id: "old", updated_at: "2026-10-01T00:00:00Z" },
    { id: "missing" },
    { id: "new", updated_at: "2026-12-29T00:00:00Z" },
    { id: "mid", created_at: "2026-11-15T00:00:00Z" },
  ]);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ["new", "mid", "old", "missing"],
  );

  const items = [
    {
      id: "1",
      sectionId: "culture",
      sectionLabel: "Kho văn hóa",
      title: "Tết Trung thu",
      author: "Minh Anh",
      sourceStatus: "has-source",
    },
    {
      id: "2",
      sectionId: "prayers",
      sectionLabel: "Văn khấn",
      title: "Văn khấn mùng 1",
      author: "Hoàng Nam",
      sourceStatus: "needs-source",
    },
    {
      id: "3",
      sectionId: "rituals",
      sectionLabel: "Nghi lễ",
      title: "Lễ cúng rằm",
      author: "Minh Anh",
      sourceStatus: "group-authored",
    },
  ];
  assert.equal(
    filterPendingRecords(items, { category: "all", query: "minh anh", onlyNeedsSource: false }).length,
    2,
  );
  assert.equal(
    filterPendingRecords(items, { category: "all", query: "", onlyNeedsSource: true })[0].id,
    "2",
  );
  assert.equal(
    filterPendingRecords(items, { category: "prayers", query: "mùng 1", onlyNeedsSource: true }).length,
    1,
  );

  assert.equal(formatFailedReposNotice([]), "");
  assert.match(formatFailedReposNotice(["Văn khấn", "Nghi lễ"]), /Văn khấn, Nghi lễ/);
});

test("Screen 23 ReviewQueuePanel, admin.css, and BE listPrayers satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/ReviewQueuePanel.tsx");
  const css = readFe("src/admin/admin.css");
  const beAdminRepo = readBe("src/repositories/admin.repository.js");

  assert.ok(!panel.includes("&& true"), "ReviewQueuePanel should not contain redundant && true");
  assert.ok(!panel.includes("+ chưa tải được"), "ReviewQueuePanel should not break count headline");

  for (const required of [
    "resolveReviewSourceStatus",
    "sortPendingByNewest",
    "filterPendingRecords",
    "formatFailedReposNotice",
    "is-failed",
    "admin-alert-retry-btn",
    "Nhóm biên soạn",
    "Mở kho",
  ]) {
    assert.ok(panel.includes(required), `ReviewQueuePanel.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    "html:not(.dark) .admin-alert",
    ".admin-review-queue-card.is-failed",
    ".admin-source-pill.is-group",
    ".admin-queue-partial-chip",
  ]) {
    assert.ok(css.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }

  const listPrayersMatch = beAdminRepo.match(/function listPrayers[\s\S]*?\n/);
  assert.ok(listPrayersMatch, "expected listPrayers in BE admin.repository.js");
  assert.ok(listPrayersMatch[0].includes("editorial_metadata: true"));
  assert.ok(!listPrayersMatch[0].includes("content_provenance: true"));
});
