import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";

const formatPrice = (price) => {
    return Number(price || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

export default function BrandStore() {
    const { slug } = useParams();
    const [store, setStore] = useState(null);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        const fetchStore = async () => {
            try {
                setLoading(true);
                setError("");
                const response = await api.get(`/seller/stores/${slug}`);
                if (active) {
                    setStore(response.data.store);
                    setProducts(response.data.products || []);
                }
            } catch (err) {
                if (active) {
                    setError(
                        err.response?.data?.message ||
                        "Unable to load this boutique storefront."
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        fetchStore();

        return () => {
            active = false;
        };
    }, [slug]);

    if (loading) {
        return (
            <main className="min-h-screen bg-[#faf9f6] px-5 py-20 text-center">
                <div className="mx-auto max-w-xl">
                    <p className="text-xs uppercase tracking-[0.25em] text-neutral-400">
                        VESTRA BOUTIQUE
                    </p>
                    <p className="mt-4 text-sm text-neutral-600">
                        Loading boutique showcase...
                    </p>
                </div>
            </main>
        );
    }

    if (error || !store) {
        return (
            <main className="min-h-screen bg-[#faf9f6] px-5 py-20 text-center">
                <div className="mx-auto max-w-md">
                    <h1 className="text-2xl font-light text-[#191919]">
                        Boutique Unavailable
                    </h1>
                    <p className="mt-4 text-sm text-neutral-500">
                        {error || "We could not find this brand storefront."}
                    </p>
                    <Link
                        to="/shop"
                        className="mt-8 inline-block border border-black px-7 py-3 text-sm transition hover:bg-black hover:text-white"
                    >
                        Browse All Collections
                    </Link>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen w-full bg-[#faf9f6] text-[#202020]">
            <div className="mx-auto w-full max-w-[1280px] px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
                {/* BREADCRUMB */}
                <nav className="mb-8 flex items-center gap-2 text-xs uppercase tracking-wider text-neutral-400">
                    <Link to="/shop" className="hover:text-black transition">
                        Shop
                    </Link>
                    <span>/</span>
                    <span className="text-black">Boutique</span>
                    <span>/</span>
                    <span className="text-neutral-600">{store.storeName}</span>
                </nav>

                {/* STORE HERO BANNER */}
                <section className="mb-14 border border-neutral-200 bg-white p-8 md:p-12">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                        <div className="max-w-2xl">
                            <div className="flex items-center gap-3">
                                <span className="inline-block border border-black/20 bg-neutral-100 px-3 py-1 text-[10px] uppercase tracking-[0.2em] font-medium text-neutral-700">
                                    Verified Brand Partner
                                </span>
                                {store.createdAt && (
                                    <span className="text-xs text-neutral-400">
                                        Partner since {new Date(store.createdAt).getFullYear()}
                                    </span>
                                )}
                            </div>

                            <h1 className="mt-4 text-3xl md:text-5xl font-light tracking-tight text-[#191919]">
                                {store.storeName}
                            </h1>

                            {store.description && (
                                <p className="mt-4 text-sm md:text-base leading-relaxed text-neutral-600">
                                    {store.description}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col items-start md:items-end border-t md:border-t-0 md:border-l border-neutral-100 pt-6 md:pt-0 md:pl-10">
                            <span className="text-3xl font-light text-black">
                                {products.length}
                            </span>
                            <span className="text-xs uppercase tracking-wider text-neutral-500">
                                Curated Pieces
                            </span>
                        </div>
                    </div>
                </section>

                {/* PRODUCT GRID */}
                <section>
                    <div className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-4">
                        <h2 className="text-lg font-medium tracking-wide">
                            Collection Catalog
                        </h2>
                        <span className="text-xs text-neutral-500">
                            Showing {products.length} {products.length === 1 ? "design" : "designs"}
                        </span>
                    </div>

                    {products.length === 0 ? (
                        <div className="border border-neutral-200 bg-white py-16 text-center">
                            <p className="text-sm text-neutral-500">
                                No active pieces currently listed by this boutique.
                            </p>
                            <Link
                                to="/shop"
                                className="mt-6 inline-block text-xs uppercase tracking-widest underline underline-offset-4"
                            >
                                Discover Other Designers
                            </Link>
                        </div>
                    ) : (
                        <div className="grid w-full grid-cols-1 gap-x-5 gap-y-10 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
                            {products.map((product) => (
                                <Link
                                    key={product._id}
                                    to={`/shop/products/${product._id}`}
                                    className="vestra-product-card group block min-w-0 text-inherit no-underline"
                                >
                                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-[#eeece7]">
                                        {product.images?.[0] ? (
                                            <img
                                                src={product.images[0]}
                                                alt={product.name}
                                                loading="lazy"
                                                className="vestra-product-image absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                                            />
                                        ) : (
                                            <div className="flex h-full items-center justify-center text-sm text-gray-400">
                                                No Image
                                            </div>
                                        )}
                                    </div>

                                    <div className="pt-4">
                                        <p className="text-[11px] uppercase tracking-[0.15em] text-gray-500">
                                            {product.category}
                                        </p>

                                        <h3 className="vestra-product-title mt-2 line-clamp-2 text-base font-medium leading-6">
                                            {product.name}
                                        </h3>

                                        <p className="mt-2 text-sm font-semibold">
                                            ₹{formatPrice(product.price)}
                                        </p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
