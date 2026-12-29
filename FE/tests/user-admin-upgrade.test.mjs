import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  USER_REASON_MAX,
  USER_REASON_MIN,
  formatUserPlanLabel,
  formatUserResultRange,
  formatUserRoleInfo,
  formatUserStatusInfo,
  validateUserStatusReason,
} from "../src/admin/userAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("userAdminHelpers formats roles, statuses, plans, reason validation, and result ranges accurately", () => {
  assert.deepEqual(formatUserRoleInfo("USER"), {
    label: "Người dùng",
    tone: "user",
  });
  assert.deepEqual(formatUserRoleInfo("EDITOR"), {
    label: "Biên tập viên",
    tone: "editor",
  });
  assert.deepEqual(formatUserRoleInfo("ADMIN"), {
    label: "Quản trị viên",
    tone: "admin",
  });

  assert.deepEqual(formatUserStatusInfo("ACTIVE"), {
    label: "Hoạt động",
    tone: "active",
  });
  assert.deepEqual(formatUserStatusInfo("PENDING_EMAIL_VERIFICATION"), {
    label: "Chờ xác minh email",
    tone: "pending",
  });
  assert.deepEqual(formatUserStatusInfo("INACTIVE"), {
    label: "Tạm khóa",
    tone: "inactive",
  });
  assert.deepEqual(formatUserStatusInfo("BANNED"), {
    label: "Bị cấm",
    tone: "banned",
  });

  assert.equal(formatUserPlanLabel("TAM_AN_MONTHLY"), "Tâm An tháng");
  assert.equal(formatUserPlanLabel("TAM_AN_YEARLY"), "Tâm An năm");
  assert.equal(formatUserPlanLabel("CUSTOM", "Gói riêng"), "Gói riêng");
  assert.equal(formatUserPlanLabel(null, null), "Hội viên");

  assert.equal(USER_REASON_MIN, 8);
  assert.equal(USER_REASON_MAX, 500);

  const shortReason = validateUserStatusReason("  ngắn ");
  assert.equal(shortReason.valid, false);
  assert.equal(shortReason.length, 4);
  assert.equal(shortReason.remaining, 4);
  assert.ok(shortReason.helperText.includes("Cần thêm 4 ký tự"));

  const okReason = validateUserStatusReason("Tài khoản vi phạm quy định cộng đồng.");
  assert.equal(okReason.valid, true);
  assert.equal(okReason.remaining, 0);
  assert.ok(okReason.helperText.includes("Đủ điều kiện lưu"));

  const longReason = validateUserStatusReason("a".repeat(505));
  assert.equal(longReason.valid, false);
  assert.equal(longReason.tooLong, true);

  assert.equal(
    formatUserResultRange(1, 20, 53, 20),
    "Hiển thị 1–20 / 53 tài khoản",
  );
  assert.equal(formatUserResultRange(1, 20, 0, 0), "0 tài khoản");
});

test("Screen 36 AdminUsersPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminUsersPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  for (const required of [
    "admin-users-panel",
    "admin-users-deck",
    "admin-users-card",
    "admin-user-role-pill",
    "admin-user-status-pill",
    "admin-user-activity-pill",
    "admin-user-action-btn",
    "modalError",
    "Escape",
    "email_verified_at",
    "validateUserStatusReason",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminUsersPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-panel-container > section.admin-users-panel",
    ".admin-content-deck.admin-users-deck",
    ".admin-users-card",
    "html:not(.dark) .admin-users-card",
    ".admin-user-role-pill",
    ".admin-user-status-pill",
    ".admin-user-verified-tag",
    ".admin-user-activity-pill",
    ".admin-user-action-btn",
    "html:not(.dark) .admin-user-action-btn",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
