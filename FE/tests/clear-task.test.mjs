import test from "node:test";
import assert from "node:assert/strict";
import { createClearTask } from "../src/lib/clearTask.ts";

test("block concurrent clear requests", async () => {
  const task = createClearTask();
  let calls = 0;
  const run = async () => { calls++; return "done"; };
  const first = task.run(run);
  assert.equal(task.busy(), true);
  await task.run(run);
  assert.equal(await first, "done");
  assert.equal(calls, 1);
  assert.equal(task.busy(), false);
});

test("local retry remains local until done", async () => {
  const task = createClearTask();
  const flags = [];
  for (const result of ["local", "local", "failed", "done", "done"]) {
    await task.run(async local => { flags.push(local); return result; });
  }
  assert.deepEqual(flags, [false,true,true,true,false]);
});

test("failed request unlocks and does not report success", async () => {
  const task = createClearTask();
  assert.equal(await task.run(async () => { throw Error(); }), "failed");
  assert.equal(task.busy(), false);
  assert.equal(task.localOnly(), false);
});

test("new account has independent state", async () => {
  const task = createClearTask();
  await task.run(async () => "local");
  assert.equal(createClearTask().localOnly(), false);
});
