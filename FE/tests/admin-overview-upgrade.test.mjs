import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeTrendMaxValue,
  countOpenCommerceAlerts,
  formatActivationRate,
  formatTrendAxisLabel,
  formatUpdatedClock,
  formatVnd,
  getTooltipAlignClass,
  sumOverviewPendingReviews,
} from "../src/admin/adminOverviewHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("adminOverviewHelpers formats VND, activation rates, trend scaling, axis labels, and tooltips accurately", () => {
  assert.equal(formatVnd(0), "0đ");
  assert.equal(formatVnd(199000), "199.000đ");

  const emptyAct = formatActivationRate(null);
  assert.equal(emptyAct.value, "—");
  assert.equal(emptyAct.hasSample, false);

  const realAct = formatActivationRate(42.5);
  assert.equal(realAct.value, "42.5%");
  assert.equal(realAct.hasSample, true);
  assert.ok(realAct.note.includes("check-in"));

  assert.equal(computeTrendMaxValue([]), 10);
  assert.equal(computeTrendMaxValue([{ value: 3 }]), 5);
  assert.equal(computeTrendMaxValue([{ value: 12 }]), 15);
  assert.equal(computeTrendMaxValue([{ value: 140 }]), 150);

  assert.deepEqual(formatTrendAxisLabel({ date: "2026-12-29", label: "T3" }), {
    short: "T3 29/12",
    full: "T3, 29/12/2026",
  });
  assert.deepEqual(formatTrendAxisLabel({ label: "T3" }), {
    short: "T3",
    full: "T3",
  });

  assert.equal(getTooltipAlignClass(0, 7), "is-left");
  assert.equal(getTooltipAlignClass(6, 7), "is-right");
  assert.equal(getTooltipAlignClass(3, 7), "is-center");

  assert.equal(
    sumOverviewPendingReviews(
      {
        articlesAwaitingReview: 1,
        calendarEventsAwaitingReview: 2,
        xamLotsAwaitingReview: 0,
        ritualsAwaitingReview: 3,
        prayersAwaitingReview: 1,
      },
      2,
    ),
    9,
  );

  assert.equal(
    countOpenCommerceAlerts({
      environment: "production",
      days: 30,
      byEnvironment: {
        production: { paidRevenueVnd: 0, paidOrders: 0 },
        sandbox: { paidRevenueVnd: 0, paidOrders: 0 },
        legacy: { paidRevenueVnd: 0, paidOrders: 0 },
      },
      totals: {
        paidRevenueVnd: 0,
        membershipRevenueVnd: 0,
        digitalRevenueVnd: 0,
        paidOrderCount: 0,
        pendingOrderCount: 0,
        expiredOrderCount: 0,
        failedOrCancelledCount: 0,
        openAlertsCount: 2,
        openDigitalReviewsCount: 1,
        activeSubscriptionsCount: 0,
      },
      config: {
        currentSePayEnv: "sandbox",
        membershipSalesEnabled: false,
        digitalSalesEnabled: false,
      },
    }),
    3,
  );

  assert.equal(formatUpdatedClock(null), "");
  assert.match(formatUpdatedClock(new Date("2026-12-29T12:30:00Z")), /\d{2}:\d{2}/);
});

test("Screen 22 AdminApp, AdminCharts, adminService, and admin.css satisfy upgrade contracts", () => {
  const adminApp = readFe("src/admin/AdminApp.tsx");
  const adminCharts = readFe("src/admin/AdminCharts.tsx");
  const adminService = readFe("src/data/adminService.ts");
  const adminCss = readFe("src/admin/admin.css");

  assert.ok(adminService.includes("loadAdminRevenueSummary"));
  assert.ok(adminService.includes("/admin/payments/summary?"));

  for (const forbidden of ["Màu Be (Ban Ngày)", "Màu Đỏ (Ban Đêm)"]) {
    assert.ok(!adminApp.includes(forbidden), `AdminApp.tsx should not contain ${forbidden}`);
  }
  for (const required of [
    "loadAdminRevenueSummary",
    "formatActivationRate",
    "admin-command-strip",
    "admin-revenue-overview-card",
    'item.value > 0 ? "IN_REVIEW" : "all"',
    "onKeyDown",
    "activeSubscriptions",
    "verifiedLabel=",
    "unverifiedLabel=",
  ]) {
    assert.ok(adminApp.includes(required), `AdminApp.tsx should contain ${required}`);
  }

  for (const required of [
    "computeTrendMaxValue",
    "formatTrendAxisLabel",
    "getTooltipAlignClass",
    "verifiedLabel",
    "unverifiedLabel",
  ]) {
    assert.ok(adminCharts.includes(required), `AdminCharts.tsx should contain ${required}`);
  }

  for (const required of [
    "html:not(.dark) .admin-portal-badge",
    ".admin-command-strip",
    ".admin-revenue-overview-card",
    ".admin-chart-tooltip.is-left",
    ".admin-chart-tooltip.is-right",
  ]) {
    assert.ok(adminCss.includes(required), `admin.css should contain ${required}`);
  }
});
