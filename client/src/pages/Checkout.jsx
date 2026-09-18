
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import api from "../services/api";

const SHIPPING_FEE = 99;

const initialForm = {
    fullName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    notes: ""
};

// Dynamically load Razorpay SDK
function loadRazorpayScript() {
    return new Promise((resolve) => {
        if (window.Razorpay) {
            resolve(true);
            return;
        }

        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export default function Checkout() {
    const checkoutKeyRef = useRef(null);
    const navigate = useNavigate();
    const { user } = useAuth();

    const {
        cartItems,
        cartSubtotal,
        clearCart,
        validateCart
    } = useCart();

    const [form, setForm] = useState(initialForm);
    const [paymentMethod, setPaymentMethod] = useState("razorpay");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const total = cartSubtotal + SHIPPING_FEE;

    function handleChange(event) {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value
        }));
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (submitting) return;

        setError("");

        if (!user || user.role !== "customer") {
            setError(
                "Please log in with a customer account to place an order."
            );
            return;
        }

        if (cartItems.length === 0) {
            setError("Your shopping bag is empty.");
            return;
        }

        setSubmitting(true);

        try {
            // Check current prices and stock before checkout.
            const validation = await validateCart();

            if (validation.stale) {
                setError(
                    "Your shopping bag changed. Please review it and try again."
                );
                setSubmitting(false);
                return;
            }

            if (validation.failed) {
                setError(
                    "Unable to verify product availability. Please try again."
                );
                setSubmitting(false);
                return;
            }

            if (validation.changed) {
                setError(
                    "Some product details or quantities changed. Please review your shopping bag before placing the order."
                );
                setSubmitting(false);
                return;
            }

            const orderItems = cartItems.map((item) => ({
                productId: item.productId,
                sku: item.sku,
                quantity: item.quantity
            }));

            const shippingAddress = {
                fullName: form.fullName.trim(),
                phone: form.phone.trim(),
                addressLine1: form.addressLine1.trim(),
                addressLine2: form.addressLine2.trim(),
                city: form.city.trim(),
                state: form.state.trim(),
                district: form.state.trim(),
                postalCode: form.postalCode.trim(),
                country: "India"
            };

            if (!checkoutKeyRef.current) {
                checkoutKeyRef.current = crypto.randomUUID();
            }

            // ========================================
            // RAZORPAY ONLINE PAYMENT FLOW
            // ========================================
            if (paymentMethod === "razorpay") {
                const scriptLoaded = await loadRazorpayScript();

                if (!scriptLoaded) {
                    throw new Error(
                        "Unable to load Razorpay payment gateway. Please check your internet connection."
                    );
                }

                // 1. Create order on backend
                const createResponse = await api.post(
                    "/orders/razorpay/create-order",
                    {
                        items: orderItems,
                        shippingAddress,
                        notes: form.notes.trim()
                    }
                );

                const {
                    razorpayOrderId,
                    amount,
                    currency,
                    keyId
                } = createResponse.data;

                // 2. Open Razorpay payment modal
                const rzpOptions = {
                    key:
                        keyId ||
                        import.meta.env.VITE_RAZORPAY_KEY_ID ||
                        "rzp_test_U402E0B6FLDwIw",
                    amount,
                    currency: currency || "INR",
                    name: "VESTRA",
                    description: "Order Payment",
                    order_id: razorpayOrderId,
                    prefill: {
                        name: form.fullName.trim(),
                        email: user.email || "",
                        contact: form.phone.trim()
                    },
                    theme: {
                        color: "#191919"
                    },
                    modal: {
                        ondismiss: function () {
                            setSubmitting(false);
                        }
                    },
                    handler: async function (response) {
                        try {
                            setSubmitting(true);
                            setError("");

                            // 3. Verify payment signature on backend
                            const verifyResponse = await api.post(
                                "/orders/razorpay/verify-payment",
                                {
                                    items: orderItems,
                                    shippingAddress,
                                    notes: form.notes.trim(),
                                    idempotencyKey: checkoutKeyRef.current,
                                    razorpayOrderId: response.razorpay_order_id,
                                    razorpayPaymentId:
                                        response.razorpay_payment_id,
                                    razorpaySignature:
                                        response.razorpay_signature
                                }
                            );

                            const order = verifyResponse.data.order;

                            if (!order?._id) {
                                throw new Error(
                                    "Order confirmation was not received."
                                );
                            }

                            clearCart();

                            navigate(`/orders/${order._id}`, {
                                replace: true
                            });
                        } catch (verifyError) {
                            setError(
                                verifyError.response?.data?.message ||
                                verifyError.message ||
                                "Payment verification failed. Please contact support."
                            );
                            setSubmitting(false);
                        }
                    }
                };

                const rzp = new window.Razorpay(rzpOptions);
                rzp.on("payment.failed", function (failResponse) {
                    setError(
                        failResponse.error?.description ||
                        "Payment failed. You can retry or choose Cash on Delivery."
                    );
                    setSubmitting(false);
                });
                rzp.open();
                return;
            }

            // ========================================
            // CASH ON DELIVERY (COD) FLOW
            // ========================================
            const response = await api.post("/orders", {
                items: orderItems,
                shippingAddress,
                notes: form.notes.trim(),
                idempotencyKey: checkoutKeyRef.current
            });

            const order = response.data.order;

            if (!order?._id) {
                throw new Error("Order confirmation was not received.");
            }

            clearCart();

            navigate(`/orders/${order._id}`, {
                replace: true
            });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to place your order. Please try again."
            );
            setSubmitting(false);
        }
    }

    function formatPrice(value) {
        return `₹${Number(value || 0).toLocaleString("en-IN")}`;
    }

    return (
        <main className="min-h-screen bg-[#faf9f6] text-[#202020]">
            <div className="mx-auto w-full max-w-[1200px] px-5 py-10 sm:px-8 lg:px-12">
                <Link
                    to="/cart"
                    className="text-sm text-gray-500 transition hover:text-black"
                >
                    ← Back to Shopping Bag
                </Link>

                <header className="mb-10 mt-10">
                    <p className="text-xs uppercase tracking-[0.3em] text-gray-500">
                        Checkout
                    </p>

                    <h1 className="mt-3 text-4xl font-normal md:text-5xl">
                        Delivery & Payment
                    </h1>
                </header>

                {cartItems.length === 0 ? (
                    <div className="border border-gray-200 bg-white p-10 text-center">
                        <p className="text-base text-gray-600">
                            Your shopping bag is empty.
                        </p>

                        <Link
                            to="/shop"
                            className="mt-6 inline-block bg-black px-6 py-3 text-sm uppercase tracking-wider text-white transition hover:bg-gray-800"
                        >
                            Continue Shopping
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} noValidate>
                        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_420px] lg:gap-14">
                            {/* FORM SECTION */}
                            <section className="min-w-0">
                                {/* SHIPPING ADDRESS */}
                                <div className="border border-gray-200 bg-white p-5 sm:p-8">
                                    <h2 className="text-2xl font-normal">
                                        Shipping Address
                                    </h2>

                                    <p className="mt-2 text-xs text-gray-500">
                                        Deliveries available across India.
                                    </p>

                                    {/* SAVED ADDRESS SELECTOR */}
                                    {user?.addresses && user.addresses.length > 0 && (
                                        <div className="mt-5 rounded-md border border-neutral-200 bg-[#fbfaf8] p-4">
                                            <p className="text-xs uppercase tracking-wider font-medium text-neutral-600 mb-2">
                                                Saved Addresses (1-Click Fill)
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {user.addresses.map((addr) => (
                                                    <button
                                                        key={addr._id}
                                                        type="button"
                                                        onClick={() => {
                                                            setForm((prev) => ({
                                                                ...prev,
                                                                fullName: addr.fullName || prev.fullName,
                                                                phone: addr.phone || prev.phone,
                                                                addressLine1: addr.addressLine1 || addr.addressLine || prev.addressLine1,
                                                                addressLine2: addr.addressLine2 || "",
                                                                city: addr.city || prev.city,
                                                                state: addr.state || prev.state,
                                                                postalCode: addr.postalCode || prev.postalCode
                                                            }));
                                                        }}
                                                        className="border border-neutral-300 bg-white px-3 py-2 text-xs text-left hover:border-black hover:bg-neutral-50 transition"
                                                    >
                                                        <span className="font-semibold">{addr.fullName}</span>: {addr.addressLine1 || addr.addressLine}, {addr.city} ({addr.postalCode})
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="fullName"
                                                className="mb-2 block text-sm"
                                            >
                                                Full Name *
                                            </label>

                                            <input
                                                id="fullName"
                                                name="fullName"
                                                type="text"
                                                required
                                                maxLength={100}
                                                autoComplete="name"
                                                value={form.fullName}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="Recipient full name"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="phone"
                                                className="mb-2 block text-sm"
                                            >
                                                Phone Number *
                                            </label>

                                            <input
                                                id="phone"
                                                name="phone"
                                                type="tel"
                                                required
                                                maxLength={20}
                                                autoComplete="tel"
                                                value={form.phone}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="10-digit mobile number (e.g. 9876543210)"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="addressLine1"
                                                className="mb-2 block text-sm"
                                            >
                                                Address Line 1 *
                                            </label>

                                            <input
                                                id="addressLine1"
                                                name="addressLine1"
                                                type="text"
                                                required
                                                maxLength={200}
                                                autoComplete="address-line1"
                                                value={form.addressLine1}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="House / Flat no., Building name, Street"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="addressLine2"
                                                className="mb-2 block text-sm"
                                            >
                                                Address Line 2 (Optional)
                                            </label>

                                            <input
                                                id="addressLine2"
                                                name="addressLine2"
                                                type="text"
                                                maxLength={200}
                                                autoComplete="address-line2"
                                                value={form.addressLine2}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="Area, Sector, Colony, or Landmark"
                                            />
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="city"
                                                className="mb-2 block text-sm"
                                            >
                                                City *
                                            </label>

                                            <input
                                                id="city"
                                                name="city"
                                                type="text"
                                                required
                                                maxLength={100}
                                                autoComplete="address-level2"
                                                value={form.city}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="City / Town"
                                            />
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="state"
                                                className="mb-2 block text-sm"
                                            >
                                                State *
                                            </label>

                                            <input
                                                id="state"
                                                name="state"
                                                type="text"
                                                required
                                                maxLength={100}
                                                value={form.state}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="State (e.g. Maharashtra, Delhi)"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="postalCode"
                                                className="mb-2 block text-sm"
                                            >
                                                PIN Code *
                                            </label>

                                            <input
                                                id="postalCode"
                                                name="postalCode"
                                                type="text"
                                                required
                                                maxLength={10}
                                                autoComplete="postal-code"
                                                value={form.postalCode}
                                                onChange={handleChange}
                                                className="w-full rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="6-digit PIN code (e.g. 560001)"
                                            />
                                        </div>

                                        <div className="sm:col-span-2">
                                            <label
                                                htmlFor="notes"
                                                className="mb-2 block text-sm"
                                            >
                                                Order Notes (Optional)
                                            </label>

                                            <textarea
                                                id="notes"
                                                name="notes"
                                                rows={3}
                                                maxLength={500}
                                                value={form.notes}
                                                onChange={handleChange}
                                                className="w-full resize-y rounded-md border border-gray-300 px-4 py-3 text-sm outline-none focus:border-black"
                                                placeholder="Any special instructions for delivery"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* PAYMENT METHOD SELECTION */}
                                <div className="mt-6 border border-gray-200 bg-white p-5 sm:p-8">
                                    <h2 className="text-2xl font-normal">
                                        Payment Method
                                    </h2>

                                    <p className="mt-2 text-xs text-gray-500">
                                        Choose your preferred way to pay.
                                    </p>

                                    <div className="mt-6 space-y-4">
                                        {/* OPTION 1: RAZORPAY ONLINE */}
                                        <label
                                            className={`flex cursor-pointer items-start gap-4 border p-5 transition ${
                                                paymentMethod === "razorpay"
                                                    ? "border-black bg-neutral-50/60 shadow-sm"
                                                    : "border-gray-200 bg-white hover:border-gray-300"
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="paymentMethod"
                                                value="razorpay"
                                                checked={paymentMethod === "razorpay"}
                                                onChange={() => setPaymentMethod("razorpay")}
                                                className="mt-1 accent-black"
                                            />

                                            <div className="flex-1">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <p className="text-sm font-semibold tracking-wide">
                                                        Online Payment (Razorpay)
                                                    </p>

                                                    <span className="rounded bg-black px-2 py-0.5 text-[10px] uppercase tracking-wider text-white">
                                                        Recommended
                                                    </span>
                                                </div>

                                                <p className="mt-1.5 text-xs text-gray-600">
                                                    Pay securely via UPI (Google Pay, PhonePe, Paytm), Credit / Debit Cards, or NetBanking.
                                                </p>
                                            </div>
                                        </label>

                                        {/* OPTION 2: CASH ON DELIVERY */}
                                        <label
                                            className={`flex cursor-pointer items-start gap-4 border p-5 transition ${
                                                paymentMethod === "cod"
                                                    ? "border-black bg-neutral-50/60 shadow-sm"
                                                    : "border-gray-200 bg-white hover:border-gray-300"
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="paymentMethod"
                                                value="cod"
                                                checked={paymentMethod === "cod"}
                                                onChange={() => setPaymentMethod("cod")}
                                                className="mt-1 accent-black"
                                            />

                                            <div className="flex-1">
                                                <p className="text-sm font-semibold tracking-wide">
                                                    Cash on Delivery (COD)
                                                </p>

                                                <p className="mt-1.5 text-xs text-gray-600">
                                                    Pay in cash when your order arrives at your doorstep.
                                                </p>
                                            </div>
                                        </label>
                                    </div>
                                </div>
                            </section>

                            {/* ORDER SUMMARY */}
                            <aside className="min-w-0">
                                <div className="border border-gray-200 bg-white p-5 sm:p-7 lg:sticky lg:top-8">
                                    <h2 className="text-2xl font-normal">
                                        Order Summary
                                    </h2>

                                    <div className="mt-6 space-y-5">
                                        {cartItems.map((item) => (
                                            <div
                                                key={item.cartItemId}
                                                className="flex gap-4 border-b border-gray-100 pb-5"
                                            >
                                                <div className="h-24 w-20 shrink-0 overflow-hidden bg-[#eeece7]">
                                                    {item.image ? (
                                                        <img
                                                            src={item.image}
                                                            alt={item.name}
                                                            className="h-full w-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="flex h-full items-center justify-center text-xs text-gray-400">
                                                            No Image
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <h3 className="text-sm font-medium">
                                                        {item.name}
                                                    </h3>

                                                    <p className="mt-1 text-xs text-gray-500">
                                                        Size: {item.size || "N/A"}
                                                    </p>

                                                    <p className="text-xs text-gray-500">
                                                        Color: {item.color || "N/A"}
                                                    </p>

                                                    <p className="mt-1 text-xs text-gray-500">
                                                        Qty: {item.quantity}
                                                    </p>

                                                    <p className="mt-2 text-sm font-semibold">
                                                        {formatPrice(
                                                            item.price * item.quantity
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="mt-6 space-y-4 text-sm">
                                        <div className="flex justify-between gap-4">
                                            <span className="text-gray-500">
                                                Subtotal
                                            </span>

                                            <span>
                                                {formatPrice(cartSubtotal)}
                                            </span>
                                        </div>

                                        <div className="flex justify-between gap-4">
                                            <span className="text-gray-500">
                                                Shipping
                                            </span>

                                            <span>
                                                {formatPrice(SHIPPING_FEE)}
                                            </span>
                                        </div>

                                        <div className="flex justify-between gap-4 border-t border-gray-200 pt-5 text-lg font-semibold">
                                            <span>Total</span>

                                            <span>
                                                {formatPrice(total)}
                                            </span>
                                        </div>
                                    </div>

                                    <p className="mt-4 text-xs leading-5 text-gray-500">
                                        All transactions are secure and encrypted.
                                    </p>

                                    {error && (
                                        <p
                                            role="alert"
                                            className="mt-5 rounded-md bg-red-50 p-4 text-sm text-red-700"
                                        >
                                            {error}
                                        </p>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={submitting || user?.role !== "customer"}
                                        className="mt-6 w-full cursor-pointer bg-black px-6 py-4 text-sm font-medium uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        {submitting
                                            ? "Processing Order..."
                                            : paymentMethod === "razorpay"
                                                ? `Pay ${formatPrice(total)} via Razorpay`
                                                : "Place Cash on Delivery Order"}
                                    </button>

                                    {user?.role !== "customer" && (
                                        <p className="mt-3 text-center text-xs text-gray-500">
                                            Please{" "}
                                            <Link
                                                to="/login"
                                                className="underline"
                                            >
                                                log in as a customer
                                            </Link>{" "}
                                            to place an order.
                                        </p>
                                    )}
                                </div>
                            </aside>
                        </div>
                    </form>
                )}
            </div>
        </main>
    );
}
