"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchAuditLogs, fetchBillingTransactions } from "@/lib/api";

interface NotificationBellProps {
  userId?: number;
  company?: string;
}

interface NotificationItem {
  id: string;
  kind: "billing" | "security";
  title: string;
  message: string;
  timestamp: string;
  sortMs: number;
  href: string;
  severity?: string;
}

const NOISY_INFO_ACTIONS = new Set([
  "DEVICE_BOUND",
  "MFA_CHALLENGE_ISSUED",
  "MFA_PUSH_APPROVED",
  "LOGIN_SUCCESS",
  "SESSION_VALIDATED",
]);

function normalizeUtcIso(ts: string): string {
  const trimmed = ts.trim().replace(" ", "T");
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return trimmed;
  return `${trimmed}Z`;
}

function parseTimestampMs(ts: string | undefined): number {
  if (!ts) return 0;
  const ms = Date.parse(normalizeUtcIso(ts));
  return Number.isNaN(ms) ? 0 : ms;
}

function formatLocalTimestamp(ts: string | undefined): string {
  if (!ts) return "";
  const ms = parseTimestampMs(ts);
  if (!ms) return ts;
  try {
    return new Date(ms).toLocaleString(undefined, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return ts;
  }
}

function isWarnSeverity(severity: string | undefined): boolean {
  const s = (severity || "").toUpperCase();
  return s === "WARN" || s === "WARNING" || s === "CRITICAL" || s === "SECURITY_ALERT";
}

export function NotificationBell({ userId, company }: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  const storageKey = useMemo(
    () => `sentinel_notif_read_${userId ?? "anon"}_${company ?? "all"}`,
    [userId, company]
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setReadIds(new Set(parsed.map(String)));
          return;
        }
      }
    } catch {}
    setReadIds(new Set());
  }, [storageKey]);

  const persistRead = useCallback(
    (next: Set<string>) => {
      setReadIds(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...next].slice(-100)));
      } catch {}
    },
    [storageKey]
  );

  const loadNotifications = useCallback(async () => {
    if (!userId && !company) return;
    try {
      const [logs, txRes] = await Promise.all([
        fetchAuditLogs({ adminId: userId, company, limit: 20 }),
        fetchBillingTransactions(userId, company),
      ]);

      const merged: NotificationItem[] = [];

      if (txRes.success && Array.isArray(txRes.data)) {
        for (const tx of txRes.data.slice(0, 8)) {
          merged.push({
            id: `tx-${tx.id}`,
            kind: "billing",
            title: `Subscription: ${tx.tier} (${tx.status})`,
            message: `${tx.invoiceNumber} — $${tx.amount.toFixed(2)} ${tx.currency} (${tx.billingCycle})`,
            timestamp: formatLocalTimestamp(tx.createdAt),
            sortMs: parseTimestampMs(tx.createdAt),
            href: "/users?tab=transactions",
          });
        }
      }

      for (const log of logs) {
        const actionUpper = (log.actionType || "").toUpperCase();
        if (!isWarnSeverity(log.severity) && NOISY_INFO_ACTIONS.has(actionUpper)) {
          continue;
        }
        const isBilling =
          log.category?.toUpperCase() === "BILLING" ||
          actionUpper.includes("SUBSCRIPTION") ||
          actionUpper.includes("PAYPAL");
        merged.push({
          id: `log-${log.id}`,
          kind: isBilling ? "billing" : "security",
          title: log.actionType.replace(/_/g, " "),
          message: log.details || log.targetResource || "Platform activity recorded",
          timestamp: formatLocalTimestamp(log.createdAt),
          sortMs: parseTimestampMs(log.createdAt),
          href: isBilling ? "/users?tab=transactions" : "/users?tab=audit",
          severity: log.severity,
        });
      }

      merged.sort((a, b) => b.sortMs - a.sortMs);
      setItems(merged.slice(0, 15));
    } catch {
      // Keep existing notifications on transient network failures
    }
  }, [userId, company]);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      loadNotifications();
    }, 30000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const unreadCount = useMemo(
    () => items.filter((item) => !readIds.has(item.id)).length,
    [items, readIds]
  );

  const handleMarkAllRead = () => {
    const next = new Set(readIds);
    for (const item of items) next.add(item.id);
    persistRead(next);
  };

  const handleItemClick = (item: NotificationItem) => {
    const next = new Set(readIds);
    next.add(item.id);
    persistRead(next);
    setOpen(false);
    router.push(item.href);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) loadNotifications();
        }}
        aria-label="Notifications"
        title="Notifications"
        className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-surface-elevated border border-line-subtle hover:border-ink-muted text-ink-secondary hover:text-ink-primary transition-all cursor-pointer"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-extrabold flex items-center justify-center leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-surface-elevated border border-line-subtle shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink-primary uppercase tracking-wider">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-input border border-line-subtle text-ink-secondary">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] text-ink-muted hover:text-ink-primary cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line-subtle">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted">
                No notifications yet.
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !readIds.has(item.id);
                const isWarn = isWarnSeverity(item.severity);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 hover:bg-surface-input/60 transition-colors cursor-pointer flex items-start gap-2.5 ${
                      isUnread ? "bg-surface-input/30" : ""
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        !isUnread
                          ? "bg-slate-600"
                          : isWarn
                          ? "bg-amber-400"
                          : item.kind === "billing"
                          ? "bg-emerald-400"
                          : "bg-cyan-400"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink-primary truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] font-mono text-ink-muted shrink-0">
                          {item.kind === "billing" ? "BILLING" : "AUDIT"}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-secondary line-clamp-2 mt-0.5">
                        {item.message}
                      </p>
                      <span className="text-[10px] font-mono text-ink-muted mt-1 block">
                        {item.timestamp}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
