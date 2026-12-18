import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {stripTypeScriptTypes} from "node:module";
// Run the service with fake storage and API. No real account or HTTP request.
const source=readFileSync(new URL("../src/data/authService.ts",import.meta.url),"utf8");
const js=stripTypeScriptTypes(source).replace(/^import .*$/gm,"").replace(/^export /gm,"")
  + "\nObject.assign(exports,{registerAccount,requestEmailVerification});";
class ApiError extends Error {
  constructor(status,code){super("fixture");this.status=status;this.errors=code?[{code}]:[]}
}
for(const [status,code,recover] of [[503,"VERIFICATION_DELIVERY_FAILED",true],[503,null,false],[409,null,false],[0,null,false],[201,null,false]]){
  test("registration response "+status+" "+code,async()=>{
    const auth={},paths=[];
    runInNewContext(js,{exports:auth,ApiError,safeAuthErrorMessage:()=>"fixture",
      apiRequest:async(path,init)=>{
        paths.push(path);
        const body=JSON.parse(init.body);
        assert.equal(body.email,"test@example.com");
        if(path==="/auth/register"&&status!==201)throw new ApiError(status,code);
        return {email:body.email};
      }});
    const result=await auth.registerAccount("Test"," Test@example.com ","fixture");
    assert.equal(result.success,status===201);
    assert.equal(!!result.deliveryFailed,recover);
    if(recover){
      await auth.requestEmailVerification(result.email);
      assert.deepEqual(paths,["/auth/register","/auth/request-email-verification"]);
    }
  });
}
