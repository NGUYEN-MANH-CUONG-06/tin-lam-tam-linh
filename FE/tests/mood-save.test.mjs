import test from "node:test";
import assert from "node:assert/strict";
import {createMoodSaveGuard,saveIdentity} from "../src/lib/moodSave.ts";
import {matchesMoodReceipt} from "../src/lib/moodSave.ts";
test("confirm the exact mood and note before clearing a draft", () => {
  const row = {id:"one",signalId:"a",journal:"ghi chú"};
  assert.ok(matchesMoodReceipt(row,"a","one"," ghi chú "));
  assert.ok(matchesMoodReceipt({id:"one",signalId:"a"},"a",null,""));
  for (const bad of [null, {}, {...row,id:" "}, {...row,id:"two"},
      {...row,signalId:"b"}, {...row,journal:5}, {...row,journal:"khác"}]) {
    assert.equal(matchesMoodReceipt(bad,"a","one","ghi chú"),false);
  }
});
test("offline retry preserves the key and ignores a late session", async () => {
  const guard = createMoodSaveGuard();
  let current = true;
  const fields = ["member","signal","note"];
  const first = saveIdentity(null,fields);
  const t = guard.begin(() => current);
  assert.equal(guard.begin(() => current),undefined);
  try { await assert.rejects(Promise.reject(new TypeError("offline")), TypeError); }
  finally { t.finish(); }
  const retry = guard.begin(() => current);
  assert.equal(saveIdentity(first,fields).key,first.key);
  current = false;
  assert.equal(retry.current(),false);
  retry.finish();
});
test("single save until released",()=>{
 const g=createMoodSaveGuard(),start=()=>g.begin(()=>true);
 const a=start(); assert.ok(g.busy());assert.equal(start(),undefined);
 a.finish();assert.ok(start().current());
});
test("session changes while awaiting response",async()=>{
 let session=1; const g=createMoodSaveGuard(),a=g.begin(()=>session===1);
 const response=Promise.resolve().then(()=>a.current());
 session++;assert.equal(await response,false);a.finish();assert.equal(g.busy(),false);
});
test("previous cleanup cannot release a later save",()=>{
 const g=createMoodSaveGuard(),a=g.begin(()=>true);g.reset();
 const b=g.begin(()=>true);a.finish();assert.equal(a.current(),false);assert.ok(b.current());
});
test("retry keeps guest handoff key",()=>{
 const a=saveIdentity(null,[1,"note"],"guest-key");
 assert.equal(saveIdentity(a,[1,"note"]).key,"guest-key");
});
const fields=["account","signal","note",false,"context","checkIn"];
for(const [i,label] of fields.entries())test("change "+i+" gets new key",()=>{
 const a=saveIdentity(null,fields,"old");
 assert.notEqual(saveIdentity(a,fields.with(i,String(label)+"2"),"old").key,"old");
});
