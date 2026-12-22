"use client";

import React, { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { LuX, LuCircleAlert, LuCheck, LuBanknote } from "react-icons/lu";
import type { Account, Currency, IncomeSource } from "@/lib/generated/prisma/client";
import { logPaydayAction } from "@/app/dashboard/actions";
import { formatAmount, formatMoneyWithCurrency, getCurrencySymbol, toDecimal } from "@/lib/finance/money";

interface LogPaydayModalProps {
  isOpen: boolean;
  baseCurrency: Currency;
  incomeSources: IncomeSource[];
  accounts: Account[];
  defaultAmount: string;
  onClose: () => void;
  onLogged: (message: string) => void;
}

const POSITIVE_AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

export function LogPaydayModal({
  isOpen,
  baseCurrency,
  incomeSources,
  accounts,
  defaultAmount,
  onClose,
  onLogged,
}: LogPaydayModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const accountIdField = useId();
  const amountField = useId();
  const descField = useId();
  const dateField = useId();

  const matchingAccounts = useMemo(
    () => accounts.filter((a) => a.currency === baseCurrency && !a.isArchived),
    [accounts, baseCurrency]
  );

  const matchingSources = useMemo(
    () => incomeSources.filter((s) => s.currency === baseCurrency && s.isActive),
    [incomeSources, baseCurrency]
  );

  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
    if (isOpen) {
      setAccountId(matchingAccounts[0]?.id ?? "");
      const primarySource = matchingSources[0];
      setAmount(
        primarySource
          ? formatAmount(toDecimal(String(primarySource.amount)))
          : defaultAmount
      );
      setDescription(primarySource ? `${primarySource.name} (Payday)` : "Monthly Income");
      setDate(new Date().toISOString().slice(0, 10));
      setError(null);
    }
  }, [isOpen, matchingAccounts, matchingSources, defaultAmount]);

  function handleDialogClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!accountId) {
      setError(`Choose a ${baseCurrency} account to receive this income.`);
      return;
    }
    const trimmedAmt = amount.trim();
    if (!POSITIVE_AMOUNT_REGEX.test(trimmedAmt) || Number(trimmedAmt) <= 0) {
      setError("Enter a valid positive amount (up to 2 decimal places).");
      return;
    }

    startTransition(async () => {
      const res = await logPaydayAction({
        accountId,
        amount: trimmedAmt,
        currency: baseCurrency,
        description: description.trim() || "Monthly Income",
        date: date ? new Date(`${date}T12:00:00.000Z`).toISOString() : undefined,
      });

      if (res.error) {
        setError(res.error);
      } else {
        onLogged(
          `Logged ${formatMoneyWithCurrency(trimmedAmt, baseCurrency)} payday deposit into your ledger.`
        );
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
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuBanknote className="w-3.5 h-3.5" aria-hidden="true" />
              <span>RECORD PAYDAY ({baseCurrency})</span>
            </div>
            <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
              Log Monthly Income
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Credit your chosen account and update this month&apos;s actual cash flow.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close log payday modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LuX className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {matchingAccounts.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
              You don&apos;t have an active <strong>{baseCurrency}</strong> account yet. Add a bank
              or mobile money wallet first so Finance OS knows where to credit your income.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Close
              </button>
              <Link
                href="/dashboard/accounts"
                className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-[#0F5147] text-white text-xs font-semibold"
              >
                Add {baseCurrency} Account &rarr;
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Quick-pick from user's recurring income sources */}
            {matchingSources.length > 1 && (
              <div>
                <span className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                  Quick-fill from your baseline:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {matchingSources.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setAmount(formatAmount(toDecimal(String(src.amount))));
                        setDescription(`${src.name} (Payday)`);
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0F9F6] text-[#0F5147] border border-[#D1EFE6] hover:bg-[#E8F5F1] cursor-pointer"
                    >
                      {src.name} ({formatMoneyWithCurrency(String(src.amount), src.currency)})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Deposit Account */}
            <div>
              <label
                htmlFor={accountIdField}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Deposit Into Account <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <select
                id={accountIdField}
                name="accountId"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              >
                {matchingAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount */}
            <div>
              <label
                htmlFor={amountField}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Amount ({baseCurrency}) <span aria-hidden="true" className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className="absolute left-3.5 text-sm font-semibold text-slate-500 select-none"
                >
                  {getCurrencySymbol(baseCurrency).trim()}
                </span>
                <input
                  id={amountField}
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus
                  required
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-4 py-2.5 text-base font-bold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>
            </div>

            {/* Description & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={descField}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Description
                </label>
                <input
                  id={descField}
                  name="description"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>

              <div>
                <label
                  htmlFor={dateField}
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Date
                </label>
                <input
                  id={dateField}
                  name="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
                />
              </div>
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
                <span>{isPending ? "Recording..." : "Log Payday"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
