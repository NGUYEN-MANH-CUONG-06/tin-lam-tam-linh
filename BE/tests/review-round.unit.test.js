const test = require("node:test");
const assert = require("node:assert/strict");
const { isPreviousRound, prayerRevisionHash } = require("../src/services/review-round");
const feedback = { target_id:"a", action:"CONTENT_CHANGES_REQUESTED" };
const draft = { target_id:"a", action:"CONTENT_EDITED", details:{ editorialStatus:"DRAFT" } };
const sent = { ...draft, details:{ editorialStatus:"IN_REVIEW" } };
test("draft saves preserve current feedback", () => {
  assert.equal(isPreviousRound([draft,draft,feedback,sent],feedback),false);
});
test("resubmission closes the round even after withdrawal and draft saves", () => {
  assert.equal(isPreviousRound([draft,sent,feedback],feedback),true);
});
test("another record cannot close this round", () => {
  assert.equal(isPreviousRound([{...sent,target_id:"b"},feedback],feedback),false);
});
test("only editorial fields affect prayer comparison", () => {
  const row = { title:"Lễ", content:"Một hai", editorial_metadata:{sourceLocator:"Mục 2"} };
  const hash = prayerRevisionHash(row);
  assert.equal(prayerRevisionHash({...row,title:row.title.normalize("NFD"),content:" Một  hai\n",reviewNote:"changed",updated_at:new Date()}),hash);
  for(const key of ["title","category","region","ritual_id","language_style","content","source"])
    assert.notEqual(prayerRevisionHash({...row,[key]:"new"}),hash);
  assert.notEqual(prayerRevisionHash({...row,editorial_metadata:{sourceLocator:"Mục 3"}}),hash);
});
test("only admin returns record the prayer baseline", async t => {
  const prisma = require("../src/config/prisma");
  const repo = require("../src/repositories/content-editor.repository");
  const original = prisma.$transaction;
  t.after(()=>{prisma.$transaction=original});
  const row = {id:"a", updated_at:new Date(), editorial_status:"IN_REVIEW",content:"QA"};
  let data;
  prisma.$transaction = fn=>fn({prayers:{findUnique:async()=>row,updateMany:async()=>({count:1})},
    admin_audit_logs:{findFirst:async()=>({id:"x"}),create:async q=>{data=q.data}}});
  for(const withdraw of [false,true]){
    await repo.transitionToDraft("prayers","a","actor",row.updated_at.toISOString(),"QA request",withdraw);
    assert.equal(data.details.prayerRevisionHashV1,withdraw?undefined:prayerRevisionHash(row));
  }
});
