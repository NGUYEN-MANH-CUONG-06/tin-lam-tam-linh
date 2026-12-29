import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  countAuditCategories,
  describeAuditAction,
  escapeAuditCsvCell,
  filterAuditEntries,
  formatAuditFieldName,
  formatAuditResultRange,
  formatAuditTargetType,
  summarizeAuditDetails,
} from "../src/admin/auditLogAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("auditLogAdminHelpers translates actions, target types, fields, JSON details, filters, and CSV cleanly", () => {
  assert.deepEqual(describeAuditAction("CONTENT_EDITED"), {
    label: "Chỉnh sửa nội dung",
    category: "content",
    tone: "info",
  });
  assert.deepEqual(describeAuditAction("PAYMENT_ALERT_RESOLVED"), {
    label: "Đóng cảnh báo thanh toán",
    category: "commerce",
    tone: "success",
  });
  assert.deepEqual(describeAuditAction("USER_STATUS_CHANGED"), {
    label: "Đổi trạng thái tài khoản",
    category: "system",
    tone: "warning",
  });

  assert.equal(formatAuditTargetType("prayers"), "Văn khấn");
  assert.equal(formatAuditTargetType("digital_orders"), "Đơn vật phẩm");
  assert.equal(formatAuditFieldName("image_url"), "Ảnh minh họa");
  assert.equal(formatAuditFieldName("language_style"), "Văn tự");

  const editSummary = summarizeAuditDetails({
    fields: ["source", "region", "title"],
    reviewNote: "Bổ sung nguồn chính thống.",
  });
  assert.deepEqual(editSummary.fieldLabels, [
    "Nguồn tham khảo",
    "Vùng miền",
    "Tiêu đề",
  ]);
  assert.equal(editSummary.note, "Bổ sung nguồn chính thống.");
  assert.ok(editSummary.lines[0].includes("3 trường"));

  const statusSummary = summarizeAuditDetails({
    before: { editorial_status: "IN_REVIEW", active: true, verified: true },
    after: { editorial_status: "DRAFT", active: false, verified: false },
  });
  assert.ok(
    statusSummary.lines.some((l) => l.includes("Chờ duyệt → Bản nháp")),
  );
  assert.ok(statusSummary.lines.some((l) => l.includes("Bật → Tắt")));

  const notifSummary = summarizeAuditDetails({
    audience: "ALL_ACTIVE",
    recipientCount: 53,
    title: "Bảo trì",
  });
  assert.ok(notifSummary.lines[0].includes("53 tài khoản"));

  const sample = [
    {
      id: "1",
      action: "CONTENT_EDITED",
      target_type: "prayers",
      target_id: "2a65f1da-7730-4d8c-9c20-7918e5ea2646",
      details: { fields: ["title"] },
      created_at: "2026-12-16T04:24:00.000Z",
      users: { full_name: "Cường Tâm Linh" },
    },
    {
      id: "2",
      action: "ADMIN_MEMBERSHIP_GRANTED",
      target_type: "subscriptions",
      target_id: "9b11f2aa-1111-2222-3333-444455556666",
      details: { planCode: "TAM_AN_YEARLY", days: 365, note: "Đền bù sự cố" },
      created_at: "2026-12-15T10:00:00.000Z",
      users: { full_name: "Mạnh Cường" },
    },
  ];

  assert.deepEqual(countAuditCategories(sample), {
    totalVisible: 2,
    content: 1,
    commerce: 1,
    system: 0,
  });

  assert.equal(filterAuditEntries(sample, "content", "").length, 1);
  assert.equal(filterAuditEntries(sample, "ALL", "văn khấn").length, 1);
  assert.equal(filterAuditEntries(sample, "ALL", "đền bù").length, 1);
  assert.equal(filterAuditEntries(sample, "system", "").length, 0);

  assert.equal(escapeAuditCsvCell("+1+2"), "\"'+1+2\"");
  assert.equal(
    formatAuditResultRange(1, 25, 60, 25),
    "Hiển thị 1–25 / 60 bản ghi",
  );
  assert.equal(formatAuditResultRange(1, 25, 0, 0), "0 bản ghi nhật ký");
});

test("Screen 38 AdminAuditLogsPanel, AdminApp, and admin.css satisfy upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const panel = readFe("src/admin/AdminAuditLogsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    adminApp.includes('from "./AdminAuditLogsPanel"') &&
      adminApp.includes("<AdminAuditLogsPanel key={panelRefreshKey} />") &&
      adminApp.includes('section === "audit-logs" ||'),
    "AdminApp should wire AdminAuditLogsPanel cleanly",
  );

  assert.ok(
    !panel.includes("🛡️"),
    "Panel must use Lucide icons instead of shield emoji",
  );

  for (const required of [
    "admin-audit-panel",
    "admin-audit-deck",
    "admin-audit-feed",
    "admin-audit-item",
    "admin-audit-json-details",
    "describeAuditAction",
    "formatAuditTargetType",
    "summarizeAuditDetails",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminAuditLogsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-audit-panel",
    ".admin-content-deck.admin-audit-deck",
    ".admin-panel-container .admin-audit-panel .admin-audit-section",
    ".admin-audit-feed",
    ".admin-panel-container .admin-audit-panel .admin-audit-item",
    "html:not(.dark) .admin-panel-container .admin-audit-panel .admin-audit-item",
    ".admin-audit-action-pill",
    ".admin-audit-field-chip",
    ".admin-audit-note-box",
    ".admin-audit-json-details",
    ".admin-audit-json-pre",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
