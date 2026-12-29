import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PLAN_PRESETS,
  buildQuickDateOptions,
  formatDateInputValue,
  getDayCountdownLabel,
  getMatchingCulturalEventsForDate,
  parseDateInputValue,
  sortPlannedNotes,
} from "../src/data/goodDayHelpers.ts";
import { getReliableLunarDate } from "../src/data/calendarData.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("goodDayHelpers formats, validates dates, builds quick lunar milestones, matches events, and sorts plans", () => {
  const ref = new Date(2026, 11, 29); // 29/12/2026
  assert.equal(formatDateInputValue(ref), "2026-12-29");
  assert.deepEqual(
    parseDateInputValue("2026-12-29")?.day,
    29,
  );
  assert.equal(parseDateInputValue("2026-02-29"), null);
  assert.equal(parseDateInputValue("not-a-date"), null);

  assert.equal(PLAN_PRESETS.length, 5);

  const quick = buildQuickDateOptions(ref);
  assert.equal(quick.length, 4);
  const firstDayOpt = quick.find((o) => o.key === "first-day");
  const fullMoonOpt = quick.find((o) => o.key === "full-moon");
  assert.ok(firstDayOpt && fullMoonOpt);
  const firstParsed = parseDateInputValue(firstDayOpt.value);
  const fullParsed = parseDateInputValue(fullMoonOpt.value);
  assert.equal(
    getReliableLunarDate(firstParsed.day, firstParsed.month, firstParsed.year)
      .lunarDay,
    1,
  );
  assert.equal(
    getReliableLunarDate(fullParsed.day, fullParsed.month, fullParsed.year)
      .lunarDay,
    15,
  );

  assert.deepEqual(getDayCountdownLabel(29, 12, 2026, ref), {
    label: "Hôm nay",
    isPast: false,
    diffDays: 0,
  });
  assert.deepEqual(getDayCountdownLabel(30, 12, 2026, ref), {
    label: "Ngày mai",
    isPast: false,
    diffDays: 1,
  });
  assert.deepEqual(getDayCountdownLabel(27, 12, 2026, ref), {
    label: "Đã qua 2 ngày",
    isPast: true,
    diffDays: -2,
  });

  const matched = getMatchingCulturalEventsForDate(
    fullParsed.day,
    fullParsed.month,
    fullParsed.year,
    [
      {
        id: "evt-solar",
        title: "Ngày kỷ niệm mẫu",
        typeLabel: "Lễ hội",
        calendar: "SOLAR",
        day: fullParsed.day,
        month: fullParsed.month,
        verified: true,
      },
      {
        id: "evt-draft",
        title: "Chưa duyệt",
        calendar: "SOLAR",
        day: fullParsed.day,
        month: fullParsed.month,
        verified: false,
      },
    ],
  );
  assert.equal(matched.some((e) => e.title === "Ngày kỷ niệm mẫu"), true);
  assert.equal(matched.some((e) => e.title === "Chưa duyệt"), false);
  assert.equal(
    matched.some((e) => e.title.startsWith("Ngày Vọng")),
    true,
  );

  const sorted = sortPlannedNotes(
    [
      { id: "p1", title: "Cũ hơn", day: 20, month: 12, year: 2026, type: "personal", typeLabel: "", region: "", shortDesc: "", lunarDate: "" },
      { id: "p2", title: "Mới qua", day: 28, month: 12, year: 2026, type: "personal", typeLabel: "", region: "", shortDesc: "", lunarDate: "" },
      { id: "u1", title: "Xa hơn", day: 5, month: 1, year: 2027, type: "personal", typeLabel: "", region: "", shortDesc: "", lunarDate: "" },
      { id: "u2", title: "Hôm nay", day: 29, month: 12, year: 2026, type: "personal", typeLabel: "", region: "", shortDesc: "", lunarDate: "" },
    ],
    ref,
  );
  assert.deepEqual(
    sorted.upcoming.map((n) => n.id),
    ["u2", "u1"],
  );
  assert.deepEqual(
    sorted.past.map((n) => n.id),
    ["p2", "p1"],
  );
});

test("GoodDayScreen, GoodDayScreen.css, and App uphold Screen 17 contracts", () => {
  const screenSource = readFe("src/screens/GoodDayScreen.tsx");
  const cssSource = readFe("src/styles/GoodDayScreen.css");
  const appSource = readFe("src/App.tsx");

  for (const banned of [
    "đang được hoàn thiện",
    "amber-",
    "from-red-800",
    "stone-",
    "emerald-",
    "window.confirm",
    "✓ Đã lưu",
  ]) {
    assert.equal(
      screenSource.includes(banned),
      false,
      `GoodDayScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const token of [
    "getTraditionalDayDeity",
    "buildQuickDateOptions",
    "PLAN_PRESETS",
    "confirmDeleteId",
    "onGoToLogin",
    "onGoToHome",
    "goodday-facts-card",
    "goodday-hour-pill",
    "planned-note",
  ]) {
    assert.equal(
      screenSource.includes(token),
      true,
      `GoodDayScreen.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    ".goodday-facts-card",
    ".goodday-hour-pill",
    ".goodday-quick-btn",
    ".goodday-status-banner--remote",
  ]) {
    assert.equal(
      cssSource.includes(token),
      true,
      `GoodDayScreen.css missing required token: ${token}`,
    );
  }

  assert.equal(appSource.includes('"conflict"'), true);
  assert.equal(
    appSource.includes("<GoodDayScreen") &&
      appSource.includes("currentUserEmail={currentUser?.email}"),
    true,
  );
});
