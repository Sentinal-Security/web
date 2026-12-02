"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { User } from "@/types/auth";
import { AdminUser, OrganizationPolicy, SessionDto, CsvImportReport } from "@/types/admin";
import { getStoredSession, updateStoredUser, clearSession } from "@/lib/session";
import { useAdmin } from "@/hooks/useAdmin";
import { useIntegrations } from "@/hooks/useIntegrations";
import {
  updateUserProfile,
  getOrganizationPolicy,
  updateOrganizationPolicy,
  importUsersCsv,
  getAdminSessions,
  revokeAdminSession,
  revokeAdminUserSessions,
  validateSsoSession,
  logoutSession,
  fetchBillingTier,
} from "@/lib/api";
import { SecurityAuditPanel } from "@/components/SecurityAuditPanel";
import { AdminTransactionsPanel } from "@/components/AdminTransactionsPanel";
import { ThemeToggleButton } from "@/components/ThemeProvider";
import { NotificationBell } from "@/components/NotificationBell";
import { UserAvatar, resizeImageToAvatarDataUrl } from "@/components/UserAvatar";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import { useInactivityTimeout } from "@/hooks/useInactivityTimeout";
import { InactivityWarningModal } from "@/components/session/InactivityWarningModal";

function generateSecureTempPassword(prefix = "Sec!"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!#$*";
  const buf = new Uint32Array(8);
  crypto.getRandomValues(buf);
  let result = prefix;
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(buf[i] % chars.length);
  }
  return result;
}

export default function UserManagementPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Profile Modal State
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editProfilePicture, setEditProfilePicture] = useState<string | null | undefined>(undefined);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Authentication & Guard
  const [adminViewTab, setAdminViewTab] = useState<"directory" | "sessions" | "policy" | "audit" | "transactions">("directory");

  // Organization Compliance Policy State
  const [orgPolicy, setOrgPolicy] = useState<OrganizationPolicy | null>(null);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Active Sessions Explorer State
  const [adminSessions, setAdminSessions] = useState<SessionDto[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionSearchQuery, setSessionSearchQuery] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState<number | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // CSV Roster Import State
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvErr, setCsvErr] = useState("");
  const [csvPreviewRows, setCsvPreviewRows] = useState<Array<{ fullName: string; email: string; role: string; tempPass: string }>>([]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab");
      if (tabParam === "audit" || tabParam === "sessions" || tabParam === "policy" || tabParam === "transactions") {
        setAdminViewTab(tabParam as any);
      }
    }
  }, []);

  useEffect(() => {
    const session = getStoredSession();
    if (!session || !session.user) {
      router.push("/login");
      return;
    }
    if (session.user.role !== "ADMIN") {
      router.push("/dashboard");
      return;
    }

    validateSsoSession(session.user.userId, session.token).then((res) => {
      if (!res.success && !res.networkError) {
        clearSession();
        router.push("/login?error=session_terminated");
      }
    });

    setCurrentUser(session.user);
    setEditFullName(session.user.fullName || "");
  }, [router]);

  const isAdmin = currentUser?.role === "ADMIN";

  // Admin Hook (Tenant-isolated by admin ID and company workspace)
  const {
    users,
    loading: usersLoading,
    actionError,
    actionSuccess,
    loadUsers,
    createUser,
    batchCreateUsers,
    deleteUser,
    unlockUser,
    assignService,
    revokeService,
    exportCsv,
    clearFeedback,
  } = useAdmin(isAdmin, currentUser?.userId, currentUser?.company);

  // Integrations Hook (to get catalog services for assignment)
  const { apps: catalogServices } = useIntegrations(currentUser?.userId);

  const [planLimits, setPlanLimits] = useState<{
    maxApps: number;
    maxUsersPerApp: number;
    displayName: string;
  } | null>(null);

  useEffect(() => {
    if (!currentUser?.userId) return;
    fetchBillingTier(currentUser.userId, currentUser.company).then((res) => {
      if (res.success && res.data?.limits) {
        setPlanLimits(res.data.limits);
      }
    });
  }, [currentUser?.userId, currentUser?.company]);

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [mfaFilter, setMfaFilter] = useState<"ALL" | "ENROLLED" | "UNPAIRED">("ALL");

  // Unified Provisioning Modal State (Single + Bulk)
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [provisionTab, setProvisionTab] = useState<"single" | "bulk" | "csv">("single");

  // Single Member Provisioning Form State
  const [singleName, setSingleName] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleRole, setSingleRole] = useState<string>("USER");
  const [singlePasswordMode, setSinglePasswordMode] = useState<"auto" | "custom">("auto");
  const [singleTempPassword, setSingleTempPassword] = useState("");
  const [singleCustomPassword, setSingleCustomPassword] = useState("");
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleErr, setSingleErr] = useState("");

  // Bulk Provisioning Form State
  const [bulkMode, setBulkMode] = useState<"count" | "roster">("count");
  const [bulkCount, setBulkCount] = useState<number>(5);
  const [bulkPrefix, setBulkPrefix] = useState("Member");
  const [bulkRosterText, setBulkRosterText] = useState("");
  const [bulkPasswordMode, setBulkPasswordMode] = useState<"unique" | "uniform">("unique");
  const [bulkUniformPassword, setBulkUniformPassword] = useState("Welcome2026!Temp");
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkErr, setBulkErr] = useState("");

  // Post-Provision Credentials Handoff Modal State
  const [credentialsModalOpen, setCredentialsModalOpen] = useState(false);
  const [createdCredentialsList, setCreatedCredentialsList] = useState<
    Array<{ fullName: string; email: string; tempPass: string; role: string }>
  >([]);
  const [credentialsCopied, setCredentialsCopied] = useState(false);

  // Service Assignment Modal State
  const [assignModalUserId, setAssignModalUserId] = useState<number | null>(null);
  const assignModalUser = useMemo(
    () => users.find((u) => u.id === assignModalUserId) || null,
    [users, assignModalUserId]
  );

  // Application-to-Users Assignment Modal State (deep-linked via ?assignServiceId=)
  const [assignModalServiceId, setAssignModalServiceId] = useState<number | null>(null);
  const assignModalService = useMemo(
    () =>
      catalogServices.find(
        (svc) => Number(svc.backendId || svc.id) === assignModalServiceId
      ) || null,
    [catalogServices, assignModalServiceId]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const rawServiceId = params.get("assignServiceId");
    if (rawServiceId) {
      const parsed = Number(rawServiceId);
      if (Number.isFinite(parsed) && parsed > 0) {
        setAssignModalServiceId(parsed);
      }
    }
  }, []);

  // Quick Invite Modal State
  const [inviteModalUser, setInviteModalUser] = useState<AdminUser | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  // Delete User Confirmation State
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<AdminUser | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);

  // Filtered User List
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.role && u.role.toLowerCase().includes(q));

      const matchesRole = roleFilter === "ALL" || u.role.toUpperCase() === roleFilter;
      const matchesMfa =
        mfaFilter === "ALL" ||
        (mfaFilter === "ENROLLED" && u.mfaEnabled) ||
        (mfaFilter === "UNPAIRED" && !u.mfaEnabled);

      return matchesSearch && matchesRole && matchesMfa;
    });
  }, [users, searchQuery, roleFilter, mfaFilter]);

  // Handle Opening Provisioning Modal
  const handleOpenProvisionModal = () => {
    setSingleErr("");
    setBulkErr("");
    setSingleTempPassword(generateSecureTempPassword());
    setProvisionModalOpen(true);
  };

  const handleRegenerateSinglePassword = () => {
    setSingleTempPassword(generateSecureTempPassword());
  };

  // Real-Time Computed Bulk Users Preview
  const parsedBulkUsers = useMemo(() => {
    const cleanDomain = currentUser?.company?.toLowerCase().trim().replace(/^@/, "") || "sentinal.corp";
    const list: Array<{ fullName: string; email: string; password: string; role: "USER" }> = [];

    if (bulkMode === "count") {
      const count = Math.max(1, Math.min(Number(bulkCount) || 1, 50));
      const cleanPrefix = bulkPrefix.trim() || "Member";
      const baseSlug = cleanPrefix.toLowerCase().replace(/[^a-z0-9]/g, "_");

      for (let i = 1; i <= count; i++) {
        const pwd =
          bulkPasswordMode === "unique"
            ? generateSecureTempPassword(`Sec${i}!`)
            : bulkUniformPassword.trim() || "Welcome2026!Temp";
        list.push({
          fullName: `${cleanPrefix} ${i}`,
          email: `${baseSlug}_${i}@${cleanDomain}`,
          password: pwd,
          role: "USER",
        });
      }
    } else {
      const lines = bulkRosterText
        .split(/[\n,]+/)
        .map((l) => l.trim())
        .filter(Boolean);

      lines.slice(0, 50).forEach((entry, idx) => {
        let name = "";
        let email = "";
        if (entry.includes("@")) {
          email = entry.toLowerCase();
          const namePart = entry.split("@")[0].replace(/[._-]/g, " ");
          name = namePart.charAt(0).toUpperCase() + namePart.slice(1);
        } else {
          name = entry;
          const slug = entry.toLowerCase().replace(/[^a-z0-9]/g, "_");
          email = `${slug}@${cleanDomain}`;
        }
        const pwd =
          bulkPasswordMode === "unique"
            ? generateSecureTempPassword(`Sec${idx + 1}!`)
            : bulkUniformPassword.trim() || "Welcome2026!Temp";
        list.push({
          fullName: name || `Member ${idx + 1}`,
          email,
          password: pwd,
          role: "USER",
        });
      });
    }
    return list;
  }, [bulkMode, bulkCount, bulkPrefix, bulkRosterText, bulkPasswordMode, bulkUniformPassword, currentUser?.company]);

  // Handle Single Member Creation
  const handleCreateSingleUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSingleErr("");

    if (!singleName.trim() || !singleEmail.trim()) {
      setSingleErr("Full name and email are required.");
      return;
    }

    const finalPassword = singlePasswordMode === "auto" ? singleTempPassword : singleCustomPassword.trim();
    if (!finalPassword || finalPassword.length < 8) {
      setSingleErr("Password must be at least 8 characters.");
      return;
    }

    setSingleLoading(true);
    const created = await createUser({
      fullName: singleName.trim(),
      email: singleEmail.trim().toLowerCase(),
      password: finalPassword,
      role: singleRole,
      company: currentUser?.company,
    });
    setSingleLoading(false);

    if (created) {
      setProvisionModalOpen(false);
      setCreatedCredentialsList([
        {
          fullName: created.fullName,
          email: created.email,
          tempPass: finalPassword,
          role: created.role || singleRole,
        },
      ]);
      setCredentialsCopied(false);
      setCredentialsModalOpen(true);
      setSingleName("");
      setSingleEmail("");
      setSingleCustomPassword("");
      setSingleRole("USER");
    } else {
      setSingleErr("Failed to create user. Ensure email is unique within the system.");
    }
  };

  // Handle Bulk Member Creation
  const handleExecuteBulkProvision = async () => {
    if (parsedBulkUsers.length === 0) {
      setBulkErr("Please configure at least 1 account to provision.");
      return;
    }

    setBulkLoading(true);
    setBulkErr("");

    const created = await batchCreateUsers({
      users: parsedBulkUsers.map((u) => ({
        fullName: u.fullName,
        email: u.email,
        password: u.password,
        role: "USER",
        serviceIds: [],
      })),
    });
    setBulkLoading(false);

    if (created && created.length > 0) {
      setProvisionModalOpen(false);
      const creds = created.map((c) => ({
        fullName: c.fullName,
        email: c.email,
        tempPass:
          (c as { temporaryPassword?: string }).temporaryPassword ||
          parsedBulkUsers.find((u) => u.email.toLowerCase() === c.email.toLowerCase())?.password ||
          "TempPass",
        role: c.role || "USER",
      }));
      setCreatedCredentialsList(creds);
      setCredentialsCopied(false);
      setCredentialsModalOpen(true);
      setBulkRosterText("");
    } else {
      setBulkErr("Failed to provision batch. Verify that email addresses are unique.");
    }
  };

  // Handle Copy All Credentials
  const handleCopyAllCredentials = () => {
    const company = currentUser?.company || "Organization";
    const header = [
      `SENTINEL ENTERPRISE IAM - PROVISIONED CREDENTIALS`,
      `Tenant Workspace: @${company}`,
      `Generated: ${new Date().toLocaleString()}`,
      `Total Accounts: ${createdCredentialsList.length}`,
      "==================================================",
      "",
    ];
    const rows = createdCredentialsList.map(
      (c, idx) =>
        `${idx + 1}. ${c.fullName}\n   Email: ${c.email}\n   Temporary Password: ${c.tempPass}\n   Role: ${c.role || "USER"}\n`
    );
    const footer = [
      "==================================================",
      "Instructions: Provide credentials to employees. Employees must authenticate and pair MFA on first sign-in.",
    ];
    const fullText = [...header, ...rows, ...footer].join("\n");
    navigator.clipboard.writeText(fullText);
    setCredentialsCopied(true);
    setTimeout(() => setCredentialsCopied(false), 2000);
  };

  // Handle Export Credentials to CSV
  const handleExportCredentialsCsv = () => {
    const rows = [
      ["Full Name", "Email Address", "Temporary Password", "Role", "Company Workspace"],
      ...createdCredentialsList.map((c) => [c.fullName, c.email, c.tempPass, c.role, currentUser?.company || ""]),
    ];
    const csvContent =
      "data:text/csv;charset=utf-8," + rows.map((e) => e.map((val) => `"${val}"`).join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `sentinel_credentials_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handle Profile Update (Name Only)
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!editFullName.trim()) {
      setProfileError("Account name cannot be empty.");
      return;
    }

    setProfileSaving(true);
    setProfileError("");
    setProfileSuccess("");

    const res = await updateUserProfile(currentUser.userId, editFullName.trim(), editProfilePicture);
    setProfileSaving(false);

    if (res.success) {
      const nextPic = res.profilePicture !== undefined ? res.profilePicture : editProfilePicture;
      updateStoredUser({ fullName: editFullName.trim(), profilePicture: nextPic ?? null });
      setCurrentUser((prev) => (prev ? { ...prev, fullName: editFullName.trim(), profilePicture: nextPic ?? null } : prev));
      setProfileSuccess("Profile updated successfully.");
      setTimeout(() => {
        setProfileModalOpen(false);
        setProfileSuccess("");
      }, 1200);
    } else {
      setProfileError(res.message || "Failed to update account name.");
    }
  };

  // Handle User Deletion
  const handleConfirmDelete = async () => {
    if (!deleteConfirmUser) return;
    setDeletingUserId(deleteConfirmUser.id);
    await deleteUser(deleteConfirmUser.id);
    setDeletingUserId(null);
    setDeleteConfirmUser(null);
  };

  // Data Loaders for Policy and Active Sessions
  const loadOrgPolicy = useCallback(async () => {
    if (!currentUser?.company) return;
    setPolicyLoading(true);
    const res = await getOrganizationPolicy(currentUser.userId, currentUser.company);
    setPolicyLoading(false);
    if (res.success && res.data) {
      setOrgPolicy(res.data);
    }
  }, [currentUser?.company, currentUser?.userId]);

  const loadAdminSessions = useCallback(async () => {
    if (!currentUser?.company) return;
    setSessionsLoading(true);
    const res = await getAdminSessions(currentUser.userId, currentUser.company);
    setSessionsLoading(false);
    if (res.success && res.data) {
      setAdminSessions(res.data);
    }
  }, [currentUser?.company, currentUser?.userId]);

  useEffect(() => {
    if (isAdmin && currentUser?.company) {
      loadOrgPolicy();
      loadAdminSessions();
    }
  }, [isAdmin, currentUser?.company, loadOrgPolicy, loadAdminSessions]);

  // Policy Handlers
  const handleTogglePolicyMfa = async () => {
    if (!currentUser?.company) return;
    setPolicySaving(true);
    setPolicyFeedback(null);
    const nextVal = !orgPolicy?.mfaEnforced;
    const res = await updateOrganizationPolicy({
      adminId: currentUser.userId,
      company: currentUser.company,
      mfaEnforced: nextVal,
      sessionDurationHours: orgPolicy?.sessionDurationHours || 24,
    });
    setPolicySaving(false);
    if (res.success && res.data) {
      setOrgPolicy(res.data);
      setPolicyFeedback({
        type: "success",
        text: `Organization policy updated: Multi-Factor Authentication is now ${nextVal ? "ENFORCED" : "OPTIONAL"}.`,
      });
    } else {
      setPolicyFeedback({
        type: "error",
        text: res.message || "Failed to update organization security policy.",
      });
    }
  };

  const handleUpdateSessionDuration = async (nextHours: number) => {
    if (!currentUser?.company) return;
    setPolicySaving(true);
    setPolicyFeedback(null);
    const res = await updateOrganizationPolicy({
      adminId: currentUser.userId,
      company: currentUser.company,
      mfaEnforced: Boolean(orgPolicy?.mfaEnforced),
      sessionDurationHours: nextHours,
    });
    setPolicySaving(false);
    if (res.success && res.data) {
      setOrgPolicy(res.data);
      setPolicyFeedback({
        type: "success",
        text: `Organization policy updated: Maximum SSO session lifespan set to ${nextHours} hours.`,
      });
    } else {
      setPolicyFeedback({
        type: "error",
        text: res.message || "Failed to update session lifespan policy.",
      });
    }
  };

  // Sessions Handlers
  const handleRevokeSession = async (sessionId: number) => {
    setRevokingSessionId(sessionId);
    setSessionFeedback(null);
    const res = await revokeAdminSession(sessionId, currentUser?.userId);
    setRevokingSessionId(null);
    if (res.success) {
      setAdminSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setSessionFeedback({ type: "success", text: `Session #${sessionId} terminated successfully.` });
    } else {
      setSessionFeedback({ type: "error", text: res.message || "Failed to terminate session." });
    }
  };

  const handleRevokeAllUserSessions = async (userId: number, email: string) => {
    setSessionFeedback(null);
    const res = await revokeAdminUserSessions(userId, currentUser?.userId);
    if (res.success) {
      setAdminSessions((prev) => prev.filter((s) => s.userId !== userId));
      setSessionFeedback({ type: "success", text: `All active sessions for ${email} terminated.` });
    } else {
      setSessionFeedback({ type: "error", text: res.message || "Failed to terminate user sessions." });
    }
  };

  // Filtered Sessions
  const filteredSessions = useMemo(() => {
    if (!sessionSearchQuery.trim()) return adminSessions;
    const q = sessionSearchQuery.toLowerCase();
    return adminSessions.filter(
      (s) =>
        s.userEmail.toLowerCase().includes(q) ||
        s.clientIp.toLowerCase().includes(q) ||
        s.clientOrigin.toLowerCase().includes(q) ||
        s.userAgent.toLowerCase().includes(q)
    );
  }, [adminSessions, sessionSearchQuery]);

  // CSV Roster Handlers
  const handleDownloadCsvTemplate = () => {
    const template = "Full Name,Email,Role,Initial Password\nJane Doe,jane.doe@example.com,USER,TempPass@1234\nAlex Smith,alex.smith@example.com,ADMIN,TempPass@5678\nCarlos Ray,carlos.ray@example.com,USER,TempPass@9012\n";
    const blob = new Blob([template], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sentinel_roster_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseCsvText = (text: string) => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) return [];

    let nameCol = 0, emailCol = 1, roleCol = 2, passCol = 3;
    const header = lines[0].toLowerCase();
    let startIdx = 0;
    if (header.includes("email") || header.includes("name")) {
      startIdx = 1;
      const headers = lines[0].split(",");
      headers.forEach((h, i) => {
        const clean = h.trim().toLowerCase().replace(/^"|"$/g, "");
        if (clean.includes("name")) nameCol = i;
        else if (clean.includes("email")) emailCol = i;
        else if (clean.includes("role")) roleCol = i;
        else if (clean.includes("pass")) passCol = i;
      });
    }

    const preview: Array<{ fullName: string; email: string; role: string; tempPass: string }> = [];
    for (let i = startIdx; i < Math.min(lines.length, startIdx + 10); i++) {
      const parts = lines[i].split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
      if (parts.length > emailCol && parts[emailCol].includes("@")) {
        preview.push({
          fullName: parts[nameCol] || "Employee",
          email: parts[emailCol],
          role: parts[roleCol] || "USER",
          tempPass: parts[passCol] || "Auto-Generated",
        });
      }
    }
    return preview;
  };

  const handleCsvFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = String(evt.target?.result || "");
      setCsvText(content);
      const rows = parseCsvText(content);
      setCsvPreviewRows(rows);
    };
    reader.readAsText(file);
  };

  const handleExecuteCsvImport = async () => {
    if (!csvText.trim()) {
      setCsvErr("Please upload or paste a CSV roster first.");
      return;
    }
    setCsvLoading(true);
    setCsvErr("");
    const res = await importUsersCsv({
      csvContent: csvText,
      adminId: currentUser?.userId,
      company: currentUser?.company,
    });
    setCsvLoading(false);
    if (res.success && res.data) {
      if (res.data.credentials && res.data.credentials.length > 0) {
        setCreatedCredentialsList(
          res.data.credentials.map((c: { fullName: string; email: string; temporaryPassword: string; role: string }) => ({
            fullName: c.fullName,
            email: c.email,
            tempPass: c.temporaryPassword,
            role: c.role,
          }))
        );
        setCredentialsModalOpen(true);
      }
      setProvisionModalOpen(false);
      setCsvText("");
      setCsvFileName("");
      setCsvPreviewRows([]);
      loadUsers();
    } else {
      setCsvErr(res.message || "Failed to import CSV roster.");
    }
  };

  const handleSignOut = () => {
    const session = getStoredSession();
    if (session?.token) {
      logoutSession(session.token).catch(() => {});
    }
    clearSession();
    router.push("/login");
  };

  const handleInactivityTimeout = useCallback(() => {
    const session = getStoredSession();
    if (session?.token) {
      logoutSession(session.token).catch(() => {});
    }
    clearSession();
    router.push("/login?reason=inactivity_timeout");
  }, [router]);

  const {
    isWarningOpen: isInactivityWarningOpen,
    secondsRemaining: inactivitySecondsRemaining,
    extendSession: extendInactivitySession,
  } = useInactivityTimeout({
    timeoutMinutes: 15,
    warningSeconds: 60,
    onTimeout: handleInactivityTimeout,
    enabled: Boolean(currentUser),
  });

  return (
    <div className="min-h-screen w-full relative flex bg-[#030712] text-slate-100 font-sans selection:bg-cyan-500 selection:text-black">
      <WorkspaceSidebar
        activeSection={adminViewTab === "audit" ? "audit" : "users"}
        user={currentUser}
        sidebarOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        onSelectUsersTab={(tab) => setAdminViewTab(tab === "users" ? "directory" : "audit")}
        onLogout={handleSignOut}
      />
      <div className="flex-1 min-w-0 flex flex-col">
      {/* Top Enterprise Bar */}
      <header className="sticky top-0 z-30 bg-black/80 backdrop-blur-md border-b border-cyan-500/20 px-6 sm:px-10 py-3.5 flex items-center justify-between no-print">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="text-xs font-semibold text-slate-300">
            {adminViewTab === "audit"
              ? "Audit Logs"
              : adminViewTab === "transactions"
              ? "Billing & Invoices"
              : adminViewTab === "sessions"
              ? "Active Sessions"
              : "User Directory & Access Provisioning"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <NotificationBell userId={currentUser?.userId} company={currentUser?.company} />
          <ThemeToggleButton />
          <Link
            href="/dashboard"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-elevated border border-line-subtle text-ink-secondary hover:text-ink-primary text-xs font-medium transition-all"
          >
            <span>Back to Dashboard</span>
          </Link>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenProvisionModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Provision Members</span>
            </button>
          )}

          {/* Profile Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-500/40 transition-all cursor-pointer"
            >
              <UserAvatar
                fullName={currentUser?.fullName}
                email={currentUser?.email}
                profilePicture={currentUser?.profilePicture}
                size="sm"
              />
              <span className="text-xs font-semibold text-white max-w-[100px] truncate hidden md:inline">
                {currentUser?.fullName || currentUser?.email}
              </span>
              <svg className="w-3 h-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {profileDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-950 border border-white/10 p-2 shadow-2xl z-50">
                <div className="px-3 py-2 border-b border-white/5 mb-1">
                  <p className="text-xs font-bold text-white truncate">{currentUser?.fullName}</p>
                  <p className="text-[11px] text-slate-400 truncate">{currentUser?.email}</p>
                  <span className="inline-block mt-1 text-[9px] px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-400 border border-cyan-800 font-semibold">
                    {currentUser?.role || "USER"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    setProfileModalOpen(true);
                  }}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                  <span>Edit Profile Name</span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 sm:px-10 py-8 flex flex-col gap-6">
        {/* Banner Feedback */}
        {actionSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
            <span>{actionSuccess}</span>
            <button type="button" onClick={clearFeedback} className="text-emerald-400 hover:text-white cursor-pointer text-xs font-bold">
              CLEAR
            </button>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
            <span>{actionError}</span>
            <button type="button" onClick={clearFeedback} className="text-rose-400 hover:text-white cursor-pointer text-xs font-bold">
              CLEAR
            </button>
          </div>
        )}

        {/* Company Workspace Tenant Isolation Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-black border border-purple-500/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white tracking-wide">
                  Company Workspace: <span className="text-purple-400 font-mono">@{currentUser?.company || "Primary Organization"}</span>
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Tenant Isolated
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Multi-tenant security active. You only manage users and provision services within this company.
              </p>
            </div>
          </div>
        </div>

        {/* Admin Navigation View Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3 no-print">
          <button
            type="button"
            onClick={() => setAdminViewTab("directory")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              adminViewTab === "directory"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <span>Member Directory</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              {users.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminViewTab("sessions")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              adminViewTab === "sessions"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Active Sessions</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
              {adminSessions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminViewTab("policy")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              adminViewTab === "policy"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            <span>Compliance Policy</span>
            <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded uppercase font-bold border ${
              orgPolicy?.mfaEnforced
                ? "bg-emerald-950 text-emerald-300 border-emerald-800"
                : "bg-slate-800 text-slate-400 border-slate-700"
            }`}>
              {orgPolicy?.mfaEnforced ? "MFA Enforced" : "MFA Optional"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminViewTab("audit")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              adminViewTab === "audit"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>Security &amp; Audit Logs</span>
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          </button>

          <button
            type="button"
            onClick={() => setAdminViewTab("transactions")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              adminViewTab === "transactions"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
            </svg>
            <span>Billing &amp; Invoices</span>
          </button>
        </div>

        {adminViewTab === "audit" ? (
          <SecurityAuditPanel adminId={currentUser?.userId} company={currentUser?.company} />
        ) : adminViewTab === "transactions" ? (
          <AdminTransactionsPanel adminId={currentUser?.userId} company={currentUser?.company} />
        ) : adminViewTab === "sessions" ? (
          <div className="space-y-6">
            {/* Session Feedback Banner */}
            {sessionFeedback && (
              <div className={`p-3.5 rounded-2xl text-xs flex items-center justify-between ${
                sessionFeedback.type === "success"
                  ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border border-rose-500/30 text-rose-300"
              }`}>
                <span>{sessionFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setSessionFeedback(null)}
                  className="text-slate-400 hover:text-white font-bold cursor-pointer"
                >
                  CLEAR
                </button>
              </div>
            )}

            {/* Metrics Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Live Sessions</span>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-2xl font-bold text-cyan-400">{adminSessions.length}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                    SSO Tokens
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Distinct Active Accounts</span>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-2xl font-bold text-white">
                    {new Set(adminSessions.map((s) => s.userId)).size}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300">
                    Members
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Tenant Scope</span>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-sm font-bold text-white font-mono truncate">
                    @{currentUser?.company || "Organization"}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                    Isolated
                  </span>
                </div>
              </div>
            </div>

            {/* Filter and Refresh Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-black/60 border border-white/10">
              <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/10">
                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={sessionSearchQuery}
                  onChange={(e) => setSessionSearchQuery(e.target.value)}
                  placeholder="Filter sessions by email, IP, origin application, or device..."
                  className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-none"
                />
                {sessionSearchQuery && (
                  <button type="button" onClick={() => setSessionSearchQuery("")} className="text-slate-500 hover:text-white text-xs font-bold">
                    CLEAR
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={loadAdminSessions}
                disabled={sessionsLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
              >
                <svg className={`w-3.5 h-3.5 ${sessionsLoading ? "animate-spin text-cyan-400" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{sessionsLoading ? "Refreshing..." : "Refresh Sessions"}</span>
              </button>
            </div>

            {/* Sessions Table */}
            <div className="rounded-2xl bg-black border border-white/10 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-950/80 border-b border-white/10 text-slate-400 font-semibold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">Member Identity</th>
                      <th className="py-3 px-4">Client IP</th>
                      <th className="py-3 px-4">Application Origin</th>
                      <th className="py-3 px-4">Client Device / User-Agent</th>
                      <th className="py-3 px-4">Session Issued</th>
                      <th className="py-3 px-4 text-right">Kill Switch Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sessionsLoading ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <svg className="animate-spin h-6 w-6 text-cyan-400" viewBox="0 0 24 24" fill="none">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="text-xs">Inspecting active authenticated sessions...</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredSessions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <p className="text-sm font-semibold text-slate-300">No Active Sessions Found</p>
                          <p className="text-xs text-slate-500 mt-1">There are currently no active SSO session tokens matching this filter.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredSessions.map((s) => (
                        <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{s.userEmail}</div>
                            <div className="text-[10px] text-slate-500 font-mono">User ID: #{s.userId}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono text-cyan-300 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800 text-[11px]">
                              {s.clientIp}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-300">
                              {s.clientOrigin}
                            </span>
                          </td>
                          <td className="py-3 px-4 max-w-xs truncate text-slate-400 font-mono text-[11px]" title={s.userAgent}>
                            {s.userAgent}
                          </td>
                          <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                            {s.createdAt}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={revokingSessionId === s.id}
                                onClick={() => handleRevokeSession(s.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
                              >
                                {revokingSessionId === s.id ? "Terminating..." : "Terminate"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevokeAllUserSessions(s.userId, s.userEmail)}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-all cursor-pointer"
                                title="Terminate all concurrent sessions for this employee"
                              >
                                Kill All
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : adminViewTab === "policy" ? (
          <div className="space-y-6">
            {policyFeedback && (
              <div className={`p-3.5 rounded-2xl text-xs flex items-center justify-between ${
                policyFeedback.type === "success"
                  ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                  : "bg-rose-500/10 border border-rose-500/30 text-rose-300"
              }`}>
                <span>{policyFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setPolicyFeedback(null)}
                  className="text-slate-400 hover:text-white font-bold cursor-pointer"
                >
                  CLEAR
                </button>
              </div>
            )}

            <div className="p-6 rounded-2xl bg-black border border-white/10 space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">Organization Security &amp; Compliance Policy</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Enforce enterprise-wide zero trust authentication mandates across workspace{" "}
                    <span className="text-cyan-400 font-mono">@{currentUser?.company || "Organization"}</span>.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                    orgPolicy?.mfaEnforced
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  }`}>
                    {orgPolicy?.mfaEnforced ? "POLICY: MFA ENFORCED" : "POLICY: OPTIONAL MFA"}
                  </span>
                </div>
              </div>

              {/* Mandatory MFA Policy Card */}
              <div className="p-5 rounded-xl bg-slate-950/80 border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">Mandatory Two-Factor Authentication Enforcement</h4>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-800">
                      NIST SP 800-63B
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
                    When active, all employee accounts in this company are strictly required to pair a mobile authenticator device. Users who log in without MFA will be blocked from accessing connected SSO client applications (Acme HR, FinTech Payroll, DevOps Command) and redirected to immediate pairing.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={policySaving}
                  onClick={handleTogglePolicyMfa}
                  className={`px-5 py-2.5 rounded-xl text-xs font-extrabold tracking-wider transition-all cursor-pointer shrink-0 shadow-lg ${
                    orgPolicy?.mfaEnforced
                      ? "bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40"
                      : "bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-emerald-500/20"
                  }`}
                >
                  {policySaving
                    ? "UPDATING POLICY..."
                    : orgPolicy?.mfaEnforced
                    ? "DISABLE MANDATORY MFA"
                    : "ENFORCE MFA COMPANY-WIDE"}
                </button>
              </div>

              {/* Session Duration Card */}
              <div className="p-5 rounded-xl bg-slate-950/80 border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-white">Maximum SSO Session Lifespan</h4>
                  <p className="text-xs text-slate-400">
                    Defines the hard lifetime of authenticated SSO tokens before mandatory re-authentication is required.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Maximum SSO Session Lifespan"
                    value={orgPolicy?.sessionDurationHours || 24}
                    disabled={policySaving || policyLoading}
                    onChange={(e) => handleUpdateSessionDuration(Number(e.target.value))}
                    className="text-xs font-mono font-bold text-cyan-300 bg-cyan-950 px-3 py-1.5 rounded-xl border border-cyan-800 focus:outline-none focus:border-cyan-400 cursor-pointer disabled:opacity-50"
                  >
                    {[1, 4, 8, 12, 24, 72, 168].map((hrs) => (
                      <option key={hrs} value={hrs} className="bg-slate-950 text-white">
                        {hrs} {hrs === 1 ? "HOUR" : "HOURS"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Audit Metadata */}
              {orgPolicy?.updatedAt && (
                <div className="text-[11px] text-slate-500 font-mono pt-2">
                  Policy Last Updated: {orgPolicy.updatedAt} {orgPolicy.updatedByAdminId ? `by Administrator #${orgPolicy.updatedByAdminId}` : ""}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Directory Metrics Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Directory</span>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-2xl font-bold text-white">{users.length}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                Accounts
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Administrators</span>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-2xl font-bold text-purple-400">
                {users.filter((u) => u.role === "ADMIN").length}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300">
                Privileged
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Standard Members</span>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-2xl font-bold text-blue-400">
                {users.filter((u) => u.role !== "ADMIN").length}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300">
                Standard
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-black border border-white/10 flex flex-col">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">2FA Protected</span>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-2xl font-bold text-emerald-400">
                {users.filter((u) => u.mfaEnabled).length}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                Enrolled
              </span>
            </div>
          </div>
        </div>

        {/* Filter and Action Strip */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-black/60 border border-white/10">
          <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/10">
            <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, or role..."
              className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery("")} className="text-slate-500 hover:text-white text-xs font-bold">
                CLEAR
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-slate-900 border border-white/10 text-xs text-slate-300 rounded-xl px-3 py-1.5 outline-none cursor-pointer"
            >
              <option value="ALL">All Roles</option>
              <option value="ADMIN">Admins Only</option>
              <option value="HR">HR / Mods</option>
              <option value="FINANCE">Finance Only</option>
              <option value="DEVOPS">DevOps Only</option>
              <option value="USER">Standard Users</option>
            </select>

            <select
              value={mfaFilter}
              onChange={(e) => setMfaFilter(e.target.value as any)}
              className="bg-slate-900 border border-white/10 text-xs text-slate-300 rounded-xl px-3 py-1.5 outline-none cursor-pointer"
            >
              <option value="ALL">All MFA States</option>
              <option value="ENROLLED">2FA Enrolled</option>
              <option value="UNPAIRED">Unpaired</option>
            </select>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* User Directory Table */}
        <div className="rounded-2xl bg-black border border-white/10 overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950/80 border-b border-white/10 text-slate-400 font-semibold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Member Identity</th>
                  <th className="py-3 px-4">Role Tier</th>
                  <th className="py-3 px-4">MFA Factor</th>
                  <th className="py-3 px-4">Assigned Services</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {usersLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <svg className="animate-spin h-6 w-6 text-cyan-400" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                        <span>Loading user directory...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-slate-400">
                      <p className="text-sm font-semibold text-white">No members matching directory filters.</p>
                      <p className="text-xs text-slate-500 mt-1">Use &quot;Provision Members&quot; to onboard staff.</p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={handleOpenProvisionModal}
                          className="mt-4 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                        >
                          + Provision Members
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.userId;
                    return (
                      <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              fullName={u.fullName}
                              email={u.email}
                              profilePicture={u.profilePicture}
                              size="md"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-white">{u.fullName}</span>
                                {u.accountLocked ? (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-950/80 border border-rose-500/40 text-rose-300 font-bold uppercase tracking-wider">
                                    Locked ({u.failedAttempts}/5)
                                  </span>
                                ) : isSelf ? (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-cyan-950 border border-cyan-800 text-cyan-400 font-semibold">
                                    You
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-slate-400 text-[11px] block">{u.email}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.role === "ADMIN"
                                ? "bg-purple-500/10 border border-purple-500/30 text-purple-300"
                                : u.role === "HR"
                                ? "bg-amber-500/10 border border-amber-500/30 text-amber-300"
                                : u.role === "FINANCE"
                                ? "bg-pink-500/10 border border-pink-500/30 text-pink-300"
                                : u.role === "DEVOPS"
                                ? "bg-cyan-500/10 border border-cyan-500/30 text-cyan-300"
                                : "bg-blue-500/10 border border-blue-500/30 text-blue-300"
                            }`}
                          >
                            {u.role || "USER"}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              u.mfaEnabled
                                ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                                : "bg-amber-500/10 text-amber-300 border border-amber-500/30"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${u.mfaEnabled ? "bg-emerald-400" : "bg-amber-400"}`} />
                            <span>{u.mfaEnabled ? "2FA Active" : "Unpaired"}</span>
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                            <span className="text-xs font-semibold text-white">
                              {u.assignedServicesCount || 0}
                            </span>
                            {u.assignedServiceNames && u.assignedServiceNames.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap">
                                {u.assignedServiceNames.slice(0, 2).map((sName, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-slate-300"
                                  >
                                    {sName}
                                  </span>
                                ))}
                                {u.assignedServiceNames.length > 2 && (
                                  <span className="text-[10px] text-slate-500">
                                    +{u.assignedServiceNames.length - 2} more
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-slate-400 text-[11px]">{u.createdAt || "N/A"}</td>

                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {isAdmin && (
                              <>
                                {u.accountLocked && (
                                  <button
                                    type="button"
                                    onClick={() => unlockUser(u.id)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold transition-all cursor-pointer"
                                    title="Unlock Account"
                                  >
                                    Unlock
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setAssignModalUserId(u.id)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-cyan-300 text-xs font-semibold transition-all cursor-pointer"
                                >
                                  Services
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setInviteModalUser(u);
                                    setInviteCopied(false);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                                >
                                  Invite
                                </button>

                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmUser(u)}
                                    className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
                                    title="Delete User"
                                  >
                                    Delete
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    )}
  </main>

      {/* UNIFIED MODAL: PROVISION MEMBERS (SINGLE + BULK) */}
      {provisionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
          <div className="bg-slate-950 border border-cyan-500/30 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative my-8">
            <button
              type="button"
              onClick={() => setProvisionModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="mb-6">
              <h3 className="text-xl font-bold tracking-tight text-white">Provision Member Accounts</h3>
              <p className="text-xs text-slate-400 mt-1">
                Onboard standard employees to workspace <span className="text-cyan-400 font-mono">@{currentUser?.company || "Organization"}</span>.
              </p>
            </div>

            {/* Modal Tabs */}
            <div className="flex items-center gap-2 border-b border-white/10 pb-3 mb-5">
              <button
                type="button"
                onClick={() => setProvisionTab("single")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  provisionTab === "single"
                    ? "bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                Single Member
              </button>
              <button
                type="button"
                onClick={() => setProvisionTab("bulk")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  provisionTab === "bulk"
                    ? "bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                Bulk Provisioning
              </button>
              <button
                type="button"
                onClick={() => setProvisionTab("csv")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  provisionTab === "csv"
                    ? "bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                CSV Roster Import
              </button>
            </div>

            {/* TAB 1: SINGLE MEMBER */}
            {provisionTab === "single" && (
              <form onSubmit={handleCreateSingleUser} className="space-y-4">
                {singleErr && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {singleErr}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    placeholder="e.g. Sarah Connor"
                    className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Company Email Address *</label>
                  <input
                    type="email"
                    value={singleEmail}
                    onChange={(e) => setSingleEmail(e.target.value)}
                    placeholder={`e.g. sarah@${currentUser?.company?.replace(/^@/, "") || "company.corp"}`}
                    className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
                    required
                  />
                </div>

                {/* Role Assignment - Select Role / Rank */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Assigned Security Role / Rank *</label>
                  <select
                    value={singleRole}
                    onChange={(e) => setSingleRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400 cursor-pointer"
                  >
                    <option value="USER">USER — Standard Employee (Default)</option>
                    <option value="HR">HR — Human Resources & Staff Moderator</option>
                    <option value="FINANCE">FINANCE — Payroll & Disbursal Officer</option>
                    <option value="DEVOPS">DEVOPS — Incident Commander & Site Reliability</option>
                    <option value="ADMIN">ADMIN — Enterprise Superuser</option>
                  </select>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Grants tailored privileges across connected SSO client applications.
                  </p>
                </div>

                {/* Temporary Password Section */}
                <div className="p-3.5 rounded-2xl bg-black/80 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Initial Temporary Password</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSinglePasswordMode("auto")}
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                          singlePasswordMode === "auto" ? "bg-cyan-400 text-slate-950" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Auto-Generate
                      </button>
                      <button
                        type="button"
                        onClick={() => setSinglePasswordMode("custom")}
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                          singlePasswordMode === "custom" ? "bg-cyan-400 text-slate-950" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Custom Passphrase
                      </button>
                    </div>
                  </div>

                  {singlePasswordMode === "auto" ? (
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#131926] border border-cyan-500/30">
                      <code className="text-xs font-mono font-bold text-cyan-300 flex-1 truncate tracking-wider">
                        {singleTempPassword}
                      </code>
                      <button
                        type="button"
                        onClick={handleRegenerateSinglePassword}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white transition-all cursor-pointer shrink-0"
                      >
                        Regenerate
                      </button>
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={singleCustomPassword}
                      onChange={(e) => setSingleCustomPassword(e.target.value)}
                      placeholder="Enter minimum 6-character initial password"
                      className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
                      required
                    />
                  )}
                  <p className="text-[10px] text-slate-400">
                    Employee will use this temporary credential for initial sign-in and will be required to pair their MFA device.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setProvisionModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-slate-300 text-xs font-semibold hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={singleLoading}
                    className="px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    {singleLoading ? "Provisioning..." : "Provision Member"}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: BULK PROVISIONING */}
            {provisionTab === "bulk" && (
              <div className="space-y-4">
                {bulkErr && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {bulkErr}
                  </div>
                )}

                {/* Bulk Method Selection */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkMode("count")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      bulkMode === "count"
                        ? "bg-cyan-500/10 border-cyan-400 text-cyan-300"
                        : "bg-black border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    Numeric Count Generator
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkMode("roster")}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      bulkMode === "roster"
                        ? "bg-cyan-500/10 border-cyan-400 text-cyan-300"
                        : "bg-black border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    Paste Email Roster List
                  </button>
                </div>

                {bulkMode === "count" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Number of Accounts (Min: 1, Max: 50)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={bulkCount}
                        onChange={(e) => setBulkCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                        className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Member Role Prefix
                      </label>
                      <input
                        type="text"
                        value={bulkPrefix}
                        onChange={(e) => setBulkPrefix(e.target.value)}
                        placeholder="e.g. Member, Analyst, Engineer"
                        className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Paste Emails / Names (Line by line or comma-separated)
                    </label>
                    <textarea
                      rows={4}
                      value={bulkRosterText}
                      onChange={(e) => setBulkRosterText(e.target.value)}
                      placeholder={`sarah@${currentUser?.company || "company.corp"}\njohn.doe@${currentUser?.company || "company.corp"}\nalice.wong`}
                      className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400 font-mono"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Accepts direct email addresses or usernames. The workspace domain is automatically applied if omitted.
                    </p>
                  </div>
                )}

                {/* Password Strategy for Bulk */}
                <div className="p-3.5 rounded-2xl bg-black/80 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">Bulk Temporary Password Strategy</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBulkPasswordMode("unique")}
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                          bulkPasswordMode === "unique" ? "bg-cyan-400 text-slate-950" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Unique per Account
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkPasswordMode("uniform")}
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                          bulkPasswordMode === "uniform" ? "bg-cyan-400 text-slate-950" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Uniform Passphrase
                      </button>
                    </div>
                  </div>

                  {bulkPasswordMode === "uniform" && (
                    <input
                      type="text"
                      value={bulkUniformPassword}
                      onChange={(e) => setBulkUniformPassword(e.target.value)}
                      placeholder="e.g. Welcome2026!Temp"
                      className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white outline-none focus:border-cyan-400 font-mono"
                    />
                  )}
                </div>

                {/* Real-Time Preview Table */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">
                      Pre-Flight Provisioning Preview ({parsedBulkUsers.length} accounts)
                    </label>
                    <span className="text-[10px] text-slate-400">All accounts assigned role: USER</span>
                  </div>

                  <div className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-black/60">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 bg-slate-900/60 text-slate-400 text-[10px] uppercase font-semibold">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Full Name</th>
                          <th className="py-2 px-3">Login Email</th>
                          <th className="py-2 px-3">Initial Temp Password</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono text-[11px]">
                        {parsedBulkUsers.slice(0, 10).map((u, idx) => (
                          <tr key={idx} className="hover:bg-white/[0.02]">
                            <td className="py-1.5 px-3 text-slate-500">{idx + 1}</td>
                            <td className="py-1.5 px-3 text-slate-200">{u.fullName}</td>
                            <td className="py-1.5 px-3 text-cyan-300">{u.email}</td>
                            <td className="py-1.5 px-3 text-amber-300 truncate max-w-[120px]">{u.password}</td>
                          </tr>
                        ))}
                        {parsedBulkUsers.length > 10 && (
                          <tr>
                            <td colSpan={4} className="py-2 px-3 text-center text-slate-500 italic">
                              +{parsedBulkUsers.length - 10} more accounts will be provisioned
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setProvisionModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-slate-300 text-xs font-semibold hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={bulkLoading || parsedBulkUsers.length === 0}
                    onClick={handleExecuteBulkProvision}
                    className="px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    {bulkLoading ? "Provisioning Registry..." : `Provision ${parsedBulkUsers.length} Members`}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: CSV ROSTER IMPORT */}
            {provisionTab === "csv" && (
              <div className="space-y-4">
                {csvErr && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                    {csvErr}
                  </div>
                )}

                <div className="p-4 rounded-xl bg-slate-950/80 border border-white/10 space-y-3">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-white">Upload CSV Employee Roster</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Required columns: <span className="font-mono text-cyan-300">Full Name, Email, Role, Initial Password</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-cyan-300 hover:text-cyan-200 text-xs font-bold transition-all cursor-pointer shrink-0"
                    >
                      DOWNLOAD TEMPLATE
                    </button>
                  </div>

                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileSelect}
                    className="block w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-cyan-500/10 file:text-cyan-300 hover:file:bg-cyan-500/20 cursor-pointer"
                  />
                  {csvFileName && (
                    <div className="text-[11px] text-emerald-400 font-mono">
                      Selected file: {csvFileName}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-300">Or Paste Raw CSV Data</label>
                    <span className="text-[10px] text-slate-500">Comma-separated</span>
                  </div>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => {
                      setCsvText(e.target.value);
                      setCsvPreviewRows(parseCsvText(e.target.value));
                    }}
                    placeholder={"Full Name,Email,Role,Initial Password\nJane Doe,jane.doe@example.com,USER,TempPass@1234\nAlex Smith,alex.smith@example.com,ADMIN,TempPass@5678"}
                    className="w-full rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs font-mono text-white placeholder-slate-600 focus:border-cyan-400 outline-none"
                  />
                </div>

                {csvPreviewRows.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">Pre-Flight Roster Preview</span>
                      <span className="text-[10px] text-cyan-400 font-mono">{csvPreviewRows.length} detected rows</span>
                    </div>
                    <div className="max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-black/60">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-white/10 bg-slate-900/60 text-slate-400 text-[10px] uppercase font-semibold">
                            <th className="py-2 px-3">Name</th>
                            <th className="py-2 px-3">Email</th>
                            <th className="py-2 px-3">Role</th>
                            <th className="py-2 px-3">Initial Password</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 font-mono">
                          {csvPreviewRows.map((r, i) => (
                            <tr key={i} className="hover:bg-white/[0.02]">
                              <td className="py-1.5 px-3 text-white font-sans">{r.fullName}</td>
                              <td className="py-1.5 px-3 text-cyan-300">{r.email}</td>
                              <td className="py-1.5 px-3 text-purple-300">{r.role}</td>
                              <td className="py-1.5 px-3 text-amber-300">{r.tempPass}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setProvisionModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={csvLoading || !csvText.trim()}
                    onClick={handleExecuteCsvImport}
                    className="px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                  >
                    {csvLoading ? "Importing Roster..." : "Execute Roster Import"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: CREDENTIALS HANDOFF MODAL (POST-PROVISION SUCCESS) */}
      {credentialsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
          <div className="bg-slate-950 border border-emerald-500/40 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative my-8">
            <button
              type="button"
              onClick={() => setCredentialsModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div>
                <h3 className="text-xl font-bold tracking-tight text-white">Accounts Provisioned Successfully</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Generated {createdCredentialsList.length} member credentials. Securely distribute these temporary passwords to staff.
                </p>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-2xl border border-white/10 bg-black/80 mb-5">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-slate-900/60 text-slate-400 text-[10px] uppercase font-semibold">
                    <th className="py-2.5 px-3.5">Name</th>
                    <th className="py-2.5 px-3.5">Email Address</th>
                    <th className="py-2.5 px-3.5">Initial Temp Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-[11px] font-mono">
                  {createdCredentialsList.map((item, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02]">
                      <td className="py-2 px-3.5 text-white font-sans font-semibold">{item.fullName}</td>
                      <td className="py-2 px-3.5 text-cyan-300">{item.email}</td>
                      <td className="py-2 px-3.5 text-amber-300 font-bold select-all">{item.tempPass}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs mb-5">
              Notice: Employees sign in via the portal using these credentials and are prompted to pair their mobile MFA authenticator.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAllCredentials}
                  className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>
                  <span>{credentialsCopied ? "Copied Roster!" : "Copy All Credentials"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCredentialsCsv}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>Export CSV</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCredentialsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: PROFILE SELF-MANAGEMENT (NAME ONLY, CREDENTIALS LOCKED) */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-white/15 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-white">Account Profile Settings</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Manage identity details and view credential permissions.</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {profileSuccess && (
              <div className="mb-4 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                {profileSuccess}
              </div>
            )}
            {profileError && (
              <div className="mb-4 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {profileError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-900/60 border border-white/10">
                <UserAvatar
                  fullName={editFullName || currentUser?.fullName}
                  email={currentUser?.email}
                  profilePicture={editProfilePicture !== undefined ? editProfilePicture : currentUser?.profilePicture}
                  size="lg"
                />
                <div className="flex-1 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-200">Profile Picture</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold cursor-pointer transition-colors">
                      <span>Choose Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await resizeImageToAvatarDataUrl(file);
                            setEditProfilePicture(dataUrl);
                            setProfileError("");
                          } catch {
                            setProfileError("Could not process the selected image.");
                          }
                        }}
                      />
                    </label>
                    {(editProfilePicture !== undefined ? editProfilePicture : currentUser?.profilePicture) && (
                      <button
                        type="button"
                        onClick={() => setEditProfilePicture(null)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Account Display Name <span className="text-cyan-400 font-normal">(Editable)</span>
                </label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3 py-2 rounded-xl bg-black border border-white/20 text-xs text-white outline-none focus:border-cyan-400"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-400">Login Credential / Email</label>
                  <span className="text-[10px] text-amber-400 font-medium flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    Locked by IAM
                  </span>
                </div>
                <input
                  type="email"
                  value={currentUser?.email || ""}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-900/60 border border-white/5 text-xs text-slate-400 outline-none cursor-not-allowed select-none"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Login credentials and emails are governed by Sentinel IAM policy and cannot be modified by account owners. Contact an administrator to request a credential update.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Assigned Privilege Tier</label>
                <input
                  type="text"
                  value={currentUser?.role || "USER"}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-900/60 border border-white/5 text-xs text-slate-400 outline-none cursor-not-allowed select-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 text-xs font-semibold hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="px-4 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                >
                  {profileSaving ? "Saving..." : "Save Name"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4B: APPLICATION-TO-USERS ASSIGNMENT MODAL */}
      {assignModalService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-white/15 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-white">Assign Users to Application</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Application: {assignModalService.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalServiceId(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 mb-4">
              {users.filter((u) => u.role !== "ADMIN").length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No standard users found in your organization yet.
                </p>
              ) : (
                users
                  .filter((u) => u.role !== "ADMIN")
                  .map((u) => {
                    const svcId = Number(assignModalService.backendId || assignModalService.id);
                    const isAssigned = u.assignedServiceIds?.includes(svcId);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-black border border-white/10"
                      >
                        <div>
                          <span className="text-xs font-bold text-white block">{u.fullName}</span>
                          <span className="text-[11px] text-slate-400">{u.email}</span>
                        </div>
                        {isAssigned ? (
                          <button
                            type="button"
                            onClick={() => revokeService(u.id, svcId)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => assignService(u.id, svcId, assignModalService.name)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                          >
                            Assign
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setAssignModalServiceId(null)}
                className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: SERVICE ASSIGNMENT MODAL */}
      {assignModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-white/15 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-white">Assign Services</h3>
                <p className="text-xs text-slate-400 mt-0.5">User: {assignModalUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalUserId(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {actionError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
                <span>{actionError}</span>
                <Link href="/plans" className="text-cyan-300 hover:underline font-semibold shrink-0">
                  Upgrade Plan
                </Link>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto space-y-2 mb-4">
              {catalogServices.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No services configured in catalog yet. Add services from Dashboard first.
                </p>
              ) : (
                catalogServices.map((svc) => {
                  const svcId = typeof svc.id === "number" ? svc.id : Number(svc.id);
                  const isAssigned = assignModalUser.assignedServiceIds?.includes(svcId);
                  const assignedCount = users.filter((u) => u.assignedServiceIds?.includes(svcId)).length;
                  const maxUsersPerApp = planLimits?.maxUsersPerApp ?? -1;
                  const isAtCap = maxUsersPerApp > 0 && assignedCount >= maxUsersPerApp;
                  return (
                    <div
                      key={svc.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-black border border-white/10"
                    >
                      <div>
                        <span className="text-xs font-bold text-white block">{svc.name}</span>
                        <span className="text-[11px] text-slate-400">
                          {svc.category} &middot; {assignedCount} / {maxUsersPerApp < 0 ? "Unlimited" : maxUsersPerApp} users
                        </span>
                      </div>
                      {isAssigned ? (
                        <button
                          type="button"
                          onClick={() => revokeService(assignModalUser.id, svcId)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold transition-all cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : isAtCap ? (
                        <Link
                          href="/plans"
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-all"
                          title="User assignment limit reached for this application. Upgrade your plan to assign more users."
                        >
                          Limit Reached
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => assignService(assignModalUser.id, svcId, svc.name)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                        >
                          Assign
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setAssignModalUserId(null)}
                className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: INVITE MODAL */}
      {inviteModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-white/15 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <h3 className="text-base font-bold text-white">Member Onboarding Details</h3>
              <button
                type="button"
                onClick={() => setInviteModalUser(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-3 mb-5">
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Member Email</span>
                <div className="p-2.5 rounded-xl bg-black border border-white/10 text-xs font-mono text-cyan-300">
                  {inviteModalUser.email}
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Portal Login Address</span>
                <div className="p-2.5 rounded-xl bg-black border border-white/10 text-xs font-mono text-slate-300">
                  {typeof window !== "undefined" ? `${window.location.origin}/login` : "http://localhost:3000/login"}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  const url = typeof window !== "undefined" ? `${window.location.origin}/login` : "http://localhost:3000/login";
                  navigator.clipboard.writeText(
                    `Hello ${inviteModalUser.fullName},\n\nYou have been provisioned a member account on Sentinel IAM.\nPlease sign in at: ${url}\nEmail: ${inviteModalUser.email}\nRole: Standard Member`
                  );
                  setInviteCopied(true);
                  setTimeout(() => setInviteCopied(false), 2000);
                }}
                className="px-4 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
              >
                {inviteCopied ? "Copied Details!" : "Copy Onboarding Note"}
              </button>
              <button
                type="button"
                onClick={() => setInviteModalUser(null)}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: DELETE USER CONFIRMATION */}
      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-950 border border-rose-500/30 rounded-3xl max-w-sm w-full p-6 shadow-2xl relative">
            <h3 className="text-base font-bold text-white mb-2">Delete Member Account</h3>
            <p className="text-xs text-slate-400 mb-4 leading-relaxed">
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-white">{deleteConfirmUser.email}</span>? This will revoke all session access and service entitlements.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmUser(null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-slate-300 text-xs font-semibold hover:bg-slate-800 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUserId !== null}
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
              >
                {deletingUserId !== null ? "Deleting..." : "Delete Member"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inactivity Warning Modal */}
      <InactivityWarningModal
        isOpen={isInactivityWarningOpen}
        secondsRemaining={inactivitySecondsRemaining}
        onExtend={extendInactivitySession}
        onLogout={handleSignOut}
      />
      </div>
    </div>
  );
}
