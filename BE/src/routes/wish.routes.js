
const express = require("express");
const { z } = require("zod");
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const controller = require("../controllers/reflection.controller");
const { wishSchema, savedItemUpdateSchema } = require("../validators/reflection.validator");

const router = express.Router();
const uuidParams = validate(z.object({ id: z.string().uuid() }), "params");
router.use(authenticate);
router.get("/", controller.listWishes);
router.post("/", validate(wishSchema), controller.createWish);
router.patch("/:id", uuidParams, validate(savedItemUpdateSchema), controller.updateWish);
router.delete("/:id", uuidParams, controller.deleteWish);

module.exports = router;
