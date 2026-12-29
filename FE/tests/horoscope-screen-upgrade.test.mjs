import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  YEARLY_PILLARS,
  formatHoroscopeDate,
  formatHoroscopeVnd,
  formatYearlyReadingShareText,
  getQuickYears,
  isYearlyQuotaExhausted,
} from "../src/data/horoscopeScreenData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("horoscopeScreenData helpers validate pillars, quick years, quota, formatting, and share text", () => {
  assert.equal(YEARLY_PILLARS.length, 4);
  for (const pillar of YEARLY_PILLARS) {
    assert.ok(pillar.title.trim().length > 0);
    assert.ok(pillar.description.trim().length > 0);
    assert.equal(
      /\p{Extended_Pictographic}/u.test(pillar.title + pillar.description),
      false,
    );
  }

  assert.deepEqual(getQuickYears(2026), [2026, 2027]);
  assert.deepEqual(getQuickYears(1995), [2000, 2001]);
  assert.deepEqual(getQuickYears(2100), [2100]);

  const baseUsage = {
    successfulUsed: 1,
    inProgress: 0,
    successfulRemaining: 2,
    successfulLimit: 3,
    attemptsUsed: 1,
    attemptsRemaining: 4,
    providerAttemptLimit: 5,
    nextUsableAt: null,
  };
  assert.equal(isYearlyQuotaExhausted(baseUsage), false);
  assert.equal(
    isYearlyQuotaExhausted({ ...baseUsage, successfulRemaining: 0 }),
    true,
  );
  assert.equal(
    isYearlyQuotaExhausted({ ...baseUsage, attemptsRemaining: 0 }),
    true,
  );

  assert.equal(formatHoroscopeVnd(49000), "49.000đ");
  assert.equal(formatHoroscopeVnd(0), "");
  assert.equal(formatHoroscopeVnd(Number.NaN), "");

  assert.equal(formatHoroscopeDate(""), "");
  assert.equal(formatHoroscopeDate("invalid-date"), "");
  assert.ok(formatHoroscopeDate("2026-12-29T07:00:00.000Z").includes("2026"));
  assert.ok(formatHoroscopeDate("2026-12-29T07:00:00.000Z", true).includes(":"));

  const shareText = formatYearlyReadingShareText({
    id: "r1",
    year: 2027,
    sections: [
      { title: "Học tập & Công việc", body: "Tập trung hoàn thiện từng mục tiêu nhỏ." },
      { title: "Quan hệ & Gia đạo", body: "Dành thời gian lắng nghe gia đình." },
    ],
    disclaimer: "Nội dung mang tính tự suy ngẫm.",
  });
  assert.match(shareText, /Chiêm nghiệm theo năm 2027/);
  assert.match(shareText, /1\. Học tập & Công việc/);
  assert.match(shareText, /2\. Quan hệ & Gia đạo/);
  assert.match(shareText, /Nội dung mang tính tự suy ngẫm\./);
  assert.match(shareText, /Tin Lắm Tâm Linh/);
});

test("HoroscopeScreen, YearlyReading, and HoroscopeScreen.css uphold Screen 8 contracts", () => {
  const screen = readFe("src/screens/HoroscopeScreen.tsx");
  const yearly = readFe("src/components/YearlyReading.tsx");
  const css = readFe("src/styles/HoroscopeScreen.css");

  assert.equal(screen.includes("Về Trải nghiệm"), false);
  assert.equal(screen.includes("@/src/components/ui/button"), false);
  assert.equal(screen.includes("@/src/components/ui/card"), false);

  for (const required of [
    "Trải nghiệm",
    "Chiêm nghiệm theo năm",
    "tltl:commerce-updated",
    "tltl-btn-primary",
    "tltl-btn-secondary",
    "horoscope-page-title",
    "YEARLY_PILLARS",
    "onGoToMembership",
  ]) {
    assert.match(screen, new RegExp(required));
  }

  for (const required of [
    "useEffect",
    "/horoscope/yearly",
    "isYearlyQuotaExhausted",
    "formatYearlyReadingShareText",
    "getQuickYears",
    "horoscope-skeleton",
    "horoscope-quota-bar",
    "horoscope-section-card",
  ]) {
    assert.match(yearly, new RegExp(required));
  }

  assert.match(
    css,
    /\.horoscope-page-title:focus,\s*\.horoscope-page-title:focus-visible\s*\{\s*outline:\s*none;/,
  );
  assert.match(css, /\.dark\s+\.horoscope-cta-card/);
  assert.match(css, /\.dark\s+\.horoscope-input/);
  assert.match(css, /\.dark\s+\.horoscope-section-card/);
});
