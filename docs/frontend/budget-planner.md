# Finance OS — Budget Planner V2 Architecture & UX Specification

**Document Status**: V2 Implemented  
**Last Updated**: November 2026  
**Scope**: `lib/finance/budget.ts`, `lib/validation/budgets.ts`, `services/budget/budget.ts`, `app/budgets/actions.ts`, `app/dashboard/budgets/`

---

## 1. Executive Summary & Evolution

Finance OS features a deterministic, goal-based monthly budget engine calibrated around real household cash-flow priorities rather than rigid 50/30/20 heuristics.

**Budget Planner V2** upgrades the planner from static baseline generation to a fully interactive, profile-aware envelope workspace:
1. **Four User-Selectable Lifestyle Profiles** (`COMMUTER_BASELINE`, `FAMILY_HOUSEHOLD`, `FIXED_COST_LEAN`, `CURRENCY_GLOBAL`).
2. **Controlled Fixed-Cost Re-Inclusion**: Opt-in toggle for `Rent`, `Food`, `Education`, and `Family` with exact contract pass-through amounts or profile estimates.
3. **Interactive Visual Allocator**: Brand-consistent native `<input type="range">` sliders, per-category lock/unlock pins, live surplus & savings-rate readout, and one-click **Auto-Balance Unlocked**.
4. **Pre-Spend Buffer Guidance & Spending Health Filters**: Actionable **"Put Your Buffer to Work"** banner whenever uncommitted cash remains (*Move to Goal/MMF*, *Assign to Envelopes*, *Keep as Cash Reserve*) plus **On Track vs. Needs Attention** filter pills highlighting overruns and nearing-limit envelopes.
5. **Inline Spend Editing & Allocation Match**: Expand any envelope to edit actual expense amounts inline with live `Spent / Allocated / Remainder` recalculation.

---

## 2. Lifestyle Profiles (`BUDGET_PROFILE_CONFIGS`)

All profiles preserve `Decimal(14, 2)` precision, multi-currency isolation (`KES`, `EUR`, `USD`, `GBP`), and sensible step rounding (`roundToSensibleStep`: nearest 100/50 in KES; nearest 5/1 in EUR/USD/GBP).

| Profile ID | Label | Essentials Cap | Baseline Savings Fallback | Intended Use |
| :--- | :--- | :--- | :--- | :--- |
| `COMMUTER_BASELINE` | **Commuter & Freelancer** *(default)* | 60% | 14.7% | Preserves the exact 27,200 KES baseline basket (Transport 36.8%, Other 18.4%, Savings 14.7%, Health 7.4%, Shopping 7.4%, Utilities 5.5%, Entertainment 5.5%, Giving 4.4%). |
| `FAMILY_HOUSEHOLD` | **Family & Household** | 68% | 18.0% | Higher allocation to housing, food/groceries, utilities, health, education, and family obligations. |
| `FIXED_COST_LEAN` | **Lean High-Saver** | 55% | 25.0% | Directs 25%+ of monthly income toward savings & investments while keeping discretionary envelopes lean. |
| `CURRENCY_GLOBAL` | **Global Urban (EUR / USD / GBP)** | 62% | 20.0% | Tuned for European and US urban cost ratios (lower transit share ~12%, higher housing/utilities share, 20% savings target). |

---

## 3. Controlled Re-Inclusion of Fixed Categories

By default (`includeFixedCategories: false`), `Rent`, `Housing`, `Food`, `Dining`, `Groceries`, `Education`, and `Family` remain excluded from automated generation so users with employer-provided housing or seasonal obligations are never given distorted estimates.

When a user checks **"Include fixed living categories"** in `BudgetGeneratorDialog`:
- **Direct Pass-Through (`fixedObligations`)**: Any explicit amount entered for `rent`, `food`, `education`, or `family` is allocated first (capped safely at normalized monthly income) with the note *"Fixed contract obligation specified by user."*
- **Profile Estimation**: Fixed categories left blank (`Auto`) are allocated proportionally using the selected lifestyle profile's weights.
- **Remaining Income Waterfall**: Variable essentials, active goal monthly targets (`/dashboard/goals`), and discretionary envelopes are computed from the remaining income after fixed obligations.

---

## 4. Interactive Visual Allocator & Category Locking

Implemented in `app/dashboard/budgets/BudgetAllocatorDialog.tsx` using a native `<dialog>` (`closedby="any"` + pointer fallback) and brand-consistent native range sliders (`.budget-slider` in `app/globals.css`):

1. **Per-Category Lock / Unlock (`LuLock` / `LuLockOpen`)**:
   - Users can pin any envelope's allocation (e.g., lock Transport at `KSh 10,000.00` and Savings at `KSh 5,000.00`).
   - Locked sliders and numeric fields are disabled until unlocked.
2. **One-Click Auto-Balance (`rebalanceBudgetAllocations`)**:
   - Implemented as a pure `Decimal.js` function in `lib/finance/budget.ts`.
   - Preserves every locked envelope verbatim and proportionally redistributes `expectedIncome - lockedTotal` across all unlocked envelopes, rounding via `roundToSensibleStep` and guaranteeing `totalAllocated <= expectedIncome`.
3. **Live Metrics Bar**:
   - Displays **Allocated / Expected Income**, **Unallocated Surplus** (or Over-Income alert), and **Projected Savings Rate %** (`(Savings + Investment) / Expected Income`) in real time inside an `aria-live="polite"` status region.
4. **Live Spend-Match Feedback**:
   - Each envelope row shows live `Remainder vs Spent` and highlights exact alignment (`Matches Spent Exactly`).

---

## 5. Mathematical Invariants & Test Coverage

Verified offline in `tests/unit/budget.test.ts`:
- `Decimal(14, 2)` precision across all allocations, rounding, and rebalancing.
- Irregular income always receives a 20% safety buffer (`0.80x`) in `normalizeMonthlyIncome`.
- Multi-currency isolation: budgets enforce `@@unique([userId, year, month, currency])` and never blend currencies.
- Full test coverage for baseline calibration, all V2 lifestyle profiles, fixed obligation pass-through, and locked/unlocked rebalancing.
