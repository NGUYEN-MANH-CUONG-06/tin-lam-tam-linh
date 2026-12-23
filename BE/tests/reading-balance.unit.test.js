const test=require("node:test"),assert=require("node:assert/strict");
const {balance}=require("../src/services/reading-balance");
function fake(paid,done,pending,active=true){
 const instant=new Date("2026-12-31T16:59:59Z");
 return {$transaction:(fn,options)=>{
  assert.equal(options.isolationLevel,"RepeatableRead");
  return fn({$queryRaw:async(sql,id)=>{assert.equal(id,"a");return active?[{instant}]:[]},
   subscriptions:{findFirst:async()=>paid?{id:"plan"}:null},
   reading_usage:{count:async({where})=>{
    assert.equal(where.user_id,"a");assert.equal(where.kind,undefined);
    assert.equal(where.usage_day.toISOString(),"2026-12-31T00:00:00.000Z");
    if(where.status==="SUCCESS")return done;
    assert.equal(where.status,"PENDING");assert.equal(where.expires_at.gt,instant);return pending;
   }}});
 }};
}
test("guest blocked",()=>assert.rejects(balance(null,null),{statusCode:401}));
test("inactive blocked",()=>assert.rejects(balance(fake(false,0,0,false),"a"),{statusCode:403}));
test("shared free allowance",async()=>assert.deepEqual(await balance(fake(false,0,0),"a"),{tier:"FREE",limit:1,remaining:1,pending:0,resetInMs:1000}));
test("active pending holds last slot",async()=>assert.equal((await balance(fake(false,0,1),"a")).remaining,0));
test("member usage",async()=>assert.equal((await balance(fake(true,3,2),"a")).remaining,5));
test("expired membership cannot yield negative balance",async()=>assert.equal((await balance(fake(false,8,0),"a")).remaining,0));
