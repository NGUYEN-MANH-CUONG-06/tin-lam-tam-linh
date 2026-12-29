import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DAY_DEITY_GUIDANCE,
  buildLiveExploreCards,
  buildMemorialUpcomingReminders,
  getDayDeityGuidance,
  mergeHomeReminders,
  selectUpcomingCulturalEvents,
} from "../src/data/todayHomeData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("getDayDeityGuidance provides distinct guidance for all 12 folk deities", () => {
  const deities = [
    "Thanh Long",
    "Minh Đường",
    "Thiên Hình",
    "Chu Tước",
    "Kim Quỹ",
    "Bảo Quang",
    "Bạch Hổ",
    "Ngọc Đường",
    "Thiên Lao",
    "Huyền Vũ",
    "Tư Mệnh",
    "Câu Trần",
  ];
  assert.equal(Object.keys(DAY_DEITY_GUIDANCE).length, 12);

  const summaries = new Set();
  let hoangCount = 0;
  let hacCount = 0;

  for (const name of deities) {
    const entry = getDayDeityGuidance(name);
    assert.equal(entry.name, name);
    assert.ok(entry.summary.length > 30, `expected meaningful copy for ${name}`);
    summaries.add(entry.summary);
    if (entry.nature === "Hoàng đạo") hoangCount += 1;
    if (entry.nature === "Hắc đạo") hacCount += 1;
  }

  assert.equal(summaries.size, 12, "all 12 deities must have distinct guidance text");
  assert.equal(hoangCount, 6);
  assert.equal(hacCount, 6);
  assert.equal(getDayDeityGuidance(null).name, "Bình an");
});

test("buildMemorialUpcomingReminders and mergeHomeReminders merge, filter <= 7 days, dedupe, and sort", () => {
  // 2026-10-13T10:00:00+07:00
  const nowMs = Date.parse("2026-10-13T03:00:00Z");
  const memorials = buildMemorialUpcomingReminders(
    [
      {
        id: "m1",
        fullName: "Ông Nội",
        relationship: "Nội",
        note: "",
        calendar: "LUNAR",
        day: 5,
        month: 9,
        preferLeap: false,
        shortMonth: "LAST_DAY",
        offsets: [1, 0],
        time: "08:00",
        upcoming: { date: "2026-10-15", reminders: [] },
      },
      {
        id: "m2",
        fullName: "Cụ Ngoại",
        relationship: "",
        note: "",
        calendar: "SOLAR",
        day: 30,
        month: 10,
        preferLeap: false,
        shortMonth: "LAST_DAY",
        offsets: [0],
        time: "08:00",
        upcoming: { date: "2026-10-30", reminders: [] },
      },
    ],
    nowMs,
    60,
  );

  assert.equal(memorials.length, 2);
  assert.equal(memorials[0].daysAway, 2);
  assert.equal(memorials[0].kind, "memorial");
  assert.match(memorials[0].title, /Ông Nội \(Nội\)/);

  const merged = mergeHomeReminders(
    [
      {
        id: "first:2026-10-13",
        title: "Mùng một tháng 9",
        date: new Date("2026-10-13T12:00:00"),
        daysAway: 0,
      },
      {
        id: "memorial:m1",
        title: "Duplicate memorial",
        date: new Date("2026-10-15T12:00:00"),
        daysAway: 2,
      },
      {
        id: "note:late",
        title: "Far note",
        date: new Date("2026-10-25T12:00:00"),
        daysAway: 12,
      },
    ],
    memorials,
    7,
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "first:2026-10-13");
  assert.equal(merged[0].kind, "lunar");
  assert.equal(merged[1].id, "memorial:m1");
  assert.equal(merged[1].kind, "memorial");
});

test("selectUpcomingCulturalEvents matches solar & lunar verified BE events in window", () => {
  const events = [
    {
      id: "evt-solar",
      title: "Ngày Văn hóa mẫu",
      verified: true,
      calendar: "SOLAR",
      day: 15,
      month: 10,
      region: "Toàn quốc",
    },
    {
      id: "evt-unverified",
      title: "Chưa duyệt",
      verified: false,
      calendar: "SOLAR",
      day: 14,
      month: 10,
      region: "Toàn quốc",
    },
    {
      id: "evt-far",
      title: "Xa quá 7 ngày",
      verified: true,
      calendar: "SOLAR",
      day: 29,
      month: 10,
      region: "Bắc Bộ",
    },
  ];

  const found = selectUpcomingCulturalEvents(events, new Date(2026, 9, 13, 10, 0, 0), 7);
  assert.equal(found.length, 1);
  assert.equal(found[0].eventDetailId, "api:evt-solar:2026:10:15");
  assert.equal(found[0].daysAway, 2);
  assert.equal(found[0].dateLabel, "15/10");
});

test("buildLiveExploreCards falls back cleanly when BE returns empty arrays", () => {
  const cards = buildLiveExploreCards([], []);
  assert.equal(cards.length, 3);
  assert.deepEqual(
    cards.map((c) => c.key),
    ["culture", "ritual", "zen"],
  );
  assert.ok(cards.every((c) => c.image.startsWith("/images/")));
});

test("Screen 1 components uphold header/footer/onboarding/audio contracts", () => {
  const header = readFe("src/components/AppHeader.tsx");
  assert.match(header, /dark \? <Sun className="h-4 w-4"/);
  assert.match(header, /onRegisterClick/);
  assert.match(header, /Đăng ký/);

  const guide = readFe("src/components/FirstVisitGuide.tsx");
  assert.equal(guide.includes("Ẩn hướng dẫn"), false);
  assert.match(guide, /hidden = false/);

  const footer = readFe("src/components/AppFooter.tsx");
  assert.match(footer, /Không gian thực hành/);
  assert.match(footer, /Văn hóa &amp; Đời sống/);
  assert.match(footer, /Minh bạch/);
  assert.match(footer, /Lịch Việt Nam · UTC\+7/);

  const today = readFe("src/screens/TodayScreen.tsx");
  assert.match(today, /bellTimerRef\.current/);
  assert.match(today, /audioCtxRef\.current\.state === "closed"/);
  assert.match(today, /loadDailyProverb/);
  assert.match(today, /loadCalendarEvents/);
  assert.match(today, /loadCulturePreview/);
  assert.match(today, /loadRitualPreview/);
  assert.match(today, /\/membership\/status/);
  assert.match(today, /\/images\/sanh-home\.jpg/);
  assert.equal(fs.existsSync(path.join(FE_ROOT, "public/images/sanh-home.jpg")), true);
});
