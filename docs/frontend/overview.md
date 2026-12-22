# Finance OS — Frontend Architecture & UI Documentation

## 1. Overview
The **Finance OS** frontend is built on **Next.js 14 (App Router)** with **React 18 Server & Client Components**, styled with **Tailwind CSS**, and accessorized with **React Icons (`react-icons/lu`)**.

The UI emphasizes:
- **Clean Aesthetic**: Financial dashboard inspired by Linear and Stripe, using a sage-emerald palette (`#0F5147`), muted borders (`#E5EBE8`), and accessible high-contrast text.
- **Strict Multi-Currency Isolation**: Seamlessly toggles between currencies (`KES`, `EUR`, `USD`, `GBP`) across dashboards, budgets, and insights without blending accounts.
- **Zero-Hallucination & Mathematical Transparency**: Financial totals are computed deterministically before rendering; all observations link to verifiable audit trails.

---

## 2. Directory Structure

```
finance-os/
├── app/                          # Next.js App Router
│   ├── (auth)/                   # Authentication pages (Login, Signup)
│   ├── onboarding/               # First-time profile & income setup flow
│   ├── dashboard/                # Main authenticated application shell
│   │   ├── page.tsx              # Executive Overview (server component)
│   │   ├── DashboardClient.tsx   # Overview UI & balance sheet
│   │   ├── accounts/             # Multi-currency accounts & wallets
│   │   ├── transactions/         # Searchable, filterable multi-currency ledger
│   │   ├── budgets/              # Budget Planner V2 (profiles, sliders & spend editor)
│   │   │   ├── page.tsx          # Server component fetching monthly budget & expenses
│   │   │   ├── BudgetsClient.tsx # Envelope list, spend editor & period controls
│   │   │   └── BudgetAllocatorDialog.tsx # V2 generator settings & visual slider allocator
│   │   ├── goals/                # Financial goals, milestones & contribution ledgers
│   │   ├── insights/             # Plain-language monthly financial audit
│   │   └── settings/             # Dedicated Profile, Workspace Preferences & Password page
│   │       ├── page.tsx          # Server component fetching profile, accounts & workspace counts
│   │       ├── SettingsClient.tsx # Accessible profile, currency radio group & security forms
│   │       └── actions.ts        # updateProfileAction & changePasswordAction Server Actions
│   └── layout.tsx                # Root layout & font configuration
│
├── components/                   # Reusable UI Components
│   ├── Header.tsx                # Sticky top bar with Cmd/Ctrl+K search, EN|FR toggle, live notifications & name-only profile menu
│   ├── LanguageToggle.tsx        # Accessible EN | FR segmented pill switcher (cookie + Server Action persisted)
│   ├── GlobalSearchModal.tsx     # Native <dialog> workspace search across transactions, accounts, goals & categories
│   ├── NotificationsDropdown.tsx # Real data-driven alert bell with dynamic unread count & dismiss state
│   ├── CurrencyConverterModal.tsx # Accessible native <dialog> live FX currency converter
│   ├── LiveFxOverviewCard.tsx    # Live FX reference rates & consolidated multi-currency net worth card
│   ├── AddTransactionModal.tsx   # Smart transaction modal with AI auto-categorization
│   ├── AddAccountModal.tsx       # Account creation modal (Cash, Bank, Mobile Money, MMF)
│   └── ui/                       # Icon primitives and visual widgets
```

---

## 3. Key Pages & Workflows

### A. Executive Overview (`/dashboard`)
- **Top Metrics**:
  - **Total Net Worth**: Real-time deterministic total across active accounts in your base currency.
  - **Monthly Cash Flow**: Clear `In / Out / left` breakdown referencing your Recurring Income Baseline when payday hasn't been logged yet, with 1-click **Log Payday**.
  - **Savings & Investments**: Unified total combining all `SAVINGS`, `MMF` (savings apps), and `INVESTMENT` accounts plus unlinked Goal savings (zero double-counting), with inline breakdown.
- **Compact Live FX Strip**: Sleek single-row bar showing live `1 EUR → KES`, `1 USD → KES`, and `1 GBP → KES` rates — clicking any pill opens `CurrencyConverterModal` on demand.
- **Editable Recurring Income Baseline**: Add, edit, or remove salary and retainer sources directly on `/dashboard`.
- **Recent Transactions**: Live synced entries from the PostgreSQL ledger with category pill badges and direct navigation to `/dashboard/transactions`.

### B. Goal-Based Spending Envelopes — Budget Planner V2 (`/dashboard/budgets`)
- **Lifestyle Profiles & Fixed Obligations (`BudgetGeneratorDialog`)**: Choose from 4 deterministic profiles (*Commuter & Freelancer*, *Family & Household*, *Lean High-Saver*, *Global Urban*) and optionally include fixed living categories (`Rent`, `Food`, `Education`, `Family`) with exact contract amounts.
- **Interactive Visual Allocator (`BudgetAllocatorDialog`)**: Native `<dialog>` with brand-consistent range sliders, per-category lock/unlock pins, live surplus & savings-rate readout, and one-click **Auto-Balance Unlocked**.
- **Multi-Currency Switcher**: Cycle between `KES`, `EUR`, `USD`, and `GBP` envelope budgets.
- **Live Match & Remainder Indicator**:
  - `Spent / Allocated / Remainder` with exact-match indicator (`Coincides with allocation`) and color-coded cushions.
- **Inline Spend Editing**: Click **"View & Edit Spend"** on any category envelope to view and adjust transaction amounts with instant envelope recalculation.

### C. Transactions Ledger (`/dashboard/transactions`)
- **Multi-Currency Isolated Ledger**: Switch between `KES`, `EUR`, `USD`, and `GBP` ledgers with real-time `Decimal.js` filtered totals (Inflows, Outflows, Net Flow).
- **Search & Multi-Filter Bar**: Filter by description/notes, account, category (including Uncategorized), transaction type, and date range inside a semantic `<search>` region.
- **Inline Category Editing & Safe Dialogs**: Re-categorize transactions inline, edit description/amount/date/notes via native `<dialog>`, or soft-delete with confirmation.

### D. Financial Goals & Milestones (`/dashboard/goals`)
- **Multi-Currency Isolated Goals**: Switch between `KES`, `EUR`, `USD`, and `GBP` goal portfolios without mingling currencies.
- **Deterministic Pacing & Assumptions**: Displays saved vs. target amounts, required monthly contributions, status badges (`COMPLETED`, `AHEAD`, `ON_TRACK`, `BEHIND`, `OVERDUE`), and verifiable assumption notes.
- **Interactive Contribution Ledger & Dialogs**: Create goals, log currency-locked contributions with live progress projection, inspect contribution history per goal, and archive goals with safe confirmation dialogs.

### E. Monthly AI Insights (`/dashboard/insights`)
- **Structured Categories**: `SPENDING_SURGE`, `SAVING_OPPORTUNITY`, `BUDGET_PACING`, `GOAL_MILESTONE`.
- **"Why?" Drawer**: Click "Why?" on any card to slide out the verified ledger audit trail showing the underlying mathematical facts.
- **Multi-Month & Multi-Currency Navigation**: Historical monthly archive with dedicated currency filters.

### F. Profile & Settings (`/dashboard/settings`)
- **Minimal Name-Only Header Profile**: The top bar profile button shows only your avatar initials and display name (no workspace subtitle clutter), with a direct **Profile & Settings** menu entry (and Cmd/Ctrl+K quick shortcut).
- **Personal Profile & Workspace**: Update your display name, optional country, default workspace currency (`KES`, `EUR`, `USD`, `GBP`), and display language (**English** / **Français**) via accessible `<fieldset>`/`<legend>` radio groups.
- **Bilingual English ↔ French (`lib/i18n/`)**: Strongly typed `en.ts` and `fr.ts` dictionaries with `LanguageProvider` initialized from the `finance-os-locale` cookie in `app/layout.tsx` (zero hydration flash), instant `EN | FR` switching in the Header, Login, Signup, and Settings, plus locale-aware date formatting and bilingual AI insights.
- **Security & Password Management**: Change your password directly with current-password verification, password manager `autocomplete` hints, and `aria-pressed` unmask toggles.
- **Workspace Overview Links**: Quick jump cards with live counts for Accounts & MMFs, Recurring Income Baseline, Financial Goals, and Transactions.

---

## 4. Design Guidelines
1. **Typography & Spacing**:
   - Headers: Bold, tight letter-spacing (`tracking-tight text-slate-900`).
   - Labels & Badges: Compact uppercase or pill badges (`text-[10px]`, `text-[11px] font-semibold`).
2. **Icons**:
   - Exclusively uses `react-icons/lu` (Lucide Icons) and custom SVG components. Raw emojis are strictly avoided.
3. **State Feedback**:
   - Form buttons indicate pending transitions with loading spinners and disabled states (`useTransition`, `isPending`).
