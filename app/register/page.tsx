"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { resendVerification, checkWorkspaceAvailability } from "@/lib/api";
import Footer from "@/app/partials/footer";
import { PasswordEntropyMeter } from "@/components/PasswordEntropyMeter";
import { PasswordToggleAdornment } from "@/components/PasswordToggleAdornment";
import { DemoCaptcha } from "@/components/DemoCaptcha";

export default function RegisterPage() {
  const { register, loading, error, setError } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accountType, setAccountType] = useState<"PERSONAL" | "ENTERPRISE">("ENTERPRISE");
  const role = accountType === "ENTERPRISE" ? "ADMIN" : "USER";
  const [company, setCompany] = useState("");
  const [companyManual, setCompanyManual] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [activationPending, setActivationPending] = useState<{ email: string } | null>(null);
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState("");
  const [resendOk, setResendOk] = useState(true);
  const [workspaceStatus, setWorkspaceStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [workspaceReason, setWorkspaceReason] = useState("");

  useEffect(() => {
    if (accountType !== "ENTERPRISE") {
      setWorkspaceStatus("idle");
      setWorkspaceReason("");
      return;
    }
    const clean = company.trim().toLowerCase();
    if (!clean) {
      setWorkspaceStatus("idle");
      setWorkspaceReason("");
      return;
    }
    setWorkspaceStatus("checking");
    const timer = setTimeout(async () => {
      const res = await checkWorkspaceAvailability(clean);
      setWorkspaceStatus(res.available ? "available" : "taken");
      setWorkspaceReason(res.reason || "");
    }, 350);
    return () => clearTimeout(timer);
  }, [accountType, company]);

  const PUBLIC_EMAIL_DOMAINS = new Set([
    "gmail.com",
    "googlemail.com",
    "yahoo.com",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "icloud.com",
    "me.com",
    "proton.me",
    "protonmail.com",
    "aol.com",
  ]);

  const detectCompany = (val: string): string => {
    if (!val.includes("@")) return "";
    const localPart = val.substring(0, val.indexOf("@")).toLowerCase();
    const domainPart = val.substring(val.indexOf("@") + 1).toLowerCase();
    if (localPart.includes("-")) {
      const candidate = localPart.substring(localPart.lastIndexOf("-") + 1).trim();
      if (candidate) return candidate;
    }
    if (localPart.includes("+")) {
      const candidate = localPart.substring(localPart.lastIndexOf("+") + 1).trim();
      if (candidate) return candidate;
    }
    if (PUBLIC_EMAIL_DOMAINS.has(domainPart)) {
      return "";
    }
    return domainPart;
  };

  const handleEmailChange = (val: string) => {
    setEmail(val);
    if (accountType === "ENTERPRISE" && !companyManual) {
      const detected = detectCompany(val);
      if (detected) setCompany(detected);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");
    setError(null);

    if (!fullName.trim()) {
      setValidationError("Full name is required.");
      return;
    }
    if (!email.trim()) {
      setValidationError("Email is required.");
      return;
    }
    if (!password) {
      setValidationError("Password is required.");
      return;
    }
    if (password.length < 8) {
      setValidationError("Password must be at least 8 characters long.");
      return;
    }
    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{}|;':",./<>?`~]/.test(password);
    if (!hasUpper || !hasLower || !hasDigit || !hasSpecial) {
      setValidationError("Password must include uppercase, lowercase, a number, and a special character.");
      return;
    }

    const isPersonal = accountType === "PERSONAL";
    const resolvedCompany = isPersonal
      ? "Personal"
      : (company.trim() || (email.includes("@") ? detectCompany(email) : ""));

    if (!isPersonal && !resolvedCompany) {
      setValidationError("Company workspace name is required for Enterprise Workspace accounts.");
      return;
    }

    if (!agreed) {
      setValidationError("Please agree to the Terms and Privacy Policy.");
      return;
    }

    if (!captchaVerified) {
      setValidationError("Please complete the human verification captcha.");
      return;
    }

    const res = await register({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
      role,
      company: resolvedCompany || undefined,
      newsletterSubscribed,
    });

    if (res.success) {
      setActivationPending({ email: email.trim() });
    }
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col justify-between selection:bg-cyan-400 selection:text-black font-sans antialiased">
      {/* Top Navigation Bar */}
      <header className="w-full max-w-[1600px] mx-auto px-6 sm:px-10 lg:px-16 pt-8 pb-6 flex items-center justify-between">
        <Link
          href="/"
          className="text-2xl font-bold tracking-wider text-[#38e1ff] hover:opacity-90 transition-opacity flex items-center gap-2.5 font-orbitron"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Sentinel Logo" className="w-8 h-8 rounded-lg object-contain" />
          <span>Sentinel</span>
        </Link>


        <nav className="flex items-center gap-7 sm:gap-10 text-xs sm:text-sm text-slate-300 font-medium">
          <Link href="/pricing" className="hover:text-white transition-colors">
            Pricing
          </Link>
          <Link href="/features" className="hover:text-white transition-colors">
            Features
          </Link>
          <Link href="/docs" className="hover:text-white transition-colors">
            API &amp; Docs
          </Link>
          <Link href="/faq" className="hover:text-white transition-colors">
            FAQ
          </Link>
          <Link href="/services" className="hover:text-white transition-colors">
            Services
          </Link>
        </nav>
      </header>

      {/* Main Registration Content */}
      <main className="flex-1 flex items-center justify-center w-full px-6 sm:px-10 lg:px-16 py-8 sm:py-14">
        <div className="w-full max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 xl:gap-20 items-center">
          
          {/* Left Column: Glowing Blue Hero Card with Stepper */}
          <div className="lg:col-span-6 w-full flex justify-center">
            <div
              className="relative w-full max-w-xl xl:max-w-2xl 2xl:max-w-3xl rounded-[36px] px-8 sm:px-14 pt-24 sm:pt-32 pb-14 overflow-hidden border border-blue-500/20 shadow-2xl flex flex-col justify-end min-h-[580px] lg:min-h-[660px] xl:min-h-[720px]"
              style={{
                background:
                  "radial-gradient(135% 85% at 50% 0%, #1e5bff 0%, #0d2875 36%, #061239 68%, #03081a 100%)",
              }}
            >
              {/* Top ambient soft radial glow */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-36 bg-blue-500/20 blur-3xl pointer-events-none rounded-full" />

              {/* Card Titles */}
              <div className="text-center mb-10 relative z-10">
                <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold text-white tracking-tight leading-tight">
                  Get Started with Us
                </h1>
                <p className="text-blue-200/80 text-xs sm:text-sm mt-3 font-normal leading-relaxed max-w-xs mx-auto">
                  Welcome to Sentinel - Choose Personal Identity or Enterprise Workspace.
                </p>
              </div>

              {/* Vertical Stepper Container */}
              <div className="w-full max-w-md xl:max-w-lg mx-auto flex flex-col items-center relative z-10">
                {/* Step 1 Pill */}
                <div className={`w-full rounded-2xl p-3.5 sm:p-4 flex items-center transition-all ${
                  !activationPending
                    ? "bg-white text-slate-900 shadow-xl shadow-black/20"
                    : "bg-[#0f172a]/70 border border-emerald-500/40 text-emerald-300"
                }`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 mr-4 ${
                    !activationPending ? "bg-black text-white" : "bg-emerald-500 text-slate-950"
                  }`}>
                    {!activationPending ? "1" : "OK"}
                  </div>
                  <span className={`text-sm font-bold ${!activationPending ? "text-slate-900" : "text-emerald-300"}`}>
                    Sign up your account
                  </span>
                </div>

                {/* Vertical Center Connector Line from 1 to 2 */}
                <div className="w-[1.5px] h-6 bg-blue-300/30 my-1"></div>

                {/* Step 2 Pill */}
                <div className={`w-full rounded-2xl p-3.5 sm:p-4 flex items-center transition-all ${
                  activationPending
                    ? "bg-white text-slate-900 shadow-xl shadow-black/20"
                    : "bg-[#0f172a]/70 border border-slate-700/50 text-slate-300"
                }`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 mr-4 ${
                    activationPending ? "bg-black text-white" : "bg-white text-slate-950"
                  }`}>
                    2
                  </div>
                  <span className={`text-sm font-medium ${activationPending ? "text-slate-900 font-bold" : "text-slate-300"}`}>
                    Verify your account
                  </span>
                </div>

                {/* Spacing gap between 2 and 3 */}
                <div className="h-3.5"></div>

                {/* Step 3 Pill (Inactive) */}
                <div className="w-full rounded-2xl p-3.5 sm:p-4 flex items-center bg-[#0f172a]/70 border border-slate-700/50 text-slate-300">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 mr-4 bg-white text-slate-950">
                    3
                  </div>
                  <span className="text-sm font-medium text-slate-300">
                    Set up your profile
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Sign Up Account Form Area */}
          <div className="lg:col-span-6 w-full max-w-xl xl:max-w-2xl mx-auto flex flex-col justify-center">
            {activationPending ? (
              <div className="bg-[#0d1522] border border-cyan-500/30 rounded-2xl p-6 sm:p-8 text-center shadow-[0_0_35px_rgba(56,225,255,0.1)]">
                <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto mb-5 text-cyan-400">
                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Check Your Email</h3>
                <p className="text-sm text-slate-300 leading-relaxed mb-4">
                  We have sent an activation link to:
                </p>
                <div className="py-2.5 px-4 bg-slate-900 border border-slate-700 rounded-xl font-mono text-cyan-300 text-sm font-semibold mb-6 break-all">
                  {activationPending.email}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed mb-6">
                  Please open your email inbox and click the activation button to verify your identity. If you do not see it within a minute, check your spam or promotions folder.
                </p>

                {resendStatus && (
                  <div className={`mb-4 p-3 rounded-xl border text-xs text-center ${resendOk ? "bg-emerald-950/60 border-emerald-500/30 text-emerald-300" : "bg-red-500/10 border-red-500/30 text-red-300"}`}>
                    {resendStatus}
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  <Link
                    href="/login"
                    className="w-full py-3.5 px-4 bg-[#3bf0ff] hover:bg-[#2fe0ef] text-slate-950 font-bold text-sm rounded-xl transition-all shadow-lg shadow-cyan-500/20 text-center block"
                  >
                    Proceed to Sign In
                  </Link>
                  <button
                    type="button"
                    disabled={resending}
                    onClick={async () => {
                      setResending(true);
                      setResendStatus("");
                      const r = await resendVerification(activationPending.email);
                      setResending(false);
                      setResendOk(r.success);
                      setResendStatus(`${r.message || (r.success ? "Activation email sent." : "Activation email could not be sent.")} (${new Date().toLocaleTimeString()})`);
                    }}
                    className="w-full py-3 px-4 bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {resending ? "Resending..." : "Resend Activation Email"}
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {/* Header Titles */}
                <div className="text-center mb-6">
              <h2 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                Sign up account
              </h2>
              <p className="text-slate-400 text-xs sm:text-sm leading-relaxed mt-2.5 max-w-sm mx-auto">
                Reclaim control of your data with confidence.
                <br />
                Secure, seamless, and built to empower you every step of the way.
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate>
              {/* Alert: Validation or API Error */}
              {(validationError || error) && (
                (() => {
                  const activeMsg = validationError || error || "";
                  const isDomainCollision = activeMsg.includes("already registered to an active organization") || activeMsg.includes("already claimed");
                  const adminEmailMatch = activeMsg.match(/at\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
                  const adminEmail = adminEmailMatch ? adminEmailMatch[1] : null;

                  if (isDomainCollision) {
                    return (
                      <div className="mb-5 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-2.5">
                        <div className="flex items-center gap-2 font-semibold text-amber-300">
                          <svg className="w-4 h-4 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <span>Enterprise Workspace Already Claimed</span>
                        </div>
                        <p className="leading-relaxed text-slate-300">
                          {activeMsg}
                        </p>
                        {adminEmail && (
                          <div className="pt-2 border-t border-amber-500/20 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-slate-400">IT Administrator:</span>
                            <a
                              href={`mailto:${adminEmail}?subject=${encodeURIComponent("Request Access to Sentinel Enterprise Workspace")}`}
                              className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 font-mono text-[11px] transition-colors inline-flex items-center gap-1.5"
                            >
                              <span>{adminEmail}</span>
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                              </svg>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                      <svg className="w-4 h-4 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                      <span>{activeMsg}</span>
                    </div>
                  );
                })()
              )}

              {/* Account Persona Selector */}
              <div className="mb-5">
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Account Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Enterprise Workspace Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountType("ENTERPRISE");
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      accountType === "ENTERPRISE"
                        ? "bg-blue-950/50 border-cyan-400 shadow-[0_0_15px_rgba(56,225,255,0.15)] ring-1 ring-cyan-400"
                        : "bg-[#131926] border-slate-700/60 hover:border-slate-600 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-bold ${accountType === "ENTERPRISE" ? "text-cyan-300" : "text-slate-300"}`}>
                        Enterprise Workspace
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 font-semibold">
                        Admin
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Corporate tenant with workforce compliance, CSV bulk roster onboarding, and SSO governance.
                    </p>
                  </button>

                  {/* Individual / Personal Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setAccountType("PERSONAL");
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      accountType === "PERSONAL"
                        ? "bg-purple-950/50 border-purple-400 shadow-[0_0_15px_rgba(192,132,252,0.15)] ring-1 ring-purple-400"
                        : "bg-[#131926] border-slate-700/60 hover:border-slate-600 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-bold ${accountType === "PERSONAL" ? "text-purple-300" : "text-slate-300"}`}>
                        Individual / Personal
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold">
                        User
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Personal identity with hardware 2FA token, biometric push, and personal security activity log.
                    </p>
                  </button>
                </div>
              </div>

              {/* Company Workspace Field */}
              {accountType === "ENTERPRISE" ? (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-medium text-slate-300">
                      Company Workspace <span className="text-cyan-400 font-bold">*</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {workspaceStatus === "checking" && (
                        <span className="text-[10px] text-slate-400">Checking...</span>
                      )}
                      {workspaceStatus === "available" && (
                        <span className="text-[10px] text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-medium">
                          Available
                        </span>
                      )}
                      {workspaceStatus === "taken" && (
                        <span className="text-[10px] text-rose-300 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 font-medium">
                          {workspaceReason || "Already registered"}
                        </span>
                      )}
                      {company && (
                        <span className="text-[10px] text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20 font-mono">
                          @{company}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative flex items-center bg-[#131926] border border-slate-700/60 rounded-xl px-4 py-3.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                    <svg className="w-5 h-5 text-slate-400 mr-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    <input
                      type="text"
                      value={company}
                      onChange={(e) => {
                        setCompany(e.target.value.toLowerCase());
                        setCompanyManual(true);
                      }}
                      placeholder="e.g. acme, companynamexx"
                      className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-500"
                      required
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Tenant isolation boundary: you will only manage users within this company workspace.
                  </p>
                </div>
              ) : null}

              {/* Full Name Input Field */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Full Name
                </label>
                <div className="relative flex items-center bg-[#131926] border border-slate-700/60 rounded-xl px-4 py-3.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                  <svg
                    className="w-5 h-5 text-slate-400 mr-3 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-500"
                  />
                </div>
              </div>

              {/* Email Input Field */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Email
                </label>
                <div className="relative flex items-center bg-[#131926] border border-slate-700/60 rounded-xl px-4 py-3.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                  <svg
                    className="w-5 h-5 text-slate-400 mr-3 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="Enter your email (e.g. alex@company.com)"
                    className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-500"
                  />
                </div>
                {(() => {
                  if (accountType !== "ENTERPRISE" || !email.includes("@") || !company.trim()) return null;
                  const atIdx = email.indexOf("@");
                  const local = email.slice(0, atIdx).trim();
                  const domain = email.slice(atIdx + 1).trim();
                  const slug = company.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "");
                  if (!local || !domain || !slug || local.includes("+")) return null;
                  const aliasEmail = `${local}+${slug}@${domain}`;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setCompanyManual(true);
                        setEmail(aliasEmail);
                      }}
                      className="mt-2 text-left text-[11px] text-cyan-300 hover:text-cyan-200 underline cursor-pointer block"
                    >
                      Use workspace alias: {aliasEmail} (delivers to {email.trim()})
                    </button>
                  );
                })()}
              </div>

              {/* Password Input Field */}
              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Password
                </label>
                <div className="relative flex items-center bg-[#131926] border border-slate-700/60 rounded-xl px-4 py-3.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                  <svg
                    className="w-5 h-5 text-slate-400 mr-3 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.6"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password (min. 8 characters)"
                    className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-500 pr-2"
                  />
                  <PasswordToggleAdornment
                    show={showPassword}
                    onToggle={() => setShowPassword((prev) => !prev)}
                  />
                </div>
                {password && (
                  <>
                    <PasswordEntropyMeter password={password} />
                    <div className="mt-2 p-2.5 rounded-lg bg-slate-900/60 border border-slate-700/60 text-[11px] space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${password.length >= 8 ? "bg-emerald-400" : "bg-slate-600"}`}></span>
                        <span className={password.length >= 8 ? "text-emerald-300 font-medium" : "text-slate-400"}>At least 8 characters</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${/[A-Z]/.test(password) && /[a-z]/.test(password) ? "bg-emerald-400" : "bg-slate-600"}`}></span>
                        <span className={/[A-Z]/.test(password) && /[a-z]/.test(password) ? "text-emerald-300 font-medium" : "text-slate-400"}>Uppercase and lowercase letters</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${/[0-9]/.test(password) ? "bg-emerald-400" : "bg-slate-600"}`}></span>
                        <span className={/[0-9]/.test(password) ? "text-emerald-300 font-medium" : "text-slate-400"}>At least one numeric digit</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${/[!@#$%^&*()_+\-=\[\]{}|;':",./<>?`~]/.test(password) ? "bg-emerald-400" : "bg-slate-600"}`}></span>
                        <span className={/[!@#$%^&*()_+\-=\[\]{}|;':",./<>?`~]/.test(password) ? "text-emerald-300 font-medium" : "text-slate-400"}>At least one special symbol (!@#$%...)</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Terms and Privacy Policy Checkbox */}
              <div className="flex items-center gap-2.5 mt-2 mb-3 cursor-pointer">
                <input
                  type="checkbox"
                  id="agreeTerms"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 bg-[#131926] text-cyan-400 accent-cyan-400 cursor-pointer"
                />
                <label
                  htmlFor="agreeTerms"
                  className="text-xs text-slate-400 cursor-pointer select-none"
                >
                  I agree to the{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="text-[#38e1ff] hover:underline font-medium"
                  >
                    Terms and Privacy Policy
                  </Link>
                </label>
              </div>

              {/* Newsletter Opt-In Checkbox */}
              <div className="flex items-center gap-2.5 mb-6 cursor-pointer">
                <input
                  type="checkbox"
                  id="newsletterSubscribed"
                  checked={newsletterSubscribed}
                  onChange={(e) => setNewsletterSubscribed(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 bg-[#131926] text-cyan-400 accent-cyan-400 cursor-pointer"
                />
                <label
                  htmlFor="newsletterSubscribed"
                  className="text-xs text-slate-400 cursor-pointer select-none"
                >
                  Agree to Sentinel newsletter &amp; email updates
                </label>
              </div>

              <DemoCaptcha verified={captchaVerified} onVerifyChange={setCaptchaVerified} />

              {/* Continue Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 bg-[#3bf0ff] hover:bg-[#2fe0ef] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-sm rounded-xl transition-all shadow-lg shadow-cyan-500/20 cursor-pointer flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-slate-950" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Creating account...</span>
                  </>
                ) : (
                  <span>Continue</span>
                )}
              </button>
            </form>

              {/* Login link & Standard user guidance */}
              <div className="mt-6 text-center space-y-2">
                <p className="text-xs sm:text-sm text-slate-400">
                  Already have an account?{" "}
                  <Link href="/login" className="text-blue-500 hover:text-blue-400 font-medium">
                    Login
                  </Link>
                </p>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                  Standard employees or members: Account creation is managed by your tenant administrator. Contact your company IT admin for credentials.
                </p>
              </div>
            </div>
          )}
          </div>
          </div>
        </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
