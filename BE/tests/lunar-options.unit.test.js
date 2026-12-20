const {test}=require("node:test");
const assert=require("node:assert/strict");
const {validateChange,nextDate}=require("../src/routes/lunar-options");
const body={account:"a",key:"firstDay",enabled:false};
test("explicit false",()=>assert.ok(validateChange(body,"a")));
test("other session",()=>assert.equal(validateChange(body,"b"),false));
for(const change of [{key:"other"},{enabled:"false"},{user_id:"b"}])
 test(JSON.stringify(change),()=>assert.equal(validateChange({...body,...change},"a"),false));
for(const [k,day] of [["firstDay","17"],["fullMoon","03"]])
 test(k,()=>assert.equal(nextDate(k,new Date("2026-02-17T00:00Z")).toISOString(),(day==="17"?"2026-02-17":"2026-03-03")+"T01:00:00.000Z"));
