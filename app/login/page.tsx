"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useMfa } from "@/hooks/useMfa";
import { saveSession, getStoredSession, clearSession } from "@/lib/session";
import {
  checkClientAccess,
  fetchUserServices,
  getMfaChallengeStatus,
  initiateMfaChallenge,
  launchUserService,
  loginWithGoogle,
  logoutSession,
  resendVerification,
  sendEmailOtp,
  validateSsoSession,
} from "@/lib/api";
import { User } from "@/types/auth";
import Footer from "@/app/partials/footer";
import { PasswordToggleAdornment } from "@/components/PasswordToggleAdornment";
import { DemoCaptcha } from "@/components/DemoCaptcha";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#030712] text-white flex items-center justify-center">Loading Sentinel Security Gateway...</div>}>
      <LoginPageContent />
    </Suspense>
  );
}

const CLIENT_REDIRECT_REGISTRY: Record<string, { name: string; localUrl: string; prodUrl: string }> = {
  fintech_payroll: { name: "FinTech Payroll Portal", localUrl: "http://localhost:3002", prodUrl: "https://demo-apps-sfjl.vercel.app" },
  "fintech-payroll": { name: "FinTech Payroll Portal", localUrl: "http://localhost:3002", prodUrl: "https://demo-apps-sfjl.vercel.app" },
  acme_hr: { name: "Acme HR Portal", localUrl: "http://localhost:3001", prodUrl: "https://demo-apps-blue.vercel.app" },
  "acme-hr": { name: "Acme HR Portal", localUrl: "http://localhost:3001", prodUrl: "https://demo-apps-blue.vercel.app" },
  devops_incident: { name: "DevOps Incident Command", localUrl: "http://localhost:3003", prodUrl: "https://demo-apps-fjk5.vercel.app" },
  "devops-incident": { name: "DevOps Incident Command", localUrl: "http://localhost:3003", prodUrl: "https://demo-apps-fjk5.vercel.app" },
  devops: { name: "DevOps Incident Command", localUrl: "http://localhost:3003", prodUrl: "https://demo-apps-fjk5.vercel.app" },
  nexus_ops: { name: "Nexus Ops Portal", localUrl: "http://localhost:3003", prodUrl: "https://demo-apps-fjk5.vercel.app" },
};

function resolveClientRedirect(clientId: string | null, rawRedirect: string | null): string {
  if (rawRedirect && rawRedirect.trim().length > 0) {
    try {
      const parsed = new URL(rawRedirect.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return "";
    }
    return "";
  }
  if (!clientId) return "";
  const key = clientId.toLowerCase();
  const config = CLIENT_REDIRECT_REGISTRY[key];
  if (!config) return "";
  const isLocal = typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  return isLocal ? config.localUrl : config.prodUrl;
}

function isTechnicalLabel(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed.includes("://") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("_") ||
    /\.(app|com|net|org|io)$/i.test(trimmed)
  );
}

function getFriendlyAppName(
  rawAppName: string | null,
  registeredClient?: { name: string },
  redirectUri?: string
): string {
  if (rawAppName && rawAppName.trim() && !isTechnicalLabel(rawAppName)) {
    return rawAppName.trim();
  }
  if (registeredClient?.name) {
    return registeredClient.name;
  }
  if (redirectUri) {
    const lower = redirectUri.toLowerCase();
    if (lower.includes("demo-apps-blue") || lower.includes(":3001")) return "Acme HR Portal";
    if (lower.includes("demo-apps-sfjl") || lower.includes(":3002")) return "FinTech Payroll Portal";
    if (lower.includes("demo-apps-fjk5") || lower.includes(":3003")) return "DevOps Incident Command";
    if (lower.includes("facebook.com")) return "Facebook";
    if (lower.includes("github.com")) return "GitHub";
    if (lower.includes("google.com")) return "Google";
    try {
      const u = new URL(redirectUri.startsWith("http") ? redirectUri : `https://${redirectUri}`);
      return u.hostname.replace(/^www\./i, "");
    } catch {}
  }
  return "";
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirectUri = searchParams.get("redirect_uri") || searchParams.get("redirectUrl") || searchParams.get("redirectUri");
  const clientId = searchParams.get("client_id") || searchParams.get("clientId");
  const registeredClient = clientId ? CLIENT_REDIRECT_REGISTRY[clientId.toLowerCase()] : undefined;
  const redirectUri = resolveClientRedirect(clientId, rawRedirectUri);
  const appName = getFriendlyAppName(
    searchParams.get("app_name") || searchParams.get("appName"),
    registeredClient,
    redirectUri
  );
  const state = searchParams.get("state");
  const paramEmail = searchParams.get("email") || searchParams.get("ssoEmail") || "";
  const rawPostLoginRedirect = searchParams.get("redirect");
  const postLoginRedirect =
    rawPostLoginRedirect && rawPostLoginRedirect.startsWith("/") && !rawPostLoginRedirect.startsWith("//")
      ? rawPostLoginRedirect
      : "";
  const isExtApprove = searchParams.get("sentinel_ext_approve") === "1";
  const serviceIdParam = searchParams.get("service_id") || searchParams.get("serviceId");
  const isVaultParam = searchParams.get("is_vault") === "1";
  const sourceTabIdParam = searchParams.get("source_tab_id");
  const [inactivityNotice, setInactivityNotice] = useState<string | null>(null);
  const [stepUpForExtension, setStepUpForExtension] = useState(false);
  const [extHandoffSuccess, setExtHandoffSuccess] = useState<{
    appName: string;
    destination: string;
  } | null>(null);

  useEffect(() => {
    const reason = searchParams.get("reason");
    const errParam = searchParams.get("error");
    if (reason === "inactivity_timeout") {
      setInactivityNotice(
        "Your IAM session has automatically expired due to 15 minutes of inactivity. Please sign in again to continue."
      );
    } else if (errParam === "session_terminated") {
      setInactivityNotice(
        "Your session was terminated or expired. Please sign in again to continue."
      );
    } else if (errParam === "account_purged") {
      setInactivityNotice(
        "Your previous session is no longer valid. Please sign in again."
      );
    }
    if ((reason || errParam) && typeof window !== "undefined" && window.history?.replaceState) {
      const url = new URL(window.location.href);
      url.searchParams.delete("reason");
      url.searchParams.delete("error");
      window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : ""));
    }
  }, [searchParams]);

  const { login, loading: authLoading, error: authError, setError: setAuthError } = useAuth();
  const { verifyLogin, verifyRecovery, loading: mfaLoading, error: mfaError, setError: setMfaError } = useMfa();

  const [existingUser, setExistingUser] = useState<User | null>(null);
  const [clientAccessDenied, setClientAccessDenied] = useState<string | null>(null);
  const [checkingClientAccess, setCheckingClientAccess] = useState(false);

  const impersonateToken = searchParams.get("impersonate_token");
  const [impersonating, setImpersonating] = useState(false);
  const [impersonateError, setImpersonateError] = useState<string | null>(null);

  useEffect(() => {
    if (!impersonateToken) return;

    let cancelled = false;
    const runImpersonation = async () => {
      setImpersonating(true);
      setImpersonateError(null);
      try {
        const res = await validateSsoSession(undefined, impersonateToken);
        if (cancelled) return;
        if (res.success && res.userId && res.email) {
          const u: User = {
            userId: res.userId,
            email: res.email,
            fullName: res.fullName || res.email.split("@")[0],
            role: (res.role as any) || "USER",
            company: res.company || "",
            subscriptionTier: res.subscriptionTier,
            mfaEnabled: Boolean(res.mfaEnabled),
          };
          saveSession(u, impersonateToken);
          try {
            localStorage.setItem(
              "sentinel_impersonated_session",
              JSON.stringify({
                impersonated: true,
                targetEmail: res.email,
                targetUserId: res.userId,
                token: impersonateToken,
                timestamp: Date.now(),
              })
            );
          } catch {}

          if (redirectUri) {
            const sep = redirectUri.includes("?") ? "&" : "?";
            const targetUrl = `${redirectUri}${sep}ssoUserId=${res.userId}&ssoUserEmail=${encodeURIComponent(res.email)}&ssoToken=${impersonateToken}${state ? `&state=${encodeURIComponent(state)}` : ""}`;
            window.location.href = targetUrl;
          } else {
            router.push("/dashboard?impersonated=true");
          }
        } else {
          setImpersonateError(res.message || "Failed to validate root impersonation token.");
          setImpersonating(false);
        }
      } catch (err: any) {
        if (cancelled) return;
        setImpersonateError(err?.message || "Network error validating impersonation token.");
        setImpersonating(false);
      }
    };

    runImpersonation();
    return () => {
      cancelled = true;
    };
  }, [impersonateToken, redirectUri, state, router]);

  useEffect(() => {
    const handleGetSession = () => {
      const stored = getStoredSession();
      window.dispatchEvent(
        new CustomEvent("SENTINEL_SESSION_RESPONSE", {
          detail: {
            isLoggedIn: Boolean(stored?.user),
            user: stored?.user || null,
            token: stored?.token,
          },
        })
      );
    };
    window.addEventListener("SENTINEL_GET_SESSION", handleGetSession);
    handleGetSession();
    return () => {
      window.removeEventListener("SENTINEL_GET_SESSION", handleGetSession);
    };
  }, []);

  useEffect(() => {
    const session = getStoredSession();
    if (!session || !session.user) return;

    setExistingUser(session.user);
    if (!redirectUri && !clientId) return;

    let cancelled = false;
    setCheckingClientAccess(true);
    setClientAccessDenied(null);

    checkClientAccess({
      userId: session.user.userId,
      ssoToken: session.token,
      clientId: clientId || undefined,
      redirectUri: redirectUri || undefined,
      appName: appName || undefined,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.sessionValid === false) {
          clearSession();
          setExistingUser(null);
          return;
        }
        if (!res.allowed) {
          setClientAccessDenied(
            res.message ||
              `You don't have permission to open ${appName || "this application"}. Please ask your administrator if you need access.`
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingClientAccess(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [redirectUri, clientId, appName]);

  const handleSuccessfulHandoff = async (
    userId: number,
    userEmail: string,
    ssoToken?: string,
    mfaProof?: { challengeId?: number; code?: string; freshSessionToken?: string }
  ) => {
    if (rememberMe && userEmail) {
      try {
        localStorage.setItem("sentinel_remembered_email", userEmail.trim());
      } catch {}
    } else {
      try {
        localStorage.removeItem("sentinel_remembered_email");
      } catch {}
    }

    if (redirectUri || clientId) {
      setCheckingClientAccess(true);
      setClientAccessDenied(null);
      const effectiveToken = ssoToken || getStoredSession()?.token;
      const accessRes = await checkClientAccess({
        userId,
        ssoToken: effectiveToken,
        clientId: clientId || undefined,
        redirectUri: redirectUri || undefined,
        appName: appName || undefined,
      });
      setCheckingClientAccess(false);

      if (!accessRes.allowed) {
        const stored = getStoredSession();
        if (stored?.user) {
          setExistingUser(stored.user);
        }
        setMfaChallenge(null);
        setClientAccessDenied(
          accessRes.message ||
            `You don't have permission to open ${appName || "this application"}. Please ask your administrator if you need access.`
        );
        return;
      }
    }

    const isExternalHandoff = Boolean(
      redirectUri || clientId || isExtApprove || serviceIdParam || isVaultParam
    );
    if (isExternalHandoff && !mfaProof) {
      const storedUser = getStoredSession()?.user || existingUser;
      const requiresStepUpMfa = Boolean(storedUser?.mfaEnabled ?? true);

      if (requiresStepUpMfa) {
        setCheckingClientAccess(true);
        const chRes = await initiateMfaChallenge(
          userId,
          userEmail,
          `${appName || "Application"} Login`
        );
        setCheckingClientAccess(false);

        if (chRes.success && chRes.data) {
          setStepUpForExtension(true);
          setExistingUser(null);
          setMfaChallenge({
            required: true,
            userId,
            email: userEmail,
            fullName: storedUser?.fullName,
            role: storedUser?.role,
            company: storedUser?.company,
            challengeId: chRes.data.challengeId,
            matchCode: chRes.data.matchCode,
          });
          setMfaMode(chRes.data.matchCode ? "push" : "totp");
          return;
        }
      }
    }

    // Extension in-site popup / Vault service approval handoff
    if (isExtApprove || serviceIdParam || isVaultParam) {
      let resolvedServiceId: number | null =
        serviceIdParam && !Number.isNaN(Number(serviceIdParam)) ? Number(serviceIdParam) : null;

      try {
        const userServices = await fetchUserServices(userId);
        if (Array.isArray(userServices) && userServices.length > 0) {
          const byId = resolvedServiceId
            ? userServices.find((s) => Number(s.id) === resolvedServiceId)
            : undefined;
          if (byId) {
            resolvedServiceId = Number(byId.id);
          } else {
            const normTarget = (redirectUri || "").toLowerCase();
            const matched = userServices.find((s) => {
              if (clientId && s.clientId && s.clientId.toLowerCase() === clientId.toLowerCase()) {
                return true;
              }
              if (appName && s.name && s.name.toLowerCase() === appName.toLowerCase()) {
                return true;
              }
              if (normTarget && s.loginUrl) {
                const sUrlLower = s.loginUrl.toLowerCase();
                if (
                  (normTarget.includes(":3001") || normTarget.includes("demo-apps-blue")) &&
                  (sUrlLower.includes(":3001") || sUrlLower.includes("demo-apps-blue"))
                ) {
                  return true;
                }
                if (
                  (normTarget.includes(":3002") || normTarget.includes("demo-apps-sfjl")) &&
                  (sUrlLower.includes(":3002") || sUrlLower.includes("demo-apps-sfjl"))
                ) {
                  return true;
                }
                if (
                  (normTarget.includes(":3003") || normTarget.includes("demo-apps-fjk5")) &&
                  (sUrlLower.includes(":3003") || sUrlLower.includes("demo-apps-fjk5"))
                ) {
                  return true;
                }
                try {
                  const u1 = new URL(normTarget.startsWith("http") ? normTarget : `https://${normTarget}`);
                  const u2 = new URL(s.loginUrl.startsWith("http") ? s.loginUrl : `https://${s.loginUrl}`);
                  const h1 = u1.hostname.replace(/^www\./i, "");
                  const h2 = u2.hostname.replace(/^www\./i, "");
                  return h1 === h2 || h1.endsWith("." + h2) || h2.endsWith("." + h1);
                } catch {}
              }
              return false;
            });
            resolvedServiceId = matched?.id ? Number(matched.id) : resolvedServiceId;
          }
        }
      } catch {}

      if (resolvedServiceId) {
        setCheckingClientAccess(true);
        const launchRes = await launchUserService(resolvedServiceId, {
          userId,
          ssoToken: mfaProof?.freshSessionToken || ssoToken || getStoredSession()?.token,
          ...(mfaProof?.challengeId ? { challengeId: mfaProof.challengeId } : {}),
          ...(mfaProof?.code ? { code: mfaProof.code } : {}),
        });
        setCheckingClientAccess(false);

        if (!launchRes.success) {
          setValidationError(launchRes.message || "Could not authorize service launch.");
          return;
        }

        const isVaultLaunch = Boolean(launchRes.data?.isVault || isVaultParam);
        const resolvedAppName = appName || launchRes.data?.service?.name || "Application";
        const resolvedDest = redirectUri || launchRes.data?.redirectUrl || "";

        if (isVaultLaunch && launchRes.data?.vaultPassword) {
          setStepUpForExtension(false);
          setMfaChallenge(null);
          let vaultHandled = false;
          const onVaultResult = (ev: Event) => {
            const detail = (ev as CustomEvent)?.detail;
            window.removeEventListener("SENTINEL_VAULT_LAUNCH_RESULT", onVaultResult);
            vaultHandled = true;
            if (detail?.success) {
              setExtHandoffSuccess({
                appName: resolvedAppName,
                destination: resolvedDest,
              });
            } else {
              setValidationError(detail?.message || "Extension could not inject credentials into the target tab.");
            }
          };
          window.addEventListener("SENTINEL_VAULT_LAUNCH_RESULT", onVaultResult);
          window.dispatchEvent(
            new CustomEvent("SENTINEL_VAULT_LAUNCH", {
              detail: {
                destination: resolvedDest,
                username: launchRes.data.vaultUsername || userEmail,
                password: launchRes.data.vaultPassword,
                appName: resolvedAppName,
                sourceTabId: sourceTabIdParam ? Number(sourceTabIdParam) : undefined,
                closeApprovalTab: Boolean(sourceTabIdParam),
              },
            })
          );
          setTimeout(() => {
            window.removeEventListener("SENTINEL_VAULT_LAUNCH_RESULT", onVaultResult);
            if (!vaultHandled) {
              setExtHandoffSuccess({
                appName: resolvedAppName,
                destination: resolvedDest,
              });
            }
          }, 1500);
          return;
        }

        if (resolvedDest) {
          const sep = resolvedDest.includes("?") ? "&" : "?";
          const token = launchRes.data?.ssoToken || ssoToken;
          if (!token) {
            setValidationError("Unable to issue a verified SSO session token. Please sign in again.");
            return;
          }
          const targetUrl = `${resolvedDest}${sep}ssoUserId=${userId}&ssoUserEmail=${encodeURIComponent(userEmail)}&ssoToken=${encodeURIComponent(token)}${state ? `&state=${encodeURIComponent(state)}` : ""}`;

          if (sourceTabIdParam) {
            setStepUpForExtension(false);
            setMfaChallenge(null);
            setExtHandoffSuccess({
              appName: resolvedAppName,
              destination: targetUrl,
            });
            let handledByExtension = false;
            const onSsoResult = (ev: Event) => {
              if ((ev as CustomEvent)?.detail?.success) {
                handledByExtension = true;
              }
              window.removeEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
            };
            window.addEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
            window.dispatchEvent(
              new CustomEvent("SENTINEL_SSO_REDIRECT", {
                detail: {
                  destination: targetUrl,
                  sourceTabId: Number(sourceTabIdParam),
                  closeApprovalTab: true,
                },
              })
            );
            setTimeout(() => {
              window.removeEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
              if (!handledByExtension) {
                window.location.href = targetUrl;
              }
            }, 900);
            return;
          }

          window.location.href = targetUrl;
          return;
        }
      } else if (stepUpForExtension && mfaProof?.code) {
        const verifyRes = await verifyLogin(userId, userEmail, mfaProof.code);
        if (!verifyRes.success) {
          setValidationError(verifyRes.message || "Invalid verification code.");
          return;
        }
      }
    }

    if (redirectUri) {
      if (!ssoToken) {
        setValidationError("Missing verified SSO session token. Please sign in again.");
        return;
      }
      const sep = redirectUri.includes("?") ? "&" : "?";
      const targetUrl = `${redirectUri}${sep}ssoUserId=${userId}&ssoUserEmail=${encodeURIComponent(userEmail)}&ssoToken=${encodeURIComponent(ssoToken)}${state ? `&state=${encodeURIComponent(state)}` : ""}`;
      if (sourceTabIdParam) {
        setExtHandoffSuccess({
          appName: appName || "Application",
          destination: targetUrl,
        });
        let handledByExtension = false;
        const onSsoResult = (ev: Event) => {
          if ((ev as CustomEvent)?.detail?.success) {
            handledByExtension = true;
          }
          window.removeEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
        };
        window.addEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
        window.dispatchEvent(
          new CustomEvent("SENTINEL_SSO_REDIRECT", {
            detail: {
              destination: targetUrl,
              sourceTabId: Number(sourceTabIdParam),
              closeApprovalTab: true,
            },
          })
        );
        setTimeout(() => {
          window.removeEventListener("SENTINEL_SSO_REDIRECT_RESULT", onSsoResult);
          if (!handledByExtension) {
            window.location.href = targetUrl;
          }
        }, 900);
        return;
      }
      window.location.href = targetUrl;
    } else {
      router.push(postLoginRedirect || "/dashboard");
    }
  };

  const handleLogoutAndSwitch = async () => {
    await logoutSession();
    clearSession();
    setExistingUser(null);
    setClientAccessDenied(null);
    setCheckingClientAccess(false);
    setEmail("");
    setPassword("");
    setShowPassword(false);
    setValidationError("");
    setAuthError(null);
    setMfaChallenge(null);
    setMfaMode("push");
  };

  const [email, setEmail] = useState(paramEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [validationError, setValidationError] = useState("");

  // Restore remembered email on mount if previously saved (unless paramEmail passed)
  useEffect(() => {
    if (paramEmail) {
      setEmail(paramEmail);
      return;
    }
    try {
      const savedEmail = localStorage.getItem("sentinel_remembered_email");
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {}
  }, [paramEmail]);

  // MFA Challenge State
  const [mfaChallenge, setMfaChallenge] = useState<{
    required: boolean;
    userId?: number;
    email?: string;
    fullName?: string;
    role?: string;
    company?: string;
    challengeId?: number;
    matchCode?: string;
    preferredMfaMethod?: string;
  } | null>(null);
  const [mfaMode, setMfaMode] = useState<"push" | "totp" | "email" | "recovery">("push");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [emailOtpLoading, setEmailOtpLoading] = useState(false);
  const [emailOtpNotice, setEmailOtpNotice] = useState("");
  const [emailOtpCooldown, setEmailOtpCooldown] = useState(0);
  const [networkWait, setNetworkWait] = useState(false);
  const [mfaNetworkWait, setMfaNetworkWait] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleTokenInput, setGoogleTokenInput] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMsg, setResendMsg] = useState("");
  const [resendOk, setResendOk] = useState(true);

  // Initialize Google Identity Services if client ID is configured
  useEffect(() => {
    if (typeof window === "undefined") return;
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    if (!document.getElementById("google-gsi-client")) {
      const script = document.createElement("script");
      script.id = "google-gsi-client";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if ((window as any).google?.accounts?.id) {
          (window as any).google.accounts.id.initialize({
            client_id: clientId,
            callback: (resp: any) => {
              if (resp?.credential) {
                executeGoogleAuth(resp.credential);
              }
            },
          });
        }
      };
      document.body.appendChild(script);
    }
  }, []);

  // Polling for mobile push approval resolution
  useEffect(() => {
    if (emailOtpCooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailOtpCooldown]);

  const handleSendEmailOtp = async () => {
    if (!mfaChallenge?.userId && !mfaChallenge?.email) return;
    setEmailOtpLoading(true);
    setEmailOtpNotice("");
    setValidationError("");
    setMfaError(null);
    const res = await sendEmailOtp(mfaChallenge.userId, mfaChallenge.email);
    setEmailOtpLoading(false);
    if (res.success) {
      setEmailOtpNotice(res.message || "A 6-digit verification code was dispatched to your email address.");
      setMfaMode("email");
      setEmailOtpCooldown(30);
    } else {
      setMfaError(res.message || "Failed to dispatch verification code.");
    }
  };

  const handleRestartPushChallenge = async () => {
    if (!mfaChallenge) return;
    setValidationError("");
    setMfaError(null);
    const origin = appName ? `${appName} Login` : "Sentinel Web Portal";
    const res = await initiateMfaChallenge(mfaChallenge.userId, mfaChallenge.email || email.trim(), origin);
    if (res.success && res.data?.challengeId) {
      setMfaChallenge((prev) =>
        prev
          ? {
              ...prev,
              challengeId: res.data!.challengeId,
              matchCode: res.data!.matchCode,
            }
          : prev
      );
      setMfaMode("push");
    } else {
      setValidationError(res.message || "Unable to initiate a new push challenge.");
    }
  };

  useEffect(() => {
    if (!mfaChallenge?.challengeId || mfaMode !== "push") return;

    let active = true;
    const interval = setInterval(async () => {
      try {
        const res = await getMfaChallengeStatus(mfaChallenge.challengeId!);
        if (!active) return;
        if (res.success && res.data) {
          if (res.data.status === "APPROVED") {
            clearInterval(interval);
            const finalUserId = res.data.userId || mfaChallenge.userId;
            if (!finalUserId) {
              setValidationError("Unable to resolve approved user session. Please sign in again.");
              return;
            }
            const finalEmail = res.data.email || mfaChallenge.email || email.trim();
            const resolvedFullName = res.data.fullName || mfaChallenge?.fullName || "";
            const resolvedRole = (res.data.role || mfaChallenge?.role || "USER") as any;
            const resolvedCompany = res.data.company || mfaChallenge?.company || "";
            const d = res.data as any;
            saveSession({
              userId: finalUserId,
              email: finalEmail,
              fullName: resolvedFullName,
              role: resolvedRole,
              company: resolvedCompany,
              subscriptionTier: d.subscriptionTier,
              profilePicture: d.profilePicture,
              preferredMfaMethod: d.preferredMfaMethod,
              mfaEnabled: true,
              passwordResetRequired: res.data.passwordResetRequired,
            }, res.data.ssoToken);
            handleSuccessfulHandoff(finalUserId, finalEmail, res.data.ssoToken, {
              challengeId: mfaChallenge.challengeId,
            });
          } else if (res.data.status === "DENIED") {
            clearInterval(interval);
            setValidationError("Login request was denied from your mobile device.");
            setMfaMode("totp");
          } else if (res.data.status === "EXPIRED") {
            clearInterval(interval);
            setValidationError("Push challenge expired. Please enter your 6-digit TOTP code.");
            setMfaMode("totp");
          }
        }
      } catch {
        // Keep polling on network blips
      }
    }, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [mfaChallenge?.challengeId, mfaMode]);

  const handleLoginSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setValidationError("");
    setAuthError(null);
    setNetworkWait(false);

    if (!email.trim()) {
      setValidationError("Please enter your email address.");
      return;
    }
    if (!password) {
      setValidationError("Please enter your password.");
      return;
    }
    if (!captchaVerified) {
      setValidationError("Please complete the human verification captcha.");
      return;
    }

    const delayTimer = setTimeout(() => {
      setNetworkWait(true);
    }, 2500);

    try {
      const res = await login({
        email: email.trim(),
        password,
        newsletterSubscribed,
      });

      if (res.success && res.userId) {
        if (res.mfaEnrollmentRequired) {
          saveSession({
            userId: res.userId,
            email: res.email || email.trim(),
            fullName: res.fullName || "",
            role: (res.role as any) || "USER",
            company: res.company || "",
            subscriptionTier: res.subscriptionTier,
            mfaEnabled: false,
            passwordResetRequired: res.passwordResetRequired,
            profilePicture: res.profilePicture,
            preferredMfaMethod: res.preferredMfaMethod,
          }, res.ssoToken);
          router.push("/dashboard?setup_mfa=required");
          return;
        }

        if (res.mfaEnabled || res.mfaRequired) {
          setMfaChallenge({
            required: true,
            userId: res.userId,
            email: res.email || email.trim(),
            fullName: res.fullName,
            role: res.role,
            company: res.company,
            challengeId: res.challengeId,
            matchCode: res.matchCode,
            preferredMfaMethod: res.preferredMfaMethod,
          });
          if (res.preferredMfaMethod === "EMAIL") {
            setMfaMode("email");
            setEmailOtpNotice(`A 6-digit verification code was dispatched to ${res.email || email.trim()}.`);
            setEmailOtpCooldown(30);
          } else {
            setMfaMode(res.challengeId ? "push" : "totp");
          }
        } else {
          saveSession({
            userId: res.userId,
            email: res.email || email.trim(),
            fullName: res.fullName || "",
            role: (res.role as any) || "USER",
            company: res.company || "",
            subscriptionTier: res.subscriptionTier,
            mfaEnabled: false,
            passwordResetRequired: res.passwordResetRequired,
            profilePicture: res.profilePicture,
            preferredMfaMethod: res.preferredMfaMethod,
          }, res.ssoToken);
          handleSuccessfulHandoff(res.userId, res.email || email.trim(), res.ssoToken);
        }
      }
    } finally {
      clearTimeout(delayTimer);
      setNetworkWait(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");
    setMfaError(null);
    setMfaNetworkWait(false);

    if (!totpCode.trim()) {
      setValidationError("Please enter the 6-digit authenticator code.");
      return;
    }

    const cleanCode = totpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setValidationError("Code must be exactly 6 digits.");
      return;
    }

    const delayTimer = setTimeout(() => {
      setMfaNetworkWait(true);
    }, 2500);

    try {
      if (stepUpForExtension && mfaChallenge?.userId && mfaChallenge?.email) {
        if (isExtApprove || serviceIdParam || isVaultParam) {
          await handleSuccessfulHandoff(
            mfaChallenge.userId,
            mfaChallenge.email,
            getStoredSession()?.token,
            { code: cleanCode }
          );
          return;
        }
        const res = await verifyLogin(
          mfaChallenge.userId,
          mfaChallenge.email,
          cleanCode
        );
        if (res.success) {
          const finalUserId = res.userId || mfaChallenge.userId;
          const finalEmail = res.email || mfaChallenge.email;
          saveSession({
            userId: finalUserId,
            email: finalEmail,
            fullName: res.fullName || mfaChallenge.fullName || "",
            role: (res.role || mfaChallenge.role || "USER") as any,
            company: res.company || mfaChallenge.company || "",
            subscriptionTier: res.subscriptionTier,
            profilePicture: res.profilePicture,
            preferredMfaMethod: res.preferredMfaMethod,
            mfaEnabled: true,
            passwordResetRequired: res.passwordResetRequired,
          }, res.ssoToken);
          await handleSuccessfulHandoff(finalUserId, finalEmail, res.ssoToken, { freshSessionToken: res.ssoToken });
        }
        return;
      }

      const res = await verifyLogin(
        mfaChallenge?.userId,
        mfaChallenge?.email,
        cleanCode
      );

      if (res.success && (res.userId || mfaChallenge?.userId)) {
        const finalUserId = (res.userId || mfaChallenge?.userId)!;
        const finalEmail = res.email || mfaChallenge?.email || email.trim();
        const resolvedFullName = res.fullName || mfaChallenge?.fullName || "";
        const resolvedRole = (res.role || mfaChallenge?.role || "USER") as any;
        const resolvedCompany = res.company || mfaChallenge?.company || "";
        saveSession({
          userId: finalUserId,
          email: finalEmail,
          fullName: resolvedFullName,
          role: resolvedRole,
          company: resolvedCompany,
          subscriptionTier: res.subscriptionTier,
          profilePicture: res.profilePicture,
          preferredMfaMethod: res.preferredMfaMethod,
          mfaEnabled: true,
          passwordResetRequired: res.passwordResetRequired,
        }, res.ssoToken);
        handleSuccessfulHandoff(finalUserId, finalEmail, res.ssoToken, { freshSessionToken: res.ssoToken });
      }
    } finally {
      clearTimeout(delayTimer);
      setMfaNetworkWait(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError("");
    setMfaError(null);

    const cleanCode = recoveryCode.trim().toUpperCase();
    if (!cleanCode) {
      setValidationError("Please enter an emergency recovery code.");
      return;
    }

    try {
      const res = await verifyRecovery(
        mfaChallenge?.userId,
        mfaChallenge?.email || email.trim(),
        cleanCode
      );

      if (res.success && (res.userId || mfaChallenge?.userId)) {
        const finalUserId = (res.userId || mfaChallenge?.userId)!;
        const finalEmail = res.email || mfaChallenge?.email || email.trim();
        const resolvedFullName = res.fullName || mfaChallenge?.fullName || "";
        const resolvedRole = (res.role || mfaChallenge?.role || "USER") as any;
        const resolvedCompany = res.company || mfaChallenge?.company || "";
        saveSession({
          userId: finalUserId,
          email: finalEmail,
          fullName: resolvedFullName,
          role: resolvedRole,
          company: resolvedCompany,
          subscriptionTier: res.subscriptionTier,
          profilePicture: res.profilePicture,
          preferredMfaMethod: res.preferredMfaMethod,
          mfaEnabled: true,
          passwordResetRequired: res.passwordResetRequired,
        }, res.ssoToken);
        handleSuccessfulHandoff(finalUserId, finalEmail, res.ssoToken, { freshSessionToken: res.ssoToken });
      }
    } catch {
      setValidationError("Error validating recovery code. Please check your network and try again.");
    }
  };

  const executeGoogleAuth = async (idToken: string) => {
    setValidationError("");
    setAuthError(null);
    setGoogleLoading(true);

    try {
      const res = await loginWithGoogle(idToken.trim());
      if (res.success && res.userId) {
        setGoogleModalOpen(false);
        if (res.mfaEnrollmentRequired) {
          saveSession({
            userId: res.userId,
            email: res.email || "google.user@example.com",
            fullName: res.fullName || "Google User",
            role: (res.role as any) || "USER",
            company: res.company || "",
            subscriptionTier: res.subscriptionTier,
            profilePicture: res.profilePicture,
            preferredMfaMethod: res.preferredMfaMethod,
            mfaEnabled: false,
          }, res.ssoToken);
          router.push("/dashboard?setup_mfa=required");
          return;
        }

        if (res.mfaEnabled || res.mfaRequired) {
          setMfaChallenge({
            required: true,
            userId: res.userId,
            email: res.email || "google.user@example.com",
            fullName: res.fullName,
            role: res.role,
            company: res.company,
            challengeId: res.challengeId,
            matchCode: res.matchCode,
            preferredMfaMethod: res.preferredMfaMethod,
          });
          if (res.preferredMfaMethod === "EMAIL") {
            setMfaMode("email");
            setEmailOtpNotice(`A 6-digit verification code was dispatched to ${res.email || "your email"}.`);
            setEmailOtpCooldown(30);
          } else {
            setMfaMode(res.challengeId ? "push" : "totp");
          }
        } else {
          saveSession({
            userId: res.userId,
            email: res.email || "",
            fullName: res.fullName || "Google User",
            role: (res.role as any) || "USER",
            company: res.company || "",
            subscriptionTier: res.subscriptionTier,
            profilePicture: res.profilePicture,
            preferredMfaMethod: res.preferredMfaMethod,
            mfaEnabled: false,
          }, res.ssoToken);
          handleSuccessfulHandoff(res.userId, res.email || "", res.ssoToken);
        }
      } else {
        setValidationError(res.message || "Google authentication failed.");
      }
    } catch {
      setValidationError("Failed to complete Google sign-in. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSocialAuth = (provider: "Google" | "Apple" | "Microsoft") => {
    if (provider === "Google") {
      const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
      if (clientId && (window as any).google?.accounts?.id) {
        (window as any).google.accounts.id.prompt();
      } else {
        setGoogleModalOpen(true);
      }
      return;
    }

    setValidationError(`${provider} OAuth federation is not enabled for this workspace. Please sign in with email and password or Google.`);
  };

  if (impersonating) {
    return (
      <div className="min-h-screen bg-[#030712] text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-zinc-900/80 border border-cyan-500/40 rounded-2xl p-8 text-center shadow-2xl backdrop-blur space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Root Super Admin Impersonation</h2>
            <p className="text-xs text-zinc-400 font-mono mt-1">
              Establishing authenticated workstation session...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col justify-between selection:bg-cyan-400 selection:text-black font-sans antialiased relative overflow-hidden">
      {/* Background ambient glowing blue aura */}
      <div
        className="absolute top-1/3 left-1/4 -translate-x-1/2 -translate-y-1/3 w-[650px] h-[450px] pointer-events-none rounded-full blur-[140px] opacity-70"
        style={{
          background:
            "radial-gradient(circle, rgba(21, 93, 252, 0.8) 0%, rgba(13, 53, 150, 0.5) 50%, rgba(5, 20, 66, 0) 80%)",
        }}
      />
      <div
        className="absolute bottom-1/4 right-1/4 w-[500px] h-[350px] pointer-events-none rounded-full blur-[130px] opacity-50"
        style={{
          background:
            "radial-gradient(circle, rgba(14, 165, 233, 0.6) 0%, rgba(10, 60, 160, 0.3) 60%, transparent 80%)",
        }}
      />

      {/* Top Navigation Bar */}
      <header className="w-full max-w-[1600px] mx-auto px-6 sm:px-10 lg:px-16 pt-8 pb-6 flex items-center justify-between relative z-10">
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

      {/* Main Login Content Area */}
      <main className="flex-1 flex items-center justify-center w-full px-6 sm:px-10 lg:px-16 py-8 sm:py-14 relative z-10">
        <div className="max-w-[1600px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 xl:gap-20 items-center">
          
          {/* Left Column: Headline */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-[54px] font-bold text-white tracking-tight leading-[1.18] max-w-xl xl:max-w-2xl">
              Experience Seamless
              <br />
              Centralized Identity Governance,
              <br />
              and Real-Time Device
              <br />
              Monitoring
            </h1>
          </div>

          {/* Right Column: Glassmorphic Login Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="w-full max-w-xl xl:max-w-2xl rounded-[32px] sm:rounded-[36px] bg-[#0c1424]/85 border border-white/15 shadow-2xl backdrop-blur-xl p-8 sm:p-10 md:p-12">
              
              {/* Official Sentinel Logo */}
              <div className="flex justify-center mb-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="Sentinel Security Logo"
                  className="w-12 h-12 rounded-xl object-contain"
                />
              </div>

              {extHandoffSuccess ? (
                <div className="text-center py-6 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mx-auto text-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.2)]">
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-3">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      Sentinel Authorization Verified
                    </div>
                    <h2 className="text-2xl font-bold text-white tracking-tight">
                      Signing In to {extHandoffSuccess.appName}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-2 max-w-sm mx-auto">
                      Sentinel Autofill Bridge has received your approved credentials and is automatically signing you in on your application tab.
                    </p>
                  </div>
                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => router.push("/dashboard")}
                      className="w-full py-3 px-4 bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 hover:text-white font-medium text-xs sm:text-sm rounded-xl border border-slate-700 transition-all cursor-pointer"
                    >
                      Return to Sentinel Dashboard
                    </button>
                  </div>
                </div>
              ) : existingUser ? (
                <div className="text-center py-2">
                  {/* Status Indicator */}
                  {clientAccessDenied ? (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold mb-5">
                      <span className="w-2 h-2 rounded-full bg-red-400"></span>
                      Access Not Allowed
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-semibold mb-5">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                      {redirectUri ? "Single Sign-On Authorization" : "Active Session Detected"}
                    </div>
                  )}

                  {/* Title & Context */}
                  <h2 className="text-2xl sm:text-[26px] font-bold text-white tracking-tight">
                    {clientAccessDenied
                      ? "You Don't Have Access"
                      : redirectUri
                      ? `Authorize Access to ${appName || "Application"}`
                      : "Already Signed In"}
                  </h2>
                  {clientAccessDenied ? (
                    <div className="mt-3 mb-6 p-4 rounded-xl bg-red-950/30 border border-red-500/30 text-left">
                      <p className="text-xs sm:text-sm text-red-200 leading-relaxed">
                        {clientAccessDenied}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-2">
                        You&apos;re still signed in to Sentinel Security. You can return to your dashboard to open the apps assigned to you.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-400 mt-2 mb-6 max-w-sm mx-auto">
                      {redirectUri
                        ? `You are signed in as ${existingUser.fullName || existingUser.email}. Click below to authorize single sign-on and return to ${appName || "the client application"}.`
                        : "You are currently authenticated in Sentinel Security. Choose an option below to proceed."}
                    </p>
                  )}

                  {/* Identity Box */}
                  <div className="bg-[#18293d]/70 border border-slate-700/60 rounded-2xl p-5 mb-8 text-left flex items-center gap-4 shadow-inner">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-cyan-600 to-[#38e1ff] text-slate-950 font-bold text-lg flex items-center justify-center shrink-0 shadow-md">
                      {existingUser.fullName
                        ? existingUser.fullName.charAt(0).toUpperCase()
                        : existingUser.email.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm sm:text-base font-bold text-white truncate">
                          {existingUser.fullName || "Authenticated User"}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-cyan-500/10 text-[#38e1ff] border border-cyan-500/20">
                          {existingUser.role || "USER"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5 font-mono">
                        {existingUser.email}
                      </p>
                      {existingUser.company && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          Organization: <span className="text-slate-300 font-medium">{existingUser.company}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-3">
                    {clientAccessDenied ? (
                      <button
                        type="button"
                        onClick={() => router.push("/dashboard")}
                        className="w-full py-3.5 px-4 bg-[#38e1ff] hover:bg-[#2bc4e0] active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm tracking-wider uppercase rounded-xl transition-all duration-200 shadow-[0_0_20px_rgba(56,225,255,0.3)] cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span>Return to Sentinel Dashboard</span>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                        </svg>
                      </button>
                    ) : redirectUri ? (
                      <>
                        <button
                          type="button"
                          disabled={checkingClientAccess}
                          onClick={() => handleSuccessfulHandoff(existingUser.userId, existingUser.email, getStoredSession()?.token)}
                          className="w-full py-3.5 px-4 bg-[#38e1ff] hover:bg-[#2bc4e0] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm tracking-wider uppercase rounded-xl transition-all duration-200 shadow-[0_0_20px_rgba(56,225,255,0.3)] cursor-pointer flex items-center justify-center gap-2"
                        >
                          <span>{checkingClientAccess ? "Verifying Access..." : `Authorize & Enter ${appName || "App"}`}</span>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          onClick={() => router.push("/dashboard")}
                          className="w-full py-3 px-4 bg-slate-800/80 hover:bg-slate-700/80 active:scale-[0.99] text-slate-300 hover:text-white font-medium text-xs sm:text-sm tracking-wide rounded-xl border border-slate-700 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                        >
                          <span>Go to Dashboard</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => router.push("/dashboard")}
                        className="w-full py-3.5 px-4 bg-[#38e1ff] hover:bg-[#2bc4e0] active:scale-[0.99] text-slate-950 font-bold text-xs sm:text-sm tracking-wider uppercase rounded-xl transition-all duration-200 shadow-[0_0_20px_rgba(56,225,255,0.3)] cursor-pointer flex items-center justify-center gap-2"
                      >
                        <span>Go to Dashboard</span>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                        </svg>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleLogoutAndSwitch}
                      className="w-full py-2.5 px-4 bg-transparent hover:bg-slate-800/50 text-slate-400 hover:text-slate-300 font-medium text-xs rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                    >
                      <svg className="w-3.5 h-3.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                      </svg>
                      <span>Sign Out & Switch Account</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {redirectUri && (
                    <div className="mb-5 p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs flex items-center gap-2.5">
                      <svg className="w-4 h-4 text-cyan-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                      </svg>
                      <span>
                        SSO Request: Sign in to grant access to <strong className="text-white">{appName || "Client Application"}</strong>.
                      </span>
                    </div>
                  )}

                  {/* Title & Subtitle */}
                  <h2 className="text-2xl sm:text-[26px] font-bold text-white text-center tracking-tight">
                    {redirectUri ? (
                      <>Enterprise <span className="text-[#38e1ff]">Single Sign-On (SSO)</span></>
                    ) : (
                      <>Welcome to <span className="text-[#38e1ff]">Sentinel</span></>
                    )}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 font-normal text-center mt-1 mb-6">
                    {redirectUri ? `Sign in with your organization email to access ${appName || "the client application"}` : "Sign in with your corporate email or identity provider"}
                  </p>

                  {!mfaChallenge?.required && (
                    <>
                      {/* Google SSO Button */}
                      <div className="mb-5">
                        <button
                          type="button"
                          onClick={() => handleSocialAuth("Google")}
                          className="w-full py-2.5 px-4 bg-[#242c3d]/90 hover:bg-[#2c364b] active:scale-[0.98] border border-slate-700/40 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                          title="Sign in with Google"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z" />
                            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                            <path fill="#FBBC05" d="M5.28 14.27a7.18 7.18 0 0 1 0-4.54V6.58H1.25a11.96 11.96 0 0 0 0 10.84l4.03-3.15z" />
                            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                          </svg>
                          <span className="text-xs font-semibold text-white">Continue with Google</span>
                        </button>
                      </div>

                      {/* Divider: or continue with email */}
                      <div className="relative flex items-center mb-5">
                        <div className="flex-grow border-t border-slate-700/60"></div>
                        <span className="flex-shrink mx-3 text-[11px] sm:text-xs text-slate-400 font-normal">
                          or sign in with email
                        </span>
                        <div className="flex-grow border-t border-slate-700/60"></div>
                      </div>
                    </>
                  )}

              {/* Conditional: MFA 2FA Challenge vs Standard Login Form */}
              {mfaChallenge?.required ? (
                <div>
                  {/* MFA Challenge Header */}
                  <div className="text-center mb-5">
                    <div className="inline-flex p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 mb-3">
                      <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {mfaMode === "push"
                        ? "Push Notification Approval"
                        : mfaMode === "recovery"
                        ? "Emergency Account Recovery"
                        : mfaMode === "email"
                        ? "Email Verification Code"
                        : "Two-Factor Authentication"}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      {mfaMode === "push"
                        ? "Open Sentinel Authenticator on your mobile device and tap YES to approve."
                        : mfaMode === "recovery"
                        ? "Enter one of your single-use recovery codes to unlock access without your phone."
                        : mfaMode === "email"
                        ? "Enter the 6-digit verification code sent to your email address."
                        : "Enter the 6-digit TOTP code generated by your paired mobile authenticator."}
                    </p>
                  </div>

                  {/* Alert: Email OTP Notice */}
                  {emailOtpNotice && mfaMode === "email" && (
                    <div className="mb-4 p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs flex items-center gap-2">
                      <svg className="w-4 h-4 shrink-0 text-cyan-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V7z" clipRule="evenodd" />
                      </svg>
                      <span>{emailOtpNotice}</span>
                    </div>
                  )}

                  {/* Alert: Validation or MFA Error */}
                  {(validationError || mfaError) && (
                    <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                      <svg className="w-4 h-4 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                      </svg>
                      <span>{validationError || mfaError}</span>
                    </div>
                  )}

                  {mfaMode === "push" ? (
                    <div>
                      {/* Push Mode: Mobile Approval Prompt */}
                      <div className="my-5 py-5 px-6 bg-slate-900/80 border border-white/15 rounded-2xl flex flex-col items-center justify-center text-center">
                        <span className="text-lg font-semibold tracking-tight text-white">
                          Approval Request Sent
                        </span>
                        <span className="text-xs text-slate-300 mt-1.5">
                          Open Sentinel Authenticator on your paired device to approve or deny this sign-in request.
                        </span>
                      </div>

                      <div className="flex items-center justify-center gap-2.5 text-xs text-slate-300 mb-6 py-2 px-3 bg-cyan-950/40 border border-cyan-800/40 rounded-xl">
                        <svg className="animate-spin h-4 w-4 text-[#38e1ff] shrink-0" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Waiting for authorization on mobile device...</span>
                      </div>

                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => setMfaMode("totp")}
                          className="w-full py-3 px-4 bg-slate-800/90 hover:bg-slate-700/90 active:scale-[0.99] text-slate-200 hover:text-white font-medium text-xs rounded-xl border border-slate-700 transition-all cursor-pointer"
                        >
                          Enter 6-digit TOTP code manually instead
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSendEmailOtp()}
                          disabled={emailOtpLoading}
                          className="w-full py-2.5 px-3 bg-slate-900/60 hover:bg-slate-800/60 text-cyan-400 hover:text-cyan-300 font-medium text-xs rounded-xl border border-cyan-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          <span>{emailOtpLoading ? "Sending email code..." : "Send 6-digit code to my email instead"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMfaMode("recovery");
                            setValidationError("");
                            setMfaError(null);
                          }}
                          className="w-full py-2.5 px-3 bg-slate-900/60 hover:bg-slate-800/60 text-amber-400 hover:text-amber-300 font-medium text-xs rounded-xl border border-amber-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                          </svg>
                          <span>Lost device? Use emergency recovery code</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMfaChallenge(null);
                            setTotpCode("");
                            setRecoveryCode("");
                            setValidationError("");
                            setMfaError(null);
                            if (stepUpForExtension) {
                              setStepUpForExtension(false);
                              const session = getStoredSession();
                              if (session?.user?.email) {
                                setExistingUser(session.user);
                              }
                            }
                          }}
                          className="w-full py-2.5 px-4 bg-transparent hover:bg-white/5 text-slate-400 hover:text-white text-xs font-medium rounded-xl transition-colors cursor-pointer"
                        >
                          {stepUpForExtension ? "Back to Account Selection" : "Back to Login"}
                        </button>
                      </div>
                    </div>
                  ) : mfaMode === "totp" ? (
                    <form onSubmit={handleMfaSubmit} noValidate>
                      {/* 6-digit Code Input */}
                      <div className="mb-5">
                        <label className="block text-xs font-medium text-slate-300 mb-2 text-center">
                          Security Verification Code
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          autoFocus
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          placeholder="000000"
                          className="w-full text-center text-2xl tracking-[0.4em] font-mono font-bold bg-[#18293d]/80 border border-cyan-500/40 rounded-xl py-3 text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all shadow-inner"
                        />
                      </div>

                      {/* Verify & Unlock Button */}
                      <button
                        type="submit"
                        disabled={mfaLoading}
                        className="w-full py-3.5 px-4 bg-[#3bf0ff] hover:bg-[#2fe0ef] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-sm sm:text-base rounded-xl transition-all shadow-lg shadow-cyan-500/20 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {mfaLoading ? (
                          <>
                            <svg className="animate-spin h-5 w-5 text-slate-950" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Verifying code...</span>
                          </>
                        ) : (
                          <span>Verify & Unlock</span>
                        )}
                      </button>

                      {/* Send code to email button */}
                      <button
                        type="button"
                        onClick={() => handleSendEmailOtp()}
                        disabled={emailOtpLoading}
                        className="w-full mt-3 py-2.5 px-3 bg-slate-800/60 hover:bg-slate-700/60 text-cyan-400 hover:text-cyan-300 font-medium text-xs rounded-xl border border-cyan-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                        <span>{emailOtpLoading ? "Sending email code..." : "Send 6-digit code to my email instead"}</span>
                      </button>

                      {/* Switch back to push if challenge available */}
                      {mfaChallenge.challengeId && (
                        <button
                          type="button"
                          onClick={handleRestartPushChallenge}
                          className="w-full mt-2.5 py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-[#38e1ff] text-xs font-medium rounded-xl border border-cyan-500/30 transition-all cursor-pointer"
                        >
                          Approve with push notification
                        </button>
                      )}

                      {/* Lost phone / Emergency recovery link */}
                      <button
                        type="button"
                        onClick={() => {
                          setMfaMode("recovery");
                          setValidationError("");
                          setMfaError(null);
                        }}
                        className="w-full mt-2.5 py-2 px-3 text-amber-400 hover:text-amber-300 text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                        </svg>
                        <span>Lost device? Use emergency recovery code</span>
                      </button>

                      {/* Network delay indicator */}
                      {mfaNetworkWait && (
                        <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-center gap-2 text-center animate-pulse">
                          <svg className="animate-spin h-3.5 w-3.5 text-amber-400 shrink-0" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          <span>Network issue, please wait a few seconds...</span>
                        </div>
                      )}

                      {/* Cancel / Back to Login */}
                      <button
                        type="button"
                        onClick={() => {
                          setMfaChallenge(null);
                          setTotpCode("");
                          setRecoveryCode("");
                          setValidationError("");
                          setMfaError(null);
                          if (stepUpForExtension) {
                            setStepUpForExtension(false);
                            const session = getStoredSession();
                            if (session?.user?.email) {
                              setExistingUser(session.user);
                            }
                          }
                        }}
                        className="w-full mt-2.5 py-2.5 px-4 bg-transparent hover:bg-white/5 text-slate-400 hover:text-white text-xs font-medium rounded-xl transition-colors cursor-pointer"
                      >
                        {stepUpForExtension ? "Back to Account Selection" : "Back to Login"}
                      </button>
                    </form>
                  ) : mfaMode === "email" ? (
                    <form onSubmit={handleMfaSubmit} noValidate>
                      {/* 6-digit Email OTP Input */}
                      <div className="mb-5">
                        <label className="block text-xs font-medium text-slate-300 mb-2 text-center">
                          Email Verification Code
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          autoFocus
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          placeholder="000000"
                          className="w-full text-center text-2xl tracking-[0.4em] font-mono font-bold bg-[#18293d]/80 border border-cyan-500/40 rounded-xl py-3 text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all shadow-inner"
                        />
                        <div className="flex justify-center mt-2.5">
                          <button
                            type="button"
                            disabled={emailOtpLoading || emailOtpCooldown > 0}
                            onClick={() => handleSendEmailOtp()}
                            className="text-xs text-cyan-400 hover:text-cyan-300 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors cursor-pointer"
                          >
                            {emailOtpLoading
                              ? "Sending new code..."
                              : emailOtpCooldown > 0
                              ? `Resend code in ${emailOtpCooldown}s`
                              : "Resend code to email"}
                          </button>
                        </div>
                      </div>

                      {/* Verify & Unlock Button */}
                      <button
                        type="submit"
                        disabled={mfaLoading}
                        className="w-full py-3.5 px-4 bg-[#3bf0ff] hover:bg-[#2fe0ef] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-sm sm:text-base rounded-xl transition-all shadow-lg shadow-cyan-500/20 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {mfaLoading ? (
                          <>
                            <svg className="animate-spin h-5 w-5 text-slate-950" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Verifying code...</span>
                          </>
                        ) : (
                          <span>Verify & Unlock</span>
                        )}
                      </button>

                      {/* Switch options */}
                      <div className="space-y-2 mt-3">
                        {mfaChallenge.challengeId && (
                          <button
                            type="button"
                            onClick={handleRestartPushChallenge}
                            className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-[#38e1ff] text-xs font-medium rounded-xl border border-cyan-500/30 transition-all cursor-pointer"
                          >
                            Approve with push notification
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setMfaMode("totp");
                            setValidationError("");
                            setMfaError(null);
                          }}
                          className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-white text-xs font-medium rounded-xl border border-slate-700 transition-all cursor-pointer"
                        >
                          Enter code from Authenticator App instead
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMfaMode("recovery");
                            setValidationError("");
                            setMfaError(null);
                          }}
                          className="w-full py-2 px-3 text-amber-400 hover:text-amber-300 text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                          </svg>
                          <span>Lost device? Use emergency recovery code</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMfaChallenge(null);
                            setTotpCode("");
                            setRecoveryCode("");
                            setValidationError("");
                            setMfaError(null);
                            if (stepUpForExtension) {
                              setStepUpForExtension(false);
                              const session = getStoredSession();
                              if (session?.user?.email) {
                                setExistingUser(session.user);
                              }
                            }
                          }}
                          className="w-full py-2 px-4 bg-transparent hover:bg-white/5 text-slate-400 hover:text-white text-xs font-medium rounded-xl transition-colors cursor-pointer"
                        >
                          {stepUpForExtension ? "Back to Account Selection" : "Back to Login"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* Emergency Recovery Code Form */
                    <form onSubmit={handleRecoverySubmit} noValidate>
                      <div className="mb-5">
                        <label className="block text-xs font-medium text-slate-300 mb-2 text-center">
                          Emergency Backup Recovery Code
                        </label>
                        <input
                          type="text"
                          autoFocus
                          maxLength={9}
                          value={recoveryCode}
                          onChange={(e) => {
                            let val = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
                            if (val.length === 4 && !val.includes("-")) {
                              val = val + "-";
                            }
                            setRecoveryCode(val);
                          }}
                          placeholder="XXXX-XXXX"
                          className="w-full text-center text-xl tracking-[0.25em] font-mono font-bold bg-[#18293d]/80 border border-amber-500/40 rounded-xl py-3 text-amber-300 placeholder-slate-600 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition-all shadow-inner"
                        />
                        <p className="text-[11px] text-slate-400 mt-2 text-center">
                          Enter one of your 8-character single-use emergency backup recovery codes.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={mfaLoading}
                        className="w-full py-3.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-sm sm:text-base rounded-xl transition-all shadow-lg shadow-amber-500/20 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {mfaLoading ? (
                          <>
                            <svg className="animate-spin h-5 w-5 text-slate-950" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Validating recovery code...</span>
                          </>
                        ) : (
                          <span>Unlock with Recovery Code</span>
                        )}
                      </button>

                      <div className="space-y-2 mt-3">
                        {mfaChallenge.challengeId && (
                          <button
                            type="button"
                            onClick={() => {
                              setMfaMode("push");
                              setValidationError("");
                              setMfaError(null);
                            }}
                            className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-[#38e1ff] text-xs font-medium rounded-xl border border-cyan-500/30 transition-all cursor-pointer"
                          >
                            Return to mobile push authorization
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMfaMode("totp");
                            setValidationError("");
                            setMfaError(null);
                          }}
                          className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 hover:text-white text-xs font-medium rounded-xl border border-slate-700 transition-all cursor-pointer"
                        >
                          Return to 6-digit TOTP code
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendEmailOtp()}
                          disabled={emailOtpLoading}
                          className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-700/60 text-cyan-400 hover:text-cyan-300 font-medium text-xs rounded-xl border border-cyan-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                          <span>{emailOtpLoading ? "Sending email code..." : "Send verification code to my email"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMfaChallenge(null);
                            setTotpCode("");
                            setRecoveryCode("");
                            setValidationError("");
                            setMfaError(null);
                            if (stepUpForExtension) {
                              setStepUpForExtension(false);
                              const session = getStoredSession();
                              if (session?.user?.email) {
                                setExistingUser(session.user);
                              }
                            }
                          }}
                          className="w-full py-2 px-4 bg-transparent hover:bg-white/5 text-slate-400 hover:text-white text-xs font-medium rounded-xl transition-colors cursor-pointer"
                        >
                          {stepUpForExtension ? "Back to Account Selection" : "Back to Login"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={handleLoginSubmit} noValidate>
                  {/* Alert: Session Inactivity Timeout */}
                  {inactivityNotice && (
                    <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <svg className="w-4 h-4 shrink-0 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span>{inactivityNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInactivityNotice(null)}
                        className="text-amber-400 hover:text-amber-200 p-0.5 rounded cursor-pointer transition-colors"
                        title="Dismiss warning"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {/* Alert: Backend Gateway Warming Up / Cold Start */}
                  {authError && (authError.includes("Network issue") || authError.includes("wait a few seconds") || authError.includes("Failed to fetch")) && (
                    <div className="mb-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                      <div className="flex items-start gap-2.5">
                        <span className="relative flex h-2 w-2 mt-1 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                        </span>
                        <div className="flex-1">
                          <div className="font-semibold text-amber-300">Backend Gateway Initializing</div>
                          <p className="text-slate-300 text-[11px] mt-0.5 leading-relaxed">
                            The cloud backend container is waking up from standby (takes ~30-45s on cold start). Database connection is being established.
                          </p>
                          <div className="mt-2.5 pt-2 border-t border-amber-500/20 flex items-center justify-between">
                            <span className="text-[11px] text-slate-400">Database & Enclave connecting...</span>
                            <button
                              type="button"
                              onClick={() => handleLoginSubmit()}
                              className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer"
                            >
                              Retry Connection Now
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Alert: Impersonation Error */}
                  {impersonateError && (
                    <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                      <div className="flex items-center gap-2">
                        <svg className="w-4 h-4 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        <span>{impersonateError}</span>
                      </div>
                    </div>
                  )}

                  {/* Alert: Validation or Login Error (Excluding cold start) */}
                  {(validationError || (authError && !authError.includes("Network issue") && !authError.includes("wait a few seconds") && !authError.includes("Failed to fetch"))) && (
                    <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                      <div className="flex items-center gap-2">
                        <svg className="w-4 h-4 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        <span>{validationError || authError}</span>
                      </div>
                      {authError && (authError.includes("not been activated") || authError.includes("verify your email")) && (
                        <div className="mt-2.5 pt-2 border-t border-red-500/20 flex items-center justify-between">
                          <span className="text-[11px] text-slate-400">Didn't receive the email?</span>
                          <button
                            type="button"
                            disabled={resendLoading || !email.trim()}
                            onClick={async () => {
                              setResendLoading(true);
                              setResendMsg("");
                              const r = await resendVerification(email.trim());
                              setResendLoading(false);
                              setResendOk(r.success);
                              setResendMsg(`${r.message || (r.success ? "Activation email sent." : "Activation email could not be sent.")} (${new Date().toLocaleTimeString()})`);
                            }}
                            className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold underline cursor-pointer disabled:opacity-50"
                          >
                            {resendLoading ? "Resending..." : "Resend Activation Link"}
                          </button>
                        </div>
                      )}
                      {resendMsg && (
                        <p className={`mt-1.5 text-[11px] ${resendOk ? "text-emerald-300" : "text-red-300"}`}>{resendMsg}</p>
                      )}
                    </div>
                  )}

                  {/* Email Address */}
                  <div className="mb-3.5">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5 text-left">
                      Corporate Email
                    </label>
                    <div className="relative flex items-center bg-[#18293d]/60 border border-slate-600/40 rounded-xl px-3.5 py-3 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                      <svg
                        className="w-4 h-4 text-slate-400 mr-2.5 shrink-0"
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
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-400/80"
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="mb-3.5">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5 text-left">
                      Password
                    </label>
                    <div className="relative flex items-center bg-[#18293d]/60 border border-slate-600/40 rounded-xl px-3.5 py-3 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400 transition-all">
                      <svg
                        className="w-4 h-4 text-slate-400 mr-2.5 shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.6"
                          d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"
                        />
                      </svg>
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full bg-transparent border-none outline-none text-white text-sm placeholder-slate-400/80 pr-2"
                      />
                      <PasswordToggleAdornment
                        show={showPassword}
                        onToggle={() => setShowPassword((prev) => !prev)}
                      />
                    </div>
                  </div>

                  {/* Remember Me & Forgot Password */}
                  <div className="flex items-center justify-between mt-3 mb-6 text-xs">
                    <div className="flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        id="rememberMe"
                        checked={rememberMe}
                        onChange={(e) => {
                          setRememberMe(e.target.checked);
                          if (!e.target.checked) {
                            try {
                              localStorage.removeItem("sentinel_remembered_email");
                            } catch {}
                          }
                        }}
                        className="w-4 h-4 rounded border-slate-600 bg-[#18293d] text-cyan-400 accent-cyan-400 cursor-pointer"
                      />
                      <label
                        htmlFor="rememberMe"
                        className="text-slate-300 ml-2 cursor-pointer select-none"
                      >
                        Remember Me
                      </label>
                    </div>

                    <Link
                      href="/forgot-password"
                      className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  {/* Mautic Newsletter Opt-In */}
                  <div className="flex items-center mb-4 text-xs">
                    <input
                      type="checkbox"
                      id="newsletterSubscribed"
                      checked={newsletterSubscribed}
                      onChange={(e) => setNewsletterSubscribed(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-[#18293d] text-cyan-400 accent-cyan-400 cursor-pointer"
                    />
                    <label
                      htmlFor="newsletterSubscribed"
                      className="text-slate-300 ml-2 cursor-pointer select-none"
                    >
                      Agree to Sentinel newsletter &amp; email updates
                    </label>
                  </div>

                  <DemoCaptcha verified={captchaVerified} onVerifyChange={setCaptchaVerified} />

                  {/* Sign In Button */}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full py-3.5 px-4 bg-[#3bf0ff] hover:bg-[#2fe0ef] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99] text-slate-950 font-bold text-sm sm:text-base rounded-xl transition-all shadow-lg shadow-cyan-500/20 cursor-pointer flex items-center justify-center gap-2"
                  >
                    {authLoading ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-slate-950" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <span>{redirectUri ? "Sign in with Enterprise SSO" : "Sign in with Email"}</span>
                    )}
                  </button>

                  {/* Network delay indicator */}
                  {networkWait && (
                    <div className="mt-3.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-center gap-2 text-center animate-pulse">
                      <svg className="animate-spin h-3.5 w-3.5 text-amber-400 shrink-0" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span>Network issue, please wait a few seconds...</span>
                    </div>
                  )}

                  {/* Bottom link: Don't have an account? Create one */}
                  <p className="text-center text-xs sm:text-sm text-slate-400 mt-5">
                    Don&apos;t have an account?{" "}
                    <Link
                      href="/register"
                      className="text-white hover:text-cyan-400 font-semibold transition-colors"
                    >
                      Create one
                    </Link>
                  </p>
                </form>
              )}
            </>
          )}
            </div>
          </div>
        </div>
      </main>

      {/* Google Identity Services Modal */}
      {googleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-[#0c1424] border border-cyan-500/30 shadow-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27a7.18 7.18 0 0 1 0-4.54V6.58H1.25a11.96 11.96 0 0 0 0 10.84l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">Google Identity Services</h3>
                  <p className="text-xs text-slate-400">Spring Boot Server-Side Token Verification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGoogleModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <p className="text-xs text-slate-300 mb-5 leading-relaxed">
              Sentinel securely validates Google ID tokens directly via the Spring Boot gateway using Google tokeninfo endpoints, without client-side GoTrue dependencies.
            </p>

            <div className="space-y-4">
              {/* Option A: Quick Coursework Demo Account */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700/60">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">Fast Evaluation Demo</span>
                  <span className="text-[10px] text-slate-400 font-mono">@demo.invalid</span>
                </div>
                <p className="text-xs text-slate-400 mb-3">
                  Instantly authenticate using a sandboxed demo identity to test Sentinel Single Sign-On and MFA enforcement.
                </p>
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => executeGoogleAuth("demo_google:demo.user@demo.invalid")}
                  className="w-full py-2.5 px-3 bg-cyan-500/20 hover:bg-cyan-500/30 active:scale-[0.99] border border-cyan-500/40 text-cyan-300 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? "Verifying..." : "Sign In as demo.user@demo.invalid"}
                </button>
              </div>

              {/* Option B: Real Google ID Token */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-700/60">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-200 uppercase tracking-wider">Custom Google ID Token</span>
                  <span className="text-[10px] text-slate-400 font-mono">JWT / tokeninfo</span>
                </div>
                <p className="text-xs text-slate-400 mb-2">
                  Paste a verified Google ID Token (e.g. from Google OAuth Playground or Google Cloud Console) to test full cryptographic validation:
                </p>
                <textarea
                  value={googleTokenInput}
                  onChange={(e) => setGoogleTokenInput(e.target.value)}
                  placeholder="Paste Google ID Token (eyJhbGciOiJSUzI1NiIs...)"
                  rows={3}
                  className="w-full p-2.5 rounded-lg bg-black/50 border border-slate-700 text-xs text-slate-200 font-mono placeholder:text-slate-600 focus:outline-none focus:border-cyan-400 mb-3 resize-none"
                />
                <button
                  type="button"
                  disabled={googleLoading || !googleTokenInput.trim()}
                  onClick={() => executeGoogleAuth(googleTokenInput)}
                  className="w-full py-2.5 px-3 bg-[#3bf0ff] hover:bg-[#2fe0ef] active:scale-[0.99] text-slate-950 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? "Verifying against Google..." : "Verify & Authenticate Google Token"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <Footer />
    </div>
  );
}
