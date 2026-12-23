const path = require("node:path");
const testConfig = require("dotenv").config({ path: path.resolve(__dirname, "../.env.test") });

if (!process.env.TEST_DATABASE_URL) {
  throw new Error("TEST_DATABASE_URL is required. Copy .env.test.example to .env.test and use a dedicated test database.");
}

// Restrict integration tests to the dedicated local Docker database.
function checkLocalTestUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid local TEST_DATABASE_URL");
  }
  if (url.protocol !== "postgresql:" || url.host !== "127.0.0.1:55432" ||
      url.pathname !== "/tin_lam_test" || url.search || url.hash || value !== url.href) {
    throw new Error("Expected local tin_lam_test on 127.0.0.1:55432");
  }
}

checkLocalTestUrl(process.env.TEST_DATABASE_URL);
// Some suites reload .env.test with override enabled.
if (testConfig.parsed?.TEST_DATABASE_URL !== undefined) {
  checkLocalTestUrl(testConfig.parsed.TEST_DATABASE_URL);
}
// An empty value prevents dotenv from inheriting the remote CA from .env.
process.env.DATABASE_SSL_ROOT_CERT = testConfig.parsed?.DATABASE_SSL_ROOT_CERT ?? "";
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET ||= "unit-test-only-access-secret-32chars";
