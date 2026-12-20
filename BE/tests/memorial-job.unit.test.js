const test=require("node:test"),assert=require("node:assert/strict");
const {plan,run}=require("../src/jobs/memorialReminder.job");
const row={id:"a",day:1,month:1,calendar:"SOLAR",reminder_options:{time:"08:00",offsets:[1,0]}};
const at=t=>new Date(t+"+07:00");
const now=at("2026-12-31T08:00");
test("before VN time",()=>assert.equal(plan(row,at("2026-12-31T07:59")),null));
test("year boundary",()=>assert.equal(plan(row,now).data.date,"2027-01-01"));
test("catch up today",()=>assert.equal(plan(row,at("2026-12-31T23:59")).key,plan(row,now).key));
test("no yesterday",()=>assert.equal(plan(row,at("2027-01-01T00:00")),null));
test("new day",()=>assert.notEqual(plan(row,at("2027-01-01T08:00")).key,plan(row,now).key));
test("lunar Tet",()=>assert.equal(plan({...row,calendar:"LUNAR"},at("2026-02-17T08:00")).data.date,"2026-02-17"));
for(const opts of [null,{}, {offsets:[],time:"08:00"},{offsets:[1],time:"25:00"}])
 test("skip "+JSON.stringify(opts),()=>assert.equal(plan({...row,reminder_options:opts},now),null));
test("pagination",async()=>{
 let count=0;
 const db={$queryRaw:async()=>count++?[row]:Array(100).fill(row),$executeRaw:async()=>1};
 assert.equal(await run(db,()=>now),101);
});
