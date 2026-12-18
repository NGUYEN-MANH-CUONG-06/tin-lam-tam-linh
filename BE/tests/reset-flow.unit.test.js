const {test,beforeEach}=require("node:test");
const assert=require("node:assert/strict");
function stub(path,exports){
  const id=require.resolve(path);
  require.cache[id]={id,filename:id,loaded:true,exports};
}
let row,user,code,sends,revoked,fail;
const email="fixture@example.com";
const tokens={
  findFirst({where:w}){
    if(!row)return null;
    if(w.created_at)return row.created_at>w.created_at.gt?row:null;
    return !row.used_at && row.expires_at>w.expires_at.gt?row:null;
  },
  create({data}){row={...data,id:"token",created_at:new Date(),attempt_count:0,used_at:null}},
  async updateMany({where:w,data}){
    if(!row || row.used_at || (w.token_hash && w.token_hash!==row.token_hash))return {count:0};
    Object.assign(row,data);return {count:1};
  }
};
const db={password_reset_tokens:tokens,$transaction:fn=>fn(db),$queryRaw:()=>[user]};
stub("../src/config/prisma",db);
stub("../src/config/env",{JWT_ACCESS_SECRET:"fixture"});
stub("../src/utils/logger",{warn(){}});
stub("../src/utils/jwt",{});
stub("../src/utils/token",{});
stub("../src/utils/password",{hashPassword:async p=>"hash:"+p,comparePassword:async(p,h)=>h==="hash:"+p});
stub("../src/repositories/user.repository",{findByEmail:()=>user,findById:()=>user,updatePassword:(id,h,tx)=>{assert.equal(tx,db);user.password_hash=h}});
stub("../src/repositories/refresh-token.repository",{revokeAllForUser:(id,tx)=>{assert.equal(tx,db);revoked++}});
stub("../src/services/email.service",{isConfigured:()=>true,sendPasswordResetCodeEmail:async(e,c)=>{sends++;code=c;return !fail}});
const auth=require("../src/services/auth.service");
const send=()=>auth.requestPasswordReset(email);
const save=()=>auth.resetPassword(email,code,"NewPass1");
beforeEach(()=>{row=code=null;fail=false;sends=revoked=0;user={id:"user",status:"ACTIVE",email,password_hash:"hash:OldPass1"}});
test("cooldown and replacement",async()=>{
  const first=await send(),old=row;
  assert.deepEqual(await send(),first);assert.equal(sends,1);
  row.created_at=new Date(Date.now()-61000);await send();
  assert.ok(old.used_at);assert.equal(sends,2);
});
test("five wrong attempts",async()=>{
  await send();
  for(let i=0;i<5;i++)await assert.rejects(auth.verifyResetCode(email,code==="000000"?"000001":"000000"),{statusCode:400});
  assert.equal(row.attempt_count,5);await assert.rejects(save(),{statusCode:400});
});
test("expired after verification",async()=>{
  await send();await auth.verifyResetCode(email,code);row.expires_at=new Date(0);
  await assert.rejects(save(),{statusCode:400});assert.equal(revoked,0);
});
test("same password rejected, success revokes and consumes",async()=>{
  await send();await assert.rejects(auth.resetPassword(email,code,"OldPass1"),{statusCode:409});
  await save();assert.equal(user.password_hash,"hash:NewPass1");assert.equal(revoked,1);
  await assert.rejects(save(),{statusCode:400});
});
test("blocked account",async()=>{await send();user.status="BANNED";await assert.rejects(save(),{statusCode:400})});
test("password change cancels pending code",async()=>{
  await send();await auth.changePassword(user.id,{currentPassword:"OldPass1",newPassword:"OtherPass1"});
  assert.ok(row.used_at);await assert.rejects(save(),{statusCode:400});
});
test("delivery failure and unknown account return same body",async()=>{
  fail=true;const result=await send();assert.ok(row.used_at);user=null;assert.deepEqual(await send(),result);
});
