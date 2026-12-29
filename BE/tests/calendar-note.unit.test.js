const test = require("node:test");
const assert = require("node:assert/strict");
const { calendarNoteSchema } = require("../src/validators/memory.validator");

for (const [year, month, day, ok] of [
  [2027, 2, 29, false], [2028, 2, 29, true],
  [2027, 4, 31, false], [2027, 4, 30, true],
  [1900, 2, 29, false], [2000, 2, 29, true],
  [1899, 12, 31, false], [9999, 12, 31, true],
]) {
  test("calendar note " + [year, month, day].join("-"), () => {
    const result = calendarNoteSchema.safeParse({ title: "Test", year, month, day });
    assert.equal(result.success, ok);
  });
}

const base = { title: "Test", year: 2027, month: 4, day: 15 };
for (const bad of [{ day: true }, { month: true }, { day: [15] },
  { month: [4] }, { year: [2027] }, { day: "1e1" }, { day: "0xf" }]) {
  test("reject " + JSON.stringify(bad), () => {
    assert.equal(calendarNoteSchema.safeParse({ ...base, ...bad }).success, false);
  });
}
test("normalize digits and strip client owner", () => {
  assert.deepEqual(calendarNoteSchema.parse({
    title: "Test", day: "15", month: "04", year: "2027", user_id: "other"
  }), base);
});
test("validate calendar note UUID", () => {
  const { noteParams } = require("../src/validators/memory.validator");
  assert.equal(noteParams.safeParse({ id: "bad" }).success, false);
  assert.ok(noteParams.safeParse({ id: require("node:crypto").randomUUID() }).success);
});
