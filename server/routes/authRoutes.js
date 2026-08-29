
const express = require("express");

const {
    register,
    login,
    getMe,
    logout,
    addAddress,
    deleteAddress
} = require("../controllers/authController");

const { protect } =
    require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);
router.post("/logout", logout);
router.post("/addresses", protect, addAddress);
router.delete("/addresses/:addressId", protect, deleteAddress);

module.exports = router;
