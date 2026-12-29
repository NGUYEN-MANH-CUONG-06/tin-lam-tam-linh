import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ALERT_NOTE_MAX,
  ALERT_NOTE_MIN,
  describePaymentAlertEvent,
  detectAlertOrderKind,
  formatAlertEnvironment,
  formatAlertResultRange,
  matchesAlertQuickFilter,
  validateAlertResolutionNote,
} from "../src/admin/paymentAlertHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("describePaymentAlertEvent, detectAlertOrderKind, and formatAlertEnvironment classify alerts accurately", () => {
  const voidEvent = describePaymentAlertEvent("TRANSACTION_VOID");
  assert.equal(voidEvent.badge, "Giao dịch bị hủy");
  assert.equal(voidEvent.severity, "high");

  const dupEvent = describePaymentAlertEvent("MULTIPLE_APPROVED_PAYMENTS");
  assert.equal(dupEvent.badge, "Thanh toán trùng lặp");
  assert.equal(dupEvent.severity, "high");

  const unknownEvent = describePaymentAlertEvent("CUSTOM_EVENT");
  assert.equal(unknownEvent.title, "CUSTOM_EVENT");
  assert.equal(unknownEvent.severity, "medium");

  assert.deepEqual(
    detectAlertOrderKind("DI0123456789abcdef0123456789abcd"),
    { kind: "digital", label: "Đơn vật phẩm số" },
  );
  assert.deepEqual(
    detectAlertOrderKind("0123456789abcdef0123456789abcdef"),
    { kind: "membership", label: "Đơn hội viên" },
  );
  assert.deepEqual(detectAlertOrderKind("invalid"), {
    kind: "unknown",
    label: "Đơn thanh toán",
  });

  assert.deepEqual(formatAlertEnvironment("production"), {
    label: "Thực tế",
    fullLabel: "Thực tế (Production)",
    tone: "prod",
  });
  assert.deepEqual(formatAlertEnvironment("sandbox"), {
    label: "Thử nghiệm",
    fullLabel: "Thử nghiệm (Sandbox)",
    tone: "sandbox",
  });
  assert.deepEqual(formatAlertEnvironment("staging"), {
    label: "staging",
    fullLabel: "staging",
    tone: "legacy",
  });
});

test("validateAlertResolutionNote, formatAlertResultRange, and matchesAlertQuickFilter behave accurately", () => {
  assert.equal(ALERT_NOTE_MIN, 20);
  assert.equal(ALERT_NOTE_MAX, 2000);

  const shortNote = validateAlertResolutionNote("  chưa đủ dài  ");
  assert.equal(shortNote.valid, false);
  assert.equal(shortNote.length, 11);
  assert.equal(shortNote.remaining, 9);
  assert.ok(shortNote.helperText.includes("Cần thêm 9 ký tự"));

  const okNote = validateAlertResolutionNote(
    "Đã kiểm tra biên lai trên SePay và xác nhận hoàn tất.",
  );
  assert.equal(okNote.valid, true);
  assert.equal(okNote.remaining, 0);
  assert.ok(okNote.helperText.includes("Đủ điều kiện lưu"));

  const longNote = validateAlertResolutionNote("a".repeat(2005));
  assert.equal(longNote.valid, false);
  assert.equal(longNote.tooLong, true);

  assert.equal(
    formatAlertResultRange(1, 20, 35, 20),
    "Hiển thị 1–20 / 35 cảnh báo",
  );
  assert.equal(formatAlertResultRange(1, 20, 0, 0), "0 cảnh báo");

  const sample = {
    order_id: "DI0123456789abcdef0123456789abcd",
    transaction_id: "SEPAY-TX-9988",
    event_type: "TRANSACTION_VOID",
    environment: "production",
    resolution_note: "Khách đã liên hệ hỗ trợ",
  };
  assert.equal(matchesAlertQuickFilter(sample, ""), true);
  assert.equal(matchesAlertQuickFilter(sample, "tx-9988"), true);
  assert.equal(matchesAlertQuickFilter(sample, "di0123"), true);
  assert.equal(matchesAlertQuickFilter(sample, "không tồn tại"), false);
});

test("Screen 32 AdminPaymentAlertsPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminPaymentAlertsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(
    !panel.includes("#d6d3d1"),
    "Panel must not hardcode light-mode border color #d6d3d1",
  );
  assert.ok(!panel.includes("<dl"), "Panel must not use unstyled <dl>");

  for (const required of [
    "admin-payment-alerts-panel",
    "admin-payment-alerts-deck",
    "admin-payment-alerts-callout",
    "admin-payment-alerts-empty",
    "admin-payment-alert-card",
    "describePaymentAlertEvent",
    "detectAlertOrderKind",
    "validateAlertResolutionNote",
    "formatAlertResultRange",
    "toast.",
  ]) {
    assert.ok(
      panel.includes(required),
      `AdminPaymentAlertsPanel.tsx should contain ${required}`,
    );
  }

  for (const requiredCss of [
    ".admin-payment-alerts-panel",
    ".admin-content-deck.admin-payment-alerts-deck",
    ".admin-payment-alerts-callout",
    "html:not(.dark) .admin-payment-alerts-callout",
    ".admin-panel-container .admin-payment-alerts-panel .admin-payment-alerts-section",
    ".admin-payment-alerts-empty",
    ".admin-payment-alerts-empty.is-safe",
    "html:not(.dark) .admin-payment-alerts-empty.is-safe",
    ".admin-panel-container .admin-payment-alerts-panel .admin-payment-alert-card",
    "html:not(.dark) .admin-panel-container .admin-payment-alerts-panel .admin-payment-alert-card",
    ".admin-payment-alert-meta-grid",
    ".admin-payment-alert-badge",
    ".admin-payment-alert-submit-btn",
    ".admin-payment-alert-resolution",
  ]) {
    assert.ok(
      adminCss.includes(requiredCss),
      `admin.css should contain ${requiredCss}`,
    );
  }
});
