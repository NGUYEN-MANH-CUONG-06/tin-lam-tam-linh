const app = require("./app");
const env = require("./config/env");
const prisma = require("./config/prisma");
const logger = require("./utils/logger");

let server;
let stopLunar, stopMemorial, stopPush, stopCommerce;
async function start() {
  await prisma.$queryRaw`SELECT 1`;
  server = app.listen(env.PORT, () => {
    if (process.env.LUNAR_REMINDERS_ENABLED === "true") {
      stopLunar = require("./jobs/lunarReminder.job").start(prisma,logger);
    }
    if (process.env.MEMORIAL_REMINDERS_ENABLED === "true") {
      stopMemorial = require("./jobs/memorialReminder.job").start(prisma,logger);
    }
    stopPush = require("./jobs/push-dispatch.job").start(prisma,env,logger);
    stopCommerce = require("./jobs/commerce-housekeeping.job").start(prisma,logger);
    logger.info(`API listening on port ${env.PORT}`);
  });
}

async function shutdown(signal) {
  logger.info(`Received ${signal}; shutting down`);
  await Promise.all([stopLunar?.(),stopMemorial?.(),stopPush?.(),stopCommerce?.()]);
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
  process.exit(0);
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

start().catch(async (error) => {
  logger.error("Server failed to start", { message: error.message, stack: error.stack });
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
