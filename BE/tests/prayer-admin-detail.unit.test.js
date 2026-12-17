const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("../src/config/prisma");
const { getEditorialContext } = require("../src/repositories/admin.repository");
test("admin prayer submission uses current edit, not reviewer feedback", async t => {
  const stamp = new Date("2026-12-15T20:51:46.432Z");
  const row = { editorial_status:"IN_REVIEW", updated_at:stamp, ritual_id:"r" };
  const edit = { action:"CONTENT_EDITED", users:{full_name:"Editor"}, created_at:stamp,
    details:{ editorialStatus:"IN_REVIEW", reviewNote:"QA note", version:stamp.toISOString() } };
  const feedback = { action:"CONTENT_CHANGES_REQUESTED", details:{ reviewNote:"Admin note" }, created_at:new Date(0) };
  const logs = db.admin_audit_logs, rituals = db.rituals;
  const old = logs.findMany, lookup = rituals.findUnique;
  t.after(() => { logs.findMany=old; rituals.findUnique=lookup; });
  logs.findMany = async () => [edit,feedback];
  rituals.findUnique = async q => { assert.equal(q.where.id,"r"); return {title:"Ritual", active:false}; };
  const read = () => getEditorialContext("prayers","id",row);
  const result = await read();
  assert.equal(result.prayer_submission.note,"QA note");
  assert.equal(result.prayer_submission.sender,"Editor");
  assert.equal(result.prayer_submission.sentAt,stamp);
  assert.equal(result.prayer_submission.ritual.title,"Ritual");
  assert.equal(result.editor_feedback,"Admin note");
  assert.equal((await getEditorialContext("prayers","id")).prayer_submission,undefined);
  assert.equal((await getEditorialContext("culture_articles","id",row)).prayer_submission,undefined);
  edit.details.version = new Date(0).toISOString();
  assert.equal((await read()).prayer_submission.note,null);
  const raw = db.$queryRaw;
  let calls = 0;
  t.after(() => { db.$queryRaw = raw; });
  db.$queryRaw = async (parts, ...args) => {
    calls++;
    assert.deepEqual(args, ["id"]);
    assert.match(parts.join("?"), /target_id = \?::uuid/);
    return [edit, feedback].map(({users, ...log}) => ({
      ...log, full_name: users?.full_name || null
    }));
  };
  row.editorial_status="DRAFT";
  const draft = await read();
  assert.equal(draft.prayer_submission,undefined);
  assert.equal(draft.submitted_by,"Editor");
  assert.equal(draft.editor_feedback,"Admin note");
  assert.equal(draft.editor_feedback_meta.isPreviousRound,true);
  assert.equal(draft.editor_feedback_meta.revisionBase,undefined);
  assert.equal(calls,1);
});
