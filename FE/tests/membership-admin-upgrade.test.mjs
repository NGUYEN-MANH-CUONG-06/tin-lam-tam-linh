import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  defaultDaysForPlan,
  formatMembershipPlanName,
  formatMembershipProvider,
  formatMembershipResultRange,
  getMembershipRemainingBadge,
  getMembershipStatusFilterLabel,
  shouldSyncDaysOnPlanChange,
} from "../src/admin/membershipAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("formatMembershipPlanName and formatMembershipProvider return friendly Vietnamese labels", () => {
  assert.equal(formatMembershipPlanName("TAM_AN_MONTHLY"), "Tâm An tháng");
  assert.equal(formatMembershipPlanName("TAM_AN_YEARLY"), "Tâm An năm");
  assert.equal(formatMembershipPlanName("OTHER", "Gói thử nghiệm"), "Gói thử nghiệm");
  assert.equal(formatMembershipPlanName(null, null), "Gói hội viên");

  assert.equal(formatMembershipProvider("ADMIN_MANUAL"), "Admin cấp thủ công");
  assert.equal(formatMembershipProvider("sepay"), "SePay");
  assert.equal(formatMembershipProvider("VNPAY"), "VNPay");
  assert.equal(formatMembershipProvider(null), "Hệ thống");
});

test("defaultDaysForPlan and shouldSyncDaysOnPlanChange protect custom day inputs", () => {
  assert.equal(defaultDaysForPlan("TAM_AN_MONTHLY"), 30);
  assert.equal(defaultDaysForPlan("TAM_AN_YEARLY"), 365);

  assert.equal(shouldSyncDaysOnPlanChange("30", "TAM_AN_MONTHLY"), true);
  assert.equal(shouldSyncDaysOnPlanChange("365", "TAM_AN_YEARLY"), true);
  assert.equal(shouldSyncDaysOnPlanChange("", "TAM_AN_MONTHLY"), true);
  assert.equal(shouldSyncDaysOnPlanChange("14", "TAM_AN_MONTHLY"), false);
});

test("getMembershipRemainingBadge, formatMembershipResultRange, and status labels work accurately", () => {
  const now = new Date("2026-12-29T00:00:00.000Z");

  assert.deepEqual(
    getMembershipRemainingBadge("ACTIVE", "2027-01-20T00:00:00.000Z", now),
    { label: "Còn 22 ngày", tone: "ok" },
  );
  assert.deepEqual(
    getMembershipRemainingBadge("ACTIVE", "2027-01-03T00:00:00.000Z", now),
    { label: "Còn 5 ngày", tone: "soon" },
  );
  assert.deepEqual(
    getMembershipRemainingBadge("ACTIVE", "2026-12-20T00:00:00.000Z", now),
    { label: "Đã quá hạn", tone: "expired" },
  );
  assert.equal(
    getMembershipRemainingBadge("EXPIRED", "2026-12-20T00:00:00.000Z", now),
    null,
  );
  assert.equal(
    getMembershipRemainingBadge("CANCELLED", "2027-01-20T00:00:00.000Z", now),
    null,
  );

  assert.equal(
    formatMembershipResultRange(1, 20, 45, 20),
    "Hiển thị 1–20 / 45 hội viên",
  );
  assert.equal(formatMembershipResultRange(1, 20, 0, 0), "0 hội viên");
  assert.equal(getMembershipStatusFilterLabel("ALL"), "Tất cả trạng thái");
  assert.equal(getMembershipStatusFilterLabel("ACTIVE"), "Đang hiệu lực");
});

test("Screen 30 AdminMembershipsPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminMembershipsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!panel.includes("${result.planCode}"), "Notice must not leak raw plan code");

  for (const required of [
    "admin-memberships-panel",
    "admin-memberships-deck",
    "formatMembershipPlanName",
    "formatMembershipProvider",
    "getMembershipRemainingBadge",
    "shouldSyncDaysOnPlanChange",
    "admin-membership-preset-chip",
    "cancelError",
    "Escape",
    "toast.",
  ]) {
    assert.ok(panel.includes(required), `AdminMembershipsPanel.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".admin-panel-container > section.admin-memberships-panel",
    ".admin-content-deck.admin-memberships-deck",
    ".admin-membership-card",
    "html:not(.dark) .admin-membership-card",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
