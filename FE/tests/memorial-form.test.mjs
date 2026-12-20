import test from "node:test";
import assert from "node:assert/strict";
import {blank,maximum,payload,milestones} from "../src/lib/memorialForm.ts";
const solar={...blank,calendar:"SOLAR",month:2};
const row={...blank,fullName:" An ",id:"qa",upcoming:{date:"2026-01-01"}};
test("lunar max",()=>assert.equal(maximum(blank),30));
test("solar February",()=>assert.equal(maximum(solar),29));
test("solar April",()=>assert.equal(maximum({...solar,month:4}),30));
test("solar payload",()=>assert.equal(payload({...solar,preferLeap:true}).preferLeap,false));
test("exclude server fields",()=>assert.deepEqual(payload(row),{...blank,fullName:"An"}));
test("disable reminders",()=>assert.deepEqual(payload({...row,offsets:[]}).offsets,[]));
test("Vietnam midnight",()=>assert.equal(milestones([row],Date.parse("2025-12-31T17:00Z"))[0].daysAway,0));
test("past",()=>assert.equal(milestones([row],Date.parse("2026-01-02")).length,0));
test("60 day limit",()=>assert.equal(milestones([row],Date.parse("2025-11-02")).length,0));
test("unavailable",()=>assert.equal(milestones([{...row,upcoming:null}]).length,0));

test("new memorial defaults to one day before and the anniversary",()=>assert.deepEqual(blank.offsets,[1,0]));
test("editing keeps custom reminders and 24-hour time",()=>{
 const edited=payload({...row,offsets:[0,7,3],time:"23:59"});
 assert.deepEqual(edited.offsets,[7,3,0]);
 assert.equal(edited.time,"23:59");
});
