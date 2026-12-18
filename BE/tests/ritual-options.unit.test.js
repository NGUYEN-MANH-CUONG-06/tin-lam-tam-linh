const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");

test("GET /admin/ritual-options", async (t) => {
  t.mock.method(require("dotenv"), "config", () => ({}));

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "postgresql://localhost:1/test";
  process.env.JWT_ACCESS_SECRET = require("node:crypto")
    .randomBytes(32)
    .toString("hex");

  const users = require("../src/repositories/user.repository");
  const service = require("../src/services/content.service");
  const { signAccessToken } = require("../src/utils/jwt");

  const app = express();

  app.use("/admin", require("../src/routes/admin.routes"));
  app.use(require("../src/middleware/error.middleware"));

  let user;

  t.mock.method(users, "findAuthStateById", async () => user);

  const page = {
    items: [],
    nextOffset: null,
  };

  const list = t.mock.method(
    service,
    "listRitualOptionsPage",
    async () => page,
  );

  const server = app.listen(0, "127.0.0.1");

  t.after(() => server.close());

  await once(server, "listening");

  const url =
    "http://127.0.0.1:" + server.address().port + "/admin/ritual-options";

  const scenarios = [
    ["GUEST", "", 401],
    ["USER", "", 403],
    ["EDITOR", "", 200],
    ["ADMIN", "?limit=100&offset=5", 200],
    ["EDITOR", "?limit=0", 422],
    ["EDITOR", "?limit=101", 422],
    ["EDITOR", "?offset=-1", 422],
    ["EDITOR", "?offset=5001", 422],
  ];

  for (const [role, query, status] of scenarios) {
    await t.test(role + query + " -> " + status, async () => {
      user = {
        id: "test",
        role,
        status: "ACTIVE",
        password_hash: "fixture",
      };

      const headers =
        role === "GUEST"
          ? {}
          : {
              authorization: "Bearer " + signAccessToken(user, "00000000-0000-4000-8000-000000000001"),
            };

      list.mock.resetCalls();

      const res = await fetch(url + query, { headers });
      const body = await res.json();

      assert.equal(res.status, status);

      assert.equal(list.mock.callCount(), status === 200 ? 1 : 0);

      if (status === 200) {
        assert.deepEqual(body.data, page);

        assert.deepEqual(
          list.mock.calls[0].arguments[0],
          query ? { limit: 100, offset: 5 } : { limit: 50, offset: 0 },
        );
      }
    });
  }
});
