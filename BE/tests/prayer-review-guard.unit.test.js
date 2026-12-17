const test = require("node:test");
const assert = require("node:assert/strict");
const prisma = require("../src/config/prisma");
const { save } = require("../src/repositories/content-editor.repository");
const id = "12345678-1234-4234-8234-123456789abc";
const time = new Date("2026-01-01T00:00:00Z");
const approved = { created_at: time, users: { full_name: "QA" },
  details: { after: { verified: true }, rightsConfirmed: true,
    usageRights: "confirmed", sourceLocator: "Page 2" } };
const valid = { id, active: true, verified: true, editorial_status: "PUBLISHED",
  checklists: [{ id: "one", label: "Prepare" }] };
for (const [name, row, logs, ok, draft] of [
  ["missing", null, [approved], false],
  ["inactive", { ...valid, active: false }, [approved], false],
  ["unverified", { ...valid, verified: false }, [approved], false],
  ["hidden", { ...valid, editorial_status: "HIDDEN" }, [approved], false],
  ["revoked", { ...valid, editorial_status: "REVOKED" }, [approved], false],
  ["blank checklist", { ...valid, checklists: [{id:"a",label:" "}] }, [approved], false],
  ["missing review", valid, [], false],
  ["invalid review", valid, [{ ...approved, details: {} }], false],
  ["published", valid, [approved], true],
  ["unlinked draft", null, [], true, true],
]) for (const edit of [false, true]) {
  test("prayer " + (edit ? "update " : "create ") + name, async t => {
    let queries = 0, writes = 0, audits = 0;
    const record = { id: "prayer", updated_at: time, editorial_status: "DRAFT" };
    const tx = {
      $queryRaw: async (sql, value) => {
        queries++;
        assert.equal(value, id);
        assert.match(sql.join("?"), /FOR SHARE/);
        return row ? [row] : [];
      },
      prayers: { findUnique: async () => record,
        create: async () => { writes++; return record; },
        updateMany: async () => { writes++; return { count: 1 }; } },
      admin_audit_logs: { findFirst: async () => ({ id: "owner" }),
        findMany: async q => { if(q.where.target_type === "prayers") return []; assert.deepEqual(q.where.target_id.in, [id]); return logs; },
        create: async () => { audits++; } },
    };
    const previous = prisma.$transaction;
    t.after(() => { prisma.$transaction = previous; });
    prisma.$transaction = fn => fn(tx);
    const run = () => save("prayers", edit ? record.id : null, "editor", {
      ritual_id: draft ? null : id, editorialStatus: draft ? "DRAFT" : "IN_REVIEW",
      expectedUpdatedAt: time.toISOString(), reviewNote: "Review this prayer"
    }, true);
    if (ok) await run();
    else await assert.rejects(run, e => e.statusCode === 422 && e.errors[0].field === "ritual_id");
    assert.equal(queries, draft ? 0 : 1);
    assert.equal(writes, Number(ok));
    assert.equal(audits, Number(ok));
  });
}
