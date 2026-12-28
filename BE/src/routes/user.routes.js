const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/user.controller");
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const { authRateLimit } = require("../middleware/rateLimit.middleware");
const { profileSchema, settingsSchema, topicsSchema } = require("../validators/user.validator");
const privacyService = require("../services/privacy.service");
const { sendSuccess } = require("../utils/response");
const env = require("../config/env");

const router = express.Router();

const deleteAccountSchema = z
  .object({
    confirmEmail: z.string().trim().email().max(255),
    confirmText: z.literal("XOA TAI KHOAN"),
    password: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.string().min(1).max(72).optional(),
    ),
  })
  .strict();

function clearRefreshCookies(res) {
  const base = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
  };
  res.clearCookie("refreshToken", { ...base, path: "/api/v1/auth" });
  res.clearCookie("refreshToken", { ...base, path: "/api/auth" });
}

router.use(authenticate);
router.delete("/me/personal-content", async (req, res) => {
  await privacyService.clearPersonalContent(req.user.id);
  return sendSuccess(res, { message: "Personal content deleted" });
});
router.delete("/me", authRateLimit, validate(deleteAccountSchema), async (req, res) => {
  await privacyService.deleteAccount({
    userId: req.user.id,
    confirmEmail: req.body.confirmEmail,
    password: req.body.password,
  });
  clearRefreshCookies(res);
  return sendSuccess(res, {
    message: "Tài khoản và toàn bộ dữ liệu liên quan đã được xóa vĩnh viễn.",
  });
});
router.get("/me", controller.getProfile);
router.patch("/me", validate(profileSchema), controller.updateProfile);
router.get("/me/settings", controller.getSettings);
router.patch("/me/settings", validate(settingsSchema), controller.updateSettings);
router.get("/me/topics", controller.getTopics);
router.put("/me/topics", validate(topicsSchema), controller.replaceTopics);

module.exports = router;
