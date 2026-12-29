import test from "node:test";
import assert from "node:assert/strict";
import { mergeCalendarNotes as merge, parseCalendarPersonalNotes as parse } from "../src/data/calendarData.ts";

const local = { id: "a", title: "Test", year: 2027, month: 1, day: 2, type: "personal" };
const remote = { ...local, id: "b" };
const synced = { ...remote, synced: true };

test("empty server keeps local only", () => {
  assert.deepEqual(merge([], [local, synced]), [local]);
});
test("server wins by id", () => {
  assert.deepEqual(merge([remote], [{ ...remote, title: "Old" }]), [synced]);
});
test("same date and title with distinct ids", () => {
  assert.deepEqual(merge([remote], [local]), [synced, local]);
});
test("deleted after cache round trip", () => {
  const cached = parse(JSON.stringify(merge([remote], [])));
  assert.equal(cached[0].synced, true);
  assert.deepEqual(merge([], cached), []);
});
test("untrusted sync marker keeps local", () => {
  const cached = parse(JSON.stringify([{ ...local, synced: "true" }]));
  assert.equal(merge([], cached).length, 1);
});
test("repeat sync is stable", () => {
  const first = merge([remote], [local]);
  assert.deepEqual(merge([remote], first), first);
});
