# Notification Implementation Review

## Overview

Finance OS currently implements notifications as a live, derived alert feed. It does not store notification records in the database or deliver push/email notifications. `GET /api/notifications` gathers the signed-in user's current financial state, and `buildFinancialNotifications` converts that state into a deterministic list. The header dropdown fetches this list and keeps read state in browser `localStorage`.

## Request and rendering flow

1. `NotificationsDropdown` fetches `/api/notifications` on mount, when opened, and when the user presses refresh. Requests use `cache: "no-store"`; there is no timer or server push subscription.
2. The route calls `requireUserId`, resolves the user's base currency, and uses the Africa/Nairobi calendar month for monthly budgets and AI insights.
3. In parallel, it requests budget actuals for KES, EUR, USD, and GBP, active goal progress, the user's count of uncategorized expenses, and non-dismissed insights for the current month.
4. `buildFinancialNotifications` emits alerts for over-budget and >=85%-used budget categories, overdue/behind/completed goals, uncategorized expenses, and available AI insights. It sorts by severity (warning, info, success).
5. The dropdown calculates unread count from IDs saved in `localStorage`. Opening an item marks it read and navigates to its target; users can also dismiss one item or mark all current items read.

## What is implemented well

- The notification builder is pure and deterministic, with financial calculations delegated to existing budget and goal services.
- The route is authenticated and all data queries are scoped to the current user. Deleted transactions are excluded from the uncategorized-expense count.
- Monetary messages retain the relevant currency, and budget alerts link to the matching month and currency.
- The client handles fetch errors and storage failures without crashing, and provides manual refresh and keyboard Escape/outside-click dismissal.
- Unit coverage exercises healthy-state behavior, representative alert categories, and severity ordering.

## Findings and limitations

### Medium: uncategorized-expense alert counts all time

The query counts every non-deleted uncategorized expense, with no date constraint. The alert therefore remains until those expenses are categorized, even if they are old, while the related budgets and insights are scoped to the current Nairobi month. This may be intentional as a cleanup prompt, but its time scope should be stated in the UI or narrowed if the intended alert is monthly.

### Medium: read state is browser-wide, not account-specific

All users of the same browser profile share the same `finance-os:read-notification-ids` key. IDs for budgets and goals are entity-based and can collide across accounts; dismissing an alert in one account can make a corresponding alert appear read after switching accounts. Read state also does not sync across devices. A user-scoped storage key or persisted per-user read state would address this if account isolation/synchronization is required.

### Medium: count-based IDs reset read state when aggregate counts change

The uncategorized-expense ID includes the count, and the insight ID includes the number of active insights. When either count changes, the notification gets a new ID and appears unread again, even if it represents the same continuing condition. Conversely, stable IDs mean an over-budget or completed-goal alert stays read as long as the same entity remains in that state. The desired behavior for recurring or changed alerts should be defined; event/version-based IDs or storing a condition fingerprint can make it explicit.

### Low: completed and overdue conditions can remain in the feed

Active, unarchived goals are included regardless of whether a goal is completed or overdue. Completed goals consequently continue to produce a success alert on every fetch. This is consistent with a state summary, but not with one-time notification semantics; the current UI does not communicate that distinction.

### Low: polling and durable delivery are absent

The data is refreshed at mount, open, or on demand. Changes made while the dropdown is closed do not update the badge until one of those actions triggers another fetch. There is no persisted inbox, scheduled reminder, push, or email delivery.

### Low: list/query scaling is bounded only by current data shape

The API fans out to four budget lookups, each of which may compute actuals, and also loads goal progress and counts. The client renders the full returned list without pagination or a limit. This is reasonable for a modest personal-finance dataset, but a growing number of goals and budget categories could increase request and render cost.

## Overall assessment

The current feature is a straightforward, authenticated dashboard alert summary with clear separation between data gathering, deterministic rule generation, and presentation. It works well for in-app awareness when a user visits the dashboard. Its key product distinction is that these are recalculated conditions with client-only read markers, rather than durable notification events. Clarifying the intended time scope and read/recurrence behavior would guide the next iteration.
