const test = require("node:test");
const assert = require("node:assert/strict");
const { baseline,checkRevision }=require("../src/services/prayer-resubmission");
const { prayerRevisionHash }=require("../src/services/review-round");
const before={id:"p",updated_at:new Date(),content:"Lễ gia tiên",title:"QA"};
const legacy={action:"CONTENT_CHANGES_REQUESTED",details:{after:{updated_at:before.updated_at.toISOString()}}};
const request={...legacy,details:{prayerRevisionHashV1:prayerRevisionHash(before)}};
const tx = logs=>({admin_audit_logs:{findMany:async()=>logs}});
const run=(logs,patch={},explain=false,note="Ghi chú kiểm thử")=>checkRevision(tx(logs),before,patch,true,explain,note);
test("first submission and closed rounds",async()=>{
 assert.deepEqual(await run([]),{});
 assert.deepEqual(await run([{action:"CONTENT_EDITED",details:{editorialStatus:"IN_REVIEW"}},request]),{});
});
test("whitespace and note-only blocked",async()=>{
 for(const patch of [{},{content:" Lễ  gia tiên  "}]) await assert.rejects(run([request],patch),{statusCode:422});
});
test("explanation must be explicit and nonempty",async()=>{
 await assert.rejects(run([request],{},true,"   "),{statusCode:422});
 assert.equal((await run([request],{},true)).revisionMode,"unchanged");
});
test("actual revision works",async()=>assert.equal((await run([request],{title:"New title"})).revisionMode,"changed"));
test("legacy baseline survives draft and revert",async()=>{
 const details=await checkRevision(tx([legacy]),before,{title:"New title"},false);
 assert.equal(details.returnedPrayerHash,prayerRevisionHash(before));
 const logs=[{action:"CONTENT_EDITED",details},legacy];
 const saved={...before,title:"New title",updated_at:new Date(0)};
 assert.equal((await checkRevision(tx(logs),saved,{},true)).revisionMode,"changed");
 await assert.rejects(checkRevision(tx(logs),saved,{title:"QA"},true),{statusCode:422});
});
test("unknown legacy version requires explanation",async()=>{
 const logs=[{...legacy,details:{}}];
 assert.equal(baseline([legacy],{...before,updated_at:new Date(0)}).hash,null);
 assert.equal(baseline(logs,before).hash,null);
 await assert.rejects(run(logs),{statusCode:422});
 assert.equal((await run(logs,{},true)).revisionMode,"unknown");
});
