const assert = require("node:assert/strict");
function testAccounts(t, prefix) {
  const url = new URL(process.env.TEST_DATABASE_URL);
  if (process.env.NODE_ENV !== "test" || process.env.DATABASE_URL !== url.href ||
      url.protocol !== "postgresql:" || url.host !== "127.0.0.1:55432" ||
      url.pathname !== "/tin_lam_test" || url.search || url.hash) throw Error("Local test DB required");
  const mail = require("../src/services/email.service");
  const inbox = new Map();
  t.mock.method(mail, "isConfigured", () => true);
  t.mock.method(mail, "sendEmailVerificationCodeEmail", async (email, code) => {
    inbox.set(email, code);
  });
  return async function create(request, email, fullName, password) {
    const post = (path, body) => request(prefix + path, { method:"POST", body });
    const signup = await post("/register", { fullName, email, password });
    assert.equal(signup.response.status, 201);
    assert.equal(signup.payload.data.verificationRequired, true);
    assert.equal(signup.payload.data.accessToken, undefined);
    const code = inbox.get(email);
    assert.ok(typeof code === "string" && /^\d{6}$/.test(code));
    inbox.delete(email);
    const verification = await post("/verify-email", {email, code});
    assert.equal(verification.response.status, 200);
    assert.equal(verification.payload.data.verified, true);
    const session = await post("/login", {email, password});
    assert.equal(session.response.status, 200);
    assert.ok(session.payload.data.accessToken);
    return session.payload.data.accessToken;
  };
}
module.exports = { testAccounts };
