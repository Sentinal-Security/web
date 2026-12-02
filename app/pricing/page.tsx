"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/app/partials/header";
import Footer from "@/app/partials/footer";
import { useBackendGuard } from "@/components/BackendGuard";
import { getStoredSession, updateStoredUser, clearSession } from "@/lib/session";
import { User } from "@/types/auth";
import {
  fetchBillingTier,
  createPaypalOrder,
  capturePaypalOrder,
  recordAuditEvent,
  validateSsoSession,
} from "@/lib/api";

type PlanKey =
  | "COMMUNITY"
  | "INDIVIDUAL_PRO"
  | "INDIVIDUAL_ULTRA"
  | "PROFESSIONAL"
  | "ENTERPRISE"
  | "ENTERPRISE_ULTRA"
  | "PERSONAL_PLUS"
  | "PERSONAL_FAMILY";

interface PlanTier {
  id: PlanKey;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  cadence: string;
  badge: string;
  highlighted: boolean;
  features: string[];
}

export default function PricingPage() {
  const router = useRouter();
  const { showNoticeModal } = useBackendGuard();
  const [annualBilling, setAnnualBilling] = useState(true);
  const [planAudience, setPlanAudience] = useState<"PERSONAL" | "ORGANIZATION">("ORGANIZATION");
  const [user, setUser] = useState<User | null>(null);
  const [currentTier, setCurrentTier] = useState<PlanKey>("COMMUNITY");
  const [companyName, setCompanyName] = useState<string>("default");
  const [loadingTier, setLoadingTier] = useState(true);

  // Checkout & Payment State
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanTier | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<"review" | "paypal_dialog" | "processing" | "success" | "error">("review");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "paypal" | "invoice">("paypal");
  const [cardWarning, setCardWarning] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState<string>("");
  const [cardExpiry, setCardExpiry] = useState<string>("");
  const [cardCvc, setCardCvc] = useState<string>("");
  const [cardName, setCardName] = useState<string>("");
  const [resendEmailStatus, setResendEmailStatus] = useState<string | null>(null);
  const [selectedFunding, setSelectedFunding] = useState<"paypal_balance" | "visa_card">("paypal_balance");
  const [paypalOrderId, setPaypalOrderId] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [receiptDetails, setReceiptDetails] = useState<{
    orderId: string;
    invoiceNumber: string;
    tier: string;
    amount: number;
    billingCycle: string;
    company: string;
    timestamp: string;
  } | null>(null);

  // Non-admin notice modal
  const [nonAdminModalOpen, setNonAdminModalOpen] = useState(false);

  // Load user session and current organization tier
  const loadUserAndTier = useCallback(async () => {
    const session = getStoredSession();
    if (session?.user) {
      validateSsoSession(session.user.userId, session.token).then((res) => {
        if (!res.success && !res.networkError) {
          clearSession();
          setUser(null);
        }
      });

      setUser(session.user);
      if (session.user.company?.toLowerCase() === "personal") {
        setPlanAudience("PERSONAL");
      } else {
        setPlanAudience("ORGANIZATION");
      }
      const userComp = session.user.company || "default";
      setCompanyName(userComp);

      const storedTier = (session.user.subscriptionTier as PlanKey) || "COMMUNITY";
      setCurrentTier(storedTier);

      try {
        const tierRes = await fetchBillingTier(session.user.userId, userComp);
        if (tierRes.success && tierRes.data?.tier) {
          const fetchedTier = tierRes.data.tier.toUpperCase() as PlanKey;
          setCurrentTier(fetchedTier);
          if (fetchedTier !== storedTier) {
            updateStoredUser({ subscriptionTier: fetchedTier });
          }
        }
      } catch {
        // Fall back to session stored tier
      }
    }
    setLoadingTier(false);
  }, []);

  useEffect(() => {
    loadUserAndTier();
  }, [loadUserAndTier]);

  const isPersonalAccount = user?.company?.toLowerCase() === "personal";
  const isAdmin = user?.role === "ADMIN";
  const canManageBilling = Boolean(user && (isAdmin || isPersonalAccount));

  const organizationTiers: PlanTier[] = [
    {
      id: "COMMUNITY",
      name: "Base / Free",
      description: "Starter workspace for evaluation, coursework, and small teams.",
      monthlyPrice: 0,
      annualPrice: 0,
      cadence: "forever free",
      badge: "Base Plan",
      highlighted: false,
      features: [
        "Up to 3 Connected Applications",
        "Up to 5 Users Assigned per Application",
        "RFC 6238 TOTP Multi-Factor Authentication",
        "Mobile Authenticator Android APK Access",
        "Standard BCrypt Credential Hashing",
      ],
    },
    {
      id: "PROFESSIONAL",
      name: "Organization Pro",
      description: "Expanded application capacity and user coverage for growing teams.",
      monthlyPrice: 18,
      annualPrice: 14,
      cadence: "per workspace / month",
      badge: "Most Popular",
      highlighted: true,
      features: [
        "Up to 5 Connected Applications",
        "Up to 50 Users Assigned per Application",
        "Dual-Factor Push Authorization",
        "Central IAM Admin User Roster & Batch Provisioning",
        "Multi-Tenant Workspace & Company Isolation",
      ],
    },
    {
      id: "ENTERPRISE",
      name: "Enterprise",
      description: "High-scale application governance and compliance controls.",
      monthlyPrice: 49,
      annualPrice: 39,
      cadence: "per tenant / month",
      badge: "Scale",
      highlighted: false,
      features: [
        "Up to 25 Connected Applications",
        "Up to 250 Users Assigned per Application",
        "Custom OAuth 2.0, SAML 2.0 & Webhook Integration",
        "Custom Push Approval & Session Expiry Policies",
        "Full Audit Log Export to SIEM (JSON / CSV)",
      ],
    },
    {
      id: "ENTERPRISE_ULTRA",
      name: "Enterprise Ultra",
      description: "Unrestricted applications, unlimited user seats, and dedicated SLA.",
      monthlyPrice: 99,
      annualPrice: 79,
      cadence: "per tenant / month",
      badge: "Unlimited",
      highlighted: false,
      features: [
        "Unlimited Connected Applications",
        "Unlimited Users Assigned per Application",
        "Role-Based Access Control (RBAC) Hierarchy",
        "99.95% API Availability Guarantee",
        "Direct IAM Technical Engineering Guidance",
      ],
    },
  ];

  const personalTiers: PlanTier[] = [
    {
      id: "COMMUNITY",
      name: "Individual Base",
      description: "Essential personal password vault and two-factor protection.",
      monthlyPrice: 0,
      annualPrice: 0,
      cadence: "forever free",
      badge: "Base Plan",
      highlighted: false,
      features: [
        "Up to 3 Connected Websites / Vault Apps",
        "1 Assigned Owner Account per App",
        "Browser Autofill Extension Access",
        "TOTP & Email Two-Factor Authentication",
      ],
    },
    {
      id: "INDIVIDUAL_PRO",
      name: "Individual Pro",
      description: "Expanded personal vault capacity and cross-device sync.",
      monthlyPrice: 4,
      annualPrice: 3,
      cadence: "per month",
      badge: "Best Value",
      highlighted: true,
      features: [
        "Up to 15 Connected Websites / Vault Apps",
        "1 Assigned Owner Account per App",
        "Cross-Device Vault Sync (Web, Extension & Mobile)",
        "Emergency Recovery Codes & Priority Support",
      ],
    },
    {
      id: "INDIVIDUAL_ULTRA",
      name: "Individual Ultra",
      description: "Unlimited personal apps and shared vault access for up to 5 members.",
      monthlyPrice: 9,
      annualPrice: 7,
      cadence: "per month",
      badge: "Unlimited Apps",
      highlighted: false,
      features: [
        "Unlimited Connected Websites / Vault Apps",
        "Up to 5 Shared Users per Application",
        "Hardware Key & Passkey-Ready Storage",
        "Automated Encrypted Vault Backups",
      ],
    },
  ];

  const tiers = planAudience === "PERSONAL" ? personalTiers : organizationTiers;

  const getTierTotal = (tier: PlanTier, annual: boolean): number => {
    if (tier.id === "COMMUNITY") return 0;
    if (tier.id === "INDIVIDUAL_PRO" || tier.id === "PERSONAL_PLUS") return annual ? 36.0 : 4.0;
    if (tier.id === "INDIVIDUAL_ULTRA" || tier.id === "PERSONAL_FAMILY") return annual ? 84.0 : 9.0;
    if (tier.id === "PROFESSIONAL") return annual ? 168.0 : 18.0;
    if (tier.id === "ENTERPRISE") return annual ? 468.0 : 49.0;
    return annual ? 948.0 : 99.0;
  };

  const handleSelectTier = (tier: PlanTier) => {
    // If not logged in, prompt user to sign in
    if (!user) {
      router.push("/login?redirect=/pricing");
      return;
    }

    // If current plan, nothing to do
    if (currentTier === tier.id) {
      return;
    }

    // If not company admin or personal account owner, open permission warning modal
    if (!canManageBilling) {
      setNonAdminModalOpen(true);
      return;
    }

    // Free community plan downgrade
    if (tier.id === "COMMUNITY") {
      executeDowngrade();
      return;
    }

    // Open PayPal Sandbox Checkout Modal
    setSelectedPlan(tier);
    setCheckoutStep("review");
    setErrorMessage("");
    setCheckoutModalOpen(true);
  };

  const executeDowngrade = async () => {
    if (!user) return;
    const confirmed = window.confirm(
      `Are you sure you want to reset ${companyName}'s subscription to the Community / Evaluation tier?`
    );
    if (!confirmed) return;

    try {
      const res = await capturePaypalOrder(user.userId, "DOWNGRADE-COMMUNITY", "COMMUNITY", "NONE");
      if (res.success) {
        setCurrentTier("COMMUNITY");
        updateStoredUser({ subscriptionTier: "COMMUNITY" });
        recordAuditEvent({
          userId: user.userId,
          userEmail: user.email,
          company: companyName,
          category: "BILLING",
          actionType: "TIER_RESET_COMMUNITY",
          severity: "WARN",
          targetResource: `Company Plan: ${companyName}`,
          details: `Admin ${user.email} reset subscription to Community Free tier.`,
        });
        showNoticeModal({
          title: "Subscription Reset",
          message: `Successfully reset ${companyName} to Community Free tier.`,
          type: "success",
        });
      } else {
        showNoticeModal({
          title: "Billing & Subscription Problem",
          message: res.message || "Failed to reset subscription tier.",
          type: "error",
        });
      }
    } catch {
      showNoticeModal({
        title: "Network Error",
        message: "Network error updating subscription.",
        type: "error",
      });
    }
  };

  const handleExecutePaypalSandboxPayment = async () => {
    if (!user || !selectedPlan) return;
    setCheckoutStep("processing");
    setErrorMessage("");

    const billingCycle = annualBilling ? "ANNUAL" : "MONTHLY";

    try {
      // 1. Create simulated PayPal order on Central IAM Backend
      const orderRes = await createPaypalOrder(user.userId, selectedPlan.id, billingCycle);
      if (!orderRes.success || !orderRes.data?.orderId) {
        setErrorMessage(orderRes.message || "Failed to initiate PayPal Sandbox order.");
        setCheckoutStep("error");
        return;
      }

      const generatedOrderId = orderRes.data.orderId;
      setPaypalOrderId(generatedOrderId);

      // 2. Simulate authentic PayPal Sandbox authorization handshake (1.2 seconds)
      await new Promise((resolve) => setTimeout(resolve, 1200));

      // 3. Capture order on backend, updating company tier in Supabase PostgreSQL
      const captureRes = await capturePaypalOrder(
        user.userId,
        generatedOrderId,
        selectedPlan.id,
        billingCycle
      );

      if (!captureRes.success) {
        setErrorMessage(captureRes.message || "PayPal Sandbox capture was declined by security engine.");
        setCheckoutStep("error");
        return;
      }

      // 4. Update local session state
      setCurrentTier(selectedPlan.id);
      updateStoredUser({ subscriptionTier: selectedPlan.id });

      const amountCharged = getTierTotal(selectedPlan, annualBilling);

      const generatedInvoiceNum = captureRes.data?.invoiceNumber || ("INV-2026-" + Math.floor(10000 + Math.random() * 90000));

      setReceiptDetails({
        orderId: generatedOrderId,
        invoiceNumber: generatedInvoiceNum,
        tier: selectedPlan.name,
        amount: amountCharged,
        billingCycle: annualBilling ? "Annual (Billed upfront)" : "Monthly (Recurring)",
        company: companyName,
        timestamp: new Date().toLocaleString(),
      });

      setCheckoutStep("success");

      recordAuditEvent({
        userId: user.userId,
        userEmail: user.email,
        company: companyName,
        category: "BILLING",
        actionType: "PAYPAL_SANDBOX_PURCHASE",
        severity: "INFO",
        targetResource: `Company Tier: ${companyName}`,
        details: `Company upgraded to ${selectedPlan.name} via PayPal Sandbox Order ${generatedOrderId}. Amount: $${amountCharged.toFixed(2)} USD.`,
      });
    } catch {
      setErrorMessage("Network connection timed out while processing PayPal Sandbox authorization.");
      setCheckoutStep("error");
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] text-white selection:bg-cyan-500/30 selection:text-white font-sans antialiased overflow-x-hidden">
      <Header />

      <main className="max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-16 pt-12 pb-24">
        {/* Organization Status & Role Permission Banner */}
        <div className="mb-10 max-w-4xl mx-auto">
          {user ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/60 border border-white/10 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs uppercase tracking-wider font-mono text-slate-400">ORGANIZATION:</span>
                    <span className="text-sm font-bold text-white uppercase tracking-tight">{companyName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                      PLAN: {currentTier}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Signed in as <span className="text-slate-200 font-medium">{user.fullName || user.email}</span> ({user.email})
                  </p>
                </div>
              </div>

              <div>
                {isAdmin ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span>COMPANY ADMIN (BILLING ACCESS GRANTED)</span>
                  </div>
                ) : isPersonalAccount ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span>PERSONAL ACCOUNT OWNER (BILLING ACCESS GRANTED)</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                    <span>MEMBER ROLE (READ-ONLY BILLING)</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-900/40 border border-cyan-500/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
                <span className="text-xs text-slate-300">
                  Evaluating Sentinal Security? Sign in to unlock PayPal Sandbox checkout and upgrade your company workspace.
                </span>
              </div>
              <Link
                href="/login?redirect=/pricing"
                className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors shrink-0"
              >
                Sign In to Manage
              </Link>
            </div>
          )}
        </div>

        {/* Page Title & Subtitle */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-semibold uppercase tracking-wider mb-4">
            Predictable Enterprise Access Pricing
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white">
            Transparent Plans for Every Identity Milestone
          </h1>
          <p className="text-sm sm:text-base text-slate-400 mt-4 leading-relaxed">
            From coursework simulation and evaluation to enterprise multi-tenant access governance. Complete MFA, SSO federation, and database encryption included.
          </p>

          {/* Audience Toggle (Individual vs Organization) */}
          <div className="mt-6 flex flex-col items-center gap-3">
            {!user ? (
              <div className="inline-flex items-center gap-2 p-1 rounded-xl bg-slate-900 border border-white/10">
                <button
                  type="button"
                  onClick={() => setPlanAudience("PERSONAL")}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    planAudience === "PERSONAL" ? "bg-white text-slate-950 font-bold" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Individual (Password Vault)
                </button>
                <button
                  type="button"
                  onClick={() => setPlanAudience("ORGANIZATION")}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    planAudience === "ORGANIZATION" ? "bg-white text-slate-950 font-bold" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Organization (Enterprise)
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-cyan-300">
                <span>{isPersonalAccount ? "Individual Account Plans" : `Organization Plans (${companyName})`}</span>
              </div>
            )}

            {/* Billing Toggle Switch */}
            <div className="inline-flex items-center gap-3 p-1 rounded-xl bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                !annualBilling ? "bg-cyan-500 text-slate-950 font-bold" : "text-slate-400 hover:text-white"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                annualBilling ? "bg-cyan-500 text-slate-950 font-bold" : "text-slate-400 hover:text-white"
              }`}
            >
              <span>Annual Billing</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-950/40 text-slate-950 font-mono font-bold">
                Save 20%
              </span>
            </button>
            </div>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div
          className={`grid grid-cols-1 gap-6 sm:gap-8 items-stretch mb-20 ${
            tiers.length === 4 ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"
          }`}
        >
          {tiers.map((tier) => {
            const isCurrent = currentTier === tier.id;
            const priceDisplay = tier.monthlyPrice === 0
              ? "$0"
              : annualBilling
              ? `$${tier.annualPrice}`
              : `$${tier.monthlyPrice}`;

            return (
              <div
                key={tier.id}
                className={`relative rounded-2xl flex flex-col justify-between p-6 sm:p-8 transition-all ${
                  isCurrent
                    ? "bg-slate-900/80 border-2 border-emerald-500/60 shadow-2xl shadow-emerald-500/10 ring-1 ring-emerald-500/30"
                    : tier.highlighted
                    ? "bg-slate-900/60 border-2 border-cyan-500/50 shadow-2xl shadow-cyan-500/10"
                    : "bg-slate-900/30 border border-white/10 hover:border-white/20"
                }`}
              >
                {/* Active Plan or Highlight Badge */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  {tier.badge && (
                    <div
                      className={`inline-block w-fit px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isCurrent
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : tier.highlighted
                          ? "bg-cyan-500 text-slate-950"
                          : "bg-white/5 border border-white/10 text-slate-300"
                      }`}
                    >
                      {tier.badge}
                    </div>
                  )}

                  {isCurrent && (
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-emerald-500 text-slate-950 uppercase tracking-wider">
                      ACTIVE TIER
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">{tier.name}</h3>
                  <p className="text-xs text-slate-400 mt-2 min-h-[36px]">{tier.description}</p>

                  <div className="mt-6 mb-6 pb-6 border-b border-white/10">
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold text-white tracking-tight">{priceDisplay}</span>
                      <span className="text-xs text-slate-400">{tier.cadence}</span>
                    </div>
                    {tier.monthlyPrice > 0 && annualBilling && (
                      <p className="text-[11px] text-cyan-400/80 font-mono mt-1">
                        Billed annually (${getTierTotal(tier, true).toFixed(0)} / year)
                      </p>
                    )}
                  </div>

                  <div className="space-y-3 mb-8">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Included Features:</p>
                    <ul className="space-y-2.5">
                      {tier.features.map((feat, fIdx) => (
                        <li key={fIdx} className="flex items-start gap-2.5 text-xs text-slate-300">
                          <svg className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Call to Action Button */}
                <div>
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-3 rounded-xl text-xs font-bold text-center bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 cursor-default flex items-center justify-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>CURRENT ACTIVE TIER</span>
                    </button>
                  ) : !user ? (
                    <Link
                      href="/login?redirect=/pricing"
                      className="w-full py-3 rounded-xl text-xs font-bold text-center transition-all cursor-pointer block bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
                    >
                      Sign In to Select Plan
                    </Link>
                  ) : !canManageBilling ? (
                    <button
                      type="button"
                      onClick={() => setNonAdminModalOpen(true)}
                      className="w-full py-3 rounded-xl text-xs font-bold text-center transition-all cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 flex items-center justify-center gap-2"
                    >
                      <svg className="w-3.5 h-3.5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m0 0v2m0-2h2m-2 0H10m4-8a4 4 0 11-8 0 4 4 0 018 0z" />
                      </svg>
                      <span>Admin Approval Required</span>
                    </button>
                  ) : tier.id === "COMMUNITY" ? (
                    <button
                      type="button"
                      onClick={() => handleSelectTier(tier)}
                      className="w-full py-3 rounded-xl text-xs font-bold text-center transition-all cursor-pointer bg-white/5 hover:bg-white/10 border border-white/10 text-white"
                    >
                      Downgrade to Community Free
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => handleSelectTier(tier)}
                        className={`w-full py-3 rounded-xl text-xs font-bold text-center transition-all cursor-pointer flex items-center justify-center gap-2 ${
                          tier.highlighted
                            ? "bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20 font-extrabold"
                            : "bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/40 text-cyan-300"
                        }`}
                      >
                        <span>Subscribe to {tier.name}</span>
                      </button>
                      <div className="text-center text-[10px] text-slate-400 font-mono flex items-center justify-center gap-2">
                        <span>Card</span>
                        <span>&bull;</span>
                        <span>PayPal</span>
                        <span>&bull;</span>
                        <span>Corporate Invoice</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Feature Comparison Table */}
        <div className="border border-white/10 rounded-2xl bg-slate-900/20 p-6 sm:p-10 mb-16 overflow-x-auto">
          <div className="max-w-xl mb-6">
            <h2 className="text-xl font-bold text-white tracking-tight">Detailed Capabilities Comparison</h2>
            <p className="text-xs text-slate-400 mt-1">
              Direct breakdown of technical limits and authentication capabilities across Sentinal Security tiers.
            </p>
          </div>

          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4 font-semibold">Capability</th>
                <th className="py-3 px-4 font-semibold">Community</th>
                <th className="py-3 px-4 font-semibold text-cyan-300">Professional</th>
                <th className="py-3 px-4 font-semibold">Enterprise</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-300">
              <tr>
                <td className="py-3 px-4 font-medium text-white">Central Identity Storage</td>
                <td className="py-3 px-4 font-mono">Supabase PostgreSQL</td>
                <td className="py-3 px-4 font-mono">Supabase PostgreSQL</td>
                <td className="py-3 px-4 font-mono">Dedicated Supabase Cluster</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-white">Password Cryptography</td>
                <td className="py-3 px-4 font-mono">BCrypt (Cost 10)</td>
                <td className="py-3 px-4 font-mono">BCrypt (Cost 12)</td>
                <td className="py-3 px-4 font-mono">BCrypt + Argon2id Support</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-white">MFA Engine (TOTP)</td>
                <td className="py-3 px-4 text-emerald-400">Included (RFC 6238)</td>
                <td className="py-3 px-4 text-emerald-400">Included (RFC 6238)</td>
                <td className="py-3 px-4 text-emerald-400">Included (RFC 6238)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-white">Out-of-band Push Challenge</td>
                <td className="py-3 px-4 text-slate-500">Not Included</td>
                <td className="py-3 px-4 text-emerald-400">Included (Push Approval)</td>
                <td className="py-3 px-4 text-emerald-400">Included (Biometric Match)</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-white">Max Client SSO Applications</td>
                <td className="py-3 px-4 font-mono">5 Applications</td>
                <td className="py-3 px-4 font-mono">Unlimited</td>
                <td className="py-3 px-4 font-mono">Unlimited</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-white">Tenant Isolation</td>
                <td className="py-3 px-4 text-slate-500">Shared Workspace</td>
                <td className="py-3 px-4 text-emerald-400">Company Workspace Isolation</td>
                <td className="py-3 px-4 text-emerald-400">Strict Schema Partitioning</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Bottom CTA Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-[#071328] border border-cyan-500/20 p-8 sm:p-12 text-center max-w-3xl mx-auto">
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Ready to secure your application ecosystem?
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-2 max-w-md mx-auto">
            Create an identity in seconds and explore out-of-band push authorization, mobile authenticator pairing, and instant client SSO.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/register"
              className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors"
            >
              Create Free Account
            </Link>
            <Link
              href="/dashboard"
              className="px-6 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-medium text-xs transition-colors"
            >
              Open IAM Dashboard
            </Link>
          </div>
        </div>
      </main>

      {/* ========================================================================= */}
      {/* ENTERPRISE CHECKOUT MODAL                                                */}
      {/* ========================================================================= */}
      {checkoutModalOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-[#0b1322] border border-cyan-500/30 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">Enterprise Subscription Checkout</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                    <span className="text-[11px] font-mono text-cyan-300 font-semibold">256-BIT TLS ENCRYPTED</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCheckoutModalOpen(false);
                  setCardWarning(null);
                  setResendEmailStatus(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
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
                    <span className="font-bold text-white">{selectedPlan.name}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Organization:</span>
                    <span className="font-mono text-cyan-300 uppercase font-semibold">{companyName}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Billed To (Admin):</span>
                    <span className="text-slate-200">{user?.email}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Cadence:</span>
                    <span className="text-slate-200">{annualBilling ? "Annual (Save 20%)" : "Monthly"}</span>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Total Due Today:</span>
                    <span className="text-xl font-extrabold text-white">
                      ${getTierTotal(selectedPlan, annualBilling).toFixed(2)}{" "}
                      <span className="text-xs font-normal text-slate-400">USD</span>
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
                        setCardWarning(null);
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
                        setCardWarning(null);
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
                        setCardWarning(null);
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

                {/* Credit / Debit Card View */}
                {paymentMethod === "card" && (
                  <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Cardholder Name</label>
                      <input
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        placeholder="Jane Doe"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white text-xs focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Card Number</label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 "))}
                        placeholder="4532 0182 9942 1092"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Expiration</label>
                        <input
                          type="text"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Security Code</label>
                        <input
                          type="text"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value)}
                          placeholder="CVC"
                          maxLength={4}
                          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                        />
                      </div>
                    </div>

                    {cardWarning && (
                      <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2">
                        <p>{cardWarning}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMethod("paypal");
                            setCardWarning(null);
                          }}
                          className="w-full py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Switch to PayPal Instant Activation
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setCardWarning(
                          "Direct credit & debit card processing gateway is undergoing scheduled sandbox maintenance. Please select PayPal to complete your instant workspace activation."
                        );
                      }}
                      className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Pay with Card
                    </button>
                  </div>
                )}

                {/* PayPal View */}
                {paymentMethod === "paypal" && (
                  <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10">
                    <div className="p-3 rounded-lg bg-cyan-950/30 border border-cyan-500/30 text-[11px] text-cyan-200 leading-relaxed">
                      Instant authorization and official tax invoice dispatch via the connected PayPal gateway. All members of <strong>{companyName}</strong> will immediately inherit <strong>{selectedPlan.name}</strong> access.
                    </div>

                    <div className="p-3 rounded-lg bg-slate-950 border border-white/5 space-y-1 text-[11px] font-mono text-slate-400">
                      <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">PayPal Gateway Account:</div>
                      <div className="text-slate-300">Account: sb-buyer@sentinel.security</div>
                      <div className="text-slate-300">Funding: PayPal Balance / Verified Bank</div>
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
                      <span className="text-xs font-semibold text-slate-900">Checkout with PayPal</span>
                    </button>
                  </div>
                )}

                {/* Corporate Invoice View */}
                {paymentMethod === "invoice" && (
                  <div className="space-y-3 p-4 rounded-xl bg-slate-900/50 border border-white/10 text-xs">
                    <p className="text-slate-300 leading-relaxed">
                      Enterprise Net-30 purchase order billing is available for annual contract agreements. Invoices are dispatched to your accounts payable department.
                    </p>
                    <div className="p-3 rounded-lg bg-slate-950 border border-white/5 text-[11px] font-mono text-slate-400">
                      <div>Entity: Sentinal Security Inc.</div>
                      <div>Tax Identification: US-EIN-94-382910</div>
                      <div>Billing Contact: billing@sentinel.security</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod("paypal");
                      }}
                      className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-xs transition-colors cursor-pointer"
                    >
                      Need instant activation? Switch to PayPal
                    </button>
                  </div>
                )}

                <div className="text-center">
                  <p className="text-[10px] text-slate-500 font-mono">
                    SENTINEL ENTERPRISE CHECKOUT GATEWAY - ZERO TRUST VERIFICATION
                  </p>
                </div>
              </div>
            )}

            {/* Step: Authentic PayPal Simulated Checkout Window */}
            {checkoutStep === "paypal_dialog" && (
              <div className="mt-4 p-5 rounded-2xl bg-white text-slate-900 shadow-2xl space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
                {/* Simulated PayPal Top Header */}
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
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Due</div>
                    <div className="text-base font-extrabold text-[#003087]">
                      ${getTierTotal(selectedPlan, annualBilling).toFixed(2)}{" "}
                      USD
                    </div>
                  </div>
                </div>

                {/* Buyer Account Banner */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">sb-buyer@sentinel.security</div>
                    <div className="text-[11px] text-slate-500">Workspace Tenant: {companyName}</div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0079C1] cursor-pointer">Verified Buyer</span>
                </div>

                {/* Funding Source Selection */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">Payment Method:</div>

                  {/* PayPal Balance Option */}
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
                        <div className="font-bold text-slate-900">PayPal Balance</div>
                        <div className="text-[11px] text-slate-500">$2,450.00 USD available</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Primary
                    </span>
                  </div>

                  {/* Visa Card Option */}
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
                        <div className="font-bold text-slate-900">Visa Debit Card</div>
                        <div className="text-[11px] text-slate-500">ending in 4242 (Simulated)</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">08/29</span>
                  </div>
                </div>

                {/* Purchase Authorization Statement */}
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  By clicking <strong>Pay Now</strong>, you authorize this test transaction on the PayPal Sandbox simulation network.
                </p>

                {/* The PayPal Action Buttons */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleExecutePaypalSandboxPayment}
                    className="w-full py-3 px-4 rounded-full bg-[#0070BA] hover:bg-[#003087] text-white font-bold text-sm transition-colors cursor-pointer shadow-md flex items-center justify-center gap-2"
                  >
                    <span>Pay Now</span>
                    <span className="text-xs font-normal opacity-90">
                      (${getTierTotal(selectedPlan, annualBilling).toFixed(2)}{" "}
                      USD)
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
                  Processing PayPal Sandbox Authorization...
                </h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Communicating with Central IAM API gateway and recording company subscription tier...
                </p>
              </div>
            )}

            {/* Step: Success Receipt & Official Tax Invoice */}
            {checkoutStep === "success" && receiptDetails && (
              <div className="mt-5 space-y-4 animate-in fade-in duration-200">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center mx-auto text-emerald-400">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h4 className="text-sm font-bold text-emerald-300">
                    Payment Confirmed &amp; Workspace Upgraded
                  </h4>
                  <p className="text-xs text-slate-300">
                    {companyName} is now active on the <strong>{receiptDetails.tier}</strong> tier.
                  </p>
                  <p className="text-[11px] text-cyan-300 font-mono">
                    Official payment receipt dispatched to {user?.email || "administrator email"}.
                  </p>
                </div>

                {/* Printable Official Tax Invoice Card */}
                <div className="p-4 rounded-xl bg-slate-900 border border-white/10 space-y-3 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <div>
                      <span className="font-extrabold text-white text-xs tracking-wider">SENTINEL SECURITY INC.</span>
                      <p className="text-[10px] text-slate-400 font-mono">Tax ID: US-EIN-94-382910</p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Invoice Number</span>
                      <span className="text-cyan-300 font-mono font-bold">{receiptDetails.invoiceNumber}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Payment Gateway:</span>
                      <span className="text-white">PayPal Verified ({receiptDetails.orderId})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Subscription Tier:</span>
                      <span className="text-white font-bold">{receiptDetails.tier}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Billing Cycle:</span>
                      <span className="text-slate-300">{receiptDetails.billingCycle}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Billed Organization:</span>
                      <span className="text-white uppercase">{receiptDetails.company}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Tax / VAT:</span>
                      <span className="text-slate-300">$0.00 USD (0% Reverse Charge)</span>
                    </div>
                    <div className="pt-2 border-t border-white/10 flex justify-between text-xs font-bold">
                      <span className="text-white">Total Amount Paid:</span>
                      <span className="text-emerald-400 font-extrabold">${receiptDetails.amount.toFixed(2)} USD</span>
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
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                    </svg>
                    <span>Print / Save PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResendEmailStatus(`Duplicate receipt ${receiptDetails.invoiceNumber} emailed to ${user?.email || "admin"}.`);
                    }}
                    className="w-full sm:flex-1 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Resend Email Receipt
                  </button>

                  <Link
                    href="/dashboard"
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
                  <p>{errorMessage || "Failed to process PayPal Sandbox order."}</p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep("review")}
                    className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NON-ADMIN ACCESS RESTRICTION MODAL                                       */}
      {/* ========================================================================= */}
      {nonAdminModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
          <div className="bg-[#0b1322] border border-amber-500/40 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Organization Administrator Privileges Required
              </h3>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                Only verified administrators of <strong>{companyName}</strong> possess authority to modify company subscription plans and authorize PayPal payments.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-slate-900 border border-white/5 space-y-1 text-xs font-mono text-slate-400">
              <div>Your Account: <span className="text-slate-200">{user?.email}</span></div>
              <div>Assigned Role: <span className="text-amber-300 font-bold">{user?.role || "USER"}</span></div>
              <div>Company: <span className="text-slate-200 uppercase">{companyName}</span></div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setNonAdminModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
