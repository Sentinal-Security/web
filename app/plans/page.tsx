"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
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
  | "ENTERPRISE_ULTRA";

interface PlanDefinition {
  id: PlanKey;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  maxApps: number; // -1 = unlimited
  maxUsersPerApp: number; // -1 = unlimited
  badge: string;
  highlighted: boolean;
  features: string[];
}

const ORGANIZATION_PLANS: PlanDefinition[] = [
  {
    id: "COMMUNITY",
    name: "Base / Free",
    description: "Starter workspace for evaluation and small teams.",
    monthlyPrice: 0,
    annualPrice: 0,
    maxApps: 3,
    maxUsersPerApp: 5,
    badge: "Base Plan",
    highlighted: false,
    features: [
      "Up to 3 Connected Applications",
      "Up to 5 Users Assigned per Application",
      "RFC 6238 TOTP Multi-Factor Authentication",
      "Mobile Authenticator Access",
    ],
  },
  {
    id: "PROFESSIONAL",
    name: "Organization Pro",
    description: "Expanded application quota and user coverage for growing teams.",
    monthlyPrice: 18,
    annualPrice: 14,
    maxApps: 5,
    maxUsersPerApp: 50,
    badge: "Most Popular",
    highlighted: true,
    features: [
      "Up to 5 Connected Applications",
      "Up to 50 Users Assigned per Application",
      "Dual-Factor Push Authorization",
      "Batch User Provisioning & Tenant Isolation",
    ],
  },
  {
    id: "ENTERPRISE",
    name: "Enterprise",
    description: "High-scale application governance and compliance controls.",
    monthlyPrice: 49,
    annualPrice: 39,
    maxApps: 25,
    maxUsersPerApp: 250,
    badge: "Scale",
    highlighted: false,
    features: [
      "Up to 25 Connected Applications",
      "Up to 250 Users Assigned per Application",
      "Custom OAuth 2.0, SAML 2.0 & Webhook Integration",
      "Full Audit Log Export to SIEM (JSON / CSV)",
    ],
  },
  {
    id: "ENTERPRISE_ULTRA",
    name: "Enterprise Ultra",
    description: "Unrestricted applications, unlimited user seats, and dedicated SLA.",
    monthlyPrice: 99,
    annualPrice: 79,
    maxApps: -1,
    maxUsersPerApp: -1,
    badge: "Unlimited",
    highlighted: false,
    features: [
      "Unlimited Connected Applications",
      "Unlimited Users Assigned per Application",
      "Role-Based Access Control (RBAC) Hierarchy",
      "99.95% API Availability Guarantee",
    ],
  },
];

const INDIVIDUAL_PLANS: PlanDefinition[] = [
  {
    id: "COMMUNITY",
    name: "Individual Base",
    description: "Essential personal password vault and two-factor protection.",
    monthlyPrice: 0,
    annualPrice: 0,
    maxApps: 3,
    maxUsersPerApp: 1,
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
    maxApps: 15,
    maxUsersPerApp: 1,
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
    maxApps: -1,
    maxUsersPerApp: 5,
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

function normalizePlanKey(raw?: string): PlanKey {
  const t = (raw || "COMMUNITY").toUpperCase();
  if (t === "PERSONAL_PLUS") return "INDIVIDUAL_PRO";
  if (t === "PERSONAL_FAMILY") return "INDIVIDUAL_ULTRA";
  if (
    t === "COMMUNITY" ||
    t === "INDIVIDUAL_PRO" ||
    t === "INDIVIDUAL_ULTRA" ||
    t === "PROFESSIONAL" ||
    t === "ENTERPRISE" ||
    t === "ENTERPRISE_ULTRA"
  ) {
    return t;
  }
  return "COMMUNITY";
}

export default function PlansPage() {
  const router = useRouter();
  const { showNoticeModal } = useBackendGuard();

  const [user, setUser] = useState<User | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [annualBilling, setAnnualBilling] = useState(true);
  const [planAudience, setPlanAudience] = useState<"PERSONAL" | "ORGANIZATION">("ORGANIZATION");
  const [currentTier, setCurrentTier] = useState<PlanKey>("COMMUNITY");
  const [companyName, setCompanyName] = useState<string>("default");
  const [limits, setLimits] = useState<{ maxApps: number; maxUsersPerApp: number; displayName: string }>({
    maxApps: 3,
    maxUsersPerApp: 5,
    displayName: "Base / Free",
  });
  const [currentApps, setCurrentApps] = useState<number>(0);
  const [loadingTier, setLoadingTier] = useState(true);

  const [selectedPlan, setSelectedPlan] = useState<PlanDefinition | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const loadTierData = useCallback(async () => {
    const session = getStoredSession();
    if (!session?.user) {
      setLoadingTier(false);
      return;
    }

    validateSsoSession(session.user.userId, session.token).then((res) => {
      if (!res.success && !res.networkError) {
        clearSession();
        setUser(null);
      }
    });

    setUser(session.user);
    const isPersonal = session.user.company?.toLowerCase() === "personal";
    setPlanAudience(isPersonal ? "PERSONAL" : "ORGANIZATION");
    const comp = session.user.company || "default";
    setCompanyName(comp);
    setCurrentTier(normalizePlanKey(session.user.subscriptionTier));

    try {
      const tierRes = await fetchBillingTier(session.user.userId, comp);
      if (tierRes.success && tierRes.data) {
        const fetched = normalizePlanKey(tierRes.data.tier);
        setCurrentTier(fetched);
        updateStoredUser({ subscriptionTier: fetched });
        if (tierRes.data.limits) {
          setLimits(tierRes.data.limits);
        }
        if (tierRes.data.usage) {
          setCurrentApps(tierRes.data.usage.currentApps);
        }
      }
    } catch {
      // Fallback to stored tier
    } finally {
      setLoadingTier(false);
    }
  }, []);

  useEffect(() => {
    loadTierData();
  }, [loadTierData]);

  const handleLogout = () => {
    clearSession();
    router.push("/login");
  };

  const isPersonalAccount = user?.company?.toLowerCase() === "personal";
  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const canManageBilling = Boolean(user && (isAdmin || isPersonalAccount));

  const plans = planAudience === "PERSONAL" ? INDIVIDUAL_PLANS : ORGANIZATION_PLANS;

  const getTotalAmount = (plan: PlanDefinition, annual: boolean) => {
    if (plan.monthlyPrice === 0) return 0;
    return annual ? plan.annualPrice * 12 : plan.monthlyPrice;
  };

  const handleSelectPlan = async (plan: PlanDefinition) => {
    if (!user) {
      router.push("/login?redirect=/plans");
      return;
    }
    if (currentTier === plan.id) return;
    if (!canManageBilling) {
      showNoticeModal({
        title: "Admin Permission Required",
        message: `Only administrators of ${companyName} can change the workspace subscription plan.`,
        type: "info",
      });
      return;
    }

    if (plan.id === "COMMUNITY") {
      const confirmed = window.confirm(
        `Downgrade ${companyName} to the Base Plan (${plan.maxApps} apps, ${plan.maxUsersPerApp} users/app)? Existing apps will remain, but new additions above the cap will be blocked.`
      );
      if (!confirmed) return;

      const res = await capturePaypalOrder(user.userId, "DOWNGRADE-COMMUNITY", "COMMUNITY", "NONE");
      if (res.success) {
        await loadTierData();
        showNoticeModal({
          title: "Plan Updated",
          message: `Subscription switched to ${plan.name}.`,
          type: "success",
        });
      } else {
        showNoticeModal({
          title: "Plan Update Failed",
          message: res.message || "Could not update subscription tier.",
          type: "error",
        });
      }
      return;
    }

    setSelectedPlan(plan);
    setCheckoutOpen(true);
  };

  const appUsagePercent =
    limits.maxApps > 0 ? Math.min(100, Math.round((currentApps / limits.maxApps) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex">
      {user && (
        <WorkspaceSidebar
          activeSection="plans"
          user={user}
          sidebarOpen={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
          onLogout={handleLogout}
        />
      )}

      <main className="flex-1 min-w-0 px-4 sm:px-8 py-6 max-w-6xl mx-auto">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            {user && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="md:hidden p-2 rounded-lg bg-white/5 border border-white/10 text-slate-300"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            )}
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Plans &amp; Quotas</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage subscription tier, application limits, and per-application user capacity.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={user ? "/dashboard" : "/login?redirect=/plans"}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition-colors"
            >
              {user ? "Back to Dashboard" : "Sign In"}
            </Link>
          </div>
        </div>

        {/* Live Usage Banner */}
        {user && (
          <div className="rounded-2xl bg-slate-900/70 border border-white/10 p-5 mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Active Plan</p>
              <p className="text-lg font-bold text-white mt-1">
                {loadingTier ? "Loading..." : limits.displayName}
              </p>
              <p className="text-xs text-cyan-400 font-mono mt-0.5">{currentTier}</p>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                  Applications Quota
                </span>
                <span className="text-white font-semibold">
                  {currentApps} / {limits.maxApps < 0 ? "Unlimited" : limits.maxApps}
                </span>
              </div>
              {limits.maxApps > 0 ? (
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      currentApps >= limits.maxApps ? "bg-amber-400" : "bg-cyan-400"
                    }`}
                    style={{ width: `${appUsagePercent}%` }}
                  />
                </div>
              ) : (
                <p className="text-xs text-emerald-400">Unrestricted application capacity</p>
              )}
              {limits.maxApps > 0 && currentApps >= limits.maxApps && (
                <p className="text-[11px] text-amber-300 mt-1.5">
                  Application limit reached. Upgrade below to add more applications.
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Max Users Assigned per App
              </p>
              <p className="text-lg font-bold text-white mt-1">
                {limits.maxUsersPerApp < 0 ? "Unlimited" : `${limits.maxUsersPerApp} Users`}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Enforced per application in User Directory
              </p>
            </div>
          </div>
        )}

        {/* Audience & Billing Cycle Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          {!user ? (
            <div className="inline-flex rounded-xl bg-slate-900 border border-white/10 p-1">
              <button
                type="button"
                onClick={() => setPlanAudience("ORGANIZATION")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  planAudience === "ORGANIZATION"
                    ? "bg-cyan-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Organization Plans
              </button>
              <button
                type="button"
                onClick={() => setPlanAudience("PERSONAL")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  planAudience === "PERSONAL"
                    ? "bg-cyan-400 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Individual Plans
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-cyan-300">
              <span>{isPersonalAccount ? "Individual Account Plans" : `Organization Plans (${companyName})`}</span>
            </div>
          )}

          <div className="inline-flex items-center gap-2 rounded-xl bg-slate-900 border border-white/10 p-1">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !annualBilling ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                annualBilling ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Annual (Save ~20%)
            </button>
          </div>
        </div>

        {/* Plan Cards */}
        <div
          className={`grid grid-cols-1 gap-5 ${
            plans.length === 4 ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"
          }`}
        >
          {plans.map((plan) => {
            const isCurrent = currentTier === plan.id;
            const price = annualBilling ? plan.annualPrice : plan.monthlyPrice;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 flex flex-col justify-between border transition-colors ${
                  plan.highlighted
                    ? "bg-slate-900/90 border-cyan-400/50"
                    : "bg-slate-900/60 border-white/10"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-cyan-300">
                      {plan.badge}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Current Plan
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-bold text-white">{plan.name}</h2>
                  <p className="text-xs text-slate-400 mt-1 min-h-[32px]">{plan.description}</p>

                  <div className="mt-4 pb-4 border-b border-white/10">
                    <span className="text-3xl font-extrabold text-white">${price}</span>
                    <span className="text-xs text-slate-400 ml-1">
                      {price === 0 ? "/ forever" : "/ month"}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-200 font-semibold">
                      <span>Max Applications</span>
                      <span className="text-cyan-300">
                        {plan.maxApps < 0 ? "Unlimited" : plan.maxApps}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-200 font-semibold">
                      <span>Users / Application</span>
                      <span className="text-cyan-300">
                        {plan.maxUsersPerApp < 0 ? "Unlimited" : plan.maxUsersPerApp}
                      </span>
                    </div>
                  </div>

                  <ul className="mt-4 space-y-2 text-xs text-slate-300">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <span className="text-cyan-400 font-bold">+</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => handleSelectPlan(plan)}
                  className={`mt-6 w-full py-2.5 rounded-xl text-xs font-bold transition-colors ${
                    isCurrent
                      ? "bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed"
                      : plan.highlighted
                      ? "bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer"
                      : "bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  }`}
                >
                  {isCurrent
                    ? "Active Plan"
                    : plan.id === "COMMUNITY"
                    ? "Switch to Base Plan"
                    : `Subscribe to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Unified Sandbox Checkout Modal */}
        {user && selectedPlan && (
          <SandboxCheckoutModal
            open={checkoutOpen}
            onClose={() => setCheckoutOpen(false)}
            plan={{
              id: selectedPlan.id,
              name: selectedPlan.name,
              maxApps: selectedPlan.maxApps,
              maxUsersPerApp: selectedPlan.maxUsersPerApp,
            }}
            totalAmount={getTotalAmount(selectedPlan, annualBilling)}
            annualBilling={annualBilling}
            userId={user.userId}
            userEmail={user.email}
            companyName={companyName}
            onSuccess={async (result) => {
              updateStoredUser({ subscriptionTier: selectedPlan.id });
              await loadTierData();
              recordAuditEvent({
                userId: user.userId,
                userEmail: user.email,
                company: companyName,
                category: "BILLING",
                actionType: result.paymentMethod.startsWith("CARD_SANDBOX")
                  ? "CARD_SANDBOX_PURCHASE"
                  : "SUBSCRIPTION_UPGRADED",
                severity: "INFO",
                targetResource: `Plan: ${selectedPlan.name}`,
                details: `Upgraded ${companyName} to ${selectedPlan.id} via ${result.paymentMethod} (${result.orderId}).`,
              });
            }}
          />
        )}
      </main>
    </div>
  );
}
