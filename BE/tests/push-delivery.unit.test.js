const test=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {deliver}=require("../src/services/push-delivery");
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002";
const env={WEB_PUSH_ENABLED:"true",VAPID_PUBLIC_KEY:"test",VAPID_PRIVATE_KEY:"test",VAPID_SUBJECT:"mailto:test@example.org"};
const row={created_at:new Date(),user_id:a,endpoint:"https://fcm.googleapis.com/test",auth:"a".repeat(22),p256dh:"b".repeat(87)};
const db={push_subscriptions:{findFirst:async()=>row},notifications:{findFirst:async()=>({created_at:new Date()})}};
const noSend=async()=>{throw Error("unexpected call")};
for(const kind of ["current","deleted","disabled","later","changed","yesterday","midnight","old-slot"]){
  test("queued memorial "+kind,async t=>{
    const day="2027-01-01";
    const now=new Date(day+(kind==="midnight"?"T23:59:40":"T08:01:00")+"+07:00");
    t.mock.timers.enable({apis:["Date"],now:now.getTime()});
    const data={kind:"memorial",anniversaryId:b,date:day,day:kind==="yesterday"?"2026-12-31":day};
    const note={created_at:kind==="old-slot"?new Date(day+"T07:59:00+07:00"):now,dedupe_key:"mem:"+b+":"+data.day,data};
    const local={...db,notifications:{findFirst:async()=>note},
      memorial_anniversaries:{findFirst:async({where})=>{
        assert.deepEqual(where,{id:b,repeat_yearly:true,memorials:{user_id:a}});
        return kind==="deleted"?null:{id:b,calendar:"SOLAR",month:1,day:kind==="changed"?2:1,
          reminder_options:{offsets:kind==="disabled"?[]:[0,1],time:kind==="later"?"09:00":"08:00"}};
      }}};
    let ttl;
    const result=await deliver(local,a,b,env,async(_,body,options)=>{
      ttl=options.TTL;
      return {statusCode:201};
    });
    const valid=kind==="current"||kind==="midnight";
    assert.equal(result,valid?"accepted":"skipped");
    assert.equal(ttl,valid?(kind==="midnight"?20:900):undefined);
  });
}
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
