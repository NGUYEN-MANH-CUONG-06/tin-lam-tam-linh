import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, createSessionApiClient } from "../src/lib/sessionApiClient.ts";

const baseUrl = "https://example.com/api/v1";

for (const [failure, expected] of [
  [401, 401],
  [403, 401],
  [500, 500],
  [502, 502],
  [503, 503],
  [504, 504],
  ["network", 0],
  ["timeout", 0],
]) {
  test("refresh " + failure + " returns " + expected, async () => {
    const calls = [];

    const client = createSessionApiClient({
      baseUrl,

      fetcher: async (url, init) => {
        calls.push([url, init.method]);

        if (url !== baseUrl + "/auth/refresh") {
          return Response.json(
            { success: false },
            { status: 401 }
          );
        }

        if (failure === "network") {
          throw new TypeError("Offline");
        }

        if (failure === "timeout") {
          throw new DOMException("Timeout", "TimeoutError");
        }

        return Response.json(
          { success: false },
          { status: failure }
        );
      },
    });

    client.setAccessToken("mock-token");

    await assert.rejects(
      client.apiRequest("/save", { method: "POST" }),
      err => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, expected);

        if (failure === "timeout") {
          assert.match(err.message, /thời gian chờ/i);
        }

        if (failure === "network") {
          assert.match(err.message, /kết nối/i);
        }

        return true;
      }
    );

    assert.deepEqual(calls, [
      [baseUrl + "/save", "POST"],
      [baseUrl + "/auth/refresh", "POST"],
    ]);
  });
}
