const test=require("node:test");
const assert=require("node:assert/strict");
const {createEmailVerificationService}=require("../src/services/email-verification.service");
const {ACCOUNT_STATUS}=require("../src/constants/role.constant");
function fixture(){
  const user={id:"test",email:"test@example.com",status:ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION};
  const records=[];
  const tokens={
    async create({data}){records.push({...data,id:records.length,used_at:null})},
    async updateMany({where,data}){
      let count=0;
      for(const r of records){
        if(r.used_at || (where.token_hash && r.token_hash!==where.token_hash) ||
          (where.id!==undefined && r.id!==where.id))continue;
        Object.assign(r,data);count++;
      }
      return {count};
    },
    async findFirst(){return records.find(r=>!r.used_at)}
  };
  const prisma={email_verification_tokens:tokens,$transaction:fn=>fn(prisma),users:{update:async()=>user}};
  const state={configured:true,fail:false,sent:[]};
  const service=createEmailVerificationService({prisma,userRepository:{findByEmail:async()=>user},
    secret:"fixture",generateCode:()=>String(123456+records.length),
    emailService:{isConfigured:()=>state.configured,sendEmailVerificationCodeEmail:async(_,code)=>{
      if(state.fail)throw Error("fixture");state.sent.push(code);
    }}});
  return {service,state,user,records};
}
test("delivery failure marks the undelivered code used and reports recovery",async()=>{
  const {service,state,user,records}=fixture();
  state.fail=true;
  await assert.rejects(service.issue(user),e=>e.statusCode===503&&e.errors[0]?.code==="VERIFICATION_DELIVERY_FAILED");
  assert.ok(records[0].used_at);
});
test("missing configuration is distinct from delivery failure",async()=>{
  const {service,state,user,records}=fixture();
  state.configured=false;
  await assert.rejects(service.issue(user),e=>e.statusCode===503&&!e.errors.length);
  assert.equal(records.length,0);
});
test("resend after a failed delivery allows one verification",async()=>{
  const {service,state,user}=fixture();
  state.fail=true;
  await assert.rejects(service.issue(user));
  state.fail=false;
  await service.request(user.email);
  assert.equal(state.sent.length,1);
  await service.verify(user.email,state.sent[0]);
  await assert.rejects(service.verify(user.email,state.sent[0]));
});
