
const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/mood.controller");
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const { analyzeSignalSchema, checkInSchema, checkInQuerySchema, moodHistoryQuerySchema } = require("../validators/mood.validator");
const actionSchema = z.object({ actionDone: z.boolean() });
const uuidParams = validate(z.object({ id: z.string().uuid() }), "params");
const saveSignalSchema = require("../validators/mood.validator").savedSignalSchema.extend({ signalId: z.string().trim().min(1) });

const router = express.Router();
router.post("/analyze-signal", authenticate.optionalAuthenticate, validate(analyzeSignalSchema), controller.analyzeSignal);
router.use(authenticate);
router.use((_req,res,next)=>{res.set("Cache-Control","private, no-store");next()});
router.post("/save-signal", validate(saveSignalSchema), controller.saveSignal);
router.post("/check-ins", validate(checkInSchema), controller.createCheckIn);
router.get("/check-ins/today", controller.getToday);
router.get("/check-ins/history", validate(moodHistoryQuerySchema, "query"), controller.history);
router.get("/check-ins", validate(checkInQuerySchema, "query"), controller.list);
router.get("/check-ins/statistics", controller.statistics);
router.patch("/check-ins/:id/action", uuidParams, validate(actionSchema), controller.updateAction);

module.exports = router;
