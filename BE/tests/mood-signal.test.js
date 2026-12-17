if (process.env.NODE_ENV !== "test") throw Error("Test only");
process.env.PRIVATE_DATA_KEY = require("node:crypto").randomBytes(32).toString("hex");
const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../src/app");
const prisma = require("../src/config/prisma");

test("mood check-ins and saved signals are authenticated and account-scoped", { timeout: 30_000 }, async (t) => {
  const create = require("./verified-test-account").testAccounts(t, "/api/auth");
  const uuid = require("node:crypto").randomUUID;
  const suffix = uuid();
  const sources = [1,2,3].map(i => "qa-" + suffix + "-" + i);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const emails = [`mood-${suffix}@example.com`, `mood-other-${suffix}@example.com`];

  async function request(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { response, payload: await response.json() };
  }

  const register = email => create(request,email,"Mood Test","StrongPassword123");
  const {signalContentHash} = require("../src/services/signal-publication");
  try {
    const token = await register(emails[0]);
    const otherToken = await register(emails[1]);
    const reviewer = await prisma.users.findUniqueOrThrow({where:{email:emails[1]}});
    const data = sources.map((source,i) => {
      const row = {
        id:uuid(), source, title:"QA An yên", mood:"PEACEFUL", region:"NATIONWIDE",
        context_key:"general", category:"QA", advice:"Nghỉ một chút",
        content:JSON.stringify({poem:{line1:"QA",line2:"Test"},action:{title:"QA"},metadata:{contentKind:"editorial",contentAuthor:"QA",
          contentRightsBasis:"QA",contentType:"GROUP_AUTHORED",quotationVerified:false}}),
        active:true, editorial_status:"PUBLISHED", reviewed_by:reviewer.id,
        reviewed_at:new Date(), created_at:new Date(Date.UTC(2000,0,1,0,0,i)),
      };
      return {...row, approved_content_hash:i===2 ? null : signalContentHash(row)};
    });
    await prisma.signals.createMany({data});
    const publicSignals = await request("/api/signals?mood=An%20y%C3%AAn&limit=100");
    assert.equal(publicSignals.response.status, 200);
    const items = publicSignals.payload.data.items.filter(item => sources.includes(item.id));
    assert.deepEqual(items.map(item=>item.id), sources.slice(0,2));
    assert.ok(items.every(item=>item.mood==="An yên"));

    const anonymousCheckIn = await request("/api/moods/check-ins", {
      method: "POST",
      body: { mood: "An yên" },
    });
    assert.equal(anonymousCheckIn.response.status, 401);

    const created = await request("/api/moods/check-ins", {
      method: "POST",
      token,
      body: {
        mood: "An yên",
        signalId: sources[0],
        note: "Một ngày dịu lại",
        intensity: 4,
      },
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.data.checkIn.mood, "An yên");
    assert.equal(created.payload.data.checkIn.signalId, sources[0]);
    assert.equal(created.payload.data.signal.id, sources[0]);

    const latest = await request("/api/moods/check-ins/today", { token });
    assert.equal(latest.response.status, 200);
    assert.equal(latest.payload.data.checkIn.id, created.payload.data.checkIn.id);

    const action = await request(`/api/moods/check-ins/${created.payload.data.checkIn.id}/action`, {
      method: "PATCH",
      token,
      body: { actionDone: true },
    });
    assert.equal(action.response.status, 200);
    assert.equal(action.payload.data.actionDone, true);

    const saved = await request("/api/signals/" + sources[0] + "/save", {
      method: "POST",
      token,
      body: { checkInId: created.payload.data.checkIn.id },
    });
    assert.equal(saved.response.status, 201);
    assert.equal(saved.payload.data.signalId, sources[0]);
    assert.equal(saved.payload.data.journal, "Một ngày dịu lại");

    const starred = await request(`/api/signals/saved/${created.payload.data.checkIn.id}`, {
      method: "PATCH",
      token,
      body: { starred: true },
    });
    assert.equal(starred.response.status, 200);
    assert.equal(starred.payload.data.starred, true);

    const savedList = await request("/api/signals/saved", { token });
    assert.equal(savedList.response.status, 200);
    assert.equal(savedList.payload.data.items.length, 1);
    assert.equal(savedList.payload.data.items[0].starred, true);

    const otherSavedList = await request("/api/signals/saved", { token: otherToken });
    assert.deepEqual(otherSavedList.payload.data.items, []);

    const stats = await request("/api/moods/check-ins/statistics", { token });
    assert.equal(stats.response.status, 200);
    assert.equal(stats.payload.data.total, 1);

    const removed = await request(`/api/signals/saved/${created.payload.data.checkIn.id}`, {
      method: "DELETE",
      token,
    });
    assert.equal(removed.response.status, 200);

    const afterRemove = await request("/api/signals/saved", { token });
    assert.deepEqual(afterRemove.payload.data.items, []);
  } finally {
    server.close();
    try {
      const users = await prisma.users.findMany({where:{email:{in:emails}},select:{id:true}});
      const ids = users.map(u=>u.id);
      await prisma.$transaction([
        prisma.mood_checkins.deleteMany({where:{user_id:{in:ids}}}),
        prisma.signals.deleteMany({where:{source:{in:sources}}}),
        prisma.refresh_tokens.deleteMany({where:{user_id:{in:ids}}}),
        prisma.users.deleteMany({where:{id:{in:ids}}}),
      ]);
    } finally { await prisma.$disconnect(); }
  }
});
