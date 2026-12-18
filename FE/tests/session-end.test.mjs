import test from "node:test";
import assert from "node:assert/strict";
import {createSessionApiClient} from "../src/lib/sessionApiClient.ts";
const reply=(status,code)=>Response.json({success:status===200,errors:code?[{code}]:[],data:{accessToken:"second"}},{status});
for(const [status,code,expected] of [[403,"ACCOUNT_INACTIVE","inactive"],[403,"ROLE_CHANGED","role"],[403],[429],[500]]){
 test("session response "+status+" "+code,async()=>{
  const events=[];
  const c=createSessionApiClient({baseUrl:"https://app.test",fetcher:async()=>reply(status,code),onSessionEnd:v=>events.push(v)});
  c.setAccessToken("first");
  await assert.rejects(c.apiRequest("/users/me"));
  assert.deepEqual(events,expected?[expected]:[]);
 });
}
for(const [refresh,after,event] of [[401,401,true],[403,401,true],[503,401,false],[200,401,true],[200,200,false],[200,403,false]]){
 test("refresh "+refresh+" then "+after,async()=>{
  const events=[];
  let requests=0;
  const c=createSessionApiClient({baseUrl:"https://app.test",onSessionEnd:v=>events.push(v),
   fetcher:async url=>url.endsWith("/auth/refresh")?reply(refresh):reply(++requests===1?401:after)});
  c.setAccessToken("first");
  const p=c.apiRequest("/users/me");
  if(after===200)await p;else await assert.rejects(p);
  assert.deepEqual(events,event?["expired"]:[]);
  assert.equal(requests,refresh===200?2:1);
 });
}
test("guest login failure does not end another session",async()=>{
 const c=createSessionApiClient({baseUrl:"https://app.test",fetcher:async()=>reply(401)});
 c.setAccessToken("first");
 await assert.rejects(c.apiRequest("/auth/login"));
 assert.equal(c.getSessionGeneration(),0);
});
