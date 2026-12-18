import test from "node:test";
import assert from "node:assert/strict";
import { createPreferenceClock } from "../src/lib/preferenceClock.ts";
for (const field of ["emailNotifications","pushNotifications","topics","theme"]) {
  test(field + " rejects superseded and previous-session responses", () => {
    let id = 1;
    const clock = createPreferenceClock(() => id);
    const first = clock.start(field);
    const second = clock.start(field);
    assert.equal(first.current(field),false);
    assert.equal(second.current(field),true);
    id++;
    assert.equal(second.current(field),false);
  });
}
test("slow initial settings do not overwrite edited fields", () => {
  const clock = createPreferenceClock(() => 1);
  const read = clock.snapshot();
  clock.start("pushNotifications");
  assert.deepEqual(read.pick({theme:"light",emailNotifications:true,pushNotifications:false}),{theme:"light",emailNotifications:true});
  assert.equal(read.current("topics"),true);
});
