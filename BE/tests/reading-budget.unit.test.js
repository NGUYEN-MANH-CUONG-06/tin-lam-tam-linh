const test = require("node:test");
const assert = require("node:assert/strict");
const { reserveProviderAttempt: reserve } = require("../src/services/reading-budget");
test("zero disables attempts without DB", async () => assert.equal(await reserve(null,0),false));
test("invalid caps fail closed", async () => {
  for(const cap of [undefined,null,-1,1.1,"10",2147483648,NaN])
    await assert.rejects(reserve(null,cap),/Invalid daily/);
});
test("last available attempt and exhausted budget", async () => {
  let n=0;
  const db={$queryRaw:async (_,cap)=>++n<=cap?[{request_count:n}]:[]};
  assert.equal(await reserve(db,1),true);
  assert.equal(await reserve(db,1),false);
});
test("reject malformed DB results",async()=>{
  for(const rows of [null,[{}],[{request_count:0}],[{request_count:2}],[{},{}]])
    await assert.rejects(reserve({$queryRaw:async()=>rows},1),/Invalid attempt/);
});
test("DB outage propagates",async()=>{
  await assert.rejects(reserve({$queryRaw:async()=>{throw Error("offline")}},1),/offline/);
});
