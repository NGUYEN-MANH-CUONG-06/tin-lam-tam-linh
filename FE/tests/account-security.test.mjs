import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {stripTypeScriptTypes} from "node:module";
// Run the service with fake storage and API. No real account or HTTP request.
const source=readFileSync(new URL("../src/data/authService.ts",import.meta.url),"utf8");
const js=stripTypeScriptTypes(source).replace(/^import .*$/gm,"").replace(/^export /gm,"")
  + "\nObject.assign(exports,{loginAccount,loginWithGoogle,verifyRegistrationEmail,isRememberedSession,loadStoredUser,saveStoredProfile});";
function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
for (const flag of [true,false]) test("profile identity retained "+flag,()=>{
 const auth={},localStorage=storage(),sessionStorage=storage();
 runInNewContext(js,{exports:auth,localStorage,sessionStorage});
 const profile={id:"fixture",role:"USER",name:"Liên",email:"fixture@example.com"};
 assert.equal(auth.saveStoredProfile(profile,flag),true);
 const saved=auth.loadStoredUser();
 assert.equal(saved.id,profile.id);
 assert.equal(saved.role,profile.role);
});
import {createSessionApiClient} from "../src/lib/sessionApiClient.ts";
const token=(sub,sid)=>"fixture."+Buffer.from(JSON.stringify({sub,sid})).toString("base64url")+".fixture";
for(const [sub,sid,retry] of [["B","2",false],["A","2",false],["A","1",true]]){
 test("retry after shared cookie refresh "+sub+sid,async()=>{
   let writes=0;
   const client=createSessionApiClient({baseUrl:"https://api.test",fetcher:async url=>{
     if(url.endsWith("/auth/refresh"))return Response.json({success:true,data:{accessToken:token(sub,sid)}});
     if(++writes===1)return Response.json({success:false},{status:401});
     return Response.json({success:true,data:true});
   }});
   client.setAccessToken(token("A","1"));
   const pending=client.apiRequest("/users/me",{method:"PATCH",body:"{}"});
   if(retry)assert.equal(await pending,true);
   else await assert.rejects(pending);
   assert.equal(writes,retry?2:1);
 });
}
