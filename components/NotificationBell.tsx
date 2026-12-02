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

function parseTimestampMs(ts: string | undefined): number {
  if (!ts) return 0;
  const ms = Date.parse(ts.replace(" ", "T"));
  return Number.isNaN(ms) ? 0 : ms;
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
        }
      }
    } catch {}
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
    const [logs, txRes] = await Promise.all([
      fetchAuditLogs({ adminId: userId, company, limit: 15 }),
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
          timestamp: tx.createdAt,
          sortMs: parseTimestampMs(tx.createdAt),
          href: "/users?tab=transactions",
        });
      }
    }

    for (const log of logs.slice(0, 12)) {
      const isBilling =
        log.category?.toUpperCase() === "BILLING" ||
        log.actionType?.toUpperCase().includes("SUBSCRIPTION") ||
        log.actionType?.toUpperCase().includes("PAYPAL");
      merged.push({
        id: `log-${log.id}`,
        kind: isBilling ? "billing" : "security",
        title: log.actionType.replace(/_/g, " "),
        message: log.details || log.targetResource || "Platform activity recorded",
        timestamp: log.createdAt,
        sortMs: parseTimestampMs(log.createdAt),
        href: isBilling ? "/users?tab=transactions" : "/users?tab=audit",
        severity: log.severity,
      });
    }

    merged.sort((a, b) => b.sortMs - a.sortMs);
    setItems(merged.slice(0, 15));
  }, [userId, company]);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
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
        className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 border border-white/10 hover:border-white/25 text-slate-300 hover:text-white transition-all cursor-pointer"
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
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#070b16] border border-white/10 shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white uppercase tracking-wider">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-slate-300">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No notifications yet.
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !readIds.has(item.id);
                const isWarn =
                  item.severity === "WARN" ||
                  item.severity === "CRITICAL" ||
                  item.severity === "SECURITY_ALERT";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 hover:bg-white/[0.04] transition-colors cursor-pointer flex items-start gap-2.5 ${
                      isUnread ? "bg-white/[0.02]" : ""
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        !isUnread
                          ? "bg-slate-700"
                          : isWarn
                          ? "bg-amber-400"
                          : item.kind === "billing"
                          ? "bg-emerald-400"
                          : "bg-cyan-400"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {item.kind === "billing" ? "BILLING" : "AUDIT"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                        {item.message}
                      </p>
                      <span className="text-[10px] font-mono text-slate-500 mt-1 block">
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
