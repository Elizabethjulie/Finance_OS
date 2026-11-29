"use client";

import React, { useEffect, useId, useRef, useState, useCallback } from "react";
import Decimal from "decimal.js";
import {
  LuArrowLeftRight,
  LuRefreshCw,
  LuX,
  LuGlobe,
  LuClock,
  LuCircleAlert,
} from "react-icons/lu";
import type { Currency } from "@/lib/generated/prisma/client";
import { formatMoneyWithCurrency, getCurrencySymbol } from "@/lib/finance/money";

const CURRENCY_OPTIONS: ReadonlyArray<{
  code: Currency;
  label: string;
  symbol: string;
}> = [
  { code: "KES", label: "Kenyan Shilling", symbol: "KSh" },
  { code: "EUR", label: "Euro", symbol: "€" },
  { code: "USD", label: "US Dollar", symbol: "$" },
  { code: "GBP", label: "British Pound", symbol: "£" },
];

const AMOUNT_REGEX = /^\d+(\.\d{1,2})?$/;

interface ConversionResponse {
  sourceAmount: string;
  from: Currency;
  destinationAmount: string;
  to: Currency;
  rate: string;
  source?: string;
  timestamp?: string;
}

export interface CurrencyConverterModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialFrom?: Currency;
  initialTo?: Currency;
  initialAmount?: string;
}

function defaultTargetFor(from: Currency): Currency {
  return from === "KES" ? "USD" : "KES";
}

export function CurrencyConverterModal({
  isOpen,
  onClose,
  initialFrom = "EUR",
  initialTo,
  initialAmount = "100",
}: CurrencyConverterModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const headingId = useId();
  const amountId = useId();
  const amountHelpId = useId();
  const amountErrorId = useId();
  const fromGroupName = useId();
  const toGroupName = useId();

  const [fromCurrency, setFromCurrency] = useState<Currency>(initialFrom);
  const [toCurrency, setToCurrency] = useState<Currency>(
    initialTo ?? defaultTargetFor(initialFrom)
  );
  const [amountInput, setAmountInput] = useState<string>(initialAmount);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [hasBlurredAmount, setHasBlurredAmount] = useState(false);

  const [result, setResult] = useState<ConversionResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Sync defaults when modal opens with new initial props
  useEffect(() => {
    if (isOpen) {
      setFromCurrency(initialFrom);
      setToCurrency(initialTo ?? defaultTargetFor(initialFrom));
      setAmountInput(initialAmount);
      setAmountError(null);
      setHasBlurredAmount(false);
      setFetchError(null);
    }
  }, [isOpen, initialFrom, initialTo, initialAmount]);

  // Open/close native <dialog> via showModal() / close()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without native <dialog closedby="any"> (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined") return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const validateAmount = useCallback((raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return "Enter an amount to convert.";
    if (!AMOUNT_REGEX.test(trimmed)) {
      return "Enter a valid number with up to 2 decimal places (e.g. 250.50).";
    }
    return null;
  }, []);

  // Fetch live conversion from /api/fx/rate whenever inputs are valid and modal is open
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = amountInput.trim();
    if (!trimmed || !AMOUNT_REGEX.test(trimmed)) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoading(true);
      setFetchError(null);
      try {
        const params = new URLSearchParams({
          from: fromCurrency,
          to: toCurrency,
          amount: trimmed,
        });
        const res = await fetch(`/api/fx/rate?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Live FX feed returned HTTP ${res.status}`);
        }
        setResult(data as ConversionResponse);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFetchError(
          err instanceof Error ? err.message : "Unable to load live exchange rate right now."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, fromCurrency, toCurrency, amountInput, refreshNonce]);

  function handleDialogClose() {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    onClose();
  }

  function handleSwap() {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  }

  function handleAmountChange(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.value;
    setAmountInput(next);
    // Clear validation error on input as soon as value becomes valid
    if (amountError && !validateAmount(next)) {
      setAmountError(null);
    }
  }

  function handleAmountBlur() {
    setHasBlurredAmount(true);
    setAmountError(validateAmount(amountInput));
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationErr = validateAmount(amountInput);
    if (validationErr) {
      setAmountError(validationErr);
      setHasBlurredAmount(true);
      amountInputRef.current?.focus();
      return;
    }
    setAmountError(null);
    setRefreshNonce((n) => n + 1);
  }

  // Compute inverse rate deterministically via Decimal.js
  let inverseRateDisplay: string | null = null;
  if (result && result.rate) {
    try {
      const rateDec = new Decimal(result.rate);
      if (rateDec.gt(0)) {
        inverseRateDisplay = new Decimal(1).div(rateDec).toFixed(4);
      }
    } catch {
      inverseRateDisplay = null;
    }
  }

  const formattedTimestamp = result?.timestamp
    ? new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        month: "short",
        day: "numeric",
      }).format(new Date(result.timestamp))
    : null;

  const quickPresets =
    fromCurrency === "KES" ? ["1000", "5000", "25000", "100000"] : ["50", "100", "500", "1000"];

  const showError = Boolean(amountError && hasBlurredAmount);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={headingId}
      onClose={handleDialogClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-[#E5EBE8] bg-white p-0 text-slate-800 shadow-2xl"
    >
      <div className="p-6 sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F5147] mb-1">
              <LuGlobe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Live Market FX</span>
            </div>
            <h1 id={headingId} className="text-xl font-bold text-slate-900 tracking-tight">
              Currency Converter
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time conversion powered by open central bank market feeds.
            </p>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close currency converter"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5147] transition-colors cursor-pointer"
          >
            <LuX className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
          {/* Amount Input */}
          <div>
            <label
              htmlFor={amountId}
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Amount ({fromCurrency}) <span aria-hidden="true" className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="absolute left-3.5 text-sm font-semibold text-slate-500 select-none"
              >
                {getCurrencySymbol(fromCurrency).trim()}
              </span>
              <input
                ref={amountInputRef}
                id={amountId}
                name="amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
                autoFocus
                required
                value={amountInput}
                onChange={handleAmountChange}
                onBlur={handleAmountBlur}
                aria-invalid={showError ? "true" : undefined}
                aria-describedby={showError ? `${amountErrorId} ${amountHelpId}` : amountHelpId}
                placeholder="0.00"
                className={`w-full min-h-[48px] rounded-xl border bg-white pl-12 pr-4 py-2.5 text-base font-semibold text-slate-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147] ${
                  showError
                    ? "border-rose-400 focus-visible:outline-rose-600"
                    : "border-slate-300 focus:border-[#0F5147]"
                }`}
              />
            </div>

            {showError ? (
              <p
                id={amountErrorId}
                role="alert"
                className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600"
              >
                <LuCircleAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{amountError}</span>
              </p>
            ) : (
              <p id={amountHelpId} className="mt-1 text-[11px] text-slate-400">
                Enter up to 2 decimal places. Native account balances are never modified.
              </p>
            )}

            {/* Quick preset chips */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {quickPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountInput(preset);
                    setAmountError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5147] ${
                    amountInput === preset
                      ? "bg-[#E8F5F1] text-[#0F5147] border-[#0F5147]/30"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {getCurrencySymbol(fromCurrency)}
                  {Number(preset).toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* From Currency Radio Group */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">
              From Currency
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCY_OPTIONS.map((opt) => {
                const radioId = `${fromGroupName}-${opt.code}`;
                const checked = fromCurrency === opt.code;
                return (
                  <div key={opt.code} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={fromGroupName}
                      value={opt.code}
                      checked={checked}
                      onChange={() => setFromCurrency(opt.code)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`flex flex-col items-center justify-center min-h-[48px] rounded-xl border px-2 py-2 text-center cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#0F5147] text-white border-[#0F5147] shadow-xs"
                          : "bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{opt.code}</span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 ${
                          checked ? "text-emerald-100" : "text-slate-400"
                        }`}
                      >
                        {opt.symbol}
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Swap Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={handleSwap}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full border border-[#E5EBE8] bg-[#F8FAF9] hover:bg-[#E8F5F1] text-xs font-semibold text-[#0F5147] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5147]"
            >
              <LuArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Swap {fromCurrency} &harr; {toCurrency}</span>
            </button>
          </div>

          {/* To Currency Radio Group */}
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 mb-2">
              To Currency
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {CURRENCY_OPTIONS.map((opt) => {
                const radioId = `${toGroupName}-${opt.code}`;
                const checked = toCurrency === opt.code;
                return (
                  <div key={opt.code} className="relative">
                    <input
                      id={radioId}
                      type="radio"
                      name={toGroupName}
                      value={opt.code}
                      checked={checked}
                      onChange={() => setToCurrency(opt.code)}
                      className="visually-hidden peer"
                    />
                    <label
                      htmlFor={radioId}
                      className={`flex flex-col items-center justify-center min-h-[48px] rounded-xl border px-2 py-2 text-center cursor-pointer transition-all peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0F5147] ${
                        checked
                          ? "bg-[#0F5147] text-white border-[#0F5147] shadow-xs"
                          : "bg-slate-50/70 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{opt.code}</span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 ${
                          checked ? "text-emerald-100" : "text-slate-400"
                        }`}
                      >
                        {opt.symbol}
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          {/* Live Conversion Output Panel */}
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-[#F0F9F6] border border-[#D1EFE6] p-4 sm:p-5 space-y-3"
          >
            {fetchError ? (
              <div className="flex items-start gap-2.5 text-xs text-rose-700">
                <LuCircleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Live rate unavailable</p>
                  <p className="text-rose-600/90 mt-0.5">{fetchError}</p>
                </div>
              </div>
            ) : result ? (
              <>
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>
                    {formatMoneyWithCurrency(result.sourceAmount, result.from)} ({result.from}) =
                  </span>
                  {isLoading && (
                    <span className="inline-flex items-center gap-1 text-[#0F5147] font-semibold">
                      <LuRefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                      Updating...
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <div className="text-2xl sm:text-3xl font-bold text-[#0F5147] tracking-tight">
                    {formatMoneyWithCurrency(result.destinationAmount, result.to)}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white text-[#0F5147] border border-[#D1EFE6]">
                    {result.to}
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[#D1EFE6] space-y-1 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      1 {result.from} = {result.rate} {result.to}
                    </span>
                    {inverseRateDisplay && result.from !== result.to && (
                      <span className="text-slate-500">
                        1 {result.to} = {inverseRateDisplay} {result.from}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span>{result.source ?? "Live Central Bank / Open ER Market Feed"}</span>
                    {formattedTimestamp && (
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <LuClock className="w-3 h-3" aria-hidden="true" />
                        {formattedTimestamp}
                      </span>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-3 flex items-center justify-center gap-2 text-xs text-slate-500">
                <LuRefreshCw className="w-3.5 h-3.5 animate-spin text-[#0F5147]" aria-hidden="true" />
                <span>Fetching live exchange rate...</span>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5147]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5147] hover:bg-[#0C433A] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5147]"
            >
              <LuRefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh Live Rate</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
