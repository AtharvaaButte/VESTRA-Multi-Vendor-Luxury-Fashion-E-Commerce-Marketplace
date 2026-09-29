import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";

const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

const formatDate = (date) =>
    new Date(date).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });

export default function SellerDashboard() {
    const { user } = useAuth();
    const [store, setStore] = useState(null);
    const [orders, setOrders] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        async function fetchDashboardData() {
            try {
                setLoading(true);
                setError("");

                const [storeRes, ordersRes, productsRes] = await Promise.allSettled([
                    api.get("/seller/my-store"),
                    api.get("/seller/orders"),
                    api.get("/products/seller/my-products")
                ]);

                if (!active) return;

                if (storeRes.status === "fulfilled") {
                    setStore(storeRes.value.data.store || null);
                }
                if (ordersRes.status === "fulfilled") {
                    setOrders(ordersRes.value.data.orders || []);
                }
                if (productsRes.status === "fulfilled") {
                    setProducts(productsRes.value.data.products || []);
                }
            } catch (err) {
                if (active) {
                    setError("Unable to load complete seller analytics.");
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        fetchDashboardData();

        return () => {
            active = false;
        };
    }, []);

    // Compute live metrics
    const nonCancelledOrders = orders.filter((o) => o.orderStatus !== "cancelled");

    const totalRevenue = nonCancelledOrders.reduce(
        (sum, order) => sum + (order.sellerSubtotal || 0),
        0
    );

    const totalUnitsSold = nonCancelledOrders.reduce((sum, order) => {
        const orderUnits = (order.items || []).reduce(
            (iSum, item) => iSum + (item.quantity || 0),
            0
        );
        return sum + orderUnits;
    }, 0);

    const pendingFulfillments = orders.reduce((sum, order) => {
        if (order.orderStatus === "cancelled") return sum;
        const pendingItems = (order.items || []).filter(
            (item) => item.fulfillmentStatus === "pending" || item.fulfillmentStatus === "processing"
        ).length;
        return sum + pendingItems;
    }, 0);

    const activeProductsCount = products.filter(
        (p) => p.status === "active"
    ).length;

    const recentOrders = orders.slice(0, 5);

    return (
        <main className="min-h-screen bg-[#faf9f6] px-5 py-12 text-[#191919] md:px-12 lg:px-20">
            <div className="mx-auto max-w-6xl">
                {/* PAGE HEADING */}
                <div className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-neutral-200 pb-8">
                    <div>
                        <p className="mb-2 text-xs uppercase tracking-[0.3em] text-neutral-500">
                            VESTRA SELLER STUDIO
                        </p>
                        <h1 className="text-4xl md:text-5xl font-light">
                            Seller Dashboard
                        </h1>
                        <p className="mt-3 text-sm text-neutral-600">
                            Welcome back{user?.name ? `, ${user.name}` : ""}.
                            Here is the live performance of your boutique.
                        </p>
                    </div>

                    {store?.slug && (
                        <div className="flex flex-wrap gap-3">
                            <Link
                                to={`/stores/${store.slug}`}
                                className="border border-neutral-300 bg-white px-5 py-2.5 text-xs uppercase tracking-wider text-black transition hover:bg-black hover:text-white"
                            >
                                View Boutique Storefront ↗
                            </Link>
                            <Link
                                to="/seller/products/new"
                                className="bg-[#242120] px-5 py-2.5 text-xs uppercase tracking-wider text-white transition hover:bg-black"
                            >
                                + Add New Product
                            </Link>
                        </div>
                    )}
                </div>

                {error && (
                    <div className="mb-8 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* LIVE METRICS CARDS */}
                <section className="mb-12">
                    <h2 className="mb-6 text-xs uppercase tracking-[0.2em] text-neutral-500">
                        Performance Analytics
                    </h2>

                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="border border-neutral-200 bg-white p-6">
                            <p className="text-xs uppercase tracking-wider text-neutral-500">
                                Total Revenue
                            </p>
                            <p className="mt-3 text-3xl font-light">
                                {loading ? "—" : formatPrice(totalRevenue)}
                            </p>
                            <p className="mt-2 text-xs text-neutral-400">
                                Across {nonCancelledOrders.length} confirmed orders
                            </p>
                        </div>

                        <div className="border border-neutral-200 bg-white p-6">
                            <p className="text-xs uppercase tracking-wider text-neutral-500">
                                Total Orders
                            </p>
                            <p className="mt-3 text-3xl font-light">
                                {loading ? "—" : orders.length}
                            </p>
                            <p className="mt-2 text-xs text-neutral-400">
                                {pendingFulfillments} items awaiting dispatch
                            </p>
                        </div>

                        <div className="border border-neutral-200 bg-white p-6">
                            <p className="text-xs uppercase tracking-wider text-neutral-500">
                                Units Sold
                            </p>
                            <p className="mt-3 text-3xl font-light">
                                {loading ? "—" : totalUnitsSold}
                            </p>
                            <p className="mt-2 text-xs text-neutral-400">
                                Items purchased by customers
                            </p>
                        </div>

                        <div className="border border-neutral-200 bg-white p-6">
                            <p className="text-xs uppercase tracking-wider text-neutral-500">
                                Active Catalog
                            </p>
                            <p className="mt-3 text-3xl font-light">
                                {loading ? "—" : `${activeProductsCount} / ${products.length}`}
                            </p>
                            <p className="mt-2 text-xs text-neutral-400">
                                Active designs listed in store
                            </p>
                        </div>
                    </div>
                </section>

                {/* QUICK NAVIGATION TILES */}
                <section className="mb-12">
                    <h2 className="mb-6 text-xs uppercase tracking-[0.2em] text-neutral-500">
                        Studio Management
                    </h2>

                    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                        <div className="flex flex-col justify-between border border-neutral-200 bg-white p-7">
                            <div>
                                <h3 className="text-xl font-normal">
                                    Catalog & Inventory
                                </h3>
                                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                                    Manage your clothing items, edit sizes, update pricing, and archive seasonal collections.
                                </p>
                            </div>
                            <Link
                                to="/seller/products"
                                className="mt-8 border border-black py-3 text-center text-xs uppercase tracking-wider transition hover:bg-black hover:text-white"
                            >
                                Manage Products ({products.length})
                            </Link>
                        </div>

                        <div className="flex flex-col justify-between border border-neutral-200 bg-white p-7">
                            <div>
                                <h3 className="text-xl font-normal">
                                    Customer Orders
                                </h3>
                                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                                    Fulfill customer purchases, update dispatch tracking status, and monitor line items.
                                </p>
                            </div>
                            <Link
                                to="/seller/orders"
                                className="mt-8 border border-black py-3 text-center text-xs uppercase tracking-wider transition hover:bg-black hover:text-white"
                            >
                                View Orders ({orders.length})
                            </Link>
                        </div>

                        <div className="flex flex-col justify-between border border-neutral-200 bg-white p-7">
                            <div>
                                <h3 className="text-xl font-normal">
                                    Publish New Design
                                </h3>
                                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                                    Upload new fashion pieces, specify colors and variant sizes, and set stock counts.
                                </p>
                            </div>
                            <Link
                                to="/seller/products/new"
                                className="mt-8 border border-black py-3 text-center text-xs uppercase tracking-wider transition hover:bg-black hover:text-white"
                            >
                                Add New Product
                            </Link>
                        </div>
                    </div>
                </section>

                {/* RECENT ORDERS OVERVIEW */}
                <section className="border border-neutral-200 bg-white p-6 sm:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
                        <div>
                            <h2 className="text-xl font-normal">
                                Recent Store Orders
                            </h2>
                            <p className="mt-1 text-xs text-neutral-500">
                                Latest orders containing items from your boutique
                            </p>
                        </div>

                        <Link
                            to="/seller/orders"
                            className="text-xs uppercase tracking-wider underline underline-offset-4 hover:text-neutral-500"
                        >
                            View All Orders →
                        </Link>
                    </div>

                    {recentOrders.length === 0 ? (
                        <div className="py-12 text-center text-sm text-neutral-500">
                            No orders received yet. Once customers order your items, they will appear here.
                        </div>
                    ) : (
                        <div className="divide-y divide-neutral-100">
                            {recentOrders.map((order) => (
                                <div
                                    key={order._id}
                                    className="flex flex-wrap items-center justify-between gap-4 py-5"
                                >
                                    <div>
                                        <p className="text-sm font-medium">
                                            Order #{order._id.slice(-8).toUpperCase()}
                                        </p>
                                        <p className="mt-1 text-xs text-neutral-500">
                                            Placed on {formatDate(order.createdAt)} • {order.items?.length || 0} items
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-6">
                                        <div className="text-right">
                                            <p className="text-sm font-semibold">
                                                {formatPrice(order.sellerSubtotal)}
                                            </p>
                                            <p className="mt-1 text-xs uppercase tracking-wider text-neutral-500">
                                                {order.paymentMethod === "razorpay" ? "Online" : "COD"} • {order.paymentStatus}
                                            </p>
                                        </div>

                                        <span
                                            className={`border px-3 py-1 text-[11px] uppercase tracking-wider ${
                                                order.orderStatus === "cancelled"
                                                    ? "border-red-200 bg-red-50 text-red-700"
                                                    : order.orderStatus === "confirmed"
                                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                                    : "border-neutral-200 bg-neutral-50 text-neutral-700"
                                            }`}
                                        >
                                            {order.orderStatus}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
