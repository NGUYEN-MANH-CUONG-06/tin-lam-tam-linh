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
for(const method of ["loginAccount","loginWithGoogle","verifyRegistrationEmail"]){
  for(const flag of [true,false,undefined])test(method+" preference "+flag,async()=>{
    const calls=[], auth={}, localStorage=storage(), sessionStorage=storage();
    const user={id:"1",email:"user@example.com",fullName:"Test"};
    const api={beginSessionTransition:()=>1,isSessionCurrent:()=>true,setAccessToken(){},
      async apiRequest(path,options){
        calls.push([path,JSON.parse(options.body)]);
        return {user,accessToken:"fixture"};
      }};
    runInNewContext(js,{exports:auth,localStorage,sessionStorage,...api,trackProductEvent(){}});
    auth.saveStoredProfile({name:"Prior",email:"prior@example.com"},flag!==true);
    const args={loginAccount:[user.email,"fixture"],loginWithGoogle:["fixture"],
      verifyRegistrationEmail:[user.email,"123456","fixture"]}[method];
    if(flag!==undefined)args.push(flag);
    const result=await auth[method](...args);
    assert.equal(result.success,true);
    assert.equal(calls.at(-1)[0],method==="loginWithGoogle"?"/auth/google":"/auth/login");
    if(method==="verifyRegistrationEmail")assert.equal(calls[0][0],"/auth/verify-email");
    assert.equal(calls.at(-1)[1].rememberMe,flag===true);
    assert.equal(auth.isRememberedSession(),flag===true);
    assert.equal(auth.loadStoredUser()?.email,user.email);
  });
}
