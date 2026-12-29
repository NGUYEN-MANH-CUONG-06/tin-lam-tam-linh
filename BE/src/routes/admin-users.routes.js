const router = require("express").Router();
const { z } = require("zod");
const authenticate = require("../middleware/auth.middleware");
const requireAdmin = require("../middleware/requireAdmin.middleware");
const validate = require("../middleware/validation.middleware");
const { sendSuccess } = require("../utils/response");
const { listUsers, updateUserStatus } = require("../services/admin-users.service");

router.use(authenticate, requireAdmin);

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  q: z.string().trim().max(200).default(""),
  role: z.enum(["ALL", "USER", "EDITOR", "ADMIN"]).default("ALL"),
  status: z
    .enum(["ALL", "ACTIVE", "PENDING_EMAIL_VERIFICATION", "INACTIVE", "BANNED"])
    .default("ALL"),
});

const statusSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE", "BANNED"]),
    reason: z.string().trim().min(8).max(500),
  })
  .strict();

router.get("/", validate(listSchema, "query"), async (req, res) => {
  const data = await listUsers(req.validated.query);
  return sendSuccess(res, { data });
});

router.patch(
  "/:id/status",
  validate(z.object({ id: z.string().uuid() }), "params"),
  validate(statusSchema),
  async (req, res) => {
    const data = await updateUserStatus({
      id: req.params.id,
      status: req.body.status,
      reason: req.body.reason,
      actorId: req.user.id,
    });
    return sendSuccess(res, { data });
  },
);

module.exports = router;
