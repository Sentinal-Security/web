"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  capturePaypalOrder,
  chargeSandboxCard,
  createPaypalOrder,
} from "@/lib/api";

export interface SandboxCheckoutPlan {
  id: string;
  name: string;
  maxApps?: number;
  maxUsersPerApp?: number;
}

export interface SandboxCheckoutSuccessResult {
  tier: string;
  orderId: string;
  invoiceNumber: string;
  amount: number;
  paymentMethod: string;
}

interface SandboxCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  plan: SandboxCheckoutPlan | null;
  totalAmount: number;
  annualBilling: boolean;
  userId: number;
  userEmail?: string;
  companyName: string;
  onSuccess: (result: SandboxCheckoutSuccessResult) => void;
}

interface ReceiptDetails {
  orderId: string;
  invoiceNumber: string;
  tier: string;
  amount: number;
  billingCycle: string;
  company: string;
  gatewayLabel: string;
  timestamp: string;
}

function formatCardNumber(raw: string): string {
  return raw
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function SandboxCheckoutModal({
  open,
  onClose,
  plan,
  totalAmount,
  annualBilling,
  userId,
  userEmail,
  companyName,
  onSuccess,
}: SandboxCheckoutModalProps) {
  const [checkoutStep, setCheckoutStep] = useState<
    "review" | "paypal_dialog" | "processing" | "success" | "error"
  >("review");
  const [paymentMethod, setPaymentMethod] = useState<
    "card" | "paypal" | "invoice"
  >("paypal");
  const [processingLabel, setProcessingLabel] = useState(
    "Processing PayPal Sandbox Authorization..."
  );

  // Simulated Card State
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [cardError, setCardError] = useState<string | null>(null);

  // Simulated PayPal State
  const [selectedFunding, setSelectedFunding] = useState<
    "paypal_balance" | "visa_card"
  >("paypal_balance");

  // Receipt & Error State
  const [receiptDetails, setReceiptDetails] = useState<ReceiptDetails | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState("");
  const [resendEmailStatus, setResendEmailStatus] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setCheckoutStep("review");
      setCardError(null);
      setErrorMessage("");
      setReceiptDetails(null);
      setResendEmailStatus(null);
    }
  }, [open, plan?.id]);

  if (!open || !plan) return null;

  const billingCycle = annualBilling ? "ANNUAL" : "MONTHLY";

  const applyTestCard = (
    holder: string,
    num: string,
    exp: string,
    cvc: string
  ) => {
    setCardName(holder);
    setCardNumber(formatCardNumber(num));
    setCardExpiry(exp);
    setCardCvc(cvc);
    setCardError(null);
  };

  const handleExecuteCardSandboxPayment = async () => {
    const cleanDigits = cardNumber.replace(/\D/g, "");
    if (cardName.trim().length < 2) {
      setCardError("Please enter the cardholder name.");
      return;
    }
    if (cleanDigits.length < 13 || cleanDigits.length > 19) {
      setCardError("Please enter a valid 13 to 19 digit test card number.");
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
      setCardError("Please enter expiration in MM/YY format.");
      return;
    }
    if (!/^\d{3,4}$/.test(cardCvc.trim())) {
      setCardError("Please enter a 3 or 4 digit security code.");
      return;
    }

    setCardError(null);
    setErrorMessage("");
    setProcessingLabel("Authorizing Sandbox Card Transaction...");
    setCheckoutStep("processing");

    try {
      await new Promise((resolve) => setTimeout(resolve, 900));
      const res = await chargeSandboxCard({
        userId,
        tier: plan.id,
        billingCycle,
        cardholderName: cardName.trim(),
        cardNumber: cleanDigits,
        expiry: cardExpiry.trim(),
        cvc: cardCvc.trim(),
      });

      if (!res.success || !res.data) {
        setErrorMessage(
          res.message || "Sandbox card authorization was declined."
        );
        setCheckoutStep("error");
        return;
      }

      const orderId = res.data.orderId;
      const invoiceNumber =
        res.data.invoiceNumber ||
        `INV-2026-${Math.floor(10000 + Math.random() * 90000)}`;
      const last4 = cleanDigits.slice(-4);
      const gatewayLabel = `Sandbox Card (ending in ${last4})`;
      const methodCode = res.data.paymentMethod || `CARD_SANDBOX_${last4}`;

      setReceiptDetails({
        orderId,
        invoiceNumber,
        tier: plan.name,
        amount: totalAmount,
        billingCycle: annualBilling
          ? "Annual (Billed upfront)"
          : "Monthly (Recurring)",
        company: companyName,
        gatewayLabel,
        timestamp: new Date().toLocaleString(),
      });
      setCheckoutStep("success");

      onSuccess({
        tier: plan.id,
        orderId,
        invoiceNumber,
        amount: totalAmount,
        paymentMethod: methodCode,
      });
    } catch {
      setErrorMessage("Network error communicating with Sentinel billing gateway.");
      setCheckoutStep("error");
    }
  };

  const handleExecutePaypalSandboxPayment = async () => {
    setErrorMessage("");
    setProcessingLabel("Processing PayPal Sandbox Authorization...");
    setCheckoutStep("processing");

    try {
      const orderRes = await createPaypalOrder(userId, plan.id, billingCycle);
      if (!orderRes.success || !orderRes.data?.orderId) {
        setErrorMessage(
          orderRes.message || "Failed to initiate PayPal Sandbox order."
        );
        setCheckoutStep("error");
        return;
      }

      const generatedOrderId = orderRes.data.orderId;
      await new Promise((resolve) => setTimeout(resolve, 1100));

      const captureRes = await capturePaypalOrder(
        userId,
        generatedOrderId,
        plan.id,
        billingCycle
      );

      if (!captureRes.success) {
        setErrorMessage(
          captureRes.message ||
            "PayPal Sandbox capture was declined by security engine."
        );
        setCheckoutStep("error");
        return;
      }

      const invoiceNumber =
        captureRes.data?.invoiceNumber ||
        `INV-2026-${Math.floor(10000 + Math.random() * 90000)}`;

      setReceiptDetails({
        orderId: generatedOrderId,
        invoiceNumber,
        tier: plan.name,
        amount: totalAmount,
        billingCycle: annualBilling
          ? "Annual (Billed upfront)"
          : "Monthly (Recurring)",
        company: companyName,
        gatewayLabel: "PayPal Sandbox",
        timestamp: new Date().toLocaleString(),
      });
      setCheckoutStep("success");

      onSuccess({
        tier: plan.id,
        orderId: generatedOrderId,
        invoiceNumber,
        amount: totalAmount,
        paymentMethod: "PAYPAL_SANDBOX",
      });
    } catch {
      setErrorMessage("Network error communicating with Sentinel billing gateway.");
      setCheckoutStep("error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="bg-[#0b1322] border border-cyan-500/30 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                />
              </svg>
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Subscription Sandbox Checkout
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-[11px] font-mono text-cyan-300 font-semibold">
                  256-BIT TLS ENCRYPTED - SANDBOX MODE
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5 cursor-pointer"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Step: Review & Payment Method Selection */}
        {checkoutStep === "review" && (
          <div className="mt-5 space-y-5">
            {/* Order Summary Box */}
            <div className="p-4 rounded-xl bg-slate-900/60 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Target Plan:</span>
                <span className="font-bold text-white">{plan.name}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Organization:</span>
                <span className="font-mono text-cyan-300 uppercase font-semibold">
                  {companyName}
                </span>
              </div>
              {userEmail && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Billed To (Admin):</span>
                  <span className="text-slate-200">{userEmail}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Cadence:</span>
                <span className="text-slate-200">
                  {annualBilling ? "Annual (Save 20%)" : "Monthly"}
                </span>
              </div>
              {typeof plan.maxApps === "number" && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Max Applications:</span>
                  <span className="text-cyan-300 font-semibold">
                    {plan.maxApps < 0 ? "Unlimited" : plan.maxApps}
                  </span>
                </div>
              )}
              {typeof plan.maxUsersPerApp === "number" && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Max Users per App:</span>
                  <span className="text-cyan-300 font-semibold">
                    {plan.maxUsersPerApp < 0
                      ? "Unlimited"
                      : plan.maxUsersPerApp}
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Total Due Today:
                </span>
                <span className="text-xl font-extrabold text-white">
                  ${totalAmount.toFixed(2)}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    USD
                  </span>
                </span>
              </div>
            </div>

            {/* Payment Method Selector Tabs */}
            <div>
              <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Select Payment Method:
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("card");
                    setCardError(null);
                  }}
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium border text-center transition-all cursor-pointer ${
                    paymentMethod === "card"
                      ? "bg-cyan-500/10 border-cyan-400 text-cyan-300"
                      : "bg-slate-900/60 border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  Credit / Debit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("paypal");
                    setCardError(null);
                  }}
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium border text-center transition-all cursor-pointer ${
                    paymentMethod === "paypal"
                      ? "bg-cyan-500/10 border-cyan-400 text-cyan-300"
                      : "bg-slate-900/60 border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  PayPal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("invoice");
                    setCardError(null);
                  }}
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium border text-center transition-all cursor-pointer ${
                    paymentMethod === "invoice"
                      ? "bg-cyan-500/10 border-cyan-400 text-cyan-300"
                      : "bg-slate-900/60 border-white/10 text-slate-400 hover:text-white"
                  }`}
                >
                  Invoice
                </button>
              </div>
            </div>

            {/* Credit / Debit Card Sandbox View */}
            {paymentMethod === "card" && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Test Card Presets:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyTestCard(
                          "Jane Doe",
                          "4242424242424242",
                          "12/29",
                          "123"
                        )
                      }
                      className="px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono cursor-pointer"
                    >
                      Visa 4242
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyTestCard(
                          "Alex Mercer",
                          "5555555555554444",
                          "12/29",
                          "456"
                        )
                      }
                      className="px-2 py-1 rounded bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono cursor-pointer"
                    >
                      Mastercard 4444
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyTestCard(
                          "Declined User",
                          "4000000000000002",
                          "12/29",
                          "999"
                        )
                      }
                      className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-mono cursor-pointer"
                    >
                      Decline 0002
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Jane Doe"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white text-xs focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Card Number
                  </label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) =>
                      setCardNumber(formatCardNumber(e.target.value))
                    }
                    placeholder="4242 4242 4242 4242"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Expiration
                    </label>
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={(e) =>
                        setCardExpiry(formatExpiry(e.target.value))
                      }
                      placeholder="MM/YY"
                      maxLength={5}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Security Code
                    </label>
                    <input
                      type="text"
                      value={cardCvc}
                      onChange={(e) =>
                        setCardCvc(
                          e.target.value.replace(/\D/g, "").slice(0, 4)
                        )
                      }
                      placeholder="CVC"
                      maxLength={4}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {cardError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {cardError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExecuteCardSandboxPayment}
                  className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
                >
                  Pay ${totalAmount.toFixed(2)} USD with Sandbox Card
                </button>
              </div>
            )}

            {/* PayPal Sandbox View */}
            {paymentMethod === "paypal" && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10">
                <div className="p-3 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-[11px] text-cyan-200 leading-relaxed">
                  Instant authorization and official tax invoice dispatch via
                  the connected PayPal Sandbox gateway. All members of{" "}
                  <strong>{companyName}</strong> will immediately inherit{" "}
                  <strong>{plan.name}</strong> access.
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-white/5 space-y-1 text-[11px] font-mono text-slate-400">
                  <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                    PayPal Gateway Account:
                  </div>
                  <div className="text-slate-300">
                    Account: sb-buyer@sentinel.security
                  </div>
                  <div className="text-slate-300">
                    Funding: PayPal Balance / Verified Bank
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedFunding("paypal_balance");
                    setCheckoutStep("paypal_dialog");
                  }}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#FFC439] hover:bg-[#F2BA36] text-[#003087] font-extrabold text-sm transition-transform active:scale-[0.99] cursor-pointer shadow-lg shadow-[#FFC439]/10 flex items-center justify-center gap-2"
                >
                  <span className="font-black italic text-base">PayPal</span>
                  <span className="text-xs font-semibold text-slate-900">
                    Checkout with PayPal
                  </span>
                </button>
              </div>
            )}

            {/* Corporate Invoice View */}
            {paymentMethod === "invoice" && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10 text-xs">
                <p className="text-slate-300 leading-relaxed">
                  Enterprise Net-30 purchase order billing is available for
                  annual contract agreements. Invoices are dispatched to your
                  accounts payable department.
                </p>
                <div className="p-3 rounded-lg bg-slate-950 border border-white/5 text-[11px] font-mono text-slate-400">
                  <div>Entity: Sentinal Security Inc.</div>
                  <div>Tax Identification: US-EIN-94-382910</div>
                  <div>Billing Contact: billing@sentinel.security</div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("paypal")}
                    className="py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs transition-colors cursor-pointer"
                  >
                    Switch to PayPal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("card")}
                    className="py-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 font-medium text-xs transition-colors cursor-pointer"
                  >
                    Switch to Card
                  </button>
                </div>
              </div>
            )}

            <div className="text-center">
              <p className="text-[10px] text-slate-500 font-mono">
                SENTINEL ENTERPRISE CHECKOUT GATEWAY - ZERO TRUST VERIFICATION
              </p>
            </div>
          </div>
        )}

        {/* Step: Simulated PayPal Checkout Window */}
        {checkoutStep === "paypal_dialog" && (
          <div className="mt-4 p-5 rounded-2xl bg-white text-slate-900 shadow-2xl space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="font-sans font-black text-xl tracking-tight">
                  <span className="text-[#003087]">Pay</span>
                  <span className="text-[#0079C1]">Pal</span>
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                  Sandbox
                </span>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500 uppercase font-semibold">
                  Total Due
                </div>
                <div className="text-base font-extrabold text-[#003087]">
                  ${totalAmount.toFixed(2)} USD
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-900">
                  sb-buyer@sentinel.security
                </div>
                <div className="text-[11px] text-slate-500">
                  Workspace Tenant: {companyName}
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#0079C1]">
                Verified Buyer
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">
                Payment Method:
              </div>

              <div
                onClick={() => setSelectedFunding("paypal_balance")}
                className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                  selectedFunding === "paypal_balance"
                    ? "border-[#0079C1] bg-[#0079C1]/5 ring-1 ring-[#0079C1]"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="funding"
                    checked={selectedFunding === "paypal_balance"}
                    onChange={() => setSelectedFunding("paypal_balance")}
                    className="text-[#0079C1] focus:ring-[#0079C1] cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      PayPal Balance
                    </div>
                    <div className="text-[11px] text-slate-500">
                      $2,450.00 USD available
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Primary
                </span>
              </div>

              <div
                onClick={() => setSelectedFunding("visa_card")}
                className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                  selectedFunding === "visa_card"
                    ? "border-[#0079C1] bg-[#0079C1]/5 ring-1 ring-[#0079C1]"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="funding"
                    checked={selectedFunding === "visa_card"}
                    onChange={() => setSelectedFunding("visa_card")}
                    className="text-[#0079C1] focus:ring-[#0079C1] cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-slate-900">
                      Visa Debit Card
                    </div>
                    <div className="text-[11px] text-slate-500">
                      ending in 4242 (Simulated)
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  08/29
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              By clicking <strong>Pay Now</strong>, you authorize this test
              transaction on the PayPal Sandbox simulation network.
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleExecutePaypalSandboxPayment}
                className="w-full py-3 px-4 rounded-full bg-[#0070BA] hover:bg-[#003087] text-white font-bold text-sm transition-colors cursor-pointer shadow-md flex items-center justify-center gap-2"
              >
                <span>Pay Now</span>
                <span className="text-xs font-normal opacity-90">
                  (${totalAmount.toFixed(2)} USD)
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCheckoutStep("review")}
                className="w-full py-1 text-center text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
              >
                Cancel and return to Sentinel IAM
              </button>
            </div>
          </div>
        )}

        {/* Step: Processing */}
        {checkoutStep === "processing" && (
          <div className="py-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin mx-auto" />
            <h4 className="text-base font-bold text-white tracking-tight">
              {processingLabel}
            </h4>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              Communicating with Central IAM API gateway and recording company
              subscription tier...
            </p>
          </div>
        )}

        {/* Step: Success Receipt & Official Tax Invoice */}
        {checkoutStep === "success" && receiptDetails && (
          <div className="mt-5 space-y-4 animate-in fade-in duration-200">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mx-auto text-emerald-400">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h4 className="text-sm font-bold text-emerald-300">
                Payment Confirmed &amp; Workspace Upgraded
              </h4>
              <p className="text-xs text-slate-300">
                {companyName} is now active on the{" "}
                <strong>{receiptDetails.tier}</strong> tier.
              </p>
              <p className="text-[11px] text-cyan-300 font-mono">
                Official payment receipt dispatched to{" "}
                {userEmail || "administrator email"}.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-900 border border-white/10 space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div>
                  <span className="font-extrabold text-white text-xs tracking-wider">
                    SENTINEL SECURITY INC.
                  </span>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Tax ID: US-EIN-94-382910
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    Invoice Number
                  </span>
                  <span className="text-cyan-300 font-mono font-bold">
                    {receiptDetails.invoiceNumber}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Payment Gateway:</span>
                  <span className="text-white text-right">
                    {receiptDetails.gatewayLabel} ({receiptDetails.orderId})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Subscription Tier:</span>
                  <span className="text-white font-bold">
                    {receiptDetails.tier}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Billing Cycle:</span>
                  <span className="text-slate-300">
                    {receiptDetails.billingCycle}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Billed Organization:</span>
                  <span className="text-white uppercase">
                    {receiptDetails.company}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tax / VAT:</span>
                  <span className="text-slate-300">
                    $0.00 USD (0% Reverse Charge)
                  </span>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between text-xs font-bold">
                  <span className="text-white">Total Amount Paid:</span>
                  <span className="text-emerald-400 font-extrabold">
                    ${receiptDetails.amount.toFixed(2)} USD
                  </span>
                </div>
              </div>
            </div>

            {resendEmailStatus && (
              <div className="p-2.5 rounded-lg bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-xs text-center font-mono">
                {resendEmailStatus}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.print();
                  }
                }}
                className="w-full sm:flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                  />
                </svg>
                <span>Print / Save PDF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setResendEmailStatus(
                    `Duplicate receipt ${receiptDetails.invoiceNumber} emailed to ${userEmail || "admin"}.`
                  );
                }}
                className="w-full sm:flex-1 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold text-xs transition-colors cursor-pointer"
              >
                Resend Email Receipt
              </button>

              <Link
                href="/dashboard"
                onClick={onClose}
                className="w-full sm:flex-1 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs text-center transition-colors cursor-pointer"
              >
                IAM Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Step: Error */}
        {checkoutStep === "error" && (
          <div className="mt-5 space-y-4">
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs leading-relaxed">
              <p className="font-bold mb-1">Transaction Failed</p>
              <p>
                {errorMessage ||
                  "Failed to process sandbox payment transaction."}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCheckoutStep("review")}
                className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
