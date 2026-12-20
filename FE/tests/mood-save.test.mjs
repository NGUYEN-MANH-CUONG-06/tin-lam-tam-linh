import test from "node:test";
import assert from "node:assert/strict";
import {createMoodSaveGuard,saveIdentity} from "../src/lib/moodSave.ts";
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
