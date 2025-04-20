const express = require("express");
const router = express.Router();
const { sendOtp, verifyOtp, logout } = require("../controllers/AuthController");
const { authMiddleware, organizerMiddleware } = require("../middlewares/AuthMiddleware");

router.post("/send-otp", sendOtp);
router.post("/verify-otp", verifyOtp);
router.post("/logout", authMiddleware, logout);

router.get("/me", authMiddleware, (req, res) => {
    res.json({ message: "Authenticated", user: req.user });
});

router.get("/organizer-only", authMiddleware, organizerMiddleware, (req, res) => {
    res.json({ message: "Organizer route accessed." });
});

module.exports = router;