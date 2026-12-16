# Sell Your Idea — Original Ideas Digital Marketplace

A full-stack digital idea marketplace where creators package, price, license, and sell original ideas with **instant automatic delivery**, and buyers discover, preview safely, purchase, and download materials automatically.

> **Important:** Sell Your Idea is **not** a freelancing, job-bidding, or service-hiring marketplace. The product sold is the original **IDEA** and its attached digital materials.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4 (Light & Dark themes + System preference), Lucide Icons, Socket.io Client
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, Socket.io, Helmet, Express Rate Limit, DOMPurify
- **Database:** PostgreSQL 16 (integer minor-unit **paise** financial columns — zero floating point)
- **Private Storage:** AWS S3 / MinIO S3-compatible private bucket with short-lived signed download URLs (plus HMAC-signed local fallback for offline development)
- **Payments (India):** Razorpay Checkout + Server-Side HMAC Signature Verification + Raw-Body Webhook Handler + RazorpayX-compatible payout workflow

---

## Project Structure

```text
├── apps/
│   ├── api/                 # Express REST API, Prisma schema, seed, storage & payment services
│   └── web/                 # React + TypeScript + Tailwind frontend (Public, Seller, Buyer, Admin)
├── packages/
│   └── shared/              # Shared Zod validation schemas, RBAC constants, integer-paise math
├── docker-compose.yml       # PostgreSQL 16 + MinIO (S3) + Mailpit (SMTP)
└── .env.example             # Environment configuration template (no real secrets)
```

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js `>= 20`
- pnpm `>= 9`
- Docker Desktop (recommended for PostgreSQL, MinIO, Mailpit) or a local PostgreSQL 16 instance

### 2. Configure Environment
```bash
cp .env.example .env
```
Update `DATABASE_URL` and secrets in `.env`.
- For offline local file storage testing without MinIO, set `STORAGE_DRIVER=local` (signed HMAC URLs are still enforced on every download).
- For real payments, configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `VITE_RAZORPAY_KEY_ID`. When unconfigured, checkout cleanly reports `PAYMENT_GATEWAY_NOT_CONFIGURED` instead of simulating fake payments.

### 3. Start Infrastructure Services

**Option A — Docker Desktop (PostgreSQL + MinIO + Mailpit):**
```bash
docker compose up -d
```

**Option B — Local PostgreSQL without Docker (via `embedded-postgres`):**
If Docker Desktop / WSL2 is unavailable on Windows, start a real local PostgreSQL 19 server directly on port `5432` (with `STORAGE_DRIVER=local` in `.env`):
```bash
pnpm db:local
```

### 4. Install Dependencies & Initialize Database
```bash
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

### 5. Run Development Servers
```bash
pnpm dev
```
- Web UI: `http://localhost:5173`
- API Server: `http://localhost:4000/api/v1/health`
- Mailpit Inbox (Dev Emails): `http://localhost:8025`
- MinIO Console: `http://localhost:9001`

---

## Initial Owner Credential

| Role | Email | Password | Login URL |
| :--- | :--- | :--- | :--- |


Public users register directly via `/register`. No demo sellers, demo buyers, or sample ideas are seeded.

---

## Verification & Testing

```bash
pnpm typecheck
pnpm build
pnpm test
```

---

## Production Deployment Checklist

1. Set `NODE_ENV=production` and `COOKIE_SECURE=true`.
2. Provide strong 64+ char secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BANK_ENCRYPTION_KEY`, and `CSRF_SECRET`.
3. Configure `STORAGE_DRIVER=s3` with a **private** S3 bucket for `S3_BUCKET_PRIVATE` (block all public access) and a public/CDN bucket for `S3_BUCKET_PUBLIC` (cover images only).
4. Configure live `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and set your Razorpay webhook endpoint to `https://<api-domain>/api/v1/webhooks/razorpay`.
5. Run `pnpm db:deploy` to apply Prisma migrations and `SEED_DEMO_DATA=false pnpm db:seed` to initialize roles, permissions, categories, and default settings without demo users.
6. Build and serve: `pnpm build` -> `pnpm --filter @syi/api start` behind HTTPS reverse proxy (Nginx / Caddy / Cloud Load Balancer).
