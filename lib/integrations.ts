import { AppIntegration, BoilerplateTemplate, BackendServiceResponse, IntegrationType } from "@/types/integration";

export const BOILERPLATE_TEMPLATES: BoilerplateTemplate[] = [
  {
    id: "acme-hr",
    name: "Acme HR Portal",
    category: "Enterprise HR & Directory",
    iconType: "acme-hr",
    type: "sso_oauth",
    description: "Enterprise human resources management, employee records, and directory synchronization client (Acme Corp).",
    mockClientId: "acme_hr_portal_3001",
    loginUrl: "https://demo-apps-blue.vercel.app",
  },
  {
    id: "fintech-payroll",
    name: "FinTech Payroll Portal",
    category: "Financial Disbursals & Compliance",
    iconType: "fintech-payroll",
    type: "sso_oauth",
    description: "Automated payroll disbursement engine, compensation auditing, and fiscal ledger governance client (FinTech Global).",
    mockClientId: "fintech_payroll_portal_3002",
    loginUrl: "https://demo-apps-sfjl.vercel.app",
  },
  {
    id: "devops-incident",
    name: "DevOps Incident Portal",
    category: "Production Incident Command",
    iconType: "devops-incident",
    type: "sso_oauth",
    description: "Real-time service reliability monitoring, distributed tracing, and incident response orchestration client (Nexus Ops).",
    mockClientId: "devops_incident_portal_3003",
    loginUrl: "https://demo-apps-fjk5.vercel.app",
  },
  {
    id: "anzora",
    name: "Anzora",
    category: "Zero-Trust Access Mesh",
    logo: "/images/logo-anzora.svg",
    iconType: "anzora",
    type: "sso_oauth",
    description: "Zero-Trust mesh network identity provider and distributed device authentication.",
    mockClientId: "anzora_mesh_sec_9918",
    loginUrl: "/apps/anzora",
  },
  {
    id: "calyx",
    name: "Calyx Cloud",
    category: "SaaS Governance Suite",
    logo: "/images/logo-calyx.svg",
    iconType: "calyx",
    type: "sso_oauth",
    description: "Cloud security posture governance, continuous SaaS audit and compliance engine.",
    mockClientId: "calyx_cloud_gov_8271",
    loginUrl: "/apps/calyx",
  },
  {
    id: "omniauth",
    name: "OmniAuth API",
    category: "Cloud Auth API Service",
    logo: "/images/logo-omniauth.svg",
    iconType: "omniauth",
    type: "rest_api",
    description: "Enterprise multi-protocol token authorization API with centralized MFA policy.",
    mockClientId: "omniauth_token_api_3812",
    loginUrl: "/apps/omniauth",
  },
  {
    id: "skyeagle",
    name: "SkyEagle",
    category: "Continuous Threat Radar",
    logo: "/images/logo-skyeagle.svg",
    iconType: "skyeagle",
    type: "sso_oauth",
    description: "Real-time threat intelligence and continuous behavioral anomaly detection radar.",
    mockClientId: "skyeagle_radar_det_4102",
    loginUrl: "/apps/skyeagle",
  },
  {
    id: "google",
    name: "Google Workspace",
    category: "Enterprise Cloud Identity",
    iconType: "google",
    type: "sso_oauth",
    description: "OIDC multi-tenant SSO federation and Google Workspace directory sync.",
    defaultScopes: ["openid", "email", "profile"],
    mockClientId: "apps.googleusercontent.com/948210382910",
    loginUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  },
  {
    id: "github",
    name: "GitHub Enterprise",
    category: "Developer Access & Org SSO",
    iconType: "github",
    type: "sso_oauth",
    description: "GitHub OAuth token authorization with organization membership assertion.",
    defaultScopes: ["read:user", "user:email"],
    mockClientId: "gh_client_83bf9102c91823ab",
    loginUrl: "https://github.com/login/oauth/authorize",
  },
  {
    id: "microsoft",
    name: "Microsoft Entra ID",
    category: "Azure Cloud Active Directory",
    iconType: "microsoft",
    type: "sso_oauth",
    description: "Microsoft Identity Platform authentication with conditional access tokens.",
    defaultScopes: ["User.Read", "Directory.AccessAsUser.All"],
    mockClientId: "ms_tenant_019283-4819-bb12",
    loginUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  },
];

export interface VaultPreset {
  id: string;
  name: string;
  category: string;
  iconType: "facebook" | "github" | "google" | "custom";
  loginUrl: string;
  description: string;
  placeholderUser: string;
}

export const VAULT_PRESETS: VaultPreset[] = [
  {
    id: "facebook",
    name: "Facebook",
    category: "Social Network",
    iconType: "facebook",
    loginUrl: "https://www.facebook.com/login",
    description: "Store personal or business Facebook credentials. Unlocked upon Sentinel Mobile YES / NO push approval.",
    placeholderUser: "name@example.com or phone number",
  },
  {
    id: "github",
    name: "GitHub",
    category: "Developer Platform",
    iconType: "github",
    loginUrl: "https://github.com/login",
    description: "Store GitHub personal credentials with Sentinel out-of-band push verification.",
    placeholderUser: "username or email",
  },
  {
    id: "google",
    name: "Gmail / Google",
    category: "Email & Workspace",
    iconType: "google",
    loginUrl: "https://accounts.google.com/signin",
    description: "Store Google / Gmail credentials secured by Sentinel biometric / push confirmation.",
    placeholderUser: "username@gmail.com",
  },
];

// Defaults removed - newly registered users start with a clean empty dashboard
export const DEFAULT_APPS: AppIntegration[] = [];

const STORAGE_KEY = "sentinel_dashboard_integrations";

export function formatCurrentTime(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function getLogoForService(name: string, iconType?: string): string | undefined {
  const lowerName = name.toLowerCase();
  const lowerIcon = (iconType || "").toLowerCase();
  if (lowerName.includes("anzora") || lowerIcon === "anzora") return "/images/logo-anzora.svg";
  if (lowerName.includes("calyx") || lowerIcon === "calyx") return "/images/logo-calyx.svg";
  if (lowerName.includes("omniauth") || lowerIcon === "omniauth") return "/images/logo-omniauth.svg";
  if (lowerName.includes("skyeagle") || lowerIcon === "skyeagle") return "/images/logo-skyeagle.svg";
  return undefined;
}

export function backendToAppIntegration(service: BackendServiceResponse): AppIntegration {
  const isBoilerplate = ["acme-hr", "fintech-payroll", "devops-incident", "facebook", "google", "github", "microsoft", "anzora", "calyx", "omniauth", "skyeagle"].includes(service.iconType?.toLowerCase() || "");
  const normalizedType = (service.authProtocol?.toLowerCase() || "sso_oauth") as IntegrationType;
  const logo = getLogoForService(service.name, service.iconType);

  return {
    id: service.id,
    backendId: service.id,
    userId: service.userId,
    name: service.name,
    category: service.category || "Enterprise Service",
    logo,
    iconType: (service.iconType as any) || (isBoilerplate ? (service.iconType as any) : "custom"),
    status: (service.status as any) || "Active",
    statusColor: service.mfaRequired ? "bg-emerald-400" : "bg-cyan-400",
    type: normalizedType,
    isBoilerplate,
    isCustom: !isBoilerplate,
    loginUrl: service.loginUrl,
    clientId: service.clientId,
    isVault: Boolean(service.authProtocol?.toLowerCase() === "vault" || service.isVault),
    vaultUsername: service.vaultUsername,
    metrics: {
      lastLogin: service.lastLogin ? service.lastLogin : "Never logged in",
      lastActive: service.lastActive ? service.lastActive : "Inactive",
      totalLogins: service.totalLogins || 0,
      activeSessions: service.totalLogins > 0 ? 1 : 0,
      latencyMs: 35,
      mfaRequired: service.mfaRequired,
    },
  };
}

export function getStoredIntegrations(userId?: number): AppIntegration[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const key = userId ? `${STORAGE_KEY}_u${userId}` : STORAGE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveStoredIntegrations(apps: AppIntegration[], userId?: number): void {
  if (typeof window === "undefined") return;
  try {
    const key = userId ? `${STORAGE_KEY}_u${userId}` : STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(apps));
    window.dispatchEvent(
      new CustomEvent("SENTINEL_INTEGRATIONS_UPDATED", {
        detail: { userId, apps },
      })
    );
  } catch (err) {
    console.error("Failed to save integrations to localStorage", err);
  }
}

export function resolveServiceUrl(url?: string, clientIdOrId?: string): string {
  const targetUrl = url || "";
  const key = (clientIdOrId || "").toLowerCase();
  if (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    if (key.includes("fintech") || key.includes("3002") || targetUrl.includes("demo-apps-sfjl.vercel.app") || targetUrl.includes("3002")) {
      return "http://localhost:3002";
    }
    if (key.includes("acme") || key.includes("3001") || targetUrl.includes("demo-apps-blue.vercel.app") || targetUrl.includes("3001")) {
      return "http://localhost:3001";
    }
    if (key.includes("devops") || key.includes("3003") || targetUrl.includes("demo-apps-fjk5.vercel.app") || targetUrl.includes("3003")) {
      return "http://localhost:3003";
    }
  }
  return targetUrl;
}

export async function testConnectionPing(url: string): Promise<{ success: boolean; latencyMs: number; message: string }> {
  const start = performance.now();
  try {
    const target = url.trim();
    if (!target.startsWith("http://") && !target.startsWith("https://")) {
      return { success: false, latencyMs: 0, message: "Invalid URL protocol. Must start with http:// or https://" };
    }
    const res = await fetch(target, { method: "HEAD", mode: "no-cors" });
    const end = performance.now();
    return {
      success: true,
      latencyMs: Math.round(end - start),
      message: `Endpoint reachable. Protocol status: ${res.type}.`,
    };
  } catch (err: any) {
    const end = performance.now();
    return {
      success: false,
      latencyMs: Math.round(end - start),
      message: err.message || "Failed to reach endpoint.",
    };
  }
}
