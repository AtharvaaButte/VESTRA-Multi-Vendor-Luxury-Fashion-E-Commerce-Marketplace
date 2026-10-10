# VESTRA

> Full-stack multi-vendor fashion e-commerce platform built with React, Node.js, Express, and MongoDB.

[![React](https://img.shields.io/badge/React-18-blue?logo=react)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green?logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.18-black?logo=express)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-green?logo=mongodb)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)
[![Razorpay](https://img.shields.io/badge/Razorpay-Payments-blue)](https://razorpay.com/)

VESTRA connects independent fashion brands with consumers through a centralized digital marketplace. It features multi-tenant store management, decoupled multi-vendor order fulfillment, Razorpay online payments with HMAC SHA-256 verification, and dedicated seller analytics.

---

## Live Links

- **Web Application:** [https://vestra-zeta.vercel.app](https://vestra-zeta.vercel.app)
- **API Endpoint:** [https://vestra-api-xi4b.onrender.com/api](https://vestra-api-xi4b.onrender.com/api)

---

## Table of Contents

- [Live Links](#live-links)
- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Engineering Highlights](#engineering-highlights)
- [Multi-Vendor Flow](#multi-vendor-flow)
- [API Endpoints](#api-endpoints)
- [Getting Started](#getting-started)
- [Security & Reliability](#security--reliability)
- [Deployment](#deployment)
- [Author](#author)

---

## Overview

Unlike standard single-seller e-commerce websites, VESTRA operates on a multi-vendor model:

- **Decoupled Order Fulfillment:** A single customer checkout can include items from different independent merchants. Each merchant fulfills and updates their own items independently.
- **Brand Boutiques:** Verified merchants receive their own public boutique storefront (`/stores/:slug`) showcasing their exclusive collection and brand bio.
- **Dual-Mode Transactions:** Resilient inventory locking that works seamlessly on distributed MongoDB Replica Sets as well as standalone instances with atomic rollback logic.
- **Payment Verification:** Razorpay payment integration using server-side HMAC SHA-256 signatures and idempotency key checks to prevent duplicate charges.
- **Secure Uploads:** Binary magic-byte inspection (checking raw 12-byte signatures) to block non-image files disguised with image extensions.

---

## Architecture

VESTRA uses a three-tier architecture with stateless JWT authentication and Role-Based Access Control (RBAC):

```mermaid
flowchart TD
    subgraph Client["Client Layer (React 18 SPA)"]
        UI["Tailwind CSS Responsive UI"]
        State["State (AuthContext + CartContext)"]
        Axios["Axios (withCredentials: true)"]
        UI --> State --> Axios
    end

    subgraph Gateway["API Gateway & Security Layer"]
        CORS["CORS Protection"]
        RateLimit["Rate Limiting & Body Parsers"]
        AuthGuards["JWT Middleware (customer | seller | admin)"]
        CORS --> RateLimit --> AuthGuards
    end

    subgraph Services["Application Services (Express / Node.js)"]
        AuthService["Auth Controller"]
        CatalogService["Catalog & Variant Engine"]
        OrderService["Order & Transaction Engine"]
        UploadService["Upload Controller (Magic-Byte Sniffer)"]
        PaymentService["Razorpay Payment Engine"]
        AdminService["Admin Controller (KYC & Stores)"]
    end

    subgraph Data["Persistence & Cloud Services"]
        MongoDB[(MongoDB Atlas<br/>Users, Stores, Products, Orders)]
        Cloudinary[(Cloudinary CDN<br/>Auto-WebP Transcoding)]
        Razorpay[(Razorpay Gateway<br/>UPI, RuPay, Cards)]
    end

    Axios -->|HTTPS / REST API| CORS
    AuthGuards --> AuthService
    AuthGuards --> CatalogService
    AuthGuards --> OrderService
    AuthGuards --> UploadService
    AuthGuards --> PaymentService
    AuthGuards --> AdminService

    CatalogService --> MongoDB
    OrderService --> MongoDB
    AuthService --> MongoDB
    AdminService --> MongoDB

    UploadService -->|RAM Stream| Cloudinary
    OrderService -->|Orders API / Webhooks| Razorpay
    PaymentService -->|HMAC Verification| Razorpay
```

---

## Features

### Customer Experience
- **Catalog & Search:** Category filters (Men, Women, Unisex, Accessories, Footwear) and instant search.
- **Multi-Variant Garments:** Apparel options with real-time size, color, SKU selection, and live inventory feedback.
- **Address Book:** Customer delivery address book with 1-click address autofill during checkout.
- **Unified Multi-Vendor Cart:** Add items from multiple independent stores into a single checkout cart.
- **Razorpay Integration:** UPI, NetBanking, and credit/debit card support in Indian Rupees (INR).
- **Order Tracking & Cancellation:** Live order timeline with automatic inventory restoration when an order is cancelled.

### Seller Studio
- **Store Application:** Customer-to-seller onboarding flow (`/seller/apply`) with admin review states.
- **Live Sales Dashboard:** Real-time metrics showing total revenue, order count, and units sold.
- **Product Management:** Create and edit listings with multi-variant stock matrices and status controls (`draft`, `active`, `archived`).
- **Brand Boutique:** Dedicated public showcase page (`/stores/:slug`) displaying store description and collection.
- **Item Fulfillment:** Fulfill and update shipping status on the seller's specific items within multi-vendor orders.

### Administrator Console
- **Store Moderation:** Review and approve or reject seller applications with automated role elevation.
- **Platform Orders:** System-wide view of all transactions across all sellers.
- **COD Reconciliation:** Confirm Cash-on-Delivery payments once items are delivered.

---

## Engineering Highlights

### 1. Dual-Mode Concurrency & Transaction Fallback
Multi-item checkout requires atomic inventory deduction. However, standalone MongoDB instances fail when calling replica set transaction methods. VESTRA dynamically checks cluster topology:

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
```

- **On Replica Sets (e.g. MongoDB Atlas):** Uses distributed transactions (`session.withTransaction`).
- **On Standalone Instances:** Uses atomic conditional updates (`{ "variants.stock": { $gte: quantity } }`) to prevent stock from dropping below zero under race conditions.

### 2. Idempotency & Request Fingerprinting
Prevents duplicate orders and double-charging from accidental double clicks or retries:
1. Client generates a UUID `idempotencyKey` when mounting the checkout view.
2. Server computes an HMAC SHA-256 fingerprint:
   $$\text{Fingerprint} = \text{SHA-256}\left(\text{customerId} + \sum (\text{SKU} \times \text{Qty}) + \text{ShippingAddress} + \text{Total}\right)$$
3. If an identical key and fingerprint are received, the existing order is returned without deducting double stock.

### 3. Timing-Safe Payment Verification
Prevents client-side callback tampering:
```javascript
const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

const isAuthentic = crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(razorpaySignature)
);
```
Uses `crypto.timingSafeEqual` to protect against timing attacks.

### 4. Binary Magic-Byte File Sniffing
Validates uploaded files by inspecting the raw first 12 bytes of the memory buffer to prevent script execution through disguised image extensions:
- **JPEG:** Signature `0xFF 0xD8 0xFF`
- **PNG:** Signature `137, 80, 78, 71, 13, 10, 26, 10`
- **WebP:** Signature `RIFF....WEBP`

---

## Multi-Vendor Flow

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer
    participant Client as React Client
    participant Server as Express Server
    participant Gateway as Razorpay
    participant DB as MongoDB
    actor Seller as Merchant

    Customer->>Client: Place order with items from Store A & B
    Client->>Server: POST /api/orders/razorpay/create-order
    Server->>DB: Check stock availability
    Server->>Gateway: Initialize Razorpay order (amount in paise)
    Gateway-->>Client: Return razorpayOrderId
    Customer->>Gateway: Complete payment in modal
    Gateway-->>Client: Return paymentId & signature
    
    Client->>Server: POST /api/orders/razorpay/verify-payment
    Server->>Server: Verify HMAC SHA-256 signature
    Server->>DB: Deduct stock + Save order with item-level storeId
    Server-->>Client: Order confirmed
    
    par Store A Fulfillment
        Seller->>Server: PATCH /api/seller/orders/:id/items/:sku (status: shipped)
        Server->>DB: Update Store A item to shipped
    and Store B Fulfillment
        Server->>DB: Store B item remains processing
    end
```

---

## API Endpoints

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register new account |
| `POST` | `/api/auth/login` | Public | Login and set httpOnly cookie |
| `GET` | `/api/auth/me` | Authenticated | Get current user profile and address book |
| `PATCH` | `/api/auth/address` | Authenticated | Save new shipping address |

### Products (`/api/products`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | Public | Get products with filters and search |
| `GET` | `/api/products/:id` | Public | Get single product and its variants |
| `POST` | `/api/products` | Seller | Create a new product listing |
| `PUT` | `/api/products/:id` | Seller | Update existing product details |
| `PATCH` | `/api/products/:id/status` | Seller | Toggle status (draft, active, archived) |

### Orders & Payments (`/api/orders`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/orders` | Customer | Place order (Cash on Delivery) |
| `GET` | `/api/orders/my-orders` | Customer | Get customer order history |
| `PATCH` | `/api/orders/:id/cancel` | Customer | Cancel order and restore stock |
| `POST` | `/api/orders/razorpay/create-order` | Customer | Create Razorpay order |
| `POST` | `/api/orders/razorpay/verify-payment` | Customer | Verify payment signature and save order |

### Seller Studio (`/api/seller`, `/api/stores`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/stores/apply` | Authenticated | Submit seller application |
| `GET` | `/api/stores/:slug` | Public | Public store collection view |
| `GET` | `/api/seller/analytics` | Seller | Get seller revenue, units, and order counts |
| `GET` | `/api/seller/orders` | Seller | Get orders containing seller's items |
| `PATCH` | `/api/seller/orders/:id/items/:sku` | Seller | Update item shipping status |

---

## Getting Started

### Prerequisites
- Node.js (v18 or higher)
- MongoDB instance (local or MongoDB Atlas)
- Razorpay account (test mode keys)

### 1. Clone the Repository
```bash
git clone https://github.com/AtharvaaButte/VESTRA-Multi-Vendor-Luxury-Fashion-E-Commerce-Marketplace.git
cd VESTRA-Multi-Vendor-Luxury-Fashion-E-Commerce-Marketplace
```

### 2. Configure Environment
Copy the example environment file:
```bash
cp server/.env.example server/.env
```

Configure `server/.env`:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://localhost:27017/vestra_db
JWT_SECRET=your_jwt_secret_min_32_characters
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

### 3. Install Dependencies
```bash
# Install server packages
cd server
npm install

# Install client packages
cd ../client
npm install
```

### 4. Seed Database & Create Admin
```bash
# Populate demo fashion catalog with variant stock
cd ../server
node scripts/seedProducts.js --reset

# Create default administrator account (admin@vestra.in / Admin@12345678)
node scripts/createAdmin.js
```

### 5. Run the Application
Open two terminal windows:
```bash
# Terminal 1: Backend API (port 5000)
cd server
npm run dev

# Terminal 2: Frontend client (port 5173)
cd client
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Security & Reliability

| Vulnerability / Risk | Mitigation in VESTRA |
| :--- | :--- |
| **NoSQL Injection** | Strict Mongoose schemas with type validation; query operator stripping. |
| **Cross-Site Scripting (XSS)** | React JSX escaping; description inputs length-capped and sanitized. |
| **Session Hijacking** | JWT stored in `httpOnly`, `SameSite=None`, `Secure` cookies with 24-hour expiration. |
| **Price Tampering** | Totals recalculated server-side directly from active MongoDB records before billing. |
| **Malicious File Uploads** | In-memory RAM buffer; 12-byte binary magic-byte inspection; forced conversion to `.webp`. |
| **Double Spending / Replay** | Idempotency keys and request fingerprint checksums stored with unique DB indexes. |

---

## Deployment

- **Frontend:** Hosted on **Vercel** ([vestra-zeta.vercel.app](https://vestra-zeta.vercel.app)) with SPA rewrites configured in `client/vercel.json`.
- **Backend:** Hosted on **Render** ([vestra-api-xi4b.onrender.com](https://vestra-api-xi4b.onrender.com)) with `trust proxy: 1` enabled for cross-domain cookies.
- **Database:** Hosted on **MongoDB Atlas** (M0 replica set cluster).
- **Media Assets:** Hosted on **Cloudinary** CDN.

---

## Author

**Atharva Butte**  
- Email: [atharvabutte03@gmail.com](mailto:atharvabutte03@gmail.com)  
- GitHub: [@AtharvaaButte](https://github.com/AtharvaaButte)  
- Repository: [VESTRA-Multi-Vendor-Luxury-Fashion-E-Commerce-Marketplace](https://github.com/AtharvaaButte/VESTRA-Multi-Vendor-Luxury-Fashion-E-Commerce-Marketplace)
