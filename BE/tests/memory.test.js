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
