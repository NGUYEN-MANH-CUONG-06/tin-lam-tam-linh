import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NOTIFICATION_TEMPLATES,
  filterBroadcastHistory,
  formatBroadcastResultRange,
  formatNotificationAudienceInfo,
  summarizeBroadcastHistory,
  validateNotificationDraft,
} from "../src/admin/notificationAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("notificationAdminHelpers validates drafts, formats audiences, summarizes, filters, and ranges accurately", () => {
  assert.equal(NOTIFICATION_TEMPLATES.length, 3);

  assert.equal(
    formatNotificationAudienceInfo("TARGET_EMAIL").requiresConfirm,
    false,
  );
  assert.equal(
    formatNotificationAudienceInfo("ACTIVE_MEMBERS").requiresConfirm,
    true,
  );
  assert.equal(
    formatNotificationAudienceInfo("ALL_ACTIVE").shortLabel,
    "Toàn hệ thống",
  );

  const badEmail = validateNotificationDraft({
    audience: "TARGET_EMAIL",
    targetEmail: "bad-email",
    title: "Tiêu đề hợp lệ",
    message: "Nội dung đủ dài để gửi thông báo.",
  });
  assert.equal(badEmail.valid, false);
  assert.equal(badEmail.emailValid, false);

  const shortMsg = validateNotificationDraft({
    audience: "ALL_ACTIVE",
    targetEmail: "",
    title: "OK",
    message: "ngắn",
  });
  assert.equal(shortMsg.valid, false);
  assert.ok(shortMsg.titleRemaining > 0);
  assert.ok(shortMsg.messageRemaining > 0);

  const validDraft = validateNotificationDraft({
    audience: "ACTIVE_MEMBERS",
    targetEmail: "",
    title: "Cập nhật tính năng mới",
    message: "Ứng dụng vừa hoàn tất nâng cấp giao diện quản trị.",
  });
  assert.equal(validDraft.valid, true);
  assert.equal(validDraft.emailValid, true);

  const sample = [
    {
      id: "1",
      target_id: "camp-1111",
      created_at: "2026-12-29T10:00:00.000Z",
      details: {
        campaignId: "camp-1111-aaaa",
        audience: "ALL_ACTIVE",
        recipientCount: 53,
        title: "Bảo trì hệ thống",
        message: "Tạm ngưng 10 phút",
      },
      users: { full_name: "Mạnh Cường", email: "admin@example.vn" },
    },
    {
      id: "2",
      target_id: "camp-2222",
      created_at: "2026-12-20T09:00:00.000Z",
      details: {
        campaignId: "camp-2222-bbbb",
        audience: "TARGET_EMAIL",
        targetEmail: "lien@example.vn",
        recipientCount: 1,
        title: "Hỗ trợ tài khoản",
        message: "Đã mở lại truy cập",
      },
      users: { full_name: "Mạnh Cường", email: "admin@example.vn" },
    },
  ];

  assert.deepEqual(summarizeBroadcastHistory(sample), {
    visibleCount: 2,
    totalRecipients: 54,
    massBroadcastCount: 1,
    latestSentAt: "2026-12-29T10:00:00.000Z",
  });

  assert.equal(filterBroadcastHistory(sample, "ALL", "").length, 2);
  assert.equal(filterBroadcastHistory(sample, "TARGET_EMAIL", "").length, 1);
  assert.equal(filterBroadcastHistory(sample, "ALL", "camp-2222").length, 1);
  assert.equal(filterBroadcastHistory(sample, "ALL_ACTIVE", "lien@").length, 0);

  assert.equal(
    formatBroadcastResultRange(1, 20, 25, 20),
    "Hiển thị 1–20 / 25 đợt gửi",
  );
  assert.equal(formatBroadcastResultRange(1, 20, 0, 0), "0 đợt thông báo");
});

test("Screen 37 AdminNotificationsPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminNotificationsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    !panel.includes("window.confirm"),
    "Panel must replace browser window.confirm with in-app modal",
  );

  for (const required of [
    "admin-notifications-panel",
    "admin-notifications-deck",
    "admin-notifications-card",
    "admin-notif-template-chip",
    "admin-notif-scope-callout",
    "admin-notif-preview",
    "admin-notif-history-card",
    "confirmOpen",
    "Escape",
    "validateNotificationDraft",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminNotificationsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-panel-container > section.admin-notifications-panel",
    ".admin-content-deck.admin-notifications-deck",
    ".admin-notifications-card",
    "html:not(.dark) .admin-notifications-card",
    ".admin-notif-template-chip",
    ".admin-notif-scope-callout",
    ".admin-notif-preview",
    ".admin-notif-history-card",
    "html:not(.dark) .admin-notif-history-card",
    ".admin-notif-audience-pill",
    ".admin-notif-reuse-btn",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
