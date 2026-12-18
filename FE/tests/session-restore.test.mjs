import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {stripTypeScriptTypes} from "node:module";
// Run the service with fake storage and API. No real account or HTTP request.
const source=readFileSync(new URL("../src/data/authService.ts",import.meta.url),"utf8");
const js=stripTypeScriptTypes(source).replace(/^import .*$/gm,"").replace(/^export /gm,"")
  + "\nObject.assign(exports,{restoreSession,loadStoredUser,saveStoredProfile});";
function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
class ApiError extends Error {
  constructor(status){super("fixture");this.status=status;this.errors=[]}
}
function fixture(){
  const auth={}, state={mode:"ok",calls:0};
  runInNewContext(js,{
    exports:auth,localStorage:storage(),sessionStorage:storage(),ApiError,
    getSessionGeneration:()=>1,isSessionCurrent:()=>true,setAccessToken(){},
    safeAuthErrorMessage:()=>"fixture",
    async refreshAccessTokenState(){
      state.calls++;
      if(state.mode==="invalid")return {status:"invalid"};
      if(state.mode==="offline")return {status:"unavailable",error:new Error("offline")};
      return {status:"authenticated"};
    },
    async apiRequest(){
      if(typeof state.mode==="number")throw new ApiError(state.mode);
      return {fullName:"Test",email:"test@example.com"};
    }
  });
  return {auth,state};
}
for(const mode of ["offline",408,429,503]){
  test("restore preserves profile and allows retry: "+mode,async()=>{
    const {auth,state}=fixture();
    auth.saveStoredProfile({name:"Test",email:"test@example.com"},true);
    state.mode=mode;
    const first=auth.restoreSession();
    assert.equal(auth.restoreSession(),first);
    assert.equal((await first).status,"unavailable");
    assert.equal(auth.loadStoredUser()?.email,"test@example.com");
    state.mode="ok";
    assert.equal((await auth.restoreSession()).status,"authenticated");
    assert.equal(state.calls,2);
  });
}
for(const mode of ["invalid",401,403]){
  test("invalid session clears profile: "+mode,async()=>{
    const {auth,state}=fixture();
    auth.saveStoredProfile({name:"Test",email:"test@example.com"},false);
    state.mode=mode;
    assert.equal((await auth.restoreSession()).status,"anonymous");
    assert.equal(auth.loadStoredUser(),null);
  });
}
test("guest startup skips refresh",async()=>{
  const {auth,state}=fixture();
  assert.equal((await auth.restoreSession()).status,"anonymous");
  assert.equal(state.calls,0);
});
