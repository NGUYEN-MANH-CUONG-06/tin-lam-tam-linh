const test=require("node:test"),assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
function stub(path,exports){
 const id=require.resolve(path);
 require.cache[id]={id,filename:id,loaded:true,exports};
}
stub("../src/config/env",{JWT_ACCESS_SECRET:"unit-only-fixture-long-secret",JWT_ACCESS_EXPIRES_IN:"5m"});
const user={id:randomUUID(),role:"USER",password_hash:"fixture",status:"ACTIVE"};
const session=randomUUID();
stub("../src/config/prisma",{users:{findFirst({where}){
 const rule=where.refresh_tokens.some;
 assert.equal(rule.revoked_at,null);
 assert.ok(rule.expires_at.gt instanceof Date);
 return where.id===user.id && rule.id===session ? user:null;
}}});
const auth=require("../src/middleware/auth.middleware");
const {signAccessToken}=require("../src/utils/jwt");
for(const [name,roles] of [["Admin",["ADMIN"]],["Editor",["EDITOR"]],["ContentTeam",["EDITOR","ADMIN"]]]){
 const guard=require("../src/middleware/require"+name+".middleware");
 for(const role of [null,"USER","EDITOR","ADMIN","UNKNOWN"]){
  test(name+" / "+(role??"guest"),()=>{
   let status;
   guard({user:role?{role}:undefined},{},e=>{status=e?e.statusCode:200});
   assert.equal(status,roles.includes(role)?200:403);
  });
 }
}
for(const [role,status,expected,code] of [["USER","ACTIVE",200],["ADMIN","ACTIVE",403,"ROLE_CHANGED"],["USER","BANNED",403,"ACCOUNT_INACTIVE"],["USER","INACTIVE",403,"ACCOUNT_INACTIVE"]]){
 test("live account "+role+" "+status,async()=>{
  const token=signAccessToken({...user,role},session);
  const res={status(n){this.code=n;return this},json(data){this.reason=data.errors[0]?.code}};
  user.status=status;
  try{
   await auth({get:()=>"Bearer "+token},res,e=>{if(e)throw e;res.code=200});
   assert.equal(res.code,expected);assert.equal(res.reason,code);
  }finally{user.status="ACTIVE"}
 });
}
