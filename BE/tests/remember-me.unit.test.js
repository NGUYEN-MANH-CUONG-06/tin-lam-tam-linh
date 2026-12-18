const test = require("node:test");
const assert = require("node:assert/strict");
const validate = require("../src/middleware/validation.middleware");
const {loginSchema,googleLoginSchema} = require("../src/validators/auth.validator");
// Only the controller is under test. Do not load Prisma, Google or real settings.
function stub(path,exports) {
  const id=require.resolve(path);
  require.cache[id]={id,filename:id,loaded:true,exports};
}
const issue=async()=>({user:{},refreshToken:"fixture",accessToken:"fixture"});
stub("../src/services/auth.service",{login:issue,loginWithGoogle:issue,refresh:issue});
stub("../src/config/env",{NODE_ENV:"production",JWT_REFRESH_EXPIRES_IN:"1d"});
const controller=require("../src/controllers/auth.controller");
function response(){
  return {cookie(key,value,options){this.options=options},clearCookie(){},status(code){this.code=code;return this},json(){}};
}
for(const [method,schema,fields] of [
  ["login",loginSchema,{email:"fixture@example.com",password:"fixture"}],
  ["googleLogin",googleLoginSchema,{credential:"fixture"}]
]){
  for(const flag of [true,false,undefined,"false","true",1,null]){
    test(method+" rememberMe="+JSON.stringify(flag),async()=>{
      const req={body:{...fields,...(flag===undefined?{}:{rememberMe:flag})}};
      const res=response();
      let passed=false;
      validate(schema)(req,res,()=>{passed=true});
      if(flag!==undefined && typeof flag!=="boolean"){
        assert.equal(passed,false);assert.equal(res.code,422);return;
      }
      assert.equal(passed,true);
      await controller[method](req,res);
      assert.equal(res.options.httpOnly,true);
      assert.equal(res.options.secure,true);
      assert.equal(res.options.maxAge,flag?86400000:undefined);
    });
  }
}
for(const flag of ["0","1"])test("refresh header "+flag,async()=>{
  const res=response();
  await controller.refresh({headers:{"x-remember-me":flag},cookies:{}},res);
  assert.equal(res.options.maxAge,flag==="1"?86400000:undefined);
});
