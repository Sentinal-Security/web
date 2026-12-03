import {
  AuthResponse,
  MfaSetupResponse,
  HealthResponse,
  RegisterPayload,
  LoginPayload,
  ChangePasswordPayload,
  MfaVerifyLoginPayload,
  MfaVerifySetupPayload,
} from "@/types/auth";
import {
  BackendServiceResponse,
  CreateServicePayload,
  LaunchServicePayload,
  LaunchServiceResponse,
} from "@/types/integration";
import {
  AdminUser,
  CreateUserPayload,
  BatchCreateUsersPayload,
  OrganizationPolicy,
  SessionDto,
  CsvImportReport,
} from "@/types/admin";
import { clearSession, getStoredSession } from "@/lib/session";
import { SecurityAuditRecord, ClientTelemetryPayload } from "@/types/audit";

export * from "@/types/auth";
export * from "@/types/integration";
export * from "@/types/admin";
export * from "@/types/audit";
export * from "@/types/status";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://backend-pi68.onrender.com";

export async function checkBackendHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE_URL}/api/health`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Health check failed: ${res.statusText}`);
  }
  return res.json();
}

export async function registerUser(
  data: RegisterPayload
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504)) {
      return {
        success: false,
        message: "Network issue, please wait a few seconds...",
      };
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  } catch {
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  }
}

export async function loginUser(
  data: LoginPayload
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504)) {
      return {
        success: false,
        message: "Network issue, please wait a few seconds...",
      };
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  } catch {
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  }
}

export async function setupMfa(
  userId: number
): Promise<MfaSetupResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return { success: false, message: "Network issue, please wait a few seconds..." };
  } catch {
    return { success: false, message: "Network issue, please wait a few seconds..." };
  }
}

export async function verifyMfaSetup(
  data: MfaVerifySetupPayload
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/verify-setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return { success: false, message: "Network issue, please wait a few seconds..." };
  } catch {
    return { success: false, message: "Network issue, please wait a few seconds..." };
  }
}

export async function verifyMfaLogin(
  data: MfaVerifyLoginPayload
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/verify-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504)) {
      return {
        success: false,
        message: "Network issue, please wait a few seconds...",
      };
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  } catch {
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  }
}

export async function disableMfa(
  userId: number
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/disable`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return { success: false, message: "Network issue, please wait a few seconds..." };
  } catch {
    return { success: false, message: "Network issue, please wait a few seconds..." };
  }
}

export async function verifyRecoveryCode(data: {
  userId?: number;
  email?: string;
  code: string;
}): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/verify-recovery-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.json();
  } catch {
    return {
      success: false,
      message: "Network issue, please check connection and try again.",
    };
  }
}

export async function getRecoveryCodesStatus(userId: number): Promise<{
  success: boolean;
  message?: string;
  data?: {
    mfaEnabled: boolean;
    remainingCount: number;
    hasCodes: boolean;
  };
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/recovery-codes/status?userId=${userId}`);
    return res.json();
  } catch {
    return { success: false, message: "Failed to fetch recovery codes status." };
  }
}

export async function regenerateRecoveryCodes(userId: number): Promise<{
  success: boolean;
  message?: string;
  data?: {
    recoveryCodes: string[];
    remainingCount: number;
  };
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/recovery-codes/regenerate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    return res.json();
  } catch {
    return { success: false, message: "Failed to regenerate recovery codes." };
  }
}

export async function getMfaChallengeStatus(challengeId: number): Promise<{
  success: boolean;
  message?: string;
  data?: {
    id: number;
    status: "PENDING" | "APPROVED" | "DENIED" | "EXPIRED";
    userId: number;
    email: string;
    fullName?: string;
    role?: string;
    company?: string;
    ssoToken?: string;
    passwordResetRequired?: boolean;
  };
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/challenge/${challengeId}/status`, {
      cache: "no-store",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Error fetching challenge status." };
  }
}

export async function initiateMfaChallenge(
  userId?: number,
  email?: string,
  clientOrigin?: string
): Promise<{
  success: boolean;
  message?: string;
  data?: {
    challengeId: number;
    matchCode: string;
    status: string;
    clientOrigin: string;
  };
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/challenge/initiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, email, clientOrigin }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Error initiating MFA challenge." };
  }
}

export async function respondToMfaChallenge(
  challengeId: number,
  action: "APPROVE" | "DENY",
  selectedCode?: string
): Promise<{
  success: boolean;
  message?: string;
  data?: {
    status: "APPROVED" | "DENIED";
    ssoToken?: string;
    userId?: number;
    email?: string;
  };
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/challenge/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, action, selectedCode }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error responding to challenge." };
  }
}

export async function sendEmailOtp(
  userId?: number,
  email?: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/send-email-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, email }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error dispatching verification code." };
  }
}

export async function updateMfaPreference(
  userId: number,
  method: "APP" | "EMAIL"
): Promise<{ success: boolean; message: string; data?: { preferredMfaMethod: string } }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/mfa/preference`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, method }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error updating MFA preference." };
  }
}

export async function loginWithGoogle(
  idToken: string
): Promise<AuthResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok && (res.status === 502 || res.status === 503 || res.status === 504)) {
      return {
        success: false,
        message: "Network issue, please wait a few seconds...",
      };
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  } catch {
    return {
      success: false,
      message: "Network issue, please wait a few seconds...",
    };
  }
}

export async function logoutSession(ssoToken?: string): Promise<void> {
  const token = ssoToken || getStoredSession()?.token;
  if (!token) return;
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ssoToken: token }),
    });
  } catch {
    // Best-effort server session revocation
  }
}

export async function validateSsoSession(
  userId?: number,
  ssoToken?: string
): Promise<AuthResponse & { networkError?: boolean }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ssoToken }),
    });
    if (!res.ok && res.status >= 500) {
      return {
        success: false,
        networkError: true,
        message: "Gateway temporarily unavailable.",
      };
    }
    return await res.json();
  } catch {
    return {
      success: false,
      networkError: true,
      message: "Session validation failed due to network error.",
    };
  }
}

export interface ClientAccessCheckResponse {
  success: boolean;
  allowed: boolean;
  sessionValid?: boolean;
  message?: string;
}

export async function checkClientAccess(payload: {
  userId?: number;
  ssoToken?: string;
  clientId?: string;
  redirectUri?: string;
  appName?: string;
}): Promise<ClientAccessCheckResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/check-client-access`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      const json = await res.json();
      return {
        success: Boolean(json?.success),
        allowed: Boolean(json?.allowed),
        sessionValid:
          json?.sessionValid !== undefined
            ? Boolean(json.sessionValid)
            : res.status !== 401,
        message: json?.message,
      };
    }
    return {
      success: false,
      allowed: false,
      sessionValid: res.status !== 401,
      message: "Unable to verify application access permissions.",
    };
  } catch {
    return {
      success: false,
      allowed: false,
      sessionValid: true,
      message: "Network error verifying application access permissions.",
    };
  }
}

// User Services REST Client
export async function fetchUserServices(
  userId: number
): Promise<BackendServiceResponse[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/services?userId=${userId}`, {
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 404) {
      if (typeof window !== "undefined") {
        clearSession();
        window.location.href = "/login?error=account_purged";
      }
      return [];
    }
    if (!res.ok) return [];
    const json = await res.json();
    return json?.data || [];
  } catch {
    return [];
  }
}

export async function createUserService(
  payload: CreateServicePayload
): Promise<BackendServiceResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function deleteUserService(
  id: number,
  userId: number
): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/services/${id}?userId=${userId}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function launchUserService(
  id: number,
  payload: LaunchServicePayload & { ssoToken?: string }
): Promise<LaunchServiceResponse> {
  try {
    const token = payload.ssoToken || getStoredSession()?.token;
    const res = await fetch(`${API_BASE_URL}/api/services/${id}/launch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "X-Sentinel-Token": token } : {}),
      },
      body: JSON.stringify({ ...payload, ssoToken: token }),
    });
    const json = await res.json();
    return {
      success: res.ok && json.success,
      message: json.message || (res.ok ? "SSO launch authorized." : "Launch failed."),
      data: json.data,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || "Network error launching service.",
    };
  }
}

// Admin REST Client
export async function fetchAdminUsers(adminId?: number, company?: string): Promise<AdminUser[]> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);
    const queryString = params.toString() ? `?${params.toString()}` : "";

    const res = await fetch(`${API_BASE_URL}/api/admin/users${queryString}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.data || [];
  } catch {
    return [];
  }
}

export async function adminCreateUser(
  payload: CreateUserPayload,
  adminId?: number,
  company?: string
): Promise<AdminUser | null> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);
    const queryString = params.toString() ? `?${params.toString()}` : "";

    const res = await fetch(`${API_BASE_URL}/api/admin/users${queryString}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function assignUserServiceWithDetails(
  userId: number,
  serviceId: number,
  adminId?: number
): Promise<{ success: boolean; message?: string }> {
  try {
    const queryString = adminId ? `?adminId=${adminId}` : "";
    const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/services/${serviceId}${queryString}`, {
      method: "POST",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return { success: false, message: json?.message || "Failed to assign service to user." };
    }
    return { success: true, message: json?.message };
  } catch {
    return { success: false, message: "Network error assigning service." };
  }
}

export async function assignUserService(
  userId: number,
  serviceId: number,
  adminId?: number
): Promise<boolean> {
  const res = await assignUserServiceWithDetails(userId, serviceId, adminId);
  return res.success;
}

export async function revokeUserService(
  userId: number,
  serviceId: number,
  adminId?: number
): Promise<boolean> {
  try {
    const queryString = adminId ? `?adminId=${adminId}` : "";
    const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/services/${serviceId}${queryString}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateUserProfile(
  userId: number,
  fullName: string,
  profilePicture?: string | null
): Promise<AuthResponse> {
  try {
    const body: { userId: number; fullName: string; profilePicture?: string } = { userId, fullName };
    if (profilePicture !== undefined) {
      body.profilePicture = profilePicture === null ? "" : profilePicture;
    }
    const res = await fetch(`${API_BASE_URL}/api/auth/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || "Failed to update account profile.",
    };
  }
}

export async function batchCreateAdminUsers(
  payload: BatchCreateUsersPayload,
  adminId?: number,
  company?: string
): Promise<AdminUser[]> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);
    const queryString = params.toString() ? `?${params.toString()}` : "";

    const res = await fetch(`${API_BASE_URL}/api/admin/users/batch${queryString}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(json?.message || "Failed to batch create users.");
    }
    return json?.data || [];
  } catch (err: any) {
    if (err instanceof Error && err.message) {
      throw err;
    }
    return [];
  }
}

export async function adminDeleteUser(
  userId: number,
  adminId?: number
): Promise<boolean> {
  try {
    const queryString = adminId ? `?adminId=${adminId}` : "";
    const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}${queryString}`, {
      method: "DELETE",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function adminUnlockUser(
  userId: number,
  adminId?: number
): Promise<boolean> {
  try {
    const queryString = adminId ? `?adminId=${adminId}` : "";
    const res = await fetch(`${API_BASE_URL}/api/admin/users/${userId}/unlock${queryString}`, {
      method: "POST",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAuditLogs(options?: {
  adminId?: number;
  company?: string;
  category?: string;
  severity?: string;
  search?: string;
  limit?: number;
}): Promise<SecurityAuditRecord[]> {
  try {
    const params = new URLSearchParams();
    if (options?.adminId) params.append("adminId", options.adminId.toString());
    if (options?.company) params.append("company", options.company);
    if (options?.category && options.category !== "ALL") params.append("category", options.category);
    if (options?.severity && options.severity !== "ALL") params.append("severity", options.severity);
    if (options?.search) params.append("search", options.search.trim());
    if (options?.limit) params.append("limit", options.limit.toString());

    const queryString = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`${API_BASE_URL}/api/admin/audit-logs${queryString}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.data || [];
  } catch {
    return [];
  }
}

export async function recordAuditEvent(payload: ClientTelemetryPayload): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/audit/event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Fire and forget - never block the client UI
  }
}

export interface BillingTierResponse {
  success: boolean;
  message?: string;
  data?: {
    company: string;
    tier: string;
    status: string;
    isAdmin: boolean;
    updatedAt?: string;
    limits?: {
      maxApps: number;
      maxUsersPerApp: number;
      displayName: string;
    };
    usage?: {
      currentApps: number;
    };
  };
}

export interface PaypalOrderResponse {
  success: boolean;
  message?: string;
  data?: {
    orderId: string;
    tier: string;
    billingCycle: string;
    amount: number;
    currency: string;
    company: string;
    adminEmail: string;
    environment: string;
    status: string;
  };
}

export interface PaypalCaptureResponse {
  success: boolean;
  message?: string;
  data?: {
    company: string;
    tier: string;
    billingCycle: string;
    orderId: string;
    invoiceNumber?: string;
    amount?: number;
    paymentMethod?: string;
    status: string;
    membersUpdated: number;
    updatedAt: string;
  };
}

export interface CardChargeRequest {
  userId: number;
  tier: string;
  billingCycle: string;
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvc: string;
}

export async function fetchBillingTier(userId?: number, company?: string): Promise<BillingTierResponse> {
  try {
    const params = new URLSearchParams();
    if (userId) params.append("userId", userId.toString());
    if (company) params.append("company", company);
    const res = await fetch(`${API_BASE_URL}/api/billing/tier?${params.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return { success: false, message: "Failed to fetch billing tier status" };
    }
    return await res.json();
  } catch {
    return { success: false, message: "Network error fetching billing tier" };
  }
}

export async function createPaypalOrder(
  userId: number,
  tier: string,
  billingCycle: string
): Promise<PaypalOrderResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/billing/paypal/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, tier, billingCycle }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error creating PayPal sandbox order" };
  }
}

export async function capturePaypalOrder(
  userId: number,
  orderId: string,
  tier: string,
  billingCycle: string
): Promise<PaypalCaptureResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/billing/paypal/capture-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, orderId, tier, billingCycle }),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error capturing PayPal sandbox order" };
  }
}

export async function chargeSandboxCard(
  payload: CardChargeRequest
): Promise<PaypalCaptureResponse> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/billing/card/charge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error processing sandbox card payment" };
  }
}

export interface BillingTransactionRecord {
  id: number;
  company: string;
  userId?: number;
  adminEmail: string;
  orderId: string;
  invoiceNumber: string;
  tier: string;
  billingCycle: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  createdAt: string;
}

export async function fetchBillingTransactions(
  adminId?: number,
  company?: string
): Promise<{ success: boolean; message?: string; data?: BillingTransactionRecord[] }> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);
    const res = await fetch(`${API_BASE_URL}/api/billing/transactions?${params.toString()}`, {
      cache: "no-store",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error fetching billing transaction records" };
  }
}

export async function verifyEmail(token: string): Promise<{ success: boolean; message: string; data?: any }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/verify-email?token=${encodeURIComponent(token)}`, {
      method: "GET",
    });
    const data = await res.json();
    return data;
  } catch {
    return { success: false, message: "Failed to connect to authentication gateway." };
  }
}

export async function resendVerification(email: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/resend-verification`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    return data;
  } catch {
    return { success: false, message: "Failed to connect to authentication gateway." };
  }
}

export async function forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    return data;
  } catch {
    return { success: false, message: "Failed to connect to authentication gateway." };
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await res.json();
    return data;
  } catch {
    return { success: false, message: "Failed to connect to authentication gateway." };
  }
}

// --- BATCH 3: ENTERPRISE ADMINISTRATION & COMPLIANCE GOVERNANCE ---

export async function getOrganizationPolicy(
  adminId?: number,
  company?: string
): Promise<{ success: boolean; message: string; data?: OrganizationPolicy }> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);

    const res = await fetch(`${API_BASE_URL}/api/admin/policy?${params.toString()}`);
    return await res.json();
  } catch {
    return { success: false, message: "Failed to fetch organization compliance policy." };
  }
}

export async function updateOrganizationPolicy(payload: {
  adminId?: number;
  company?: string;
  mfaEnforced: boolean;
  sessionDurationHours?: number;
}): Promise<{ success: boolean; message: string; data?: OrganizationPolicy }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/admin/policy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to update organization compliance policy." };
  }
}

export async function importUsersCsv(payload: {
  csvContent: string;
  adminId?: number;
  company?: string;
}): Promise<{ success: boolean; message: string; data?: CsvImportReport }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/admin/users/csv-import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to execute CSV roster import." };
  }
}

export async function getAdminSessions(
  adminId?: number,
  company?: string
): Promise<{ success: boolean; message: string; data?: SessionDto[] }> {
  try {
    const params = new URLSearchParams();
    if (adminId) params.append("adminId", adminId.toString());
    if (company) params.append("company", company);

    const res = await fetch(`${API_BASE_URL}/api/admin/sessions?${params.toString()}`);
    return await res.json();
  } catch {
    return { success: false, message: "Failed to retrieve active tenant sessions." };
  }
}

export async function revokeAdminSession(
  sessionId: number,
  adminId?: number
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/admin/sessions/${sessionId}/revoke${adminId ? `?adminId=${adminId}` : ""}`, {
      method: "POST",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to terminate session." };
  }
}

export async function revokeAdminUserSessions(
  userId: number,
  adminId?: number
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/admin/sessions/revoke-user?userId=${userId}${adminId ? `&adminId=${adminId}` : ""}`, {
      method: "POST",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to terminate user sessions." };
  }
}

export async function getUserSessions(
  userId: number,
  currentSsoToken?: string
): Promise<{ success: boolean; message: string; data?: SessionDto[] }> {
  try {
    const params = new URLSearchParams({ userId: userId.toString() });
    if (currentSsoToken) params.append("ssoToken", currentSsoToken);

    const res = await fetch(`${API_BASE_URL}/api/auth/sessions?${params.toString()}`);
    return await res.json();
  } catch {
    return { success: false, message: "Failed to retrieve active user sessions." };
  }
}

export async function revokeUserSession(
  sessionId: number,
  userId: number
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/sessions/${sessionId}/revoke?userId=${userId}`, {
      method: "POST",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to terminate session." };
  }
}

export async function revokeUserOtherSessions(
  userId: number,
  ssoToken: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/sessions/revoke-others?userId=${userId}&ssoToken=${encodeURIComponent(ssoToken)}`, {
      method: "POST",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to terminate other sessions." };
  }
}

export async function checkWorkspaceAvailability(
  company: string
): Promise<{ available: boolean; company: string; reason?: string }> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/auth/workspace-available?company=${encodeURIComponent(company.trim())}`,
      { cache: "no-store" }
    );
    const json = await res.json().catch(() => null);
    if (res.ok && json?.data) {
      return {
        available: Boolean(json.data.available),
        company: json.data.company || company.trim().toLowerCase(),
        reason: json.data.reason,
      };
    }
    return { available: true, company: company.trim().toLowerCase() };
  } catch {
    return { available: true, company: company.trim().toLowerCase() };
  }
}

export async function changeUserPassword(
  payload: ChangePasswordPayload
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch {
    return { success: false, message: "Network error connecting to Sentinel Security Gateway." };
  }
}

export async function getPersonalAuditLogs(
  userId: number,
  limit: number = 15
): Promise<{ success: boolean; message?: string; data?: SecurityAuditRecord[] }> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/audit-logs?userId=${userId}&limit=${limit}`, {
      cache: "no-store",
    });
    return await res.json();
  } catch {
    return { success: false, message: "Failed to load personal security audit feed." };
  }
}

export async function getSystemStatus(): Promise<import("@/types/status").SystemTelemetry | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/status/system`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

