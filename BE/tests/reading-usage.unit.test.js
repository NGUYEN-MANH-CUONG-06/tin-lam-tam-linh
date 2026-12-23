const test=require("node:test"),assert=require("node:assert/strict");
const {reserve,release,finish}=require("../src/services/reading-usage");
const userId="00000000-0000-4000-8000-000000000001",input={userId,kind:"XAM",key:"a".repeat(64)};
function mock({paid=false,prior=null,used=0,active=true,update=1}={}){
 const calls=[];
 const tx={
  $queryRaw:async sql=>sql[0].includes("clock_timestamp")?[{instant:new Date("2026-12-23T17:00:01Z")}]:active?[{id:userId}]:[],
  subscriptions:{findFirst:async()=>paid?{}:null},
  reading_usage:{
   deleteMany:async q=>{calls.push(q);return {count:1}},
   findFirst:async()=>prior,
   count:async q=>{assert.equal(q.where.kind,undefined);return q.where.status==="SUCCESS"?used:0},
   create:async q=>{calls.push(q);return {id:"00000000-0000-4000-8000-000000000002"}},
   updateMany:async()=>({count:update})
  }
 };
 return {...tx,calls,$transaction:fn=>fn(tx)};
}
test("guest and inactive denied",async()=>{
 await assert.rejects(reserve(mock(),{...input,userId:null}),{code:"READING_UNAUTHORIZED"});
 await assert.rejects(reserve(mock({active:false}),input),{code:"READING_UNAUTHORIZED"});
});
test("invalid key denied",()=>assert.rejects(reserve(mock(),{...input,key:"bad"})));
for(const [prior,state] of [["PENDING","IN_PROGRESS"],["SUCCESS","ALREADY_SAVED"]])
 test(state,async()=>assert.equal((await reserve(mock({prior:{status:prior}}),input)).state,state));
test("shared free quota",async()=>assert.equal((await reserve(mock({used:1}),{...input,kind:"KEO"})).state,"LIMIT"));
test("member limit",async()=>assert.equal((await reserve(mock({paid:true,used:10}),input)).state,"LIMIT"));
test("Vietnam day and lease",async()=>{
 const db=mock({paid:true,used:9});await reserve(db,input);
 const d=db.calls[1].data;assert.equal(d.usage_day.toISOString().slice(0,10),"2026-12-24");assert.equal(d.expires_at-d.created_at,90000);
});
for(const status of ["INSUFFICIENT_EVIDENCE","FAILED","TIMEOUT"])
 test(status,async()=>{const db=mock(),t=await reserve(db,input);assert.equal(await finish(db,t,status,()=>assert.fail()),false);assert.equal(db.calls.at(-1).where.id,t.id)});
test("save required",async()=>{const db=mock();await assert.rejects(finish(db,await reserve(db,input),"SUCCESS",async()=>false),{code:"READING_SAVE_FAILED"})});
test("expired owner cannot save",async()=>{const db=mock({update:0});await assert.rejects(finish(db,await reserve(db,input),"SUCCESS",()=>assert.fail()),{code:"READING_TICKET_EXPIRED"})});
test("invalid ticket rejected",()=>assert.rejects(release(mock(),{})));
test("saved result succeeds",async()=>{const db=mock();assert(await finish(db,await reserve(db,input),"SUCCESS",async tx=>tx.reading_usage===db.reading_usage))});
