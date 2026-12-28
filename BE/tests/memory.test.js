const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../src/app");
const prisma = require("../src/config/prisma");

test("calendar notes are private and account-scoped; memorial routes are removed", { timeout: 30_000 }, async t => {
  const account = require("./verified-test-account").testAccounts(t, "/api/auth");
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = require("node:crypto").randomUUID();
  async function request(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { response, payload: await response.json() };
  }
  const register = email => account(request, email, "Memory Test", "StrongPassword123");
  try {
    const token = await register(`memory-${suffix}@example.com`);
    const other = await register(`memory-other-${suffix}@example.com`);
    assert.equal((await request("/api/memory/memorial", { token })).response.status, 404);
    assert.equal((await request("/api/memorials", { token })).response.status, 404);
    const note = await request("/api/memory/calendar/notes", { method: "POST", token, body: { title: "Ngày thiện lành", day: 17, month: 10, year: 2024 } });
    assert.equal(note.response.status, 201);
    const user = await prisma.users.findUniqueOrThrow({
      where: { email: "memory-" + suffix + "@example.com" }
    });
    const service = require("../src/services/memory.service");
    const input = { title: "Concurrent", day: 17, month: 10, year: 2024 };
    await Promise.all(Array.from({ length: 8 }, () => prisma.$queryRaw`SELECT 1 FROM pg_sleep(0.05)`));
    const rows = await Promise.all(Array.from({ length: 8 }, () =>
      service.createNote(user.id, input)));
    assert.equal(new Set(rows.map(row => row.id)).size, 1);
    assert.equal(await prisma.calendar_notes.count({
      where: { user_id: user.id, title: input.title }
    }), 1);
    const next = await service.createNote(user.id, { ...input, day: 18 });
    assert.notEqual(next.id, rows[0].id);
    const path = "/api/memory/calendar/notes";
    const post = body => request(path, { method: "POST", token, body });
    for (const bad of [{ day: true }, { month: [4] }, { month: 4, day: 31 }]) {
      assert.equal((await post({ ...input, ...bad })).response.status, 422);
    }
    const del = (id, who) => request(path + "/" + id, { method: "DELETE", token: who });
    assert.equal((await del("bad-id", token)).response.status, 422);
    assert.equal((await del(note.payload.data.id, other)).response.status, 404);
    const body = { ...input, title: "Concurrent API" };
    const batch = await Promise.all(Array.from({ length: 8 }, () => post(body)));
    for (const res of batch) assert.equal(res.response.status, 201);
    const ids = new Set(batch.map(res => res.payload.data.id));
    const stored = await prisma.calendar_notes.findMany({
      where: { user_id: user.id, title: body.title }
    });
    assert.equal(stored.length, 1);
    assert.deepEqual(ids, new Set([stored[0].id]));
    const plan = { ...input, title: "Conflict" };
    const first = await post({ ...plan, note: "8h" });
    assert.equal(first.response.status, 201);
    for (const note of ["10h", ""]) {
      assert.equal((await post({ ...plan, note })).response.status, 409);
    }
    for (const data of [plan, { ...plan, note: " 8h " }]) {
      const retry = await post(data);
      assert.equal(retry.response.status, 201);
      assert.equal(retry.payload.data.id, first.payload.data.id);
      assert.equal(retry.payload.data.note, "8h");
    }
    const otherNotes = await request("/api/memory/calendar/notes", { token: other });
    assert.equal(otherNotes.payload.data.items.length, 0);
    const deleted = await request(`/api/memory/calendar/notes/${note.payload.data.id}`, { method: "DELETE", token });
    assert.equal(deleted.response.status, 200);

  } finally {
    server.close();
    try {
      const emails = ["memory-" + suffix + "@example.com", "memory-other-" + suffix + "@example.com"];
      const users = await prisma.users.findMany({ where:{ email:{ in:emails } }, select:{id:true} });
      const ids = users.map(u=>u.id);
      if (ids.length) {
        await prisma.calendar_notes.deleteMany({where:{user_id:{in:ids}}});
        await prisma.refresh_tokens.deleteMany({where:{user_id:{in:ids}}});
        await prisma.users.deleteMany({where:{id:{in:ids}}});
      }
    } finally { await prisma.$disconnect(); }
  }
});
