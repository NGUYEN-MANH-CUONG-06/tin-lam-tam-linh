import {test} from "node:test";
import assert from "node:assert/strict";
import {orderedKeo} from "../src/lib/keoHistory.ts";
const items = numbers => numbers.map(n=>({id:String(n),throwNumber:n}));
test("empty session",()=>assert.deepEqual(orderedKeo([]),[]));
test("restore latest without mutating",()=>{
  const rows=items([3,1,2]);
  assert.deepEqual(orderedKeo(rows),items([1,2,3]));
  assert.equal(rows[0].throwNumber,3);
});
for(const ns of [[1,1],[1,3],[1,2,3,4],[0],[1,1.5]])
  test("reject invalid sequence "+ns,()=>assert.throws(()=>orderedKeo(items(ns))));
test("duplicate server ID",()=>assert.throws(()=>orderedKeo(items([1,2]).map(x=>({...x,id:"a"})))));
