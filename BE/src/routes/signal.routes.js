
const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/signal.controller");
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const { savedSignalSchema, savedSignalUpdateSchema, signalQuerySchema } = require("../validators/mood.validator");

const router = express.Router();
const uuidParams = validate(z.object({ id: z.string().uuid() }), "params");

router.get("/", validate(signalQuerySchema, "query"), controller.list);
router.get("/saved", authenticate, controller.listSaved);
router.get("/saved/:id", authenticate, uuidParams, controller.getSaved);
router.get("/:id", controller.get);
router.post("/:id/save", authenticate, validate(savedSignalSchema), controller.save);
router.patch("/saved/:id", authenticate, uuidParams, validate(savedSignalUpdateSchema), controller.updateSaved);
router.delete("/saved/:id", authenticate, uuidParams, controller.removeSaved);

module.exports = router;
