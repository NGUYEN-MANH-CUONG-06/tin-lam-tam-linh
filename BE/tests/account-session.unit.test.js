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
async function check(token){
 const res={status(code){this.code=code;return this},json(){}};
 await auth({get:()=> "Bearer "+token},res,e=>{if(e)throw e;res.code=200});
 return res.code;
}
test("current session",async()=>assert.equal(await check(signAccessToken(user,session)),200));
test("missing session",()=>assert.throws(()=>signAccessToken(user)));
test("revoked session",async()=>assert.equal(await check(signAccessToken(user,randomUUID())),401));
test("wrong owner",async()=>assert.equal(await check(signAccessToken({...user,id:randomUUID()},session)),401));
test("old password",async()=>assert.equal(await check(signAccessToken({...user,password_hash:"old"},session)),401));
test("blocked",async()=>{user.status="BANNED";try{assert.equal(await check(signAccessToken(user,session)),403)}finally{user.status="ACTIVE"}});
const {profileSchema}=require("../src/validators/user.validator");
for(const extra of ["id","role","status","email","password_hash"]) test("reject profile field "+extra,()=>{
 assert.equal(profileSchema.safeParse({fullName:"An",[extra]:"fixture"}).success,false);
});
test("name limits",()=>{
 assert.equal(profileSchema.parse({fullName:"  Liên  "}).fullName,"Liên");
 for(const fullName of ["   ","a".repeat(121)])assert.equal(profileSchema.safeParse({fullName}).success,false);
});
