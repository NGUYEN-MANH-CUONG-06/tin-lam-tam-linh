import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildMoodBreakdown,
  computeJourneySummary,
  filterJourneySignals,
  normalizeJourneySearch,
} from "../src/data/moodJourneyHelpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const readFe = (rel) => readFileSync(path.join(__dirname, "..", rel), "utf8");

test("moodJourneyHelpers normalizes Vietnamese queries, summarizes entries, filters, and builds mood breakdown", () => {
  assert.equal(normalizeJourneySearch("  Bình   An  Đời  "), "binh an doi");

  const sample = [
    {
      id: "1",
      signalId: "s1",
      mood: "Bình an",
      date: "28/12/2026",
      poemLine1: "Chén trà ấm lòng",
      poemLine2: "Gió thoảng hiên nhà",
      journal: "Một chiều nhẹ nhõm",
      actionTitle: "Đi bộ chậm",
      starred: true,
    },
    {
      id: "2",
      signalId: "s2",
      mood: "Bình an",
      date: "27/12/2026",
      poemLine1: "Mây trôi lững lờ",
      poemLine2: "Lòng tựa mặt hồ",
      starred: false,
    },
    {
      id: "3",
      signalId: "s3",
      mood: "Mệt mỏi",
      date: "26/12/2026",
      poemLine1: "Nghỉ tay một chút",
      poemLine2: "Ngày mai lại sáng",
      journal: "Cần ngủ sớm",
      starred: true,
    },
  ];

  assert.deepEqual(computeJourneySummary(sample), {
    total: 3,
    withJournal: 2,
    starredCount: 2,
    topMood: "Bình an",
  });

  assert.deepEqual(
    filterJourneySignals(sample, { mood: "Bình an" }).map((x) => x.id),
    ["1", "2"],
  );
  assert.deepEqual(
    filterJourneySignals(sample, { onlyStarred: true }).map((x) => x.id),
    ["1", "3"],
  );
  assert.deepEqual(
    filterJourneySignals(sample, { query: "chen tra" }).map((x) => x.id),
    ["1"],
  );
  assert.deepEqual(
    filterJourneySignals(sample, { query: "ngu som" }).map((x) => x.id),
    ["3"],
  );

  assert.deepEqual(
    buildMoodBreakdown(
      [
        { mood: "Mệt mỏi", count: 1 },
        { mood: "Bình an", count: 3 },
        { mood: "Lo lắng", count: 0 },
      ],
      4,
    ),
    [
      { mood: "Bình an", count: 3, percent: 75 },
      { mood: "Mệt mỏi", count: 1, percent: 25 },
    ],
  );
});

test("MoodJourneyScreen, MoodHistoryPanel, MoodJourneyScreen.css, AppSectionSidebar, and App uphold Screen 19 contracts", () => {
  const journeySource = readFe("src/screens/MoodJourneyScreen.tsx");
  const historySource = readFe("src/components/MoodHistoryPanel.tsx");
  const cssSource = readFe("src/styles/MoodJourneyScreen.css");
  const sidebarSource = readFe("src/components/AppSectionSidebar.tsx");
  const appSource = readFe("src/App.tsx");

  for (const banned of ["記", "text-amber-200", "window.confirm"]) {
    assert.equal(
      journeySource.includes(banned),
      false,
      `MoodJourneyScreen.tsx should not contain: ${banned}`,
    );
  }

  for (const token of [
    "journey-guest-card",
    "journey-stat-card",
    "journey-toolbar",
    "computeJourneySummary",
    "filterJourneySignals",
    "confirmDeleteId",
    "onGoToLogin",
    "onToggleFavorite",
    "onDeleteSignal",
  ]) {
    assert.equal(
      journeySource.includes(token),
      true,
      `MoodJourneyScreen.tsx missing required token: ${token}`,
    );
  }

  for (const token of [
    "buildMoodBreakdown",
    "journey-mood-bar-fill",
    "animate-pulse",
    "onGoToLogin",
  ]) {
    assert.equal(
      historySource.includes(token),
      true,
      `MoodHistoryPanel.tsx missing required token: ${token}`,
    );
  }

  assert.equal(cssSource.includes(".journey-seal-badge"), false);
  assert.equal(cssSource.includes(".journey-mood-bar-fill"), true);

  assert.equal(sidebarSource.includes("Đăng nhập tài khoản"), true);
  assert.equal(sidebarSource.includes('(user?.name || "A")'), false);

  assert.equal(
    appSource.includes('onToggleFavorite={(id) => handleToggleFavorite("signals", id)}'),
    true,
  );
  assert.equal(appSource.includes("onDeleteSignal={handleDeleteSignal}"), true);
});
