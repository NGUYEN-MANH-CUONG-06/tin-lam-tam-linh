import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  escapeCsvCell,
  formatChartDayVi,
  formatDigitalItemKind,
  formatPaymentEnvLabel,
  formatPaymentEnvShort,
  formatPaymentProviderLabel,
  formatPaymentResultRange,
  formatPaymentStatusInfo,
  summarizeSeriesSlice,
} from "../src/admin/paymentAdminHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("payment environment, provider, and item kind formatters return friendly Vietnamese labels", () => {
  assert.equal(formatPaymentEnvLabel("production"), "Thực tế (Production)");
  assert.equal(formatPaymentEnvLabel("sandbox"), "Thử nghiệm (Sandbox)");
  assert.equal(formatPaymentEnvLabel("ALL"), "Tất cả môi trường");
  assert.equal(formatPaymentEnvLabel("legacy"), "Dữ liệu cũ");

  assert.deepEqual(formatPaymentEnvShort("production"), {
    label: "Thực tế",
    tone: "prod",
  });
  assert.deepEqual(formatPaymentEnvShort("sandbox"), {
    label: "Thử nghiệm",
    tone: "sandbox",
  });
  assert.deepEqual(formatPaymentEnvShort("unknown"), {
    label: "Dữ liệu cũ",
    tone: "legacy",
  });

  assert.equal(formatPaymentProviderLabel("SEPAY"), "SePay");
  assert.equal(formatPaymentProviderLabel("vnpay"), "VNPay");
  assert.equal(formatPaymentProviderLabel("MOMO"), "MoMo");
  assert.equal(formatPaymentProviderLabel("ADMIN_MANUAL"), "Admin cấp thủ công");
  assert.equal(formatPaymentProviderLabel(""), "Hệ thống");

  assert.equal(formatDigitalItemKind("CONSUMABLE"), "Vật phẩm tiêu hao");
  assert.equal(formatDigitalItemKind("PERMANENT"), "Vật phẩm vĩnh viễn");
  assert.equal(formatDigitalItemKind("GIFT"), "Quà tặng");
  assert.equal(formatDigitalItemKind(null), "Vật phẩm số");
});

test("formatPaymentStatusInfo, formatChartDayVi, summarizeSeriesSlice, range, and CSV escaping work accurately", () => {
  assert.deepEqual(formatPaymentStatusInfo("PAID"), {
    label: "Đã thanh toán",
    tone: "paid",
  });
  assert.deepEqual(formatPaymentStatusInfo("PENDING"), {
    label: "Chờ xác nhận",
    tone: "pending",
  });
  assert.deepEqual(formatPaymentStatusInfo("FAILED"), {
    label: "Không thành công",
    tone: "danger",
  });
  assert.deepEqual(formatPaymentStatusInfo("EXPIRED"), {
    label: "Hết hạn mở thanh toán",
    tone: "muted",
  });

  assert.equal(formatChartDayVi("2026-12-16"), "16/12");
  assert.equal(formatChartDayVi("2026-01-05T00:00:00Z"), "05/01");

  const series = Array.from({ length: 10 }, (_, idx) => ({
    date: `2026-12-${String(idx + 1).padStart(2, "0")}`,
    membershipVnd: idx === 9 ? 99000 : 0,
    digitalVnd: idx === 8 ? 29000 : 0,
    totalVnd: idx === 9 ? 99000 : idx === 8 ? 29000 : 0,
    orders: idx >= 8 ? 1 : 0,
  }));
  const slice7 = summarizeSeriesSlice(series, 7);
  assert.equal(slice7.points.length, 7);
  assert.equal(slice7.points[0].label, "04/12");
  assert.equal(slice7.points[6].label, "10/12");
  assert.equal(slice7.totalVnd, 128000);
  assert.equal(slice7.totalOrders, 2);
  assert.equal(slice7.maxDailyVnd, 99000);

  const emptySlice = summarizeSeriesSlice([], 14);
  assert.equal(emptySlice.totalVnd, 0);
  assert.equal(emptySlice.maxDailyVnd, 1);

  assert.equal(
    formatPaymentResultRange(1, 20, 45, 20),
    "Hiển thị 1–20 / 45 đơn",
  );
  assert.equal(formatPaymentResultRange(1, 20, 0, 0), "0 đơn thanh toán");

  assert.equal(escapeCsvCell("=SUM(A1)"), "\"'=SUM(A1)\"");
  assert.equal(escapeCsvCell("hello \"world\""), "\"hello \"\"world\"\"\"");
  assert.equal(escapeCsvCell(null), "\"\"");
});

test("Screen 31 AdminPaymentsPanel and admin.css satisfy upgrade contracts", () => {
  const panel = readFe("src/admin/AdminPaymentsPanel.tsx");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(!panel.includes("SEPAY_ENV="), "Panel must not expose raw SEPAY_ENV=");
  assert.ok(!panel.includes("đơn PAID"), "Panel must use Vietnamese copy instead of đơn PAID");

  for (const required of [
    "admin-payments-panel",
    "admin-payments-kpi-deck",
    "admin-payment-env-tabs",
    "admin-payment-config-strip",
    "admin-payment-chart-box",
    "admin-payment-range-tabs",
    "admin-payment-chart-empty",
    "admin-payment-catalog-badge",
    "admin-payment-order-card",
    "admin-payment-status-pill",
    "admin-payment-env-pill",
    "formatPaymentEnvLabel",
    "formatPaymentProviderLabel",
    "formatDigitalItemKind",
    "formatPaymentStatusInfo",
    "summarizeSeriesSlice",
    "formatPaymentResultRange",
    "escapeCsvCell",
    "toast.",
  ]) {
    assert.ok(panel.includes(required), `AdminPaymentsPanel.tsx should contain ${required}`);
  }

  for (const requiredCss of [
    ".admin-payments-panel",
    ".admin-payments-panel .admin-payment-section.is-refreshing",
    ".admin-content-deck.admin-payments-kpi-deck",
    ".admin-payment-env-tabs",
    ".admin-payment-config-strip",
    ".admin-payment-config-pill",
    ".admin-payment-chart-box",
    ".admin-payment-range-tabs",
    ".admin-payment-chart-empty",
    ".admin-payment-catalog-badge",
    ".admin-payment-order-card",
    "html:not(.dark) .admin-panel-container .admin-payments-panel .admin-payment-order-card",
    ".admin-payment-status-pill",
    ".admin-payment-env-pill",
    ".admin-payments-panel .admin-result-context-bar",
  ]) {
    assert.ok(adminCss.includes(requiredCss), `admin.css should contain ${requiredCss}`);
  }
});
