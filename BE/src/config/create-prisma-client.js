const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const fs = require("node:fs");
const path = require("node:path");
const { X509Certificate } = require("node:crypto");
const env = require("./env");

function buildPgOptions(connectionString = env.DATABASE_URL, sslRootCert = env.DATABASE_SSL_ROOT_CERT) {
  const databaseUrl = new URL(connectionString);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname);
  let ssl;
  let effectiveConnectionString = connectionString;
  if (sslRootCert) {
    const certificatePath = path.isAbsolute(sslRootCert)
      ? sslRootCert
      : path.resolve(__dirname, "../../", sslRootCert);
    const ca = fs.readFileSync(certificatePath);
    const certificate = new X509Certificate(ca);
    const now = Date.now();
    if (!certificate.ca || now < Date.parse(certificate.validFrom) || now > Date.parse(certificate.validTo)) {
      throw new Error("DATABASE_SSL_ROOT_CERT must be a valid, current CA certificate.");
    }
    ssl = { ca, rejectUnauthorized: true };
    // Strip URL SSL params so pg v8 does not overwrite the verified CA ssl config.
    const sanitizedUrl = new URL(connectionString);
    for (const param of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
      sanitizedUrl.searchParams.delete(param);
    }
    effectiveConnectionString = sanitizedUrl.toString();
  } else if (!localHost && !(databaseUrl.searchParams.get("sslmode") === "verify-full" && databaseUrl.searchParams.has("sslrootcert"))) {
    throw new Error("Remote PostgreSQL requires a CA certificate and hostname verification.");
  }
  return { connectionString: effectiveConnectionString, ...(ssl ? { ssl } : {}) };
}

function createPrismaClient(connectionString = env.DATABASE_URL) {
  return new PrismaClient({ adapter: new PrismaPg(buildPgOptions(connectionString)) });
}

createPrismaClient.buildPgOptions = buildPgOptions;

module.exports = createPrismaClient;
