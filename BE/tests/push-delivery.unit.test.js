const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {deliver}=require("../src/services/push-delivery");
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002";
const env={WEB_PUSH_ENABLED:"true",VAPID_PUBLIC_KEY:"test",VAPID_PRIVATE_KEY:"test",VAPID_SUBJECT:"mailto:test@example.org"};
const row={created_at:new Date(),user_id:a,endpoint:"https://fcm.googleapis.com/test",auth:"a".repeat(22),p256dh:"b".repeat(87)};
const db={push_subscriptions:{findFirst:async()=>row},notifications:{findFirst:async()=>({created_at:new Date()})}};
const noSend=async()=>{throw Error("unexpected call")};
test("off unless explicitly enabled",async()=>assert.equal(await deliver(null,a,b,{},noSend),"disabled"));
test("no eligible device",async()=>assert.equal(await deliver({push_subscriptions:{findFirst:async()=>null}},a,b,env,noSend),"skipped"));
test("stale notification",async()=>assert.equal(await deliver({...db,notifications:{findFirst:async()=>null}},a,b,env,noSend),"skipped"));
test("invalid provider",async()=>assert.equal(await deliver({...db,push_subscriptions:{findFirst:async()=>({...row,endpoint:"https://example.org"})}},a,b,env,noSend),"invalid"));
test("only opaque tag in payload",async()=>{
 let sent;
 assert.equal(await deliver(db,a,b,env,async(_,payload,options)=>{sent={payload,options};return {statusCode:201}}),"accepted");
 assert.deepEqual(JSON.parse(sent.payload),{tag:"tltl-"+a.replaceAll("-","")});
 assert.equal(sent.options.TTL,900);
});
for(const [code,result] of [[404,"expired"],[410,"expired"],[401,"credentials"],[403,"credentials"],[429,"retry"],[503,"retry"],[400,"rejected"],[undefined,"retry"]])
 test("response "+code,async()=>assert.equal(await deliver(db,a,b,env,async()=>{throw {statusCode:code}}),result));
for(const file of ["service-worker.js","notification-sw.js"]){
 test(file+" lock screen and click",async()=>{
  const events={},calls=[],origin="https://example.org";
  const self={location:{origin},addEventListener:(k,f)=>events[k]=f,registration:{showNotification:(t,v)=>calls.push([t,v])},
   clients:{matchAll:async()=>[{url:origin+"/settings",focus:()=>calls.push("wrong")}],openWindow:path=>calls.push(path)}};
  vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname,"../../FE/public",file),"utf8"),{self,URL});
  let task;
  const waitUntil=p=>{task=p};
  for(const data of [null,{json:()=>({title:"PRIVATE",body:"PRIVATE",tag:"PRIVATE"})},{json:()=>{throw Error()}}]){
    events.push({data,waitUntil});await task;
  }
  assert.equal(calls.length,3);assert(!JSON.stringify(calls).includes("PRIVATE"));
  events.notificationclick({waitUntil,notification:{close(){}}});await task;
  assert.equal(calls.at(-1),"/notifications");
  self.clients.matchAll=async()=>[{url:origin+"/notifications",focus:()=>calls.push("focused")}];
  events.notificationclick({waitUntil,notification:{close(){}}});await task;
  assert.equal(calls.at(-1),"focused");
 });
}
