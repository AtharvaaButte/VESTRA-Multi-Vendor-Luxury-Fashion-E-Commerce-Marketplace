
import { useState } from "react";
import {
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
} from "react-router-dom";

import api from "./services/api";
import { useAuth } from "./context/AuthContext";
import { useCart } from "./context/CartContext";

// Components
import ProtectedRoute from "./routes/ProtectedRoute";
import CartIcon from "./components/CartIcon";
import ProductMarquee from "./components/ProductMarquee";

// Public pages
import Shop from "./pages/Shop";
import ProductDetails from "./pages/ProductDetails";
import Cart from "./pages/Cart";
import BrandStore from "./pages/BrandStore";

// Authentication pages
import AuthPage from "./pages/auth/AuthPage";

// Customer pages
import Checkout from "./pages/Checkout";
import OrderConfirmation from "./pages/OrderConfirmation";
import MyOrders from "./pages/MyOrders";

// Seller pages
import SellerDashboard from "./pages/seller/SellerDashboard";
import SellerProducts from "./pages/seller/SellerProducts";
import AddProduct from "./pages/seller/AddProduct";
import EditProduct from "./pages/seller/EditProduct";
import SellerOrders from "./pages/seller/SellerOrders";
import SellerApply from "./pages/seller/SellerApply";

// Admin pages
import AdminDashboard from "./pages/admin/AdminDashboard";

// ========================================
// HOME PAGE
// ========================================



function Home() {
  const reveal = (delay) => ({
    animationName: "vestraFadeUp",
    animationDuration: "1.3s",
    animationTimingFunction: "ease-out",
    animationDelay: `${delay}s`,
    animationFillMode: "both",
  });

  return (
    <main className="min-h-[75vh] bg-[#faf9f6] px-6 py-20 text-center text-[#191919]">

      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center">

        <p
          className="mb-5 text-xs uppercase tracking-[0.35em] text-neutral-500"
          style={reveal(0.2)}
        >
          THE VESTRA EDIT
        </p>

        <h1
          className="text-5xl leading-tight md:text-7xl"
          style={reveal(0.5)}
        >
          Discover Your Style
        </h1>

        <p
          className="mt-7 max-w-xl text-base leading-relaxed text-neutral-600"
          style={reveal(0.8)}
        >
          Explore a curated collection of fashion from independent
          brands and emerging designers.
        </p>

        <Link
          to="/shop"
          className="mt-10 inline-block bg-black px-10 py-4 text-sm uppercase tracking-[0.2em] text-white transition hover:bg-neutral-800"
          style={reveal(1.1)}
        >
          Explore Collection
        </Link>

      </div>

      {/* MOVING PRODUCT IMAGES BELOW HERO TEXT */}
      <ProductMarquee />

    </main>
  );
}



// ========================================
// ACCOUNT PAGE
// ========================================

function Account() {
  const { user, checkAuth } = useAuth();
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressSuccess, setAddressSuccess] = useState("");
  const [addressForm, setAddressForm] = useState({
    fullName: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India"
  });

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleAddressChange = (e) => {
    const { name, value } = e.target;
    setAddressForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      setAddressLoading(true);
      setAddressError("");
      setAddressSuccess("");

      await api.post("/auth/addresses", addressForm);
      await checkAuth();

      setAddressSuccess("Delivery address saved successfully.");
      setShowAddressForm(false);
      setAddressForm({
        fullName: "",
        phone: "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        postalCode: "",
        country: "India"
      });
      setTimeout(() => setAddressSuccess(""), 4000);
    } catch (err) {
      setAddressError(
        err.response?.data?.message || "Failed to save address. Please check required fields."
      );
    } finally {
      setAddressLoading(false);
    }
  };

  const handleDeleteAddress = async (addressId) => {
    if (!window.confirm("Delete this saved address?")) return;
    try {
      setAddressLoading(true);
      setAddressError("");
      await api.delete(`/auth/addresses/${addressId}`);
      await checkAuth();
      setAddressSuccess("Address removed.");
      setTimeout(() => setAddressSuccess(""), 4000);
    } catch (err) {
      setAddressError(err.response?.data?.message || "Failed to delete address.");
    } finally {
      setAddressLoading(false);
    }
  };

  const addresses = user.addresses || [];

  return (
    <main className="min-h-[70vh] bg-[#faf9f6] px-6 py-16 text-[#191919]">
      <div className="mx-auto max-w-4xl space-y-10">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-neutral-500">
            VESTRA ACCOUNT
          </p>

          <h1 className="mt-4 text-4xl font-light">
            My Account
          </h1>
        </div>

        {/* PROFILE CARD */}
        <div className="border border-neutral-200 bg-white p-8">
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Account Profile
          </p>

          <h2 className="mt-2 text-2xl font-light">
            {user.name}
          </h2>

          <p className="mt-2 text-sm text-neutral-600">
            {user.email}
          </p>

          <p className="mt-2 text-xs uppercase tracking-wider text-neutral-500">
            Membership tier: <span className="font-semibold text-black">{user.role}</span>
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {user.role === "customer" && (
              <>
                <Link
                  to="/my-orders"
                  className="bg-black px-6 py-3 text-xs uppercase tracking-wider text-white transition hover:bg-neutral-800"
                >
                  My Orders
                </Link>

                <Link
                  to="/seller/apply"
                  className="border border-neutral-300 px-6 py-3 text-xs uppercase tracking-wider transition hover:border-black"
                >
                  Become a Seller
                </Link>
              </>
            )}

            {user.role === "seller" && (
              <Link
                to="/seller"
                className="bg-black px-6 py-3 text-xs uppercase tracking-wider text-white transition hover:bg-neutral-800"
              >
                Seller Dashboard
              </Link>
            )}

            {user.role === "admin" && (
              <Link
                to="/admin"
                className="bg-black px-6 py-3 text-xs uppercase tracking-wider text-white transition hover:bg-neutral-800"
              >
                Admin Dashboard
              </Link>
            )}

            <Link
              to="/shop"
              className="border border-neutral-300 px-6 py-3 text-xs uppercase tracking-wider transition hover:border-black"
            >
              Continue Shopping
            </Link>
          </div>
        </div>

        {/* SAVED ADDRESSES SECTION */}
        <div className="border border-neutral-200 bg-white p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
            <div>
              <h2 className="text-xl font-light">
                Saved Delivery Addresses
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                Addresses saved here will automatically appear during 1-click checkout.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddressForm(!showAddressForm)}
              className="border border-black px-4 py-2 text-xs uppercase tracking-wider transition hover:bg-black hover:text-white"
            >
              {showAddressForm ? "Cancel" : "+ Add New Address"}
            </button>
          </div>

          {addressError && (
            <div className="mt-4 border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {addressError}
            </div>
          )}

          {addressSuccess && (
            <div className="mt-4 border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              {addressSuccess}
            </div>
          )}

          {/* ADD ADDRESS FORM */}
          {showAddressForm && (
            <form onSubmit={handleAddAddress} className="mt-6 border border-neutral-200 bg-[#fcfbfa] p-6 space-y-4">
              <h3 className="text-sm uppercase tracking-wider font-medium text-neutral-700">
                New Delivery Address (India)
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    required
                    value={addressForm.fullName}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="Recipient's Name"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    required
                    value={addressForm.phone}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="10-digit Mobile"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    Address Line 1 *
                  </label>
                  <input
                    type="text"
                    name="addressLine1"
                    required
                    value={addressForm.addressLine1}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="House / Flat / Block No., Street"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    Address Line 2 (Optional)
                  </label>
                  <input
                    type="text"
                    name="addressLine2"
                    value={addressForm.addressLine2}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="Landmark / Apartment / Area"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    name="city"
                    required
                    value={addressForm.city}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="City"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    State / Province
                  </label>
                  <input
                    type="text"
                    name="state"
                    value={addressForm.state}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="State"
                  />
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-neutral-600 mb-1">
                    PIN Code *
                  </label>
                  <input
                    type="text"
                    name="postalCode"
                    required
                    value={addressForm.postalCode}
                    onChange={handleAddressChange}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-black bg-white"
                    placeholder="6-digit PIN"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={addressLoading}
                  className="bg-black px-6 py-2.5 text-xs uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:opacity-50"
                >
                  {addressLoading ? "Saving Address..." : "Save Address"}
                </button>
              </div>
            </form>
          )}

          {/* LIST OF SAVED ADDRESSES */}
          <div className="mt-6">
            {addresses.length === 0 ? (
              <p className="text-sm text-neutral-500 py-4">
                No addresses saved yet. Add one above to enjoy fast 1-click checkout.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <div
                    key={addr._id}
                    className="border border-neutral-200 p-5 flex flex-col justify-between bg-[#fbfaf8]"
                  >
                    <div className="text-sm text-neutral-700 space-y-1">
                      <p className="font-semibold text-black">{addr.fullName}</p>
                      <p className="text-xs text-neutral-500">Phone: {addr.phone}</p>
                      <p>{addr.addressLine1 || addr.addressLine}</p>
                      {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                      <p>
                        {[addr.city, addr.state].filter(Boolean).join(", ")} - {addr.postalCode}
                      </p>
                      <p className="text-xs text-neutral-400">{addr.country || "India"}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-neutral-200">
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr._id)}
                        disabled={addressLoading}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Remove Address
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

// ========================================
// NAVBAR
// ========================================

function Navbar() {
  const { user, logout } = useAuth();
  const { cartCount } = useCart();

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  // Active navigation link styling
  const navLinkClass = ({ isActive }) =>
    `relative border-b pb-1 transition-all duration-300 ${isActive
      ? "border-black font-semibold text-black"
      : "border-transparent text-neutral-500 hover:border-neutral-400 hover:text-black"
    }`;

  return (
    <header className="border-b border-neutral-200 bg-[#faf9f6] text-[#191919]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6 md:px-10">

        {/* LOGO */}
        <Link
          to="/"
          className="text-3xl font-semibold tracking-[0.2em]"
        >
          VESTRA
        </Link>

        {/* NAVIGATION */}
        <nav className="flex flex-wrap items-center gap-5 text-sm md:gap-8">

          {/* HOME */}
          <NavLink
            to="/"
            end
            className={navLinkClass}
          >
            Home
          </NavLink>

          {/* SHOP */}
          <NavLink
            to="/shop"
            className={navLinkClass}
          >
            Shop
          </NavLink>

          {/* SELLER NAVIGATION */}
          {user?.role === "seller" && (
            <>
              <NavLink
                to="/seller"
                end
                className={navLinkClass}
              >
                Seller Studio
              </NavLink>

              <NavLink
                to="/seller/orders"
                className={navLinkClass}
              >
                Seller Orders
              </NavLink>
            </>
          )}

          {/* ADMIN NAVIGATION */}
          {user?.role === "admin" && (
            <NavLink
              to="/admin"
              className={navLinkClass}
            >
              Admin
            </NavLink>
          )}

          {/* AUTHENTICATED USER */}
          {user ? (
            <>
              <NavLink
                to="/account"
                className={navLinkClass}
              >
                Account
              </NavLink>

              {user.role === "customer" && (
                <NavLink
                  to="/my-orders"
                  className={navLinkClass}
                >
                  My Orders
                </NavLink>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="cursor-pointer border-b border-transparent pb-1 text-neutral-500 transition-all duration-300 hover:border-neutral-400 hover:text-black"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className={navLinkClass}
              >
                Login
              </NavLink>

              <NavLink
                to="/register"
                className={navLinkClass}
              >
                Register
              </NavLink>
            </>
          )}

          {/* CART */}
          <CartIcon />

        </nav>
      </div>
    </header>
  );
}

// ========================================
// FOOTER
// ========================================

function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-[#faf9f6] px-6 py-10 text-[#191919]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">

        <div>
          <p className="text-2xl tracking-[0.2em]">
            VESTRA
          </p>

          <p className="mt-2 text-xs text-neutral-500">
            Curated fashion. Individual expression.
          </p>
        </div>

        <p className="text-xs text-neutral-500">
          © {new Date().getFullYear()} VESTRA. All rights reserved.
        </p>

      </div>
    </footer>
  );
}

// ========================================
// MAIN APP
// ========================================

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">

      <Navbar />

      <div className="flex-1">
        <Routes>

          {/* PUBLIC ROUTES */}
          <Route
            path="/"
            element={<Home />}
          />

          <Route
            path="/shop"
            element={<Shop />}
          />

          <Route
            path="/shop/products/:id"
            element={<ProductDetails />}
          />

          <Route
            path="/stores/:slug"
            element={<BrandStore />}
          />

          <Route
            path="/cart"
            element={<Cart />}
          />

          {/* AUTHENTICATION */}
          <Route
            path="/login"
            element={<AuthPage />}
          />

          <Route
            path="/register"
            element={<AuthPage />}
          />

          {/* ACCOUNT */}
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <Account />
              </ProtectedRoute>
            }
          />

          {/* CUSTOMER ROUTES */}
          <Route
            path="/checkout"
            element={
              <ProtectedRoute allowedRoles={["customer"]}>
                <Checkout />
              </ProtectedRoute>
            }
          />

          <Route
            path="/orders/:id"
            element={
              <ProtectedRoute allowedRoles={["customer"]}>
                <OrderConfirmation />
              </ProtectedRoute>
            }
          />

          <Route
            path="/my-orders"
            element={
              <ProtectedRoute allowedRoles={["customer"]}>
                <MyOrders />
              </ProtectedRoute>
            }
          />

          {/* SELLER ROUTES */}
          <Route
            path="/seller/apply"
            element={
              <ProtectedRoute allowedRoles={["customer"]}>
                <SellerApply />
              </ProtectedRoute>
            }
          />

          <Route
            path="/seller"
            element={
              <ProtectedRoute allowedRoles={["seller"]}>
                <SellerDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/seller/products"
            element={
              <ProtectedRoute allowedRoles={["seller"]}>
                <SellerProducts />
              </ProtectedRoute>
            }
          />

          <Route
            path="/seller/products/new"
            element={
              <ProtectedRoute allowedRoles={["seller"]}>
                <AddProduct />
              </ProtectedRoute>
            }
          />

          <Route
            path="/seller/products/:id/edit"
            element={
              <ProtectedRoute allowedRoles={["seller"]}>
                <EditProduct />
              </ProtectedRoute>
            }
          />

          <Route
            path="/seller/orders"
            element={
              <ProtectedRoute allowedRoles={["seller"]}>
                <SellerOrders />
              </ProtectedRoute>
            }
          />

          {/* ADMIN ROUTES */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* 404 PAGE */}
          <Route
            path="*"
            element={
              <main className="flex min-h-[65vh] flex-col items-center justify-center bg-[#faf9f6] px-6 text-center">

                <h1 className="text-5xl">
                  404
                </h1>

                <p className="mt-4 text-neutral-600">
                  The page you are looking for does not exist.
                </p>

                <Link
                  to="/"
                  className="mt-8 border border-black px-6 py-3 text-sm"
                >
                  Return Home
                </Link>

              </main>
            }
          />

        </Routes>
      </div>

      <Footer />

    </div>
  );
}
