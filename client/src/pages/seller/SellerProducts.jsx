import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";

export default function SellerProducts() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");
    const [deletingId, setDeletingId] = useState(null);
    const [updatingStatusId, setUpdatingStatusId] = useState(null);
    const [activeTab, setActiveTab] = useState("all");

    useEffect(() => {
        let cancelled = false;

        async function loadProducts() {
            try {
                const response = await api.get("/products/my-products");

                if (!cancelled) {
                    setProducts(response.data.products || []);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.message || "Unable to load products"
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadProducts();

        return () => {
            cancelled = true;
        };
    }, []);

    async function handleStatusChange(productId, newStatus) {
        try {
            setUpdatingStatusId(productId);
            setError("");
            setSuccessMsg("");

            const response = await api.put(`/products/${productId}`, {
                status: newStatus
            });

            setProducts((prev) =>
                prev.map((p) => (p._id === productId ? response.data.product : p))
            );

            setSuccessMsg(
                `Product marked as ${newStatus.toUpperCase()} successfully.`
            );
            setTimeout(() => setSuccessMsg(""), 4000);
        } catch (err) {
            setError(
                err.response?.data?.message || `Unable to update product status.`
            );
        } finally {
            setUpdatingStatusId(null);
        }
    }

    async function handleDelete(productId) {
        const confirmed = window.confirm(
            "Are you sure you want to delete this product? This action cannot be undone."
        );

        if (!confirmed) return;

        try {
            setDeletingId(productId);
            setError("");
            setSuccessMsg("");

            await api.delete(`/products/${productId}`);

            setProducts((previous) =>
                previous.filter((product) => product._id !== productId)
            );
            setSuccessMsg("Product deleted successfully.");
            setTimeout(() => setSuccessMsg(""), 4000);
        } catch (err) {
            setError(
                err.response?.data?.message || "Unable to delete product"
            );
        } finally {
            setDeletingId(null);
        }
    }

    function getTotalStock(variants = []) {
        return variants.reduce(
            (total, variant) => total + Number(variant.stock || 0),
            0
        );
    }

    function formatPrice(price) {
        return `₹${Number(price || 0).toLocaleString("en-IN")}`;
    }

    const counts = {
        all: products.length,
        active: products.filter((p) => p.status === "active").length,
        draft: products.filter((p) => p.status === "draft").length,
        archived: products.filter((p) => p.status === "archived").length
    };

    const filteredProducts = products.filter((p) => {
        if (activeTab === "all") return true;
        return p.status === activeTab;
    });

    if (loading) {
        return (
            <p className="py-8 text-sm text-gray-500">
                Loading products...
            </p>
        );
    }

    return (
        <div className="w-full">
            {error && (
                <div
                    role="alert"
                    className="mb-5 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                    {error}
                </div>
            )}

            {successMsg && (
                <div
                    role="status"
                    className="mb-5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
                >
                    {successMsg}
                </div>
            )}

            {/* STATUS FILTER TABS */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-3">
                <div className="flex gap-2">
                    {[
                        { key: "all", label: "All Items" },
                        { key: "active", label: "Active" },
                        { key: "draft", label: "Drafts" },
                        { key: "archived", label: "Archived" }
                    ].map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveTab(tab.key)}
                            className={`rounded-md px-4 py-2 text-xs uppercase tracking-wider transition ${
                                activeTab === tab.key
                                    ? "bg-black text-white"
                                    : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-200"
                            }`}
                        >
                            {tab.label} ({counts[tab.key]})
                        </button>
                    ))}
                </div>

                <Link
                    to="/seller/products/new"
                    className="rounded-md bg-black px-4 py-2 text-xs uppercase tracking-wider text-white transition hover:bg-neutral-800"
                >
                    + Add Product
                </Link>
            </div>

            {filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white px-6 py-12 text-center">
                    <p className="mb-2 text-lg font-medium">
                        No {activeTab !== "all" ? activeTab : ""} products found
                    </p>

                    <p className="mb-6 text-sm text-gray-500">
                        {activeTab === "archived"
                            ? "Archived seasonal collections or inactive pieces will be listed here."
                            : "Start adding products to your VESTRA store."}
                    </p>

                    <Link
                        to="/seller/products/new"
                        className="inline-block rounded-md bg-black px-5 py-3 text-sm text-white"
                    >
                        Add Your First Product
                    </Link>
                </div>
            ) : (
                <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
                    <table className="w-full min-w-[800px] text-left text-sm">
                        <thead className="border-b border-gray-200 bg-gray-50">
                            <tr>
                                <th className="px-5 py-4 font-semibold">
                                    Product
                                </th>
                                <th className="px-5 py-4 font-semibold">
                                    Category
                                </th>
                                <th className="px-5 py-4 font-semibold">
                                    Price
                                </th>
                                <th className="px-5 py-4 font-semibold">
                                    Stock
                                </th>
                                <th className="px-5 py-4 font-semibold">
                                    Status
                                </th>
                                <th className="px-5 py-4 font-semibold text-right">
                                    Actions
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {filteredProducts.map((product) => {
                                const imageUrl = product.images?.[0] || null;

                                return (
                                    <tr
                                        key={product._id}
                                        className="border-b border-gray-100 last:border-b-0 hover:bg-neutral-50/50"
                                    >
                                        {/* Product image and name */}
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-4">
                                                {imageUrl ? (
                                                    <img
                                                        src={imageUrl}
                                                        alt={product.name}
                                                        loading="lazy"
                                                        className="h-16 w-16 shrink-0 rounded-md border border-gray-200 object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-gray-100 text-center text-[10px] text-gray-400">
                                                        No Image
                                                    </div>
                                                )}

                                                <div>
                                                    <p className="font-medium text-gray-900">
                                                        {product.name}
                                                    </p>

                                                    <p className="mt-1 text-xs text-gray-400">
                                                        {product.variants?.length || 0} variant(s)
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-5 py-4 text-gray-600">
                                            {product.category}
                                        </td>

                                        <td className="px-5 py-4 font-medium">
                                            {formatPrice(product.price)}
                                        </td>

                                        <td className="px-5 py-4">
                                            {getTotalStock(product.variants)}
                                        </td>

                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-block rounded-full px-3 py-1 text-xs font-medium uppercase tracking-wider ${
                                                    product.status === "active"
                                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                        : product.status === "draft"
                                                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                                                        : "bg-neutral-100 text-neutral-600 border border-neutral-300"
                                                }`}
                                            >
                                                {product.status}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            <div className="flex items-center justify-end gap-3">
                                                {/* ARCHIVE / ACTIVATE CONTROLS */}
                                                {product.status === "active" && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleStatusChange(product._id, "archived")
                                                        }
                                                        disabled={updatingStatusId === product._id}
                                                        className="border border-neutral-300 px-3 py-1 text-xs text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
                                                    >
                                                        {updatingStatusId === product._id
                                                            ? "..."
                                                            : "Archive"}
                                                    </button>
                                                )}

                                                {product.status === "archived" && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleStatusChange(product._id, "active")
                                                        }
                                                        disabled={updatingStatusId === product._id}
                                                        className="border border-emerald-300 px-3 py-1 text-xs text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                                                    >
                                                        {updatingStatusId === product._id
                                                            ? "..."
                                                            : "Reactivate"}
                                                    </button>
                                                )}

                                                {product.status === "draft" && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleStatusChange(product._id, "active")
                                                        }
                                                        disabled={updatingStatusId === product._id}
                                                        className="border border-black bg-black px-3 py-1 text-xs text-white hover:bg-neutral-800 disabled:opacity-50"
                                                    >
                                                        {updatingStatusId === product._id
                                                            ? "..."
                                                            : "Publish"}
                                                    </button>
                                                )}

                                                <Link
                                                    to={`/seller/products/${product._id}/edit`}
                                                    className="border border-neutral-300 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                                                >
                                                    Edit
                                                </Link>

                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(product._id)}
                                                    disabled={deletingId === product._id}
                                                    className="border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                                                >
                                                    {deletingId === product._id ? "..." : "Delete"}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
