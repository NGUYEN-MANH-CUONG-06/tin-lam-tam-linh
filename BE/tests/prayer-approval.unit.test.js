const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/config/prisma");
const { reviewSchema } = require("../src/validators/admin.validator");
const { updateReview } = require("../src/repositories/admin.repository");
const expectedUpdatedAt = "2026-12-16T00:00:00.000Z";
const source = "https://example.com/test";
for (const note of ["       ", "1234567", "   12345   ", "12345678", "x".repeat(500), "x".repeat(501)]) {
  test("review note raw length " + note.length + " trimmed " + note.trim().length, () => {
    const result = reviewSchema.safeParse({ expectedUpdatedAt, verified:true, reviewNote:note });
    assert.equal(result.success, [8,500].includes(note.trim().length));
  });
}
const cases = [
  ["missing host", {source:"https://?qa=1"}, "sourceInvalid"],
  ["fragment only", {source:"https://#qa"}, "sourceInvalid"],
  ["invalid port", {source:"https://example.com:99999"}, "sourceInvalid"],
  ["stored invalid", {source:undefined}, "sourceInvalid", "https://?old"],
  ["no confirmation", {rightsConfirmed:false}, "rightsConfirmationRequired"],
  ["unknown", {usageRights:"unknown"}, "provenanceRequired"],
  ["permission needed", {usageRights:"permission-required"}, "provenanceRequired"],
  ["short locator", {sourceLocator:" A "}, "provenanceRequired"],
  ["stale", {expectedUpdatedAt:"2026-12-15T00:00:00.000Z"}, "versionConflict"],
  ["combined", {patch:{verified:true,active:true}}, "reviewAndPublishInOneStep"],
  ["valid", {}, "updated"],
  ["public domain", {usageRights:"public-domain"}, "updated"],
  ["stored valid", {source:undefined}, "updated"]
];
for (const [name, changes, key, saved=source] of cases) test("prayer approval "+name, async t => {
  let writes=0, audits=0;
  const row={id:"qa", updated_at:new Date(expectedUpdatedAt),active:false,verified:false,editorial_status:"IN_REVIEW",ritual_id:"ritual",source:saved};
  const tx={
    prayers:{findUnique:async()=>({...row}),updateMany:async({data})=>{writes++;Object.assign(row,data);return {count:1};}},
    admin_audit_logs:{findFirst:async()=>({actor_id:"editor"}),create:async()=>{audits++;}},
    rituals:{findFirst:async()=>({id:"ritual"})}
  };
  const old=db.$transaction;
  t.after(()=>{db.$transaction=old;});
  db.$transaction=async fn=>fn(tx);
  const result=await updateReview({model:"prayers",id:"qa",actorId:"admin",patch:{verified:true},expectedUpdatedAt,
    rightsConfirmed:true,source,sourceLocator:"Mục 2",usageRights:"confirmed",reviewNote:"QA approval",...changes});
  assert.ok(result[key],JSON.stringify(result));
  assert.equal(writes,Number(key==="updated"));
  assert.equal(audits,writes);
  assert.equal(row.active,false);
  assert.equal(row.editorial_status,writes?"APPROVED":"IN_REVIEW");
});
