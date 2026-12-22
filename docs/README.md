# Finance OS — Technical Documentation Index

Welcome to the **Finance OS** technical documentation suite. The architecture is cleanly divided into **Frontend** (UI components, App Router, design system) and **Backend** (financial engines, database schema, AI orchestration, live FX feeds).

---

## Architecture Map

```
docs/
├── README.md                          # Master documentation index (this file)
├── roadmap-personal-launch.md         # Personal Launch Revamp Plan (Phases 1–8)
│
├── frontend/                          # Client-side UI & presentation architecture
│   ├── overview.md                    # Next.js 14 App Router, all dashboard pages, components & design system
│   └── budget-planner.md              # Budget Planner V2: lifestyle profiles, fixed obligations & visual sliders
│
└── backend/                           # Server-side business logic, APIs & data engines
    ├── api.md                         # REST API endpoints & Next.js Server Actions reference
    ├── notification-review.md         # Review of notification data flow, read state & limitations
    ├── database-schema.md             # PostgreSQL schema, Prisma models, constraints & indexes
    ├── ai-architecture.md             # Background AI engine (Gemini 3.5 Flash Lite) & "Why?" audit drawer
    └── fx-currency-architecture.md    # Live FX transfer rates engine, consolidation math & currency isolation
```

---

## 1. Frontend Documentation (`docs/frontend/`)

- **[Frontend Architecture & Overview](./frontend/overview.md)**
  - Comprehensive guide to the **Next.js 14 App Router** architecture.
  - Full workspace walkthrough:
    - Executive Overview & Live FX Desk (`/dashboard`)
    - Accounts & Wallets (`/dashboard/accounts`)
    - Searchable Transactions Ledger (`/dashboard/transactions`)
    - Budget Planner V2 Envelopes (`/dashboard/budgets`)
    - Financial Goals & Milestones (`/dashboard/goals`)
    - Monthly AI Audits & "Why?" Drawer (`/dashboard/insights`)
  - Shared UI primitives: `Header.tsx`, `CurrencyConverterModal.tsx`, `LiveFxOverviewCard.tsx`, `AddTransactionModal.tsx`, `AddAccountModal.tsx`.
  - Accessible native `<dialog>`, `<search>`, responsive container-query tables, and brand-consistent range slider styling.
- **[Budget Planner V2 Specification](./frontend/budget-planner.md)**
  - Four deterministic lifestyle profiles (`COMMUTER_BASELINE`, `FAMILY_HOUSEHOLD`, `FIXED_COST_LEAN`, `CURRENCY_GLOBAL`).
  - Controlled opt-in for fixed living categories (`Rent`, `Food`, `Education`, `Family`) with exact contract amounts.
  - Interactive visual allocator with native sliders, category locking, live savings rate, and one-click auto-balance.

---

## 2. Backend Documentation (`docs/backend/`)

- **[Backend API & Server Actions Reference](./backend/api.md)**
  - Detailed contract for all REST API endpoints (`/api/accounts`, `/api/transactions`, `/api/budgets`, `/api/goals`, `/api/fx/rate`, `/api/ai/*`).
  - Next.js Server Actions catalog for accounts, transactions, budgets (V2), categories, and goals.
  - Postman collection integration guide.
- **[Notification Implementation Review](./backend/notification-review.md)**
  - Reviews notification generation, API data flow, dropdown read state, and current limitations.
- **[Database Schema & Models Reference](./backend/database-schema.md)**
  - PostgreSQL schema documentation with Prisma ORM (`lib/generated/prisma`).
  - `Decimal(14, 2)` monetary precision rule for zero floating-point error.
  - Multi-currency isolation architecture and entity relationships.
- **[AI Architecture & Zero-Hallucination Insights](./backend/ai-architecture.md)**
  - Server-side intelligence powered by **Google Gemini 3.5 Flash Lite**.
  - Verified ledger synthesis: strictly separating deterministic calculations from language formatting.
  - The "Why?" Mathematical Audit Drawer backing every observation with ledger proof.
- **[Live Foreign Exchange (FX) Engine](./backend/fx-currency-architecture.md)**
  - Real-time exchange rate engine connecting to live market feeds (Open Exchange Rates / ECB).
  - 1-hour in-memory TTL caching, bulk `?base=` endpoint, and deterministic `lib/finance/fx.ts` consolidated portfolio estimation.
  - Multi-currency isolation policy (`KES`, `EUR`, `USD`, `GBP`) and offline test mocks.

---

## 3. Quick Links
- **Personal Launch Revamp Plan (Phases 1–8)**: [`docs/roadmap-personal-launch.md`](./roadmap-personal-launch.md)
- **Project Root & Setup Guide**: [`README.md`](../README.md)
- **Postman API Collection**: [`postman/finance-os.postman_collection.json`](../postman/finance-os.postman_collection.json)
- **Test Suite**: Run `npm test` from `finance-os/` to execute all 12 offline Vitest suites.
