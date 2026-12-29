const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const env = require("./config/env");
const corsOptions = require("./config/cors");
const prisma = require("./config/prisma");
const routes = require("./routes");
const notFound = require("./middleware/notFound.middleware");
const errorHandler = require("./middleware/error.middleware");
const securityHeaders = require("./middleware/securityHeaders.middleware");
const apiRateLimit = require("./middleware/apiRateLimit.middleware");

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.NODE_ENV === "production" ? 1 : false);
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(cookieParser());
app.use("/api", securityHeaders);
// VNPay authenticates callbacks with its signature; allow provider retries independently of browser quotas.
app.get("/api/v1/payments/vnpay/ipn", require("./controllers/payment.controller").ipn);
app.post(
  "/api/v1/payments/sepay/ipn",
  require("./controllers/sepay.controller").ipn
);

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.status(200).json({
    success: true,
    message: "Server and database are healthy",
    data: { status: "ok", timestamp: new Date().toISOString() },
  });
});

// /api/v1 is canonical. Keep the old prefix during FE and client migration.
app.use("/api", apiRateLimit);
app.use("/api/v1", routes);
app.use("/api", routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
