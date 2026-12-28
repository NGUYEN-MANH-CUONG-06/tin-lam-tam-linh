require("./test-env");
const test = require("node:test");
const assert = require("node:assert/strict");
const { Client } = require("pg");

for (const table of ["digital_orders", "payment_orders"]) {
  test(table + " status constraints", async () => {
    const db = new Client({ connectionString: process.env.TEST_DATABASE_URL, ssl: false });
    await db.connect();
    try {
      await db.query("BEGIN");
      await db.query("CREATE TEMP TABLE probe (LIKE public." + table + " INCLUDING CONSTRAINTS) ON COMMIT DROP");
      const cols = await db.query("SELECT quote_ident(attname) AS name FROM pg_attribute WHERE attrelid = 'pg_temp.probe'::regclass AND attnum > 0 AND NOT attisdropped AND attname <> 'status'");
      for (const col of cols.rows) {
        await db.query("ALTER TABLE pg_temp.probe DROP COLUMN " + col.name);
      }
      const insert = value => db.query("INSERT INTO pg_temp.probe(status) VALUES ($1)", [value]);
      const ok = ["PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED"];
      const bad = ["UNKNOWN"];
      (table === "digital_orders" ? ok : bad).push("ABANDONED");
      for (const value of ok) await insert(value);
      for (const value of bad) {
        await db.query("SAVEPOINT invalid");
        await assert.rejects(insert(value), { code: "23514", constraint: table + "_status_check" });
        await db.query("ROLLBACK TO invalid");
      }
    } finally {
      try { await db.query("ROLLBACK"); } finally { await db.end(); }
    }
  });
}
