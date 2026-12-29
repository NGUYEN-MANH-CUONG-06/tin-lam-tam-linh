import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getEventContextBridgeKind,
  getSolarTermTransitionLabel,
  matchesCalendarFilter,
} from "../src/data/calendarScreenHelpers.ts";
import { getReliableLunarDate } from "../src/data/calendarData.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("getSolarTermTransitionLabel marks only solar term transition days in Dec 2026", () => {
  const transitionDays = [];
  for (let day = 1; day <= 31; day += 1) {
    const label = getSolarTermTransitionLabel(day, 12, 2026);
    if (label) {
      transitionDays.push({ day, label });
    }
  }

  // Mỗi tháng dương lịch chỉ có 2 mốc giao tiết (Đại tuyết và Đông chí vào tháng 12)
  assert.equal(transitionDays.length, 2);
  assert.deepEqual(
    transitionDays.map((entry) => entry.label),
    ["Đại tuyết", "Đông chí"],
  );

  // Ngày 1–5/12/2026 vẫn là Tiểu tuyết nối tiếp tháng 11 nên không được lặp nhãn
  const firstDayTerm = getReliableLunarDate(1, 12, 2026).solarTerm;
  assert.equal(firstDayTerm, "Tiểu tuyết");
  assert.equal(getSolarTermTransitionLabel(1, 12, 2026), undefined);
  assert.equal(getSolarTermTransitionLabel(2, 12, 2026), undefined);
  assert.equal(getSolarTermTransitionLabel(29, 12, 2026), undefined);
});

test("matchesCalendarFilter filters custom, festival, personal, and all days accurately", () => {
  assert.equal(matchesCalendarFilter([], false, "all"), true);
  assert.equal(matchesCalendarFilter([], false, "custom"), false);
  assert.equal(matchesCalendarFilter([{ type: "custom" }], false, "custom"), true);
  assert.equal(matchesCalendarFilter([{ type: "festival" }], false, "custom"), false);
  assert.equal(matchesCalendarFilter([{ type: "festival" }], false, "festival"), true);
  assert.equal(matchesCalendarFilter([], true, "personal"), true);
  assert.equal(matchesCalendarFilter([{ type: "personal" }], false, "personal"), true);
  assert.equal(matchesCalendarFilter([{ type: "festival" }], false, "personal"), false);
});

test("getEventContextBridgeKind classifies real API event titles and types", () => {
  assert.equal(
    getEventContextBridgeKind({ type: "festival", title: "Rằm tháng Giêng" }),
    "rituals",
  );
  assert.equal(
    getEventContextBridgeKind({ type: "festival", title: "Tết Nguyên Đán" }),
    "rituals",
  );
  assert.equal(
    getEventContextBridgeKind({ type: "festival", title: "Giỗ Tổ Hùng Vương" }),
    "rituals",
  );
  assert.equal(
    getEventContextBridgeKind({ type: "custom", title: "Ngày Sóc" }),
    "rituals",
  );
  assert.equal(
    getEventContextBridgeKind({ type: "festival", title: "Lễ hội Katê" }),
    "explore",
  );
  assert.equal(
    getEventContextBridgeKind({ type: "personal", title: "Họp mặt gia đình" }),
    "home",
  );
});

test("CulturalCalendarScreen, EventDetailScreen, CulturalCalendarScreen.css, and App uphold Screen 16 contracts", () => {
  const calendarSource = readFe("src/screens/CulturalCalendarScreen.tsx");
  const detailSource = readFe("src/screens/EventDetailScreen.tsx");
  const cssSource = readFe("src/styles/CulturalCalendarScreen.css");
  const appSource = readFe("src/App.tsx");

  for (const token of [
    "getSolarTermTransitionLabel",
    "matchesCalendarFilter",
    "confirmDeleteId",
    "onGoToGoodDays",
    "onGoToCulture",
    "onGoToLogin",
    "cal-nav-btn",
    "cal-legend",
    "animate-pulse",
  ]) {
    assert.equal(
      calendarSource.includes(token),
      true,
      `CulturalCalendarScreen.tsx missing required token: ${token}`,
    );
  }

  for (const banned of ["❦", "window.confirm", "hover:border-line"]) {
    assert.equal(
      calendarSource.includes(banned),
      false,
      `CulturalCalendarScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const token of ["getEventContextBridgeKind", "animate-pulse", "cal-detail-progress"]) {
    assert.equal(
      detailSource.includes(token),
      true,
      `EventDetailScreen.tsx missing required token: ${token}`,
    );
  }

  for (const banned of [
    "⛩",
    "🌊",
    "🚣",
    "Về trang chủ Hôm nay",
    'event.id === "le-hoi-kate"',
  ]) {
    assert.equal(
      detailSource.includes(banned),
      false,
      `EventDetailScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const token of [".cal-nav-btn", ".cal-legend", ".cal-cell--dimmed", "min-height: 0"]) {
    assert.equal(
      cssSource.includes(token),
      true,
      `CulturalCalendarScreen.css missing required token: ${token}`,
    );
  }

  assert.equal(appSource.includes('onGoToLogin={() => navigateTo("login")}'), true);
});
