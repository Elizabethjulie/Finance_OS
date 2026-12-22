"use client";

import React, { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import Decimal from "decimal.js";
import { LuX, LuCircleAlert, LuArchive, LuCheck } from "react-icons/lu";
import type { AccountType, Currency } from "@/lib/generated/prisma/client";
import { updateAccountAction, archiveAccountAction } from "@/app/dashboard/actions";
import { formatMoneyWithCurrency, getCurrencySymbol, toDecimal } from "@/lib/finance/money";

export interface EditableAccountData {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  currentBalance: string;
}

interface EditAccountModalProps {
  account: EditableAccountData | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

const ACCOUNT_TYPES: ReadonlyArray<{ id: AccountType; label: string }> = [
  { id: "BANK", label: "Bank Account" },
  { id: "MOBILE_MONEY", label: "Mobile Money / Digital Wallet" },
  { id: "MMF", label: "Money Market Fund (MMF) / Savings App" },
  { id: "SAVINGS", label: "Savings Account" },
  { id: "INVESTMENT", label: "Investments & Stocks" },
  { id: "CASH", label: "Physical Cash" },
  { id: "OTHER", label: "Other Account" },
];

const SIGNED_AMOUNT_REGEX = /^-?\d+(\.\d{1,2})?$/;

export function EditAccountModal({
  account,
  onClose,
  onUpdated,
}: EditAccountModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const balanceInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const nameId = useId();
  const typeId = useId();
  const balanceId = useId();
  const balanceHelpId = useId();

  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("BANK");
  const [balanceInput, setBalanceInput] = useState("");
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isOpen = Boolean(account);

  // Sync native <dialog> open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  useEffect(() => {
    if (account) {
      setName(account.name);
      setType(account.type);
      setBalanceInput(account.currentBalance);
      setConfirmingArchive(false);
      setError(null);
    }
  }, [account]);

  function handleDialogClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  // Deterministic live delta preview
  const balanceDelta = useMemo(() => {
    if (!account) return null;
    const trimmed = balanceInput.trim();
    if (!trimmed || !SIGNED_AMOUNT_REGEX.test(trimmed)) return null;
    try {
      const prevDec = toDecimal(account.currentBalance);
      const nextDec = toDecimal(trimmed);
      const diff = nextDec.minus(prevDec);
      return diff.isZero() ? null : diff;
    } catch {
      return null;
    }
  }, [account, balanceInput]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!account) return;
    setError(null);

    const trimmedName = name.trim();
    const trimmedBalance = balanceInput.trim();

    if (!trimmedName) {
      setError("Account name is required.");
      return;
    }
    if (!SIGNED_AMOUNT_REGEX.test(trimmedBalance)) {
      setError("Enter a valid balance amount (up to 2 decimal places).");
      balanceInputRef.current?.focus();
      return;
    }

    const balanceChanged = !toDecimal(trimmedBalance).eq(toDecimal(account.currentBalance));

    startTransition(async () => {
      const res = await updateAccountAction(account.id, {
        name: trimmedName,
        type,
        ...(balanceChanged ? { desiredBalance: trimmedBalance } : {}),
      });

      if (res.error) {
        setError(res.error);
      } else {
        onUpdated(
          balanceChanged
            ? `Updated "${trimmedName}" balance to ${formatMoneyWithCurrency(trimmedBalance, account.currency)}.`
            : `Updated "${trimmedName}".`
        );
      }
    });
  }

  function handleArchiveConfirm() {
    if (!account) return;
    setError(null);
    startTransition(async () => {
      const res = await archiveAccountAction(account.id);
      if (res.error) {
        setError(res.error);
      } else {
        onUpdated(`Archived "${account.name}".`);
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleDialogClose}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      {account && (
        <div className="p-6 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
                EDIT ACCOUNT ({account.currency})
              </div>
              <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
                {account.name}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Update account details or adjust your real-world balance directly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close edit account modal"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LuX className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Current Balance (most frequently edited field) */}
            <div>
              <label
                htmlFor={balanceId}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Current Balance ({account.currency}){" "}
                <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-sm font-semibold text-slate-500 select-none"
                >
                  {getCurrencySymbol(account.currency).trim()}
                </span>
                <input
                  ref={balanceInputRef}
                  id={balanceId}
                  name="desiredBalance"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus
                  required
                  value={balanceInput}
                  onChange={(e) => {
                    setBalanceInput(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-describedby={balanceHelpId}
                  placeholder="0.00"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-4 py-2.5 text-base font-bold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              {balanceDelta ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-medium border ${
                    balanceDelta.gt(0)
                      ? "bg-[#F0F9F6] border-[#D1EFE6] text-[#0F5147]"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  }`}
                >
                  Balance adjustment:{" "}
                  <strong>
                    {balanceDelta.gt(0) ? "+" : "-"}
                    {formatMoneyWithCurrency(Decimal.abs(balanceDelta), account.currency)}
                  </strong>{" "}
                  (reconciles your real balance without skewing monthly budget spending).
                </div>
              ) : (
                <p id={balanceHelpId} className="mt-1 text-[11px] text-slate-400">
                  Enter the exact current amount shown in your bank, M-Pesa, or savings app.
                </p>
              )}
            </div>

            {/* Account Name */}
            <div>
              <label htmlFor={nameId} className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Name <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <input
                id={nameId}
                name="name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              />
            </div>

            {/* Account Type */}
            <div>
              <label htmlFor={typeId} className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Category
              </label>
              <select
                id={typeId}
                name="type"
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-center gap-2"
              >
                <LuCircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            {/* Archive Section */}
            <div className="pt-2 border-t border-slate-100">
              {confirmingArchive ? (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2.5">
                  <p className="text-xs text-rose-800 leading-relaxed">
                    Archive <strong>{account.name}</strong>? It will be hidden from your active
                    balance sheet, while historical transactions remain preserved.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingArchive(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Keep Account
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleArchiveConfirm}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {isPending ? "Archiving..." : "Confirm Archive"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingArchive(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <LuArchive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Archive this account</span>
                </button>
              )}
            </div>

            {/* Primary Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-60"
              >
                <LuCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isPending ? "Saving..." : "Save Changes"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </dialog>
  );
}
