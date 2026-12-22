"use client";

import React, { useEffect, useId, useRef, useState, useTransition } from "react";
import { LuX, LuCircleAlert, LuTrash2, LuCheck } from "react-icons/lu";
import type { Currency } from "@/lib/generated/prisma/client";
import type { IncomeFrequencyInput } from "@/lib/validation/income";
import {
  createIncomeSourceAction,
  updateIncomeSourceAction,
  deleteIncomeSourceAction,
} from "@/app/dashboard/actions";
import { formatMoneyWithCurrency, getCurrencySymbol } from "@/lib/finance/money";

export interface EditableIncomeSource {
  id: string;
  name: string;
  amount: string;
  currency: Currency;
  frequency: string;
}

interface IncomeSourceModalProps {
  isOpen: boolean;
  source: EditableIncomeSource | null;
  defaultCurrency: Currency;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const CURRENCIES: readonly Currency[] = ["KES", "EUR", "USD", "GBP"];

const FREQUENCIES: ReadonlyArray<{ value: IncomeFrequencyInput; label: string }> = [
  { value: "MONTHLY", label: "Monthly" },
  { value: "BIWEEKLY", label: "Bi-weekly (every 2 weeks)" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "QUARTERLY", label: "Quarterly (every 3 months)" },
  { value: "ANNUALLY", label: "Annually (once a year)" },
  { value: "IRREGULAR", label: "Irregular / Freelance (20% safety buffer)" },
];

const POSITIVE_AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

function normalizeFreqForSelect(freq?: string): IncomeFrequencyInput {
  const upper = (freq || "MONTHLY").toUpperCase();
  if (upper === "WEEEKLY" || upper === "WEEKLY") return "WEEKLY";
  if (
    upper === "BIWEEKLY" ||
    upper === "MONTHLY" ||
    upper === "QUARTERLY" ||
    upper === "ANNUALLY" ||
    upper === "IRREGULAR"
  ) {
    return upper;
  }
  return "MONTHLY";
}

export function IncomeSourceModal({
  isOpen,
  source,
  defaultCurrency,
  onClose,
  onSaved,
}: IncomeSourceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const nameId = useId();
  const amountId = useId();
  const freqId = useId();
  const currGroupName = useId();

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [frequency, setFrequency] = useState<IncomeFrequencyInput>("MONTHLY");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isEditing = Boolean(source);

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
      if (source) {
        setName(source.name);
        setAmount(source.amount);
        setCurrency(source.currency);
        setFrequency(normalizeFreqForSelect(source.frequency));
      } else {
        setName("");
        setAmount("");
        setCurrency(defaultCurrency);
        setFrequency("MONTHLY");
      }
      setConfirmingDelete(false);
      setError(null);
    }
  }, [isOpen, source, defaultCurrency]);

  function handleDialogClose() {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedAmount = amount.trim();

    if (!trimmedName) {
      setError("Give this income source a name.");
      nameInputRef.current?.focus();
      return;
    }
    if (!POSITIVE_AMOUNT_REGEX.test(trimmedAmount) || Number(trimmedAmount) <= 0) {
      setError("Enter a valid positive amount (up to 2 decimal places).");
      return;
    }

    startTransition(async () => {
      if (source) {
        const res = await updateIncomeSourceAction(source.id, {
          name: trimmedName,
          amount: trimmedAmount,
          currency,
          frequency,
        });
        if (res.error) {
          setError(res.error);
        } else {
          onSaved(
            `Updated "${trimmedName}" to ${formatMoneyWithCurrency(trimmedAmount, currency)}.`
          );
        }
      } else {
        const res = await createIncomeSourceAction({
          name: trimmedName,
          amount: trimmedAmount,
          currency,
          frequency,
        });
        if (res.error) {
          setError(res.error);
        } else {
          onSaved(
            `Added "${trimmedName}" (${formatMoneyWithCurrency(trimmedAmount, currency)}) to your recurring baseline.`
          );
        }
      }
    });
  }

  function handleConfirmDelete() {
    if (!source) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteIncomeSourceAction(source.id);
      if (res.error) {
        setError(res.error);
      } else {
        onSaved(`Removed "${source.name}" from your recurring income baseline.`);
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
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              RECURRING INCOME BASELINE
            </div>
            <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
              {isEditing ? "Edit Income Source" : "Add Income Source"}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes immediately update your monthly baseline and future budget generation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close income source modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LuX className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Source Name */}
          <div>
            <label htmlFor={nameId} className="block text-xs font-semibold text-slate-700 mb-1.5">
              Income Name <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <input
              ref={nameInputRef}
              id={nameId}
              name="name"
              type="text"
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Monthly Salary, Freelance Retainer"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
            />
          </div>

          {/* Amount */}
          <div>
            <label htmlFor={amountId} className="block text-xs font-semibold text-slate-700 mb-1.5">
              Amount ({currency}) <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3.5 text-sm font-semibold text-slate-500 select-none"
              >
                {getCurrencySymbol(currency).trim()}
              </span>
              <input
                id={amountId}
                name="amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="30000.00"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-12 pr-4 py-2.5 text-base font-bold text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
              />
            </div>
          </div>

          {/* Currency Radio Group */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">Currency</legend>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCIES.map((curr) => {
                const radioId = `${currGroupName}-${curr}`;
                const checked = currency === curr;
                return (
                  <div key={curr} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={currGroupName}
                      value={curr}
                      checked={checked}
                      onChange={() => setCurrency(curr)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`flex items-center justify-center min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#0F5147] text-white border-[#0F5147]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {curr}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Frequency */}
          <div>
            <label htmlFor={freqId} className="block text-xs font-semibold text-slate-700 mb-1.5">
              Frequency
            </label>
            <select
              id={freqId}
              name="frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as IncomeFrequencyInput)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-[#0F5147] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0F5147]"
            >
              {FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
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

          {/* Delete option when editing */}
          {isEditing && source && (
            <div className="pt-2 border-t border-slate-100">
              {confirmingDelete ? (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2.5">
                  <p className="text-xs text-rose-800">
                    Remove <strong>{source.name}</strong> from your recurring baseline?
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleConfirmDelete}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {isPending ? "Removing..." : "Confirm Remove"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <LuTrash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove this income source</span>
                </button>
              )}
            </div>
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
              <span>{isPending ? "Saving..." : isEditing ? "Save Changes" : "Add Income"}</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
