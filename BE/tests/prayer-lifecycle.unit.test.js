const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/config/prisma");
const { updateReview } = require("../src/repositories/admin.repository");
const { revokeApprovalToDraft } = require("../src/repositories/content-editor.repository");

function fixture(t) {
  const row = { id:"sample", title:"QA", content:"Original", ritual_id:"ritual",
    source:"https://example.com/reference", updated_at:new Date(), editorial_status:"IN_REVIEW", active:false, verified:false };
  const logs = [];
  const tx = {
    prayers:{
      findUnique:async()=>structuredClone(row),
      updateMany:async({where,data})=>{
        assert.equal(where.id,row.id);
        assert.ok(row.updated_at>=where.updated_at.gte && row.updated_at<where.updated_at.lt);
        Object.assign(row,data);
        return {count:1};
      }
    },
    rituals:{findFirst:async()=>({id:"ritual"})},
    admin_audit_logs:{
      findFirst:async()=>({actor_id:"editor"}),
      findMany:async({where})=>logs.filter(l=>l.action===where.action),
      create:async({data})=>logs.unshift(structuredClone(data))
    }
  };
  const original=db.$transaction;
  t.after(()=>{db.$transaction=original;});
  db.$transaction=async fn=>fn(tx);
  const run=(patch,extra={})=>updateReview({model:"prayers",id:row.id,actorId:"admin",
    expectedUpdatedAt:row.updated_at.toISOString(),reviewNote:"Offline test",patch,...extra});
  const approve=()=>run({verified:true},{source:row.source,sourceLocator:"Mục 2",rightsConfirmed:true,usageRights:"confirmed"});
  const revoke=()=>revokeApprovalToDraft("prayers",row.id,"admin",row.updated_at.toISOString(),"Offline revoke");
  const state=(status,verified,active)=>assert.deepEqual([row.editorial_status,row.verified,row.active],[status,verified,active]);
  return {row,logs,run,approve,revoke,state};
}

test("approve, publish, hide, republish, revoke and prevent republication",async t=>{
  const {run,approve,revoke,state,logs}=fixture(t);
  await approve();state("APPROVED",true,false);
  await run({active:true});state("PUBLISHED",true,true);
  await run({active:false});state("HIDDEN",true,false);
  await run({active:true});state("PUBLISHED",true,true);
  await revoke();state("DRAFT",false,false);
  assert.equal(logs[0].action,"CONTENT_APPROVAL_REVOKED");
  assert.equal((await run({active:true})).approvalRequired,true);
  state("DRAFT",false,false);
  assert.equal(logs.length,5);
});
test("changed content requires fresh review",async t=>{
  const {row,run,approve,state,logs}=fixture(t);
  await approve();row.content="Edited";
  assert.equal((await run({active:true})).approvalVersionMismatch,true);
  state("APPROVED",true,false);
  assert.equal(logs.length,1);
});
for(const active of [true,false]) test("visibility preserves approved source, active="+active,async t=>{
  const {row,run,approve,state}=fixture(t);
  await approve();
  if(!active)await run({active:true});
  const source=row.source;
  await run({active},{source:"https://example.com/other"});
  assert.equal(row.source,source);
  state(active?"PUBLISHED":"HIDDEN",true,active);
});
