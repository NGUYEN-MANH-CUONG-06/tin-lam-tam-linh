const test = require("node:test");
const assert = require("node:assert/strict");
const { schemas } = require("../src/validators/content-editor.validator");
const { subscriptionSchema } = require("../src/validators/push.validator");
test("editor rejects impossible calendar days and forged approval fields", () => {
  const draft = {
    title: "Lễ hội",
    description: "",
    category: "",
    calendar: "LUNAR",
    day: 30,
    month: 1,
    source: "https://example.org/source",
    region: "NATIONWIDE",
    reviewNote: "Bổ sung từ nguồn tham khảo",
    editorialStatus: "DRAFT",
  };
  assert.equal(schemas.calendar.safeParse(draft).success, true);
  assert.equal(
    schemas.calendar.safeParse({ ...draft, day: 31 }).success,
    false,
  );
  assert.equal(
    schemas.calendar.safeParse({
      ...draft,
      calendar: "SOLAR",
      month: 2,
      day: 30,
    }).success,
    false,
  );
  assert.equal(
    schemas.calendar.safeParse({ ...draft, verified: true }).success,
    false,
  );
});
test("push endpoints reject internal addresses and suffix lookalikes", () => {
  const keys = { p256dh: "a".repeat(87), auth: "b".repeat(22) };
  for (const endpoint of [
    "http://127.0.0.1/admin",
    "https://fcm.googleapis.com.attacker.test/path",
    "https://localhost/path",
    "https://fcm.googleapis.com:444/path",
  ])
    assert.equal(
      subscriptionSchema.safeParse({ endpoint, keys }).success,
      false,
    );
  assert.equal(
    subscriptionSchema.safeParse({
      endpoint: "https://fcm.googleapis.com/fcm/send/example",
      keys,
    }).success,
    true,
  );
});
// ============================================================
// Calendar business rules
// ============================================================

const calendarBase = {
  title: "Ngày lễ truyền thống",
  description: "Nội dung kiểm thử lịch sự kiện.",
  category: "Lễ hội",
  calendar: "LUNAR",
  day: 15,
  month: 1,
  source: "https://example.org/calendar",
  region: "NATIONWIDE",
  reviewNote: "Đã kiểm tra nguồn tư liệu lịch sự kiện.",
};

const calendarDateCases = [
  ["Lunar day 30", "LUNAR", 30, 1, true],
  ["Lunar day 31", "LUNAR", 31, 1, false],
  ["Solar February 29", "SOLAR", 29, 2, true],
  ["Solar February 30", "SOLAR", 30, 2, false],
  ["Solar April 30", "SOLAR", 30, 4, true],
  ["Solar April 31", "SOLAR", 31, 4, false],
  ["Solar December 31", "SOLAR", 31, 12, true],
  ["Solar September 31", "SOLAR", 31, 9, false],
];

for (const editorialStatus of ["DRAFT", "IN_REVIEW"]) {
  for (const [name, calendar, day, month, expected] of calendarDateCases) {
    test(`Calendar ${editorialStatus}: ${name}`, () => {
      const result = schemas.calendar.safeParse({
        ...calendarBase,
        editorialStatus,
        calendar,
        day,
        month,
      });

      assert.equal(result.success, expected);

      if (!expected) {
        assert.ok(result.error.issues.some((issue) => issue.path[0] === "day"));
      }
    });
  }
}
// ============================================================
// Calendar draft and review completeness
// ============================================================

for (const field of ["day", "month"]) {
  test(`Calendar draft allows missing ${field}`, () => {
    const result = schemas.calendar.safeParse({
      ...calendarBase,
      editorialStatus: "DRAFT",
      [field]: null,
    });

    assert.equal(result.success, true);
  });

  test(`Calendar review rejects missing ${field}`, () => {
    const result = schemas.calendar.safeParse({
      ...calendarBase,
      editorialStatus: "IN_REVIEW",
      [field]: null,
    });

    assert.equal(result.success, false);

    assert.ok(result.error.issues.some((issue) => issue.path[0] === field));
  });
}
