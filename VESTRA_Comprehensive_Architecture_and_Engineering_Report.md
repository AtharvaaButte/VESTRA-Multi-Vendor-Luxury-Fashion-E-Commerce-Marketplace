# VESTRA: Comprehensive Architecture & Engineering Implementation Report

---

## 1. Executive Summary & Problem Domain

**VESTRA** is an enterprise-grade, multi-vendor luxury fashion e-commerce marketplace built on the MERN stack (MongoDB, Express.js, React, Node.js). It bridges high-end independent fashion designers with discerning consumers through a centralized, high-performance digital storefront.

Unlike monolithic single-seller stores, a multi-tenant marketplace introduces non-trivial distributed systems challenges:
* **Decoupled Order Fulfillment:** A single customer checkout cart can contain garments manufactured and shipped by separate independent merchants across India.
* **Transactional Concurrency & Inventory Contention:** Mitigating race conditions, overselling, and ghost inventory without sacrificing database performance across standalone and replica-set deployments.
* **Fintech & Payment Integrity:** Preventing client-side price tampering, replay attacks, and duplicate payment submissions via cryptographic checksums and HMAC signatures.
* **Strict Multi-Tenant Isolation:** Enforcing multi-level Role-Based Access Control (RBAC) so merchants cannot inspect competitor sales, alter other stores' listings, or intercept unauthorized order data.
* **Zero-Trust Media Ingestion:** Blocking malicious script payloads disguised as garment photography via deep binary magic-byte inspection and ephemeral cloud transcoding.

---

## 2. System Architecture & Topology

VESTRA follows a decoupled, three-tier micro-service-ready architecture. The presentation layer communicates with the application layer over an encrypted, stateless REST API, backed by a document-oriented database cluster, cloud asset store, and fintech payment rails.

```mermaid
flowchart TD
    subgraph ClientLayer["Client Layer (SPA)"]
        UI["React 18 Single Page Application<br/>(Vite 5 + Tailwind CSS)"]
        State["State Management<br/>(Context API: Auth, Cart)"]
        AxiosClient["Axios HTTP Client<br/>(JWT Bearer Interceptors)"]
        UI --> State
        State --> AxiosClient
    end

    subgraph GatewayAndSecurity["Gateway & Security Perimeter"]
        CORS["CORS Guard & Request Parsing"]
        RateLimit["Rate Limiting & Body Scanners"]
        AuthMiddleware["JWT Authentication & RBAC Guard<br/>(customer | seller | admin)"]
        CORS --> RateLimit --> AuthMiddleware
    end

    subgraph ServiceLayer["Application Service Layer (Express.js / Node.js)"]
        AuthService["Auth Controller<br/>(bcryptjs, JWT)"]
        ProductService["Product Catalog Engine<br/>(Multi-Variant Matrix, Slugs)"]
        OrderService["Order & Transaction Engine<br/>(Dual-Mode Fallback, Idempotency)"]
        UploadService["Upload Engine<br/>(Magic-Byte Sniffer + RAM Buffer)"]
        PaymentService["Razorpay Payment Engine<br/>(HMAC SHA-256 Verifier)"]
        AdminService["Admin Oversight Controller<br/>(Seller Onboarding & KYC)"]
    end

    subgraph DataAndCloud["Data Persistence & External Services"]
        MongoDB[(MongoDB 6+ Database<br/>Users, Stores, Products, Orders)]
        Cloudinary[(Cloudinary Cloud CDN<br/>Auto-WebP Transcoding)]
        Razorpay[(Razorpay Payment Rails<br/>UPI, NetBanking, Cards)]
    end

    AxiosClient -->|HTTPS / JSON| CORS
    AuthMiddleware --> AuthService
    AuthMiddleware --> ProductService
    AuthMiddleware --> OrderService
    AuthMiddleware --> UploadService
    AuthMiddleware --> PaymentService
    AuthMiddleware --> AdminService

    ProductService --> MongoDB
    OrderService --> MongoDB
    AdminService --> MongoDB
    AuthService --> MongoDB

    UploadService -->|RAM Stream| Cloudinary
    OrderService -->|Orders API / Webhooks| Razorpay
    PaymentService -->|HMAC Verification| Razorpay
```

---

## 3. Technology Stack & Decision Rationale

| Layer | Technology | Version | Engineering Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React | `^18.2.0` | Declarative component model, Concurrent React rendering, optimal reconciliation for dynamic variant matrices. |
| **Build Tool** | Vite | `^5.0.0` | Native ESM dev server with millisecond HMR; highly optimized Rollup production builds. |
| **Styling & Design** | Tailwind CSS | `^3.4.0` | Zero runtime overhead; utility-first design perfectly maps to VESTRA's luxury aesthetic (`#faf9f6`, neutral borders). |
| **Client Routing** | React Router DOM | `^6.20.0` | Client-side routing with nested layouts, history management, and role-based route gating (`<ProtectedRoute />`). |
| **Icons & UI Assets** | Lucide React | `^0.300.0` | Ultra-lightweight, customizable tree-shakeable SVG icons. |
| **HTTP Client** | Axios | `^1.6.0` | Request/response interceptor lifecycle, automated header injection, and global HTTP 401 handling. |
| **Runtime Environment** | Node.js | `v18+ LTS` | Event-driven, non-blocking I/O ideal for handling concurrent checkout workflows and stream uploads. |
| **Web Server Framework**| Express.js | `^4.18.0` | Minimalist HTTP routing foundation with composable middleware pipeline. |
| **Database & ODM** | MongoDB & Mongoose | `^8.0.0` | Flexible JSON schema modeling for fashion variants (size, color, SKU); atomic document updates. |
| **Authentication** | JSON Web Tokens (JWT) | `^9.0.0` | Cryptographically signed, stateless session tokens containing claims (`_id`, `role`, `email`). |
| **Password Hashing** | bcryptjs | `^2.4.3` | Adaptive slow-hashing cryptographic algorithm with per-user salt generation. |
| **Fintech / Payments** | Razorpay Node SDK | `^2.9.2` | Indian market localization (UPI, RuPay, NetBanking, Cards) and HMAC SHA-256 webhook signatures. |
| **Media Management** | Cloudinary SDK | `^2.0.0` | Offloads static asset hosting, automated responsive image scaling, and lossless WebP transcoding. |
| **File Parsing** | Multer | `^1.4.5` | In-memory buffering (`memoryStorage`) preventing intermediate disk writes for untrusted uploads. |

---

## 4. Core Engineering Concepts & Design Patterns

### 4.1. Dual-Mode Concurrency & Transactional Fallback
E-commerce stock deduction requires transactional ACID guarantees. If an order placement fails midway, deducted inventory must roll back instantly. However, standard local MongoDB installations run as **standalone** instances where `session.startTransaction()` throws `MongoServerError: Transaction numbers are only allowed on a replica set member or mongos`.

To maintain 100% testability across both development and production environments, VESTRA features a **Dual-Mode Transaction Engine**:

```javascript
function supportsTransactions() {
    try {
        const client = mongoose.connection.getClient?.() || mongoose.connection.client;
        const type = client?.topology?.description?.type;
        return type === "ReplicaSetWithPrimary" || type === "Sharded";
    } catch {
        return false;
    }
}

async function executeWithTransactionFallback(operation) {
    if (!supportsTransactions()) {
        return await operation(null); // Standalone: Runs direct atomic query writes
    }

    const session = await mongoose.startSession();
    try {
        let result = null;
        await session.withTransaction(async () => {
            result = await operation(session);
        });
        return result;
    } catch (error) {
        if (error.code === 20 || error.message?.includes("replica set")) {
            return await operation(null); // Graceful fallback
        }
        throw error;
    } finally {
        await session.endSession();
    }
}
```

* **When running on MongoDB Atlas (Replica Set):** Operations execute inside strict distributed two-phase commits (`withTransaction`).
* **When running Standalone:** Operations execute atomic conditional updates:
  ```javascript
  await Product.updateOne(
      { _id: item.productId, "variants.sku": item.sku, "variants.stock": { $gte: item.quantity } },
      { $inc: { "variants.$.stock": -item.quantity } }
  );
  ```
  The condition `variants.stock: { $gte: item.quantity }` guarantees that even without multi-document transactions, stock cannot drop below zero in high-concurrency race conditions.

---

### 4.2. Cryptographic Idempotency & Request Fingerprinting
Network jitters or impatient users clicking "Place Order" repeatedly can cause duplicate charges and phantom orders. VESTRA solves this via an **Idempotency Guard**:

1. **Client Token:** The client generates a unique UUID `idempotencyKey` when mounting the checkout view.
2. **Server Fingerprinting:** The server calculates an HMAC SHA-256 fingerprint from the request payload:
   $$\text{Fingerprint} = \text{SHA-256}\left(\text{customerId} + \sum (\text{SKU} \times \text{Qty}) + \text{ShippingAddress} + \text{Total}\right)$$
3. **Collision Checking:**
   * If the `idempotencyKey` is seen with an **identical** fingerprint, the existing order is returned with HTTP 200 without creating a new order or deducting double stock.
   * If the `idempotencyKey` is reused with a **different** fingerprint, the server rejects it with `HTTP 409 Conflict`.

---

### 4.3. HMAC SHA-256 Payment Verification
To eliminate client-side payment tampering (e.g. an attacker mocking a successful payment callback in their browser DevTools), VESTRA relies on asymmetric server-side verification:

```javascript
const body = razorpayOrderId + "|" + razorpayPaymentId;
const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(body.toString())
    .digest("hex");

const isAuthentic = crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(razorpaySignature)
);
```

* The signature is generated using the secret key that never leaves the server.
* Verification uses `crypto.timingSafeEqual()` to guard against **side-channel timing attacks**.

---

### 4.4. Binary Magic-Byte File Sniffing
A critical attack vector in multi-vendor platforms is a malicious merchant uploading executable scripts (`.php`, `.sh`, `.exe`, `.js`) disguised with a `.jpg` or `.png` extension to achieve Remote Code Execution (RCE).

VESTRA does not rely on file extensions or HTTP `Content-Type` headers. Instead, [uploadController.js](file:///c:/Users/HP/OneDrive/Documents/Engg/Projects/R%20Projects/MERN/VESTRA/server/controllers/uploadController.js#L5-L31) analyzes the raw 12-byte binary header:

```javascript
function isSupportedImage(buffer) {
    if (!buffer || buffer.length < 12) return false;

    // JPEG Signature: FF D8 FF
    const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

    // PNG Signature: 89 50 4E 47 0D 0A 1A 0A
    const png = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

    // WebP Signature: RIFF....WEBP
    const webp = buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";

    return jpeg || png || webp;
}
```

Files failing signature inspection are rejected before any cloud dispatch occurs.

---

### 4.5. Ephemeral In-Memory Cloud Stream Pipeline
To eliminate disk space leaks, directory traversal vulnerabilities, and server storage maintenance:
* Multer stores file buffers strictly in volatile RAM (`multer.memoryStorage()`).
* The controller pipes the memory stream directly into Cloudinary's upload stream:
  ```javascript
  const stream = cloudinary.uploader.upload_stream(
      {
          folder: `vestra/products/${store._id}`,
          format: "webp",
          transformation: [{ width: 1600, height: 1600, crop: "limit" }]
      },
      (error, result) => { ... }
  );
  stream.end(req.file.buffer);
  ```
* Media assets are automatically transcoded to modern `.webp` with dimensions capped at 1600px.

---

### 4.6. Multi-Tenant Role-Based Access Control (RBAC)
VESTRA implements a strict three-tier authorization hierarchy:

```
[Customer]  -> Read Catalog, Manage Cart, Place Orders, View Own Orders, Manage Own Addresses
     │
[Seller]    -> (Inherits Customer) + Apply for Store, Manage Products, View Sales Analytics, Fulfill Order Items
     │
[Admin]     -> (Platform Authority) -> Moderate Stores, View Global Orders, Confirm Cash-on-Delivery Settlements
```

* Protected via composable middleware:
  ```javascript
  router.post("/products", protect, authorize("seller"), createProduct);
  router.get("/admin/summary", protect, authorize("admin"), getAdminSummary);
  ```
* Tenant data isolation: Sellers can only query products and order line items where `storeId === seller.storeId`.

---

## 5. Database Architecture & Data Modeling

```mermaid
erDiagram
    USER ||--o{ STORE : owns
    USER ||--o{ ORDER : places
    STORE ||--o{ PRODUCT : manufactures
    PRODUCT ||--o{ VARIANT : contains
    ORDER ||--o{ ORDER_ITEM : comprises

    USER {
        ObjectId _id PK
        string fullName
        string email UK
        string passwordHash
        string role "customer | seller | admin"
        array savedAddresses
        date createdAt
    }

    STORE {
        ObjectId _id PK
        ObjectId ownerId FK
        string storeName
        string slug UK
        string description
        string approvalStatus "pending | approved | rejected"
        date createdAt
    }

    PRODUCT {
        ObjectId _id PK
        ObjectId storeId FK
        string name
        string slug UK
        string category "Men | Women | Unisex | Accessories | Footwear"
        number price
        array images
        string status "draft | active | archived"
        date createdAt
    }

    VARIANT {
        string size "XS | S | M | L | XL"
        string color
        string sku UK
        number stock
    }

    ORDER {
        ObjectId _id PK
        ObjectId customerId FK
        string idempotencyKey UK
        string requestFingerprint
        number subtotal
        number shippingFee
        number totalAmount
        string paymentMethod "razorpay | cod"
        string paymentStatus "pending | paid | failed"
        string orderStatus "pending | confirmed | processing | shipped | delivered | cancelled"
        object shippingAddress
        date createdAt
    }

    ORDER_ITEM {
        ObjectId productId FK
        ObjectId storeId FK
        string productName
        string sku
        string size
        string color
        number price
        number quantity
        number subtotal
        string fulfillmentStatus "pending | processing | shipped | delivered"
    }
```

### Key Schema Design Decisions:
1. **Embedded Variant Subdocuments:** Rather than normalizing garment sizes into a separate collection, variants are embedded in `Product.variants`. This ensures single-document atomic stock decrements via Mongoose `$inc` and `$elemMatch`.
2. **Item-Level Split Fulfillment:** In `Order.items`, each item maintains its own `storeId` and `fulfillmentStatus`. If a customer orders a blazer from *Store A* and sneakers from *Store B*, *Store A* can mark their blazer as `shipped` without affecting the pending status of *Store B*'s sneakers.
3. **Immutable Price Snapshots:** The `price` and `subtotal` are permanently recorded in `Order.items` at the moment of checkout. If a seller later changes the product price from ₹6,800 to ₹8,500, past orders retain their historical financial integrity.

---

## 6. Complete REST API Specifications

### 6.1. Authentication Module (`/api/auth`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public | Register customer account | `{ fullName, email, password }` | `201`, `400`, `409` |
| `POST` | `/login` | Public | Authenticate user & issue JWT | `{ email, password }` | `200`, `400`, `401` |
| `GET` | `/me` | Authenticated | Retrieve current user profile & addresses | `Header: Bearer <token>` | `200`, `401` |
| `PATCH` | `/address` | Authenticated | Save new delivery address | `{ fullName, phone, addressLine1, city, state, postalCode }` | `200`, `400` |

### 6.2. Merchant & Storefront Module (`/api/stores`, `/api/seller`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/stores/apply` | Authenticated | Submit seller store application | `{ storeName, description, contactEmail, phone }` | `201`, `400`, `409` |
| `GET` | `/stores/:slug` | Public | Public boutique showcase & catalog | `Param: slug` | `200`, `404` |
| `GET` | `/seller/analytics` | Seller | Live store metrics (revenue, orders, units) | `Header: Bearer <token>` | `200`, `403` |
| `GET` | `/seller/orders` | Seller | Orders containing seller's items | `Header: Bearer <token>` | `200`, `403` |
| `PATCH` | `/seller/orders/:id/items/:sku` | Seller | Update item fulfillment status | `{ status: "processing" \| "shipped" \| "delivered" }` | `200`, `400`, `403` |

### 6.3. Product Catalog Module (`/api/products`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Search, filter, and paginate catalog | `Query: ?category=&search=&sort=&page=` | `200`, `500` |
| `GET` | `/:id` | Public | Retrieve product details & variants | `Param: id` (or slug) | `200`, `404` |
| `POST` | `/` | Seller | Create a new fashion listing | `{ name, description, category, price, variants, images }` | `201`, `400`, `403` |
| `PUT` | `/:id` | Seller (Owner) | Modify product listing | `{ name, description, price, variants, images, status }` | `200`, `400`, `403` |
| `PATCH` | `/:id/status`| Seller (Owner) | Toggle status (`active`, `draft`, `archived`) | `{ status: "active" \| "draft" \| "archived" }` | `200`, `400` |

### 6.4. Checkout, Order & Payment Module (`/api/orders`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/` | Customer | Place order (Cash on Delivery) | `{ items, shippingAddress, idempotencyKey, notes }` | `201`, `400`, `409` |
| `GET` | `/my-orders` | Customer | Retrieve customer order history | `Header: Bearer <token>` | `200`, `401` |
| `GET` | `/:id` | Customer (Owner) | Retrieve specific order details | `Param: id` | `200`, `404` |
| `PATCH` | `/:id/cancel`| Customer (Owner) | Cancel order & restore inventory | `Param: id` | `200`, `400`, `409` |
| `GET` | `/razorpay/key` | Customer | Retrieve public Razorpay Key ID | `Header: Bearer <token>` | `200` |
| `POST` | `/razorpay/create-order` | Customer | Initialize server-side Razorpay order | `{ items, shippingAddress }` | `200`, `400`, `409` |
| `POST` | `/razorpay/verify-payment` | Customer | Verify HMAC signature & persist order | `{ razorpayOrderId, razorpayPaymentId, razorpaySignature, items, shippingAddress, idempotencyKey }` | `201`, `400`, `409` |

### 6.5. Platform Administration Module (`/api/admin`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/summary` | Admin | High-level platform KPIs | `Header: Bearer <token>` | `200`, `403` |
| `GET` | `/seller-applications` | Admin | Review pending store applications | `Header: Bearer <token>` | `200`, `403` |
| `PATCH` | `/seller-applications/:id` | Admin | Approve or reject seller store | `{ status: "approved" \| "rejected" }` | `200`, `400`, `403` |
| `GET` | `/orders` | Admin | View all platform orders | `Query: ?status=&page=` | `200`, `403` |
| `PATCH` | `/orders/:id/confirm-payment` | Admin | Confirm COD payment upon delivery | `Param: id` | `200`, `400`, `403` |

### 6.6. Media Ingestion Module (`/api/uploads`)
| Method | Endpoint | Access | Purpose | Request Body / Parameters | Status Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/product-image` | Seller | Upload & transcode garment photo | `multipart/form-data; key="image"` | `201`, `400`, `413` |

---

## 7. End-to-End Operational Lifecycle Workflows

### 7.1. Customer Checkout & Cryptographic Razorpay Settlement

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (Browser)
    participant Client as React Client (Checkout.jsx)
    participant API as VESTRA Server (orderController.js)
    participant RZP as Razorpay Gateway
    participant DB as MongoDB Cluster

    Customer->>Client: Clicks "Pay Online (Razorpay)"
    Client->>API: POST /api/orders/razorpay/create-order (Items, Address)
    API->>DB: Query Product Prices & Verify Variant Stock ($gte)
    API->>API: Recalculate Subtotal + Shipping (₹99) in Paise
    API->>RZP: orders.create({ amount: paise, currency: "INR" })
    RZP-->>API: Returns { razorpayOrderId }
    API-->>Client: Returns { razorpayOrderId, amount, keyId }
    
    Client->>RZP: Mounts Razorpay Modal & Customer Completes Payment
    RZP-->>Client: Returns { razorpayOrderId, razorpayPaymentId, razorpaySignature }
    
    Client->>API: POST /api/orders/razorpay/verify-payment
    API->>API: Compute HMAC SHA-256(orderId + "|" + paymentId, secret)
    API->>API: Timing-safe signature match verification
    
    API->>DB: executeWithTransactionFallback()
    DB->>DB: Deduct Variant Stock ($inc: -quantity)
    DB->>DB: Insert Order Record (paymentStatus: "paid", orderStatus: "confirmed")
    DB-->>API: Order Persisted Successfully
    API-->>Client: HTTP 201 Created { order }
    Client->>Customer: Navigate to /order-confirmation/:id
```

---

### 7.2. Merchant Onboarding & Catalog Publishing

```mermaid
sequenceDiagram
    autonumber
    actor Merchant as Prospective Merchant
    participant Client as React App (/seller/apply)
    participant API as Express API
    actor Admin as Platform Admin
    participant Cloud as Cloudinary CDN
    participant DB as MongoDB

    Merchant->>Client: Fills store application (Name, Slug, Bio)
    Client->>API: POST /api/stores/apply
    API->>DB: Insert Store (approvalStatus: "pending")
    
    Admin->>API: GET /api/admin/seller-applications
    API->>DB: Fetch pending stores
    Admin->>API: PATCH /api/admin/seller-applications/:id (status: "approved")
    API->>DB: Update Store status & Upgrade User.role to "seller"
    
    Merchant->>Client: Navigates to /seller/products/new
    Merchant->>Client: Selects garment images (JPG/PNG)
    Client->>API: POST /api/uploads/product-image (Multipart)
    API->>API: Inspect first 12 bytes (Magic-Byte Sniffing)
    API->>Cloud: Stream buffer to Cloudinary (Auto-WebP, 1600px limit)
    Cloud-->>API: Returns secure HTTPS CDN URL
    API-->>Client: Returns { imageUrl }
    
    Merchant->>Client: Submits title, category, variants & price
    Client->>API: POST /api/products
    API->>DB: Validate unique SKUs & Insert Product (linked to storeId)
    DB-->>API: Product created
    API-->>Client: Redirect to /seller
```

---

### 7.3. Atomic Order Cancellation & Inventory Reversion

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer
    participant Client as React Client (MyOrders.jsx)
    participant API as Express API (orderController.js)
    participant DB as MongoDB

    Customer->>Client: Clicks "Cancel Order"
    Client->>API: PATCH /api/orders/:id/cancel
    API->>DB: Find order by id & customerId
    API->>API: Verify orderStatus is "pending" or "confirmed"
    
    loop For each item in order.items
        API->>DB: Product.updateOne({ _id: item.productId, "variants.sku": item.sku }, { $inc: { "variants.$.stock": +item.quantity } })
    end
    
    API->>DB: Update orderStatus = "cancelled"
    DB-->>API: Updated Order document
    API-->>Client: HTTP 200 { message: "Order cancelled successfully", order }
    Client->>Customer: Renders "Cancelled" badge & updates UI
```

---

## 8. Security Architecture & Threat Modeling

VESTRA integrates defense-in-depth security principles mitigating critical OWASP vulnerabilities:

| Vulnerability Threat | Mitigation Mechanism in VESTRA |
| :--- | :--- |
| **NoSQL Injection** | Strict Mongoose typed schemas; request payloads stripped of non-whitelisted operators (`$gt`, `$ne`); explicit string casting on ID parameters. |
| **Cross-Site Scripting (XSS)** | React JSX auto-escaping prevents script injection in views; inputs sanitized against HTML tags; descriptions length-capped. |
| **Broken Object Level Auth (BOLA)** | Order and Store modification endpoints explicitly enforce ownership checks (`customerId: req.user._id`, `storeId: seller.storeId`). |
| **Price Tampering** | Client-submitted totals are ignored; prices are recalculated on the server directly from active MongoDB records before billing. |
| **Malicious File Uploads** | Zero disk storage; deep binary magic-byte inspection; forced conversion to `.webp` stripping malicious EXIF and polyglot payloads. |
| **Timing Attacks** | Cryptographic verification uses `crypto.timingSafeEqual()` preventing statistical timing side-channel discovery of secrets. |
| **Double Spending / Replay Attacks** | Cryptographic idempotency keys and request fingerprint hashes stored with unique database indexes. |

---

## 9. Verification & Build Integrity

* **Frontend Build:** Verified with Vite 5. Output generated in `client/dist` with 0 syntax or bundling errors across 105 modules.
* **Backend Runtime:** Clean execution with Node.js v18 LTS on port 5000; MongoDB connection established with replica-set auto-detection.
* **Seed Integrity:** Automated seeding script (`server/scripts/seedProducts.js`) populates 24 high-end fashion products with local static assets and valid SKU inventories.
* **Admin Seeding:** Automated credential seeder (`server/scripts/createAdmin.js`) configures administrative control credentials.
