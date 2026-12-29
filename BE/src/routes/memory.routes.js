const express = require("express");
const authenticate = require("../middleware/auth.middleware");
const validate = require("../middleware/validation.middleware");
const controller = require("../controllers/memory.controller");
const { calendarNoteSchema, noteParams } = require("../validators/memory.validator");

const router = express.Router();
router.use(authenticate);
router.get("/calendar/notes", controller.listNotes);
router.post("/calendar/notes", validate(calendarNoteSchema), controller.createNote);
router.delete("/calendar/notes/:id", validate(noteParams, "params"), controller.deleteNote);
module.exports = router;
