const router = require("express").Router();
const { z } = require("zod");
const authenticate = require("../middleware/auth.middleware");
const requireAdmin = require("../middleware/requireAdmin.middleware");
const validate = require("../middleware/validation.middleware");
const { sendSuccess } = require("../utils/response");
const {
  listBroadcasts,
  broadcastNotification,
} = require("../services/admin-notifications.service");

router.use(authenticate, requireAdmin);

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

const broadcastSchema = z
  .object({
    audience: z.enum(["ALL_ACTIVE", "ACTIVE_MEMBERS", "TARGET_EMAIL"]),
    targetEmail: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z.string().trim().email().max(255).optional(),
    ),
    title: z.string().trim().min(3).max(150),
    message: z.string().trim().min(10).max(1500),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.audience === "TARGET_EMAIL" && !value.targetEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetEmail"],
        message: "Vui lòng nhập email người nhận.",
      });
    }
  });

router.get("/", validate(listSchema, "query"), async (req, res) => {
  const data = await listBroadcasts(req.validated.query);
  return sendSuccess(res, { data });
});

router.post("/broadcast", validate(broadcastSchema), async (req, res) => {
  const data = await broadcastNotification({
    audience: req.body.audience,
    targetEmail: req.body.targetEmail,
    title: req.body.title,
    message: req.body.message,
    actorId: req.user.id,
  });
  return sendSuccess(res, { data, statusCode: 201 });
});

module.exports = router;
