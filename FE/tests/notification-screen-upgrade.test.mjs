import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyUpcomingReminder,
  countUpcomingByCategory,
  filterUpcomingReminders,
  formatDaysAwayBadge,
  getNextLunarOccurrences,
} from "../src/data/notificationScreenHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("notificationScreenHelpers classifies, filters, counts reminders and formats countdown badges", () => {
  const items = [
    { id: "first:2027-1-8", title: "Mùng một tháng 12" },
    { id: "full:2027-1-22", title: "Rằm tháng 12" },
    { id: "memorial:abc", title: "Ngày giỗ · Ông nội" },
    { id: "note:xyz:2027-1-15", title: "Ghi chú — Chuẩn bị lễ" },
    { id: "custom-1", title: "Tùy chỉnh", kind: "memorial" },
  ];

  assert.deepEqual(classifyUpcomingReminder(items[0]), {
    category: "lunar",
    label: "Sóc Vọng",
  });
  assert.deepEqual(classifyUpcomingReminder(items[1]), {
    category: "lunar",
    label: "Sóc Vọng",
  });
  assert.deepEqual(classifyUpcomingReminder(items[2]), {
    category: "memorial",
    label: "Ngày giỗ",
  });
  assert.deepEqual(classifyUpcomingReminder(items[3]), {
    category: "note",
    label: "Ghi chú cá nhân",
  });
  assert.deepEqual(classifyUpcomingReminder(items[4]), {
    category: "memorial",
    label: "Ngày giỗ",
  });

  assert.deepEqual(countUpcomingByCategory(items), {
    all: 5,
    lunar: 2,
    memorial: 2,
    note: 1,
  });
  assert.equal(filterUpcomingReminders(items, "all").length, 5);
  assert.equal(filterUpcomingReminders(items, "lunar").length, 2);
  assert.equal(filterUpcomingReminders(items, "memorial").length, 2);
  assert.equal(filterUpcomingReminders(items, "note").length, 1);

  assert.deepEqual(formatDaysAwayBadge(0), { label: "Hôm nay", tone: "accent" });
  assert.deepEqual(formatDaysAwayBadge(1), { label: "Ngày mai", tone: "gold" });
  assert.deepEqual(formatDaysAwayBadge(5), { label: "Còn 5 ngày", tone: "gold" });
  assert.deepEqual(formatDaysAwayBadge(14), { label: "Còn 14 ngày", tone: "muted" });
});

test("getNextLunarOccurrences resolves valid upcoming Mùng 1 and Rằm dates in UTC+7", () => {
  const result = getNextLunarOccurrences(new Date("2026-12-29T05:00:00Z"));
  assert.ok(result.firstDay);
  assert.ok(result.fullMoon);

  for (const [entry, prefix] of [
    [result.firstDay, "Mùng 1"],
    [result.fullMoon, "Rằm"],
  ]) {
    assert.ok(entry.daysAway >= 0 && entry.daysAway <= 35);
    assert.match(entry.shortDate, /^\d{2}\/\d{2}$/);
    assert.match(entry.displayDate, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.ok(entry.displayDate.startsWith(entry.shortDate));
    assert.ok(entry.lunarLabel.startsWith(prefix));
  }
});

test("Screen 21 NotificationScreen, MemorialPanel, styles, and App wiring satisfy upgrade contracts", () => {
  const screen = readFe("src/screens/NotificationScreen.tsx");
  const memorial = readFe("src/components/MemorialPanel.tsx");
  const memorialCss = readFe("src/styles/MemorialPanel.css");
  const notifCss = readFe("src/styles/NotificationScreen.css");
  const app = readFe("src/App.tsx");

  for (const forbidden of [
    "Quay lại Góc của tôi",
    "components/ui/card",
  ]) {
    assert.ok(
      !screen.includes(forbidden),
      `NotificationScreen.tsx should not contain ${forbidden}`,
    );
  }
  for (const forbiddenPattern of [
    /\bamber-\d{2,3}\b/,
    /\bstone-\d{2,3}\b/,
  ]) {
    assert.ok(
      !forbiddenPattern.test(screen),
      `NotificationScreen.tsx should not match Tailwind color class ${forbiddenPattern}`,
    );
  }

  for (const required of [
    'id="inbox-lunar"',
    'id="inbox-memorial"',
    "getNextLunarOccurrences",
    "classifyUpcomingReminder",
    "onGoToLogin",
    "onGoToSettings",
    "onGoToGoodDays",
    "notif-toggle-card",
    'role="status"',
  ]) {
    assert.ok(
      screen.includes(required),
      `NotificationScreen.tsx should contain ${required}`,
    );
  }

  assert.ok(!memorial.includes("window.confirm"));
  for (const required of [
    "confirmDiscard",
    'id="inbox-memorial"',
    "mem-discard-confirm",
  ]) {
    assert.ok(
      memorial.includes(required),
      `MemorialPanel.tsx should contain ${required}`,
    );
  }

  for (const forbiddenHex of ["#93212b", "#a72c2b", "#831a23", "#246341"]) {
    assert.ok(
      !memorialCss.includes(forbiddenHex),
      `MemorialPanel.css should not contain hardcoded ${forbiddenHex}`,
    );
  }
  for (const token of ["--ui-accent", "--ui-action", "--ui-success", "--ui-line"]) {
    assert.ok(
      memorialCss.includes(token),
      `MemorialPanel.css should reference ${token}`,
    );
  }
  assert.ok(notifCss.includes(".notif-toggle-card"));
  assert.ok(notifCss.includes(".notif-switch--on"));

  assert.ok(app.includes('onGoToLogin={() => navigateTo("login")}'));
  assert.ok(app.includes('onGoToSettings={() => navigateTo("settings")}'));
  assert.ok(app.includes('onGoToGoodDays={() => navigateTo("good-days")}'));
});
