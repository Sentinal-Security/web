"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@/types/auth";

export const SIDEBAR_AUTO_HIDE_KEY = "sentinel_sidebar_auto_hide";
export const SIDEBAR_COLLAPSED_KEY = "sentinel_sidebar_collapsed";
export const SIDEBAR_PREFS_EVENT = "SENTINEL_SIDEBAR_PREFS";

export function readSidebarAutoHide(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(SIDEBAR_AUTO_HIDE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function writeSidebarAutoHide(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SIDEBAR_AUTO_HIDE_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent(SIDEBAR_PREFS_EVENT, { detail: { autoHide: enabled } }));
  } catch {}
}

interface WorkspaceSidebarProps {
  activeSection: "applications" | "users" | "audit";
  user: User | null;
  sidebarOpen: boolean;
  onCloseMobile: () => void;
  onSelectUsersTab?: (tab: "users" | "audit") => void;
  onOpenPairingModal?: () => void;
  onLogout: () => void;
}

export default function WorkspaceSidebar({
  activeSection,
  user,
  sidebarOpen,
  onCloseMobile,
  onSelectUsersTab,
  onOpenPairingModal,
  onLogout,
}: WorkspaceSidebarProps) {
  const [autoHide, setAutoHide] = useState(true);
  const [manualCollapsed, setManualCollapsed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    setAutoHide(readSidebarAutoHide());
    try {
      const savedCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (savedCollapsed !== null) {
        setManualCollapsed(savedCollapsed === "true");
      }
    } catch {}

    const handlePrefsUpdate = (ev: Event) => {
      const custom = ev as CustomEvent<{ autoHide?: boolean }>;
      if (typeof custom.detail?.autoHide === "boolean") {
        setAutoHide(custom.detail.autoHide);
      } else {
        setAutoHide(readSidebarAutoHide());
      }
    };

    window.addEventListener(SIDEBAR_PREFS_EVENT, handlePrefsUpdate);
    return () => window.removeEventListener(SIDEBAR_PREFS_EVENT, handlePrefsUpdate);
  }, []);

  const toggleManualCollapsed = () => {
    if (autoHide) {
      writeSidebarAutoHide(false);
      setAutoHide(false);
      setManualCollapsed(false);
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "false");
      } catch {}
      return;
    }
    setManualCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  };

  const effectiveCollapsed = sidebarOpen ? false : autoHide ? !isHovered : manualCollapsed;

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const isPersonalAccount = (user?.company || "").toLowerCase() === "personal";
  const isEnterpriseEmployee = user?.role === "USER" && !isPersonalAccount;

  return (
    <>
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 md:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Left Sidebar */}
      <aside
        onMouseEnter={() => {
          if (autoHide) setIsHovered(true);
        }}
        onMouseLeave={() => {
          if (autoHide) setIsHovered(false);
        }}
        className={`fixed md:relative inset-y-0 left-0 z-40 bg-slate-950 md:bg-[#070b16] self-stretch min-h-screen shrink-0 border-r border-white/10 transition-all duration-200 ease-in-out ${
          effectiveCollapsed ? "w-16 md:w-16" : "w-64 sm:w-72 md:w-[260px]"
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
      >
        <div
          className={`sticky top-0 flex flex-col justify-between h-screen pt-6 pb-6 w-full ${
            effectiveCollapsed ? "px-2" : "px-4 sm:px-5"
          }`}
        >
          <div>
            {/* Brand Logo & Pin/Collapse Toggle */}
            <div
              className={`flex items-center select-none mb-6 ${
                effectiveCollapsed ? "flex-col gap-3 justify-center" : "justify-between px-2"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="Sentinel Logo"
                  className="w-8 h-8 rounded-lg object-contain shrink-0"
                />
                {!effectiveCollapsed && (
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold tracking-tight text-white truncate">
                      Sentinel IAM
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">
                      {isAdmin
                        ? user?.company
                          ? `@${user.company} · Admin`
                          : "Admin Console"
                        : user?.company
                        ? `@${user.company}`
                        : "Workspace"}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleManualCollapsed}
                title={
                  autoHide
                    ? "Pin sidebar open (disable auto-hide)"
                    : effectiveCollapsed
                    ? "Expand sidebar navigation"
                    : "Minimize sidebar navigation"
                }
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {effectiveCollapsed ? (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                  </svg>
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                  </svg>
                )}
              </button>
            </div>

            {/* Primary Navigation */}
            <div className="w-full space-y-1">
              {!effectiveCollapsed && (
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Workspace
                </div>
              )}

              {/* Applications / Launchpad */}
              {activeSection === "applications" ? (
                <button
                  type="button"
                  title="Applications"
                  onClick={onCloseMobile}
                  className={`w-full flex items-center rounded-lg bg-white/5 border border-white/10 text-white font-medium text-xs transition-colors cursor-pointer text-left ${
                    effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                  }`}
                >
                  <svg
                    className="w-4 h-4 text-cyan-400 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="3" width="20" height="15" rx="2" />
                    <path d="M6 14l3.5-4.5 3 3 4-5" />
                  </svg>
                  {!effectiveCollapsed && <span>{isPersonalAccount ? "Password Vault" : "Applications"}</span>}
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  title="Applications"
                  onClick={onCloseMobile}
                  className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors text-left text-slate-400 hover:text-white hover:bg-white/5 ${
                    effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                  }`}
                >
                  <svg
                    className="w-4 h-4 text-slate-400 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="3" width="20" height="15" rx="2" />
                    <path d="M6 14l3.5-4.5 3 3 4-5" />
                  </svg>
                  {!effectiveCollapsed && <span>{isPersonalAccount ? "Password Vault" : "Applications"}</span>}
                </Link>
              )}

              {/* User Directory (Admin only) */}
              {isAdmin &&
                (onSelectUsersTab ? (
                  <button
                    type="button"
                    title="User Directory"
                    onClick={() => {
                      onSelectUsersTab("users");
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                      activeSection === "users"
                        ? "bg-white/5 border border-white/10 text-white"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    } ${effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"}`}
                  >
                    <svg
                      className={`w-4 h-4 shrink-0 ${activeSection === "users" ? "text-cyan-400" : "text-slate-400"}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    {!effectiveCollapsed && <span>User Directory</span>}
                  </button>
                ) : (
                  <Link
                    href="/users"
                    title="User Directory"
                    onClick={onCloseMobile}
                    className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors text-left text-slate-400 hover:text-white hover:bg-white/5 ${
                      effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                    }`}
                  >
                    <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    {!effectiveCollapsed && <span>User Directory</span>}
                  </Link>
                ))}

              {/* Audit Logs (Admin only) */}
              {isAdmin &&
                (onSelectUsersTab ? (
                  <button
                    type="button"
                    title="Audit Logs"
                    onClick={() => {
                      onSelectUsersTab("audit");
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                      activeSection === "audit"
                        ? "bg-white/5 border border-white/10 text-white"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    } ${effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"}`}
                  >
                    <svg
                      className={`w-4 h-4 shrink-0 ${activeSection === "audit" ? "text-cyan-400" : "text-slate-400"}`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    {!effectiveCollapsed && <span>Audit Logs</span>}
                  </button>
                ) : (
                  <Link
                    href="/users?tab=audit"
                    title="Audit Logs"
                    onClick={onCloseMobile}
                    className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors text-left text-slate-400 hover:text-white hover:bg-white/5 ${
                      effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                    }`}
                  >
                    <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    {!effectiveCollapsed && <span>Audit Logs</span>}
                  </Link>
                ))}

              {/* Developer Section */}
              {!isEnterpriseEmployee && !isPersonalAccount && !effectiveCollapsed && (
                <div className="pt-4 px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Developer
                </div>
              )}

              {!isEnterpriseEmployee && !isPersonalAccount && (
                <Link
                  href="/docs"
                  title="API & Documentation"
                  onClick={onCloseMobile}
                  className={`w-full flex items-center rounded-lg hover:bg-white/5 text-slate-400 hover:text-white font-medium text-xs transition-colors text-left ${
                    effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                  }`}
                >
                  <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                  {!effectiveCollapsed && <span>API &amp; Docs</span>}
                </Link>
              )}

              {/* Security Section */}
              {!effectiveCollapsed && (
                <div className="pt-4 px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Security
                </div>
              )}

              {onOpenPairingModal ? (
                <button
                  type="button"
                  title="Pair Mobile 2FA"
                  onClick={() => {
                    onOpenPairingModal();
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center rounded-lg hover:bg-white/5 text-slate-400 hover:text-white font-medium text-xs transition-colors cursor-pointer text-left ${
                    effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                  }`}
                >
                  <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                  {!effectiveCollapsed && <span>Pair Mobile 2FA</span>}
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  title="Pair Mobile 2FA"
                  onClick={onCloseMobile}
                  className={`w-full flex items-center rounded-lg hover:bg-white/5 text-slate-400 hover:text-white font-medium text-xs transition-colors text-left ${
                    effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                  }`}
                >
                  <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                  {!effectiveCollapsed && <span>Pair Mobile 2FA</span>}
                </Link>
              )}

              <Link
                href="/download"
                title="Download Sentinel App"
                onClick={onCloseMobile}
                className={`w-full flex items-center rounded-lg hover:bg-white/5 text-slate-400 hover:text-white font-medium text-xs transition-colors text-left ${
                  effectiveCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"
                }`}
              >
                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"
                  />
                </svg>
                {!effectiveCollapsed && <span>Download App</span>}
              </Link>
            </div>
          </div>

          {/* Bottom Utility Area */}
          <div className="pt-3 border-t border-white/10 space-y-1">
            <Link
              href="/terms"
              title="Terms & Agreements"
              onClick={onCloseMobile}
              className={`w-full flex items-center rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-colors text-xs font-medium ${
                effectiveCollapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2"
              }`}
            >
              <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              {!effectiveCollapsed && <span>Terms &amp; Agreements</span>}
            </Link>

            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className={`w-full flex items-center rounded-lg hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 transition-colors text-xs font-medium cursor-pointer ${
                effectiveCollapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2"
              }`}
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              {!effectiveCollapsed && <span>Sign out</span>}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
