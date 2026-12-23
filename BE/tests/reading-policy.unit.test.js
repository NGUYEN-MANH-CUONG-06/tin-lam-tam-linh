const test=require("node:test");
const assert=require("node:assert/strict");
const {vietnamDay,countsAsReading,decide}=require("../src/services/reading-policy");
const now=new Date("2026-12-31T17:00:00Z");
const usage={day:"2027-01-01",userId:"a",successful:0,pending:0};
const db=paid=>({subscriptions:{findFirst:async ({where})=>{
 assert.deepEqual(where,{user_id:"a",status:"ACTIVE",started_at:{lte:now},expires_at:{gt:now},
 membership_plans:{code:{in:["TAM_AN_MONTHLY","TAM_AN_YEARLY"]}}});
 return paid?{id:"sub"}:null;
}}});
test("VN midnight crosses year",()=>{
 assert.equal(vietnamDay(new Date(+now-1)),"2026-12-31");
 assert.equal(vietnamDay(now),"2027-01-01");
});
test("guest denied without DB",async()=>assert.equal((await decide(null,null,now)).allowed,false));
for(const [paid,limit] of [[false,1],[true,10]]){
 test("server limit "+limit,async()=>assert.equal((await decide(db(paid),"a",now,{...usage,limit:999})).remaining,limit));
 test("last shared slot "+limit,async()=>assert.equal((await decide(db(paid),"a",now,{...usage,successful:limit-1})).allowed,true));
 test("pending holds slot "+limit,async()=>assert.equal((await decide(db(paid),"a",now,{...usage,successful:limit-1,pending:1})).allowed,false));
 test("exhausted "+limit,async()=>assert.equal((await decide(db(paid),"a",now,{...usage,successful:limit})).remaining,0));
}
for(const patch of [{userId:"b"},{day:"2026-12-31"},{successful:-1},{pending:0.5}])
 test("reject "+JSON.stringify(patch),()=>assert.rejects(decide(db(false),"a",now,{...usage,...patch}),/scope|Invalid/));
test("only saved success counts",()=>{
 assert(countsAsReading("SUCCESS",true));
 assert(!countsAsReading("SUCCESS",false));
 for(const s of ["FAILED","INSUFFICIENT_EVIDENCE","TIMEOUT","REJECT"])assert(!countsAsReading(s,true));
});
test("membership lookup failure propagates",()=>assert.rejects(decide({subscriptions:{findFirst:async()=>{throw Error("offline")}}},"a",now,usage),/offline/));
