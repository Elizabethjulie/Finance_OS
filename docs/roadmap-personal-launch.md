# Finance OS — Personal Launch Revamp & Implementation Plan

**Status**: Approved Plan — Ready for Execution  
**Target**: Personal Production Deployment (Daily Self-Use)  
**Scope**: Full usability overhaul across Dashboard, Accounts/MMFs, Cash Flow, Recurring Income, Compact FX, Pre-Spend Budgeting, Conversational AI Copilot, Profile & Settings, English ↔ French i18n, and Deployment.

---

## 1. Executive Summary & Gap Diagnosis

Before deploying **Finance OS** for daily personal use, a full product walkthrough identified specific gaps where the interface felt confusing, overly busy, or uneditable. Every gap below has a clear root cause and a concrete fix:

| Area | Current Gap / Pain Point | Root Cause in Codebase | Planned Solution |
| :--- | :--- | :--- | :--- |
| **Accounts & Balances** | Cannot edit an account's amount or details after creating it. | `AccountsClient.tsx` has no Edit button; `updateAccountSchema` lacks balance updates. | Add **Edit Account & Adjust Balance** modal + Archive option on every account card. |
| **Monthly Cash Flow** | Displays a negative figure (e.g. `-KSh 26,300`) even when earning `30,000`. | `computeCashflow()` only sums logged `INCOME` transactions for the month; onboarding `IncomeSource` isn't logged as a transaction, so `0 - 26,300 = -26,300`. | Show transparent `Income vs Outflows vs Left`, compare against Recurring Income Baseline when no payday is logged yet, and add a 1-click **Log Payday** action. |
| **Savings & Investments** | Only counts `SAVINGS`/`MMF`/`INVESTMENT` accounts; omits Goal savings and makes tracking multiple MMFs/savings apps unclear. | `DashboardClient.tsx` filters `accountBalances` only and ignores `listGoalsWithProgress()`. | Combine **Savings/MMF/Investment Accounts + Unlinked Goal Savings** (zero double-counting) with a clear breakdown and quick-add for MMFs/savings apps. |
| **Currency Converter (FX)** | Feels "everywhere" and visually heavy on the dashboard. | `LiveFxOverviewCard` takes a large full-width block with extra chrome and cards. | Shrink to a sleek, compact dashboard **FX Strip** displaying only **`1 EUR → KES`**, **`1 USD → KES`**, and **`1 GBP → KES`** (with on-demand converter modal). |
| **Recurring Income Baseline** | Salary/retainers cannot be edited once entered during onboarding. | No API or UI exists for adding, editing, or deleting `IncomeSource` rows post-onboarding. | Add full `IncomeSource` CRUD (`+ Add`, `Edit`, `Delete`) directly on the dashboard card, auto-syncing with Budgets. |
| **Recent Transactions** | Must stay 100% synced with the Transactions Ledger. | Already reads `listTransactions(userId, 20)` top 5, needs category pills & instant refresh on edits. | Display category badges + quick edit/filter jump to `/dashboard/transactions`. |
| **Budgeting (Pre-Spend)** | Needs clearer pre-spend guidance on where to put the **Unallocated Buffer** and instant visibility into right vs. wrong spending. | Buffer is shown as a passive metric without actionable next steps. | Add a **Put Your Buffer to Work** action bar (move to Goal/MMF, top up envelope, or keep as reserve) + **Spending Health** summary (*On Track* vs *Needs Attention*). |
| **AI Financial Agent** | Generates monthly insights cards, but user cannot chat/ask questions about their own data. | Only `POST /api/ai/insights/generate` exists; no interactive chat endpoint or UI. | Build a conversational **Finance OS AI Agent** (`POST /api/ai/chat`) grounded strictly in the user's real PostgreSQL data (zero hallucinations), bilingual (`EN`/`FR`). |
| **Profile & Settings** | Header shows extra subtitle text; no dedicated Profile, Account, or Settings page (including password change). | Header renders `workspaceSubtitle`; no `/dashboard/settings` route exists. | Display **only the user's name** in the Header; create `/dashboard/settings` for Profile, Preferences (currency/language), and Security (change password). |
| **English ↔ French** | App is English-only. | No i18n dictionary or locale switcher exists. | Implement full **English (`en`) ↔ French (`fr`)** translation system with instant **`EN | FR`** switcher in Header & Settings. |

---

## 2. Phased Implementation Plan

### Phase 1 — Editable Accounts, Balances & Savings Apps (MMFs)
**Goal**: Make every Bank, Mobile Money, MMF/Savings App, Investment, and Cash account effortlessly editable.

- **Backend**:
  - Update `lib/validation/accounts.ts`: extend `updateAccountSchema` to support `name`, `type`, `desiredBalance` (optional decimal string), and `openingBalance`.
  - Update `services/account/account.ts`: add deterministic `updateAccountWithBalance(userId, accountId, input)`:
    - Computes the account's current ledger balance via `computeBalancesForAccounts()`.
    - When `desiredBalance` is supplied, calculates `delta = desiredBalance - currentBalance` via `Decimal.js` and adjusts `openingBalance = existing.openingBalance + delta` inside a transaction so `newCurrentBalance === desiredBalance` immediately **without skewing monthly expense/income reports**!
    - Also expose `updateAccountAction` and `archiveAccountAction` cleanly in `app/accounts/actions.ts`, revalidating `/dashboard`, `/dashboard/accounts`, `/dashboard/transactions`, and `/dashboard/goals`.
  - Update `app/api/accounts/[accountId]/route.ts` to support balance reconciliation via `PATCH`.
- **Frontend**:
  - Add an **Edit** button (pencil icon) on every account card in `app/dashboard/accounts/AccountsClient.tsx`.
  - Create `components/EditAccountModal.tsx` (native `<dialog>` with `closedby="any"`): edit **Account Name**, **Account Type** (highlighting *MMF / Savings App* options cleanly), **Current Balance**, and an **Archive Account** option with confirmation.
  - Enhance the **Money Market Funds (MMF) & Savings Apps** section on `/dashboard/accounts` so multiple savings apps (e.g., Etica, Sanlam, Ziidi, CIC, Mansa-X) are clearly labeled and quick to add.
- **Tests**: Add unit tests in `tests/unit/accounts.test.ts` verifying deterministic balance adjustment math (`desiredBalance` reconciliation with existing transactions).

---

### Phase 2 — Editable Recurring Income Baseline & Monthly Cash Flow Clarity
**Goal**: Eliminate the confusing negative Monthly Cash Flow number and make Recurring Income completely editable.

- **Understanding the Cash Flow Gap**:
  - Previously, `Monthly Cash Flow = Logged Month Income - Logged Month Spending`. If a user set `30,000 KES` in *Recurring Income Baseline* during onboarding and logged `26,300 KES` of expenses without logging a `30,000` salary transaction, the dashboard displayed **`-KSh 26,300.00`**.
- **Backend**:
  - Create `lib/validation/income.ts` (`createIncomeSourceSchema`, `updateIncomeSourceSchema`).
  - Create `services/income/income.ts` (`listIncomeSources`, `createIncomeSource`, `updateIncomeSource`, `deleteIncomeSource`).
  - Add REST endpoints: `GET/POST /api/income-sources` and `PATCH/DELETE /api/income-sources/[incomeSourceId]`.
  - Add Server Actions in `app/dashboard/actions.ts`: `createIncomeSourceAction`, `updateIncomeSourceAction`, `deleteIncomeSourceAction`, plus `logMonthlyPaydayAction` (1-click creates an `INCOME` transaction for a selected income source into a chosen account!). All revalidate `/dashboard` and `/dashboard/budgets`.
- **Frontend (`app/dashboard/DashboardClient.tsx`)**:
  - **Editable Recurring Income Baseline Card**:
    - Add **"+ Add Income"** button in the card header.
    - Add **Edit** (pencil) and **Delete** buttons on each income row using a clean native `<dialog>` (`IncomeSourceModal.tsx`) supporting name, amount, currency, and frequency (`MONTHLY`, `BIWEEKLY`, `WEEKLY`, `QUARTERLY`, `ANNUALLY`, `IRREGULAR`).
  - **Clear, Intuitive Monthly Cash Flow Card**:
    - Explicitly break down the formula in plain sight:
      - **In** (`+KSh 30,000.00` — logged monthly income, or clearly labeled *"Baseline"* when logged income is `0` with a 1-click **"Log Payday"** button).
      - **Out** (`-KSh 26,300.00` — total spending this month).
      - **Remaining / Net** (`+KSh 3,700.00` in emerald if positive, or `-KSh ...` in rose if you truly spent more than your income!).
    - Include a short plain-language helper label (*"Money left this month after spending"* vs *"Spent more than this month's income"*) so there is zero ambiguity.
- **Tests**: Add unit tests in `tests/unit/income.test.ts` and cashflow summary display tests.

---

### Phase 3 — Unified Savings & Investments + Compact Dashboard FX Strip + Recent Transactions
**Goal**: Combine Goals + Savings Apps/MMFs accurately, declutter the FX area, and keep Recent Transactions crisp.

- **Unified Savings & Investments Card (`DashboardClient.tsx` & `app/dashboard/page.tsx`)**:
  - Fetch active goals (`listGoalsWithProgress(userId)`) and goal contributions in `app/dashboard/page.tsx`.
  - Create pure deterministic helper `computeTotalSavingsAndInvestments()` in `lib/finance/savings.ts`:
    - Sums balances of all `SAVINGS`, `MMF`, and `INVESTMENT` accounts in `baseCurrency`.
    - Adds goal savings (`startingAmount` + unlinked `GoalContribution` amounts where `transactionId === null`, strictly avoiding double-counting contributions already recorded inside a savings/MMF account).
    - Returns `{ total, accountsTotal, goalsTotal, accountCount, goalCount }` in exact `Decimal.js` strings.
  - Display the combined total prominently on the **Savings & Investments** card with a 2-part breakdown (`Accounts & MMFs` + `Goals`) and quick links to **+ Add MMF / Savings App** (`/dashboard/accounts`) and **Goals →** (`/dashboard/goals`).
- **Compact Dashboard FX Strip (`components/LiveFxOverviewCard.tsx`)**:
  - Redesign into a sleek, single-row compact strip on `/dashboard` showing **only**:
    - **`1 EUR = KSh ...`**
    - **`1 USD = KSh ...`**
    - **`1 GBP = KSh ...`**
  - Keep a subtle, compact **"Converter"** pill button on the right to open `CurrencyConverterModal` on demand (and optionally keep a compact link/badge if the user holds foreign-currency accounts). Remove bulky headers, paragraphs, and multi-row padding so the dashboard breathes cleanly!
- **Recent Transactions Sync (`DashboardClient.tsx`)**:
  - Display category pill badges alongside description, account, date, and signed amount, sourced directly from the live `listTransactions` ledger with instant `"View All →"` navigation to `/dashboard/transactions`.

---

### Phase 4 — Pre-Spend Budgeting Clarity & Buffer Guidance (`/dashboard/budgets`)
**Goal**: Make `/dashboard/budgets` feel like a proactive pre-spend command center before you touch your salary.

- **"Put Your Buffer to Work" Banner**:
  - Whenever `Unallocated Buffer > 0`, show a clean callout card explaining how much uncommitted money is available and giving 3 clear actions:
    1. **Move to a Goal / MMF** (links directly to `/dashboard/goals` or opens quick goal contribution).
    2. **Adjust Envelopes** (opens the V2 Visual Allocator slider dialog).
    3. **Keep as Cash Reserve** (marks intentional buffer).
- **Right vs. Wrong Spending Health Summary**:
  - Add a compact 2-pill health summary at the top of the envelope list:
    - **On Track (`N` categories)** — green indicator showing categories within budget or exact-matched.
    - **Needs Attention (`M` categories)** — amber/rose indicator highlighting categories nearing limit (`>= 85%`) or overspent, with one-click filter to focus only on overspent envelopes.

---

### Phase 5 — Conversational Personal AI Finance Agent (`Ask Finance OS`)
**Goal**: Talk directly to your personal AI agent about *your* balances, spending, budgets, goals, and MMFs — backed 100% by real verified data.

- **Backend**:
  - Create `lib/ai/chat.ts`:
    - Builds a compact, zero-hallucination **Personal Financial Snapshot** from live PostgreSQL queries:
      - User's name, base currency, language (`en` / `fr`)
      - All active accounts & MMFs with exact computed balances
      - Recurring income baseline (normalized monthly total + sources)
      - Current month cash flow (`income`, `spending`, `netCashFlow`, top spending categories)
      - Current month budget envelopes (`allocated`, `actual`, `remaining`, `unallocatedBuffer`)
      - Active goals (`currentAmount`, `targetAmount`, `requiredMonthlyContribution`, `status`)
      - Last 15 transactions (description, category, amount, date)
    - Uses **Google Gemini (`gemini-3.5-flash-lite`)** with strict system instructions:
      - Never invent numbers; cite exact figures from the verified snapshot.
      - Answer clearly, concisely, and personally in the user's selected language (**English** or **French**).
      - Support multi-turn conversation history passed from the client.
  - Create `POST /api/ai/chat` (`app/api/ai/chat/route.ts`, `export const dynamic = "force-dynamic"`):
    - Authenticated via `requireUserId()`.
    - Accepts `{ messages: Array<{ role: "user" | "assistant", content: string }>, locale?: "en" | "fr" }`.
    - Returns `{ reply: string, generatedAt: string }`.
- **Frontend**:
  - Create `components/FinanceChatPanel.tsx`:
    - Clean chat interface integrated as a primary **"Ask AI Agent"** tab/panel inside `/dashboard/insights` (alongside the existing **Monthly Insights** tab) AND accessible via a clean **"Ask AI"** quick button in the dashboard/header.
    - Starter prompt chips tailored to personal finance:
      - *"How much can I safely save or move to my MMF this month?"*
      - *"Where am I overspending right now?"*
      - *"Explain my cash flow this month."*
      - *"Am I on track for my financial goals?"*
    - Keyboard-friendly IME-safe submit (`!e.nativeEvent.isComposing`), loading indicator, clear conversation button, and verified data disclaimer.
- **Tests**: Add offline mocked unit tests in `tests/unit/ai-chat.test.ts` verifying snapshot grounding, fail-open error handling, and `en`/`fr` locale instruction injection.

---

### Phase 6 — Minimal Header Profile & Dedicated Profile / Account / Settings Page
**Goal**: Keep the header crisp (only the user's name) and provide a real home for Profile, Account preferences, and Password management.

- **Header Cleanup (`components/Header.tsx`)**:
  - Display **only the user's name** next to the avatar circle (remove `"KES Workspace"` / `"Standard Plan"` subtitle clutter).
  - Add **"Profile & Settings"** link inside the user dropdown menu pointing to `/dashboard/settings`.
- **Settings Backend**:
  - Add `PATCH /api/profile` (update `name`, `country`, `baseCurrency`, `locale`) and `POST /api/profile/password` (verifies `currentPassword` via `bcryptjs`, validates new password with `signupSchema.shape.password`, hashes with cost factor 12, saves to `User.passwordHash`).
  - Add Server Actions in `app/dashboard/settings/actions.ts`.
- **Settings Page (`/dashboard/settings`)**:
  - **Profile Section**: Edit Full Name, Country, and view account Email.
  - **Workspace Preferences**: Default Base Currency (`KES`, `EUR`, `USD`, `GBP`) and Display Language (**English** / **Français**).
  - **Security & Password**: Change Password form with accessible unmask toggles (`aria-pressed`), current password verification, and instant feedback.
  - **Quick Management Links**: Jump directly to Accounts/MMFs (`/dashboard/accounts`) and Recurring Income Baseline (`/dashboard`).

---

### Phase 7 — Bilingual English ↔ French Conversion (`EN` / `FR`)
**Goal**: Seamless one-click switching between English and French across the entire application.

- **Schema / Persistence**:
  - Store user language preference (`"en" | "fr"`) in a cookie (`finance-os-locale`) AND optionally a `locale String @default("en")` field on `User` in `prisma/schema.prisma` (with default `"en"`, zero breaking change for existing records!) so preference persists across devices when deployed.
- **i18n Architecture (`lib/i18n/`)**:
  - `lib/i18n/types.ts`: Strongly typed `Locale = "en" | "fr"` and dictionary key schema (compile-time guarantee that zero French translations are missing!).
  - `lib/i18n/dictionaries/en.ts`: Complete English dictionary.
  - `lib/i18n/dictionaries/fr.ts`: Complete, natural French dictionary (*Aperçu*, *Comptes*, *Transactions*, *Budgets*, *Objectifs*, *Analyses*, *Paramètres*, *Patrimoine net*, *Flux de trésorerie mensuel*, *Épargne et investissements*, *Revenus récurrents*, etc.).
  - `lib/i18n/LanguageContext.tsx`: React Context provider wrapped in `app/layout.tsx` initialized from the server cookie/user locale (zero hydration flash!), exposing `{ locale, setLocale, t }`.
- **UI Toggle**:
  - Compact **`EN | FR`** pill toggle in `components/Header.tsx` (and in `/dashboard/settings` + `/login` + `/signup`).
  - Automatically formats dates with `en-US` vs `fr-FR` and instructs the AI Agent (`POST /api/ai/chat`) to respond in the active language!
- **Tests**: Add `tests/unit/i18n.test.ts` verifying 100% key parity between `en.ts` and `fr.ts`.

---

### Phase 8 — Personal Production Deployment Readiness
**Goal**: Deploy Finance OS cleanly so you can use it daily from your phone and laptop.

- **Hosting Stack (Recommended Free/Low-Cost Personal Setup)**:
  - **App Hosting**: **Vercel** (native Next.js 14 support, automatic HTTPS, custom domain optional).
  - **Managed PostgreSQL**: **Neon** or **Supabase** (free tier PostgreSQL with connection pooling & automated backups).
- **Pre-Deployment Checklist**:
  1. Ensure `npx prisma migrate deploy` / `npx prisma db push` runs cleanly against the hosted Postgres URL.
  2. Set production environment variables on Vercel:
     - `DATABASE_URL` (hosted PostgreSQL connection string with `?sslmode=require`)
     - `AUTH_SECRET` (strong 32-byte hex secret via `openssl rand -hex 32`)
     - `AUTH_TRUST_HOST="true"` (for NextAuth v5 behind Vercel proxy)
     - `GEMINI_API_KEY` (your Gemini API key)
  3. Verify mobile responsiveness across all 7 pages (`/dashboard`, `/dashboard/accounts`, `/dashboard/transactions`, `/dashboard/budgets`, `/dashboard/goals`, `/dashboard/insights`, `/dashboard/settings`) including mobile navigation menu.
  4. Verify full automated suite: `npm run lint`, `tsc --noEmit`, `npm test`, and `npm run build` pass with 0 errors.

---

## 3. Execution Order & Milestones

| Phase | Milestone | Key Deliverables | Status |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Editable Accounts & MMFs | Edit Account modal, deterministic balance reconciliation, Archive, MMF/Savings app support | Done |
| **Phase 2** | Editable Income & Clear Cash Flow | `IncomeSource` CRUD on dashboard, clear In/Out/Left Cash Flow card, 1-click Log Payday | Done |
| **Phase 3** | Unified Savings + Compact FX + Recent Tx | Savings & Investments = Accounts/MMFs + Goals, compact `EUR/USD/GBP → KES` strip, Recent Tx polish | Done |
| **Phase 4** | Pre-Spend Budgeting & Buffer Guidance | Actionable Unallocated Buffer bar + Right vs. Wrong Spending Health summary | Done |
| **Phase 5** | Conversational AI Agent | `POST /api/ai/chat`, verified live DB snapshot grounding, interactive chat UI in Insights | Planned |
| **Phase 6** | Minimal Header Profile & Settings Page | Name-only Header profile, `/dashboard/settings` (Profile, Preferences, Change Password) | Done |
| **Phase 7** | English ↔ French (`EN`/`FR`) | Typed `en`/`fr` dictionaries, `LanguageContext`, `EN \| FR` toggle, bilingual AI responses | Done |
| **Phase 8** | Personal Deployment | Hosted PostgreSQL + Vercel deployment walkthrough, health probe, error boundaries & pre-prod QA | Ready for Deploy |
