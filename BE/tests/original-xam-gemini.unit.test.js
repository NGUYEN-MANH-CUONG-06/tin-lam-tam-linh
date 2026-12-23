const test = require("node:test");
const assert = require("node:assert/strict");
const dataset = require("../data/xin-xam/tltl-original-100-v1.json");
const { generateInterpretation, interpretFortune, buildOriginalFortuneContext, validateOriginalInterpretation, ORIGINAL_XAM_SYSTEM_ID } = require("../src/services/fortune-interpretation.service");

function makeFortune(reviewStatus = "APPROVED") {
  const row = dataset.records[0];
  return {
    id: "original-card-1",
    xam_type: `${dataset.systemId}:${dataset.datasetVersion}`,
    name: row.title,
    stick_number: row.id,
    fortune_level: row.grade,
    poem: row.poem,
    meaning: row.centralMeaning,
    advice: row.practicalAdvice.join(" "),
    source: null,
    verified: true,
    editorial_metadata: {
      systemId: ORIGINAL_XAM_SYSTEM_ID,
      datasetVersion: dataset.datasetVersion,
      contentType: row.contentType,
      contentVersion: row.contentVersion,
      reviewStatus,
      humanApproved: reviewStatus === "APPROVED",
      centralMeaning: row.centralMeaning,
      symbols: row.symbols,
      symbolicExplanations: row.symbolicExplanations,
      topics: row.topics,
      interpretationGuidance: row.interpretationGuidance,
      cautions: row.cautions,
      practicalAdvice: row.practicalAdvice,
    },
  };
}

test("original Gemini context carries editorial content and explicitly denies a traditional-source claim", () => {
  const fortune = makeFortune();
  const context = buildOriginalFortuneContext(fortune, "Câu hỏi mẫu", "work");
  assert.equal(context.fortune.stickNumber, 1);
  assert.equal(context.fortune.poem, fortune.poem);
  assert.equal(context.fortune.centralMeaning, fortune.meaning);
  assert.equal(context.fortune.grade, fortune.fortune_level);
  assert.equal(context.question, "Câu hỏi mẫu");
  assert.match(context.instruction, /không phải văn bản Quan Âm, kinh văn hay tư liệu cổ/);
  assert.deepEqual(context.sourceRefs, ["fortune:original-card-1"]);
});

test("Gemini interpretation refuses original content before human approval", async () => {
  await assert.rejects(interpretFortune({
    userId: "original-draft-user",
    drawId: "original-draft-draw",
    question: "Câu hỏi thử",
    topic: "work",
    fortune: makeFortune("DRAFT"),
    cacheValue: async () => null,
    saveValue: async () => {},
    generate: async () => { throw new Error("must not call model for a draft"); },
  }), { code: "FORTUNE_NOT_VERIFIED" });
});

test("original interpretation rejects a conflicting quẻ number from the model", () => {
  const valid = {
    status: "SUCCESS",
    summary: "Quẻ số 1 gợi một khởi đầu cần được chăm sóc.",
    traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
    symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
    contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
    practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
    cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
    sourceRefs: ["fortune:original-card-1"],
  };
  const fortune = makeFortune();
  const refs = new Set(["fortune:original-card-1"]);
  assert.equal(validateOriginalInterpretation(valid, fortune, refs)?.status, "SUCCESS");
  assert.equal(validateOriginalInterpretation({ ...valid, summary: "Quẻ số 2 gợi một khởi đầu cần được chăm sóc." }, fortune, refs), null);
  assert.equal(validateOriginalInterpretation({ ...valid, stickNumber: 2 }, fortune, refs), null);
  assert.equal(validateOriginalInterpretation({ ...valid, grade: "CẨN TRỌNG" }, fortune, refs), null);
  assert.equal(validateOriginalInterpretation({ ...valid, poem: "Bài thơ do model tự tạo" }, fortune, refs), null);
});

test("structured Gemini response validation keeps the original quẻ number", async () => {
  const fortune = makeFortune();
  const allowedSourceRefs = new Set(["fortune:original-card-1"]);
  const response = {
    status: "SUCCESS",
    summary: "Quẻ số 1 gợi một khởi đầu cần được chăm sóc.",
    traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
    symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
    contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
    practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
    cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
    sourceRefs: ["fortune:original-card-1"],
  };
  const result = await generateInterpretation({
    apiKey: "unit-test-key",
    model: "unit-test-model",
    prompt: "context",
    allowedSourceRefs,
    validate: (value, refs) => validateOriginalInterpretation(value, fortune, refs),
    generateContentImpl: async () => ({ text: JSON.stringify(response) }),
  });
  assert.equal(result.status, "SUCCESS");
  await assert.rejects(generateInterpretation({
    apiKey: "unit-test-key",
    model: "unit-test-model",
    prompt: "context",
    allowedSourceRefs,
    validate: (value, refs) => validateOriginalInterpretation(value, fortune, refs),
    generateContentImpl: async () => ({ text: JSON.stringify({ ...response, summary: "Quẻ số 2 gợi một khởi đầu cần được chăm sóc." }) }),
  }), { code: "GEMINI_INVALID_RESPONSE" });
});

test("approved original interpretation sends full context and versions cache by question", async () => {
  const fortune = makeFortune();
  const saved = [];
  let prompt;
  const generate = async ({ prompt: request }) => {
    prompt = JSON.parse(request);
    return {
      status: "SUCCESS",
      summary: "Một góc nhìn có điều kiện dựa trên dữ liệu của quẻ.",
      traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
      symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
      contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
      practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
      cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
      sourceRefs: ["fortune:original-card-1"],
      model: "test-model",
    };
  };
  const common = {
    userId: "original-approved-user",
    question: "Câu hỏi đầu tiên",
    topic: "work",
    fortune,
    cacheValue: async () => null,
    saveValue: async (value) => saved.push(JSON.parse(value)),
    generate,
  };
  await interpretFortune({ ...common, drawId: "original-draw-a" });
  const firstHash = saved[0].contextHash;
  assert.equal(prompt.fortune.systemId, ORIGINAL_XAM_SYSTEM_ID);
  assert.equal(prompt.fortune.title, fortune.name);
  assert.deepEqual(prompt.fortune.symbolicExplanations, fortune.editorial_metadata.symbolicExplanations);
  assert.deepEqual(prompt.fortune.cautions, fortune.editorial_metadata.cautions);
  assert.equal(prompt.topic, "work");
  await interpretFortune({ ...common, drawId: "original-draw-b", question: "Câu hỏi khác" });
  assert.notEqual(saved[1].contextHash, firstHash);
});

test("concurrent questions on the same draw do not share a Gemini interpretation", async () => {
  const fortune = makeFortune();
  let calls = 0;
  const saved = [];
  const response = {
    status: "SUCCESS",
    summary: "Một góc nhìn có điều kiện dựa trên dữ liệu của quẻ.",
    traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
    symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
    contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
    practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
    cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
    sourceRefs: ["fortune:original-card-1"],
    model: "test-model",
  };
  const common = {
    userId: "original-parallel-user",
    drawId: "original-parallel-draw",
    topic: "work",
    fortune,
    cacheValue: async () => null,
    saveValue: async (value) => saved.push(JSON.parse(value)),
    generate: async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return response;
    },
  };
  await Promise.all([
    interpretFortune({ ...common, question: "Câu hỏi A" }),
    interpretFortune({ ...common, question: "Câu hỏi B" }),
  ]);
  assert.equal(calls, 2);
  assert.equal(new Set(saved.map((item) => item.contextHash)).size, 2);
});

test("draft test cache returns the saved interpretation on reload without another model call", async () => {
  const fortune = makeFortune();
  let cached;
  let calls = 0;
  const interpretation = {
    status: "SUCCESS",
    summary: "Một góc nhìn có điều kiện dựa trên dữ liệu của quẻ.",
    traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
    symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
    contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
    practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
    cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
    sourceRefs: ["fortune:original-card-1"],
    model: "test-model",
  };
  const common = {
    userId: "original-cache-user",
    drawId: "original-cache-draw",
    question: "Câu hỏi cần xem lại",
    topic: "work",
    fortune,
    cacheValue: async () => cached,
    saveValue: async (value) => { cached = JSON.parse(value); },
    generate: async () => { calls += 1; return interpretation; },
  };

  const first = await interpretFortune(common);
  const reloaded = await interpretFortune(common);

  assert.deepEqual(reloaded, first);
  assert.equal(calls, 1);
  assert.equal(cached.resultId, common.drawId);
  assert.equal(cached.fortuneId, fortune.id);
});

test("changing the question on the same result invalidates the interpretation cache", async () => {
  const fortune = makeFortune();
  let cached;
  let calls = 0;
  const generate = async () => {
    calls += 1;
    return {
      status: "SUCCESS",
      summary: "Một góc nhìn có điều kiện dựa trên dữ liệu của quẻ.",
      traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
      symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
      contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
      practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
      cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
      sourceRefs: ["fortune:original-card-1"],
      model: "test-model",
    };
  };
  const common = {
    userId: "original-cache-question-user",
    drawId: "original-cache-question-draw",
    topic: "work",
    fortune,
    cacheValue: async () => cached,
    saveValue: async (value) => { cached = JSON.parse(value); },
    generate,
  };

  await interpretFortune({ ...common, question: "Câu hỏi thứ nhất" });
  const firstHash = cached.contextHash;
  await interpretFortune({ ...common, question: "Câu hỏi khác" });

  assert.equal(calls, 2);
  assert.notEqual(cached.contextHash, firstHash);
  assert.equal(cached.resultId, common.drawId);
});

for (const field of ["summary","traditionalMeaning","symbolicAnalysis","contextualInterpretation","practicalAdvice","cautions"]) {
  test("reject conflicting thẻ xăm in " + field, () => {
    const sample = "Hãy suy ngẫm về thẻ xăm số 02.";
    assert.equal(validateOriginalInterpretation({ ...fixture(), [field]: Array.isArray(fixture()[field]) ? [sample] : sample }, makeFortune(), new Set(["fortune:original-card-1"])), null);
  });
}

function fixture() {
  const valid = {
    status: "SUCCESS",
    summary: "Quẻ số 1 gợi một khởi đầu cần được chăm sóc.",
    traditionalMeaning: "Ý nghĩa nền gợi một cách quan sát hoàn cảnh hiện tại.",
    symbolicAnalysis: "Hình tượng được đọc trong phạm vi ý nghĩa đã biên soạn.",
    contextualInterpretation: "Với câu hỏi này, hãy đối chiếu thêm dữ kiện thực tế.",
    practicalAdvice: ["Ghi lại một bước có thể kiểm tra trước khi quyết định."],
    cautions: ["Không xem lời diễn giải như dự báo chắc chắn."],
    sourceRefs: ["fortune:original-card-1"],
  };
  return valid;
}

test("ordinary numbers in a question are not card references", () => {
  const body = { ...fixture(), contextualInterpretation: "Bạn cần cân nhắc con số 20 trong kế hoạch này." };
  assert.ok(validateOriginalInterpretation(body, makeFortune(), new Set(["fortune:original-card-1"])));
});

test("original cache checks stored text, topic and edited content", async () => {
  let cached, calls = 0;
  const input = {
    userId:"cache-integrity", drawId:"draw-integrity", question:"Điều gì cần cân nhắc?", topic:"Học tập",
    fortune:makeFortune(), cacheValue:async()=>cached,
    saveValue:async value=>{cached=JSON.parse(value);},
    generate:async()=>{calls++;return fixture();}
  };
  await interpretFortune(input);
  cached.interpretation.cautions=["Quẻ số 99 gợi điều khác."];
  await interpretFortune(input);
  assert.equal(calls,2);
  input.topic="Công việc";
  await interpretFortune(input);
  assert.equal(calls,3);
  input.fortune.poem+=" Một dòng mới";
  await interpretFortune(input);
  assert.equal(calls,4);
});

test("v7 separates the summary from the meaning and preserves the user's options", () => {
  const question = "Mình nên đi làm công ty hay phát triển dự án cùng bạn?";
  const c = buildOriginalFortuneContext(makeFortune(), question, "Công việc");
  assert.equal(c.promptVersion, "tltl-original-per-stick-v7");
  assert.equal(c.question, question);
  assert.equal(c.topic, "Công việc");
  assert.match(c.instruction, /so sánh từng phương án theo cùng một tiêu chí/);
  assert.match(c.instruction, /Không diễn đạt lại cùng một ý/);
});

test("v7 asks for observable next steps without hardcoding the career example", () => {
  const c = buildOriginalFortuneContext(makeFortune(), "Mình muốn học đều hơn", "Học tập");
  assert.match(c.instruction, /mốc xem lại và dấu hiệu quan sát được/);
  assert.doesNotMatch(c.instruction, /khởi nghiệp|công ty/);
  assert.match(c.instruction, /Nếu dữ liệu không đủ/);
});

const checkReading = patch => validateOriginalInterpretation(
  { ...fixture(), ...patch }, makeFortune(), new Set(["fortune:original-card-1"])
);

test("reject observed malformed market aside", () => {
  assert.equal(checkReading({ symbolicAnalysis: "Đánh giá dự án (chợ trường) trước khi đi." }), null);
});
test("reject malformed graduation aside in decomposed Vietnamese", () => {
  assert.equal(checkReading({ cautions: ["Hãy lưu ý (ĐỐT, tốt nghiệp).".normalize("NFD")] }), null);
});
test("allow legitimate parenthetical details and ordinary words", () => {
  assert.ok(checkReading({ cautions: ["Chợ trường mở vào cuối tuần (thứ bảy).", "Hãy cân nhắc lịch tốt nghiệp."] }));
});
test("reject repeated summary ignoring case, spacing and punctuation", () => {
  assert.equal(checkReading({ traditionalMeaning: "  " + fixture().summary.toUpperCase() + "!" }), null);
});
test("reject duplicate advice", () => {
  assert.equal(checkReading({ practicalAdvice: ["Ghi lại điều đã học.", "Ghi lại điều đã học!"] }), null);
});
test("keep insufficient evidence when explanations repeat", () => {
  assert.ok(checkReading({ status: "INSUFFICIENT_EVIDENCE", traditionalMeaning: fixture().summary }));
});
test("v7 keeps all four topics and short Vietnamese instructions", () => {
  for (const topic of ["Bình an","Gia đình","Học tập","Công việc"]) {
    const c = buildOriginalFortuneContext(makeFortune(), "Mình nên cân nhắc điều gì?", topic);
    assert.equal(c.topic, topic);
    assert.match(c.instruction, /180 ký tự/);
    assert.match(c.instruction, /tiếng Việt tự nhiên/);
  }
});

test("reject stray second advice and empty suggestions", () => {
  for (const practicalAdvice of [[], ["Tự làm đề.", " DIEU  hinh su dung! "], ["a","b","c","d"]])
    assert.equal(checkReading({ practicalAdvice }), null);
});
test("allow meaningful short advice without accent heuristics", () => {
  assert.ok(checkReading({ practicalAdvice: ["So hai con số.", "Ghi ra 3 con số."] }));
});
test("normalize before enforcing separate advice and caution limits", () => {
  assert.ok(checkReading({ cautions: ["ế".repeat(180).normalize("NFD")] }));
  assert.equal(checkReading({ cautions: ["ế".repeat(181)] }), null);
  assert.equal(checkReading({ practicalAdvice: ["ế".repeat(241)] }), null);
});
for (const size of [180,181,206,216,240]) test("keep full advice at " + size, () => {
  const text = "ế".repeat(size-1) + ".";
  const result = checkReading({ practicalAdvice: [text.normalize("NFD")] });
  assert.equal(result.practicalAdvice[0], text);
});
test("longer advice still rejects a conflicting card", () => {
  assert.equal(checkReading({ practicalAdvice: ["Thẻ xăm số 999 " + "a".repeat(190)] }), null);
});
test("v7 names both options in context", () => {
  const c = buildOriginalFortuneContext(makeFortune(), "Chọn cách nào?", "Học tập");
  assert.match(c.instruction, /gọi tên từng lựa chọn/);
});

test("three short suggestions retain order and full text", () => {
  const practicalAdvice = ["a".repeat(102), "b".repeat(78), "c".repeat(82)];
  assert.deepEqual(checkReading({ practicalAdvice }).practicalAdvice, practicalAdvice);
});
test("three suggestions share the existing 480 character budget", () => {
  const advice = ["a".repeat(160), "b".repeat(160), "c".repeat(160)];
  assert.ok(checkReading({ practicalAdvice: advice }));
  advice[2] += "x";
  assert.equal(checkReading({ practicalAdvice: advice }), null);
});
test("third suggestion cannot bypass content checks", () => {
  for (const last of ["Thẻ xăm số 999.", "dieu hinh su dung", "Ghi lại!", "x".repeat(241)])
    assert.equal(checkReading({ practicalAdvice: ["Ghi lại.", "Thử lại.", last] }), null);
});
test("insufficient evidence remains distinct from a reading", () => {
  assert.equal(checkReading({ status: "INSUFFICIENT_EVIDENCE", practicalAdvice: [] }).status, "INSUFFICIENT_EVIDENCE");
});
