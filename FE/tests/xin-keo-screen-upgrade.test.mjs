import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  KEO_TOPICS,
  formatKeoSessionDate,
  formatKeoShareText,
  getKeoTopicPrompts,
  parseKeoSessionQuestion,
} from "../src/data/xinKeoScreenData.ts";

const FE_ROOT = path.resolve(import.meta.dirname, "..");
const BE_ROOT = path.resolve(FE_ROOT, "..", "BE");
const readFe = (rel) => fs.readFileSync(path.join(FE_ROOT, rel), "utf8");
const readBe = (rel) => fs.readFileSync(path.join(BE_ROOT, rel), "utf8");

test("xinKeoScreenData helpers match BE TOPIC_GUIDANCE labels and handle edge cases", () => {
  const beService = readBe("src/services/xin-keo.service.js");
  assert.equal(KEO_TOPICS.length, 4);
  for (const topic of KEO_TOPICS) {
    assert.equal(
      beService.includes(`"${topic.label}"`),
      true,
      `BE TOPIC_GUIDANCE must include ${topic.label}`,
    );
    const prompts = getKeoTopicPrompts(topic.id);
    assert.equal(prompts.length, 2);
    for (const prompt of prompts) {
      assert.ok(prompt.label.trim().length > 0);
      assert.ok(prompt.wish.trim().length > 0);
      assert.equal(/\p{Extended_Pictographic}/u.test(prompt.label + prompt.wish), false);
    }
  }

  assert.deepEqual(getKeoTopicPrompts("unknown"), getKeoTopicPrompts("binhan"));

  assert.deepEqual(
    parseKeoSessionQuestion(
      "Chủ đề: Công việc & Sự nghiệp\nMong muốn: Dòng một\nDòng hai",
    ),
    {
      topicId: "congviec",
      topicLabel: "Công việc & Sự nghiệp",
      wish: "Dòng một\nDòng hai",
    },
  );
  assert.deepEqual(parseKeoSessionQuestion("Không đúng định dạng"), {
    topicId: "binhan",
    topicLabel: "Bình an & Tâm trí",
    wish: "",
  });

  const shareText = formatKeoShareText({
    topicLabel: "Bình an & Tâm trí",
    wish: "Mong lòng an định hơn.",
    cast: {
      throwNumber: 2,
      title: "Nhất Âm Nhất Dương",
      subTitle: "Một Ngửa (Âm) • Một Úp (Dương)",
      statusLabel: "Một âm · Một dương",
      guidance: "Cân nhắc từ nhiều phía.",
      proverb: {
        id: "p1",
        content: "Có công mài sắt, có ngày nên kim.",
        meaning: "Kiên trì sẽ đạt kết quả.",
        category: "chung",
        source: { name: "Kho tàng", url: "https://example.com", license: "CC" },
        verified: true,
      },
    },
  });
  assert.match(shareText, /Xin keo âm dương — Lượt 2\/3/);
  assert.match(shareText, /Nhất Âm Nhất Dương/);
  assert.match(shareText, /Mong lòng an định hơn\./);
  assert.match(shareText, /Có công mài sắt, có ngày nên kim\./);

  assert.equal(formatKeoSessionDate(""), "");
  assert.equal(formatKeoSessionDate("not-a-date"), "");
  assert.ok(formatKeoSessionDate("2026-12-29T07:00:00.000Z").length > 0);
});

test("XinKeoScreen, XinKeoScreen.css, reflectionService, and App uphold Screen 7 contracts", () => {
  const screen = readFe("src/screens/XinKeoScreen.tsx");
  const css = readFe("src/styles/XinKeoScreen.css");
  const service = readFe("src/data/reflectionService.ts");
  const app = readFe("src/App.tsx");

  for (const banned of [
    "卦",
    "cleanKeoInterpretationText",
    "KHỞI TÂM TỊNH NIỆM",
    "KHAI TÂM ĐỊNH TRÍ",
    "KIẾN THỨC DÂN GIAN •",
  ]) {
    assert.equal(screen.includes(banned), false, `XinKeoScreen.tsx must not contain ${banned}`);
  }

  for (const required of [
    "SchoolSupportNotice",
    "loadXinKeoSessions",
    "soundOn",
    "formatKeoShareText",
    "onGoToMembership",
    "tltl-btn-primary",
    "tltl-btn-secondary",
    "CrescentKeoPiece",
    "anim-keo-toss-left",
    "anim-keo-toss-right",
    "keo-settled-left",
    "keo-settled-right",
  ]) {
    assert.match(screen, new RegExp(required));
  }

  assert.match(css, /\.xinkeo-page-title:focus,\s*\.xinkeo-page-title:focus-visible\s*\{\s*outline:\s*none;/);
  assert.match(css, /\.dark\s+\.xinkeo-seal-stamp/);
  assert.match(service, /export function loadXinKeoSessions/);
  assert.match(
    app,
    /<XinKeoScreen[\s\S]*?onGoToMembership=\{\(\) => navigateTo\("membership"\)\}/,
  );
});
