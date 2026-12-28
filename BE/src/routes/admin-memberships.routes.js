const router = require("express").Router();
const { z } = require("zod");
const authenticate = require("../middleware/auth.middleware");
const requireAdmin = require("../middleware/requireAdmin.middleware");
const validate = require("../middleware/validation.middleware");
const { sendSuccess } = require("../utils/response");
const {
  listMemberships,
  grantMembership,
  cancelMembership,
} = require("../services/admin-memberships.service");

router.use(authenticate, requireAdmin);

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  q: z.string().trim().max(200).default(""),
  status: z.enum(["ALL", "ACTIVE", "EXPIRED", "CANCELLED"]).default("ALL"),
});

const grantSchema = z
  .object({
    email: z.string().trim().email().max(255),
    planCode: z.enum(["TAM_AN_MONTHLY", "TAM_AN_YEARLY"]),
    days: z.coerce.number().int().min(1).max(366),
    note: z.string().trim().min(10).max(500),
  })
  .strict();

const cancelSchema = z
  .object({
    note: z.string().trim().min(10).max(500),
  })
  .strict();

router.get("/", validate(listSchema, "query"), async (req, res) => {
  const data = await listMemberships(req.validated.query);
  return sendSuccess(res, { data });
});

router.post("/grant", validate(grantSchema), async (req, res) => {
  const data = await grantMembership({
    email: req.body.email,
    planCode: req.body.planCode,
    days: req.body.days,
    note: req.body.note,
    actorId: req.user.id,
  });
  return sendSuccess(res, { data, statusCode: 201 });
});

router.patch(
  "/:id/cancel",
  validate(z.object({ id: z.string().uuid() }), "params"),
  validate(cancelSchema),
  async (req, res) => {
    const data = await cancelMembership({
      id: req.params.id,
      note: req.body.note,
      actorId: req.user.id,
    });
    return sendSuccess(res, { data });
  },
);

module.exports = router;
