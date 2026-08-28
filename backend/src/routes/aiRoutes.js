const express = require("express");
const { chatWithSupport } = require("../controllers/aiController");
const { protect } = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post("/chat", protect, authorize("citizen"), chatWithSupport);

module.exports = router;
