const test=require("node:test"),assert=require("node:assert/strict");
const {run,outcome}=require("../src/jobs/push-dispatch.job");
test("default off",async()=>assert.equal(await run(null,{}),0));
test("missing credentials",async()=>assert.equal(await run(null,{WEB_PUSH_ENABLED:"true"}),0));
for(const status of ["accepted","expired","skipped","credentials","rejected","invalid"])
  test(status+" is terminal",()=>assert.equal(outcome({attempts:3},status).status,status));
test("bounded retry",()=>{
 let state;
 for(let i=1;i<=4;i++){
   state=outcome(state,"retry");
   assert.deepEqual(state,{attempts:i,status:i===4?"exhausted":"retry"});
 }
});
test("previously accepted device excluded on retry",async()=>{
 const id="00000000-0000-4000-8000-000000000001";
 let seen=0,final;
 const db={
   $queryRaw:async()=>seen++?[]:[{id,user_id:id,data:{pushLease:"qa",pushV1:{devices:{[id]:{status:"accepted",attempts:1}}}}}],
   push_subscriptions:{findMany:async()=>[{id}]},
   notifications:{updateMany:async args=>{final=args.data;return {count:1}}}
 };
 const env={WEB_PUSH_ENABLED:"true",VAPID_PUBLIC_KEY:"test",VAPID_PRIVATE_KEY:"test",VAPID_SUBJECT:"test"};
 assert.equal(await run(db,env,async()=>assert.fail()),1);
 assert.equal(final.data.pushV1.done,true);
 assert.ok(final.delivered_at);
});
