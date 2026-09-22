
const express = require("express");

const {
    createOrder,
    getMyOrders,
    getMyOrderById,
    getRazorpayKey,
    createRazorpayOrder,
    verifyRazorpayPayment,
    cancelOrder
} = require("../controllers/orderController");

const {
    protect,
    authorize
} = require("../middleware/authMiddleware");

const router = express.Router();

// All order routes require authentication
// Only customers can place and view their own orders
router.use(protect);
router.use(authorize("customer"));

// Razorpay endpoints
router.get("/razorpay/key", getRazorpayKey);
router.post("/razorpay/create-order", createRazorpayOrder);
router.post("/razorpay/verify-payment", verifyRazorpayPayment);

// POST /api/orders
// Create a new cash-on-delivery order
router.post("/", createOrder);

// GET /api/orders/my-orders
// Get all orders belonging to the logged-in customer
router.get("/my-orders", getMyOrders);

// GET /api/orders/:id
// Get a specific order belonging to the customer
router.get("/:id", getMyOrderById);

// PATCH /api/orders/:id/cancel
// Customer cancels an unfulfilled order
router.patch("/:id/cancel", cancelOrder);

module.exports = router;
