const router = require("express").Router();
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const { subscriptionSchema, endpointSchema } = require("../validators/push.validator");
const prisma = require("../config/prisma");
const env = require("../config/env");
const { sendSuccess } = require("../utils/response");
router.use(authenticate);
router.get("/key", (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  const configured = require("../services/push.service").configured();
  return sendSuccess(res, {data:{
    publicKey: configured ? env.VAPID_PUBLIC_KEY : null,
    delivery: {
      lunar: process.env.LUNAR_REMINDERS_ENABLED === "true",
      memorial: process.env.MEMORIAL_REMINDERS_ENABLED === "true",
      push: configured && env.WEB_PUSH_ENABLED === "true"
    }
  }});
});
router.post("/subscriptions", validate(subscriptionSchema), async (req, res) => {
  const { endpoint, keys } = req.body;
  await prisma.$transaction(async (tx) => {
    await tx.push_subscriptions.upsert({ where: { endpoint }, create: { user_id: req.user.id, endpoint, ...keys }, update: { user_id: req.user.id, ...keys } });
    await tx.user_settings.upsert({ where: { user_id: req.user.id }, create: { user_id: req.user.id, push_notifications: true }, update: { push_notifications: true } });
  });
  return sendSuccess(res, { message: "Đã bật nhắc giỗ trên thiết bị này" });
});
router.delete("/subscriptions", validate(endpointSchema), async (req, res) => {
  await prisma.push_subscriptions.deleteMany({ where: { user_id: req.user.id, endpoint: req.body.endpoint } });
  return sendSuccess(res, { message: "Đã tắt thông báo trên thiết bị này" });
});
module.exports = router;
