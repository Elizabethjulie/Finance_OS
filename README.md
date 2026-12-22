# Finance OS

> **The Personal Financial Operating System with strict mathematical determinism, multi-currency isolation, live market exchange rates, goal-based envelope budgeting, and verifiable AI financial insights.**

---

## What is Finance OS?

**Finance OS** is a modern, high-precision personal finance platform engineered for professionals and households operating across local and international currencies. Unlike traditional expense trackers that rely on error-prone floating-point math or opaque AI summaries, Finance OS is built upon four foundational tenets:

1. **Zero-Hallucination Determinism**: All balances, cash flows, goal pacing, FX conversions, and budget allocations are computed deterministically using `decimal.js` and PostgreSQL `Decimal(14, 2)`. AI is strictly used to translate verifiable math into plain-language executive summaries.
2. **Multi-Currency Isolation**: Seamlessly supports **Kenyan Shilling (KES)**, **Euro (EUR)**, **US Dollar (USD)**, and **British Pound (GBP)**. Wallets, ledgers, budgets, and goals remain strictly isolated in their native currency to prevent ledger contamination.
3. **Live Market Exchange Rates**: Integrated real-time FX engine fetching live open central bank / market rates without hardcoded constants, complete with an interactive currency converter modal, dashboard FX desk, and optional consolidated net-worth estimation.
4. **Budget Planner V2 & Goal Pacing**: Combines customizable lifestyle profiles, opt-in fixed living obligations (`Rent`, `Food`, `Education`, `Family`), interactive allocation sliders with category locking, and live goal contribution ledgers.

---

## Architecture Overview

The codebase is organized into cleanly decoupled **Frontend** and **Backend** subsystems:

```
finance-os/
│
├── Frontend (UI & Client Application)
│   ├── app/                                      # Next.js 14 App Router
│   │   ├── (auth)/                               # Authentication views (Login & Signup)
│   │   ├── onboarding/                           # Income & currency setup wizard
│   │   ├── dashboard/                            # Authenticated dashboard workspace
│   │   │   ├── page.tsx                          # Executive Overview (Server Component)
│   │   │   ├── DashboardClient.tsx               # Interactive balance sheet & Live FX Desk
│   │   │   ├── accounts/                         # Multi-currency accounts & wallets
│   │   │   ├── transactions/                     # Searchable, filterable ledger & inline editing
│   │   │   ├── budgets/                          # Budget Planner V2 (profiles, sliders & spend editor)
│   │   │   ├── goals/                            # Financial goals, milestones & contribution ledgers
│   │   │   └── insights/                         # Monthly AI audits & "Why?" ledger drawer
│   │   └── layout.tsx                            # Root layout & typography
│   └── components/                               # Shared UI Components
│       ├── Header.tsx                            # Sticky navigation bar, Cmd/Ctrl+K search, live alerts, FX trigger & currency switcher
│       ├── GlobalSearchModal.tsx                 # Native <dialog> global search across ledger, accounts, goals & categories
│       ├── NotificationsDropdown.tsx             # Real-time ledger, budget & goal notifications popover
│       ├── CurrencyConverterModal.tsx            # Native <dialog> live FX currency converter
│       ├── LiveFxOverviewCard.tsx                # Live FX reference rates & consolidated portfolio card
│       ├── AddTransactionModal.tsx               # Transaction creator with AI auto-categorization
│       ├── AddAccountModal.tsx                   # Multi-currency account modal
│       └── ui/                                   # Custom SVG & Lucide icon primitives
│
├── Backend (Services, APIs & Data)
│   ├── app/api/                                  # REST API Endpoints
│   │   ├── accounts/                             # Accounts & balance management
│   │   ├── transactions/                         # Ledger events with soft-delete
│   │   ├── budgets/                              # Deterministic envelope generation (V2 profiles)
│   │   ├── goals/                                # Savings & emergency fund pacing
│   │   ├── fx/rate/                              # Live FX pair conversion & bulk base rates
│   │   └── ai/                                   # AI categorization & monthly insights
│   ├── services/                                 # Core Business Logic Layer
│   │   ├── fx/rates.ts                           # Live FX rates engine (Open ER / ECB feeds, 1h TTL)
│   │   ├── account/balances.ts                   # Multi-currency balance aggregation
│   │   ├── transaction/transaction.ts            # Filtered ledger queries, edits & soft-deletes
│   │   ├── budget/budget.ts                      # Deterministic V2 envelope generation & actuals
│   │   ├── goal/goal.ts                          # Goal progress, pacing & contribution ledgers
│   │   └── dashboard/summary.ts                  # Unified executive dashboard data synthesis
│   ├── lib/
│   │   ├── finance/                              # Pure, deterministic math algorithms (Decimal.js)
│   │   │   ├── balance.ts                        # Account balance math
│   │   │   ├── budget.ts                         # V2 lifestyle profiles, fixed pass-through & rebalancer
│   │   │   ├── fx.ts                             # Deterministic conversion & portfolio consolidation
│   │   │   ├── goals.ts                          # Target pacing & status formulas
│   │   │   └── money.ts                          # Decimal formatting & currency symbols
│   │   ├── ai/                                   # AI Provider (Google Gemini 3.5 Flash Lite)
│   │   │   ├── gemini.ts                         # SDK wrapper with fail-open resilience
│   │   │   ├── insights.ts                       # Deterministic-to-language prompt synthesis
│   │   │   └── memory.ts                         # Dynamic merchant rule learning
│   │   └── generated/prisma/                     # Type-safe Prisma Client
│   └── prisma/
│       └── schema.prisma                         # PostgreSQL schema with Decimal(14, 2) columns
│
├── Documentation
│   ├── docs/README.md                            # Master documentation index
│   ├── docs/frontend/                            # Frontend architecture & Budget Planner V2 specs
│   └── docs/backend/                             # Backend APIs, DB schema, AI & FX architecture
│
└── Tests
    └── tests/                                    # 100% offline Vitest unit & integration suites
```

---

## Core Features

### 1. Live FX Desk & Currency Converter (`/dashboard` & Header `FX` button)
- Connects directly to real-time open exchange rate feeds (`https://open.er-api.com/v6/latest/{base}`) via `/api/fx/rate` with 1-hour in-memory caching and zero hardcoded constants.
- **Currency Converter Modal**: Instant conversion across `KES`, `EUR`, `USD`, and `GBP` with swap toggle, quick-amount chips, direct & inverse rates, and source timestamp.
- **Live FX Overview Card**: Displays live reference rates against your base currency and an optional **Estimated Consolidated Portfolio** breakdown whenever you hold foreign-currency balances — while keeping native ledgers strictly isolated.

### 2. Budget Planner V2 (`/dashboard/budgets`)
- **Lifestyle Profiles**: Choose between *Commuter & Freelancer*, *Family & Household*, *Lean High-Saver*, and *Global Urban (EUR/USD/GBP)*.
- **Controlled Fixed Obligations**: Optionally include `Rent`, `Food`, `Education`, and `Family` with exact contract amounts or profile weights.
- **Interactive Visual Allocator**: Brand-consistent range sliders, per-category lock/unlock pins, live unallocated surplus & savings rate %, and one-click **Auto-Balance Unlocked**.
- **Inline Spend Editing**: Expand any envelope via **"View & Edit Spend"** to adjust transaction amounts inline and verify exact alignment (`Spent / Allocated / Remainder`).

### 3. Financial Goals & Milestones (`/dashboard/goals`)
- Multi-currency goal tracking (`Emergency Fund`, `Savings`, `Investment`, `Debt Payoff`, `Custom`) with deterministic status badges (`Completed`, `Ahead of Pace`, `On Track`, `Behind Pace`, `Overdue`), required monthly pacing, and verifiable assumptions.
- Log currency-locked contributions with live progress projection, inspect per-goal contribution history, and archive goals safely.

### 4. Searchable Transactions Ledger (`/dashboard/transactions`)
- Multi-currency ledger with real-time filtered totals (*Inflows*, *Outflows*, *Net Flow*).
- Search by description/notes and filter by account, category (including *Uncategorized*), type, and date range.
- Re-categorize transactions inline, edit details in a native modal, or soft-delete with confirmation. Responsive sticky-header table adapts cleanly to stacked cards on mobile.

### 5. Transparent AI Financial Audits (`/dashboard/insights`)
- Monthly observations powered by **Google Gemini 3.5 Flash Lite** highlighting spending surges, savings opportunities, and goal milestones.
- **"Why?" Mathematical Drawer**: Reveals the exact ledger audit trail backing every insight.

---

## Quickstart & Setup Guide

### 1. Prerequisites
- **Node.js**: v20.x or higher (`v22.14.0` recommended)
- **PostgreSQL**: v14.x or higher running locally or hosted
- **npm**

### 2. Install Dependencies
```bash
cd finance-os
npm install
```

### 3. Environment Configuration
Create a `.env` file in `finance-os/`:

```env
# PostgreSQL connection string
DATABASE_URL="postgresql://username:password@localhost:5432/finance-os"

# NextAuth v5 secret (generate via: openssl rand -hex 32)
AUTH_SECRET="your-secure-random-secret-key"

# Google Gemini API Key (for AI categorization & insights)
GEMINI_API_KEY="your-gemini-api-key"

# Invite code required to create a new account (mandatory in production)
SIGNUP_INVITE_CODE="your-private-invite-code"
```

### 4. Database Setup
Make sure your local PostgreSQL service is running on port `5432` (if another container occupies port `5432`, stop it first before starting PostgreSQL):
```bash
sudo systemctl start postgresql

# Push schema and generate Prisma Client
npx prisma db push
npx prisma generate
```

### 5. Run the Application
```bash
npm run dev
```

Access the application at **[http://localhost:3000](http://localhost:3000)**.

---

## Access & User Login

- **Login URL**: `http://localhost:3000/login`
- **Email**: `your_email`
- **Password**: `your_password`

*(Or register a new account at `http://localhost:3000/signup` and complete the onboarding wizard.)*

---

## Testing & Verification

```bash
# Run all offline unit & integration tests (Vitest)
npm test

# TypeScript type check
./node_modules/.bin/tsc --noEmit

# ESLint check
npm run lint

# Production build
npm run build
```

---

## Technical Documentation

Explore detailed architecture specs in [`docs/`](docs/README.md):

- **[Master Documentation Index](docs/README.md)**
- **Frontend**:
  - [Frontend Architecture & UI Overview](docs/frontend/overview.md)
  - [Budget Planner V2 Specification](docs/frontend/budget-planner.md)
- **Backend**:
  - [Backend REST API & Server Actions](docs/backend/api.md)
  - [Database Schema & Prisma Models](docs/backend/database-schema.md)
  - [AI Architecture & Insights Engine](docs/backend/ai-architecture.md)
  - [Live Foreign Exchange (FX) Engine](docs/backend/fx-currency-architecture.md)

---

## License
Private & Proprietary. All rights reserved.
