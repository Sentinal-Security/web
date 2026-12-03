"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/app/partials/header";
import Footer from "@/app/partials/footer";
import { useBackendGuard } from "@/components/BackendGuard";
import { getStoredSession, updateStoredUser, clearSession } from "@/lib/session";
import { User } from "@/types/auth";
import { SandboxCheckoutModal } from "@/components/SandboxCheckoutModal";
import {
  fetchBillingTier,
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

    // Open Unified Sandbox Checkout Modal
    setSelectedPlan(tier);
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
      {/* UNIFIED SANDBOX CHECKOUT MODAL (PAYPAL & CARD SANDBOX)                    */}
      {/* ========================================================================= */}
      {user && selectedPlan && (
        <SandboxCheckoutModal
          open={checkoutModalOpen}
          onClose={() => setCheckoutModalOpen(false)}
          plan={{ id: selectedPlan.id, name: selectedPlan.name }}
          totalAmount={getTierTotal(selectedPlan, annualBilling)}
          annualBilling={annualBilling}
          userId={user.userId}
          userEmail={user.email}
          companyName={companyName}
          onSuccess={(result) => {
            setCurrentTier(selectedPlan.id);
            updateStoredUser({ subscriptionTier: selectedPlan.id });
            recordAuditEvent({
              userId: user.userId,
              userEmail: user.email,
              company: companyName,
              category: "BILLING",
              actionType: result.paymentMethod.startsWith("CARD_SANDBOX")
                ? "CARD_SANDBOX_PURCHASE"
                : "PAYPAL_SANDBOX_PURCHASE",
              severity: "INFO",
              targetResource: `Company Tier: ${companyName}`,
              details: `Company upgraded to ${selectedPlan.name} via ${result.paymentMethod} Order ${result.orderId}. Amount: $${result.amount.toFixed(2)} USD.`,
            });
          }}
        />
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
