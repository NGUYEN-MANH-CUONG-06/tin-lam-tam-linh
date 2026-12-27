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
test("later time keeps the daily key and advances the due instant",()=>{
 const later={...row,reminder_options:{time:"09:00",offsets:[1,0]}};
 assert.equal(plan(later,now),null);
 const event=plan(later,at("2026-12-31T09:00"));
 assert.equal(event.key,plan(row,now).key);
 assert.equal(event.data.dueAt,"2026-12-31T02:00:00.000Z");
 assert.equal(plan(later,at("2026-12-31T23:59")).data.dueAt,event.data.dueAt);
});
test("Vietnam midnight maps to the previous UTC date",()=>{
 const entry={...row,reminder_options:{time:"00:00",offsets:[0]}};
 assert.equal(plan(entry,at("2027-01-01T00:00")).data.dueAt,"2026-12-31T17:00:00.000Z");
});
test("pagination",async()=>{
 let count=0;
 const db={$queryRaw:async()=>count++?[row]:Array(100).fill(row),$executeRaw:async()=>1};
 assert.equal(await run(db,()=>now),101);
});
