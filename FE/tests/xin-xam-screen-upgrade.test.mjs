import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  XIN_XAM_STEP2_PRINCIPLES,
  formatXamAvailabilitySummary,
  formatXamShareText,
  getTopicQuestionPrompts,
} from "../src/data/xinXamScreenData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");

test("xinXamScreenData helpers return accurate prompts, availability summaries, and share text", () => {
  assert.equal(getTopicQuestionPrompts("Công việc").length, 2);
  assert.deepEqual(getTopicQuestionPrompts("Không rõ"), getTopicQuestionPrompts("Bình an"));
  assert.equal(XIN_XAM_STEP2_PRINCIPLES.length, 3);

  assert.equal(
    formatXamAvailabilitySummary({ loading: true, error: false, count: null, available: false, topic: "Bình an" }).tone,
    "loading",
  );
  assert.equal(
    formatXamAvailabilitySummary({ loading: false, error: true, count: null, available: false, topic: "Bình an" }).tone,
    "error",
  );
  const ready = formatXamAvailabilitySummary({
    loading: false,
    error: false,
    count: 100,
    available: true,
    topic: "Bình an",
  });
  assert.equal(ready.tone, "ready");
  assert.match(ready.title, /100 thẻ/);
  assert.equal(
    formatXamAvailabilitySummary({ loading: false, error: false, count: 0, available: false, topic: "Bình an" }).tone,
    "empty",
  );

  const shareText = formatXamShareText({
    stickNumber: "08",
    topic: "Bình an",
    sealText: "THUẬN",
    poem: { line1: "Dòng một", line2: "Dòng hai", line3: "Dòng ba", line4: "Dòng bốn" },
    reflectionParagraphs: ["Một đoạn suy ngẫm."],
  });
  assert.match(shareText, /Thẻ xăm số 08 \(THUẬN\)/);
  assert.match(shareText, /Dòng một/);
  assert.match(shareText, /Một đoạn suy ngẫm\./);
});

test("XinXamScreen, XamReading, ReadingBalance, and App uphold Screen 6 contracts", () => {
  const xam = readFe("src/screens/XinXamScreen.tsx");
  const css = readFe("src/styles/XinXamScreen.css");
  const reading = readFe("src/components/XamReading.tsx");
  const balance = readFe("src/components/ReadingBalance.tsx");
  const app = readFe("src/App.tsx");

  for (const banned of [
    "Thành tâm lắc ống xăm",
    "01 •",
    "cleanXinXamInterpretationText",
    "BƯỚC 1 / 3 •",
  ]) {
    assert.equal(xam.includes(banned), false, `XinXamScreen.tsx must not contain ${banned}`);
  }

  for (const required of [
    "SchoolSupportNotice",
    "xinxam-topic-skeleton",
    "xinxam-error-box",
    "xinxam-ai-invite-card",
    "formatXamShareText",
    "tltl-btn-primary",
    "tltl-btn-secondary",
    "onGoToDiary",
    "onGoToMembership",
  ]) {
    assert.match(xam, new RegExp(required));
  }

  assert.match(css, /\.xinxam-page-title:focus,\s*\.xinxam-page-title:focus-visible\s*\{\s*outline:\s*none;/);
  assert.match(balance, /tltl:commerce-updated/);
  assert.match(balance, /onGoToMembership/);
  assert.match(reading, /tltl-btn-primary/);
  assert.match(reading, /onGoToMembership/);
  assert.match(app, /onGoToDiary=\{\(\) => navigateTo\("account"\)\}/);
  assert.match(app, /onGoToMembership=\{\(\) => navigateTo\("membership"\)\}/);
});
