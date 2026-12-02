"use client";

import { useEffect, useState } from "react";
import { useAuditLogs } from "@/hooks/useAuditLogs";
import { AuditCategory, AuditSeverity } from "@/types/audit";
import { summarizeUserAgent } from "@/lib/csvExport";

interface SecurityAuditPanelProps {
  adminId?: number;
  company?: string;
}

export function SecurityAuditPanel({ adminId, company }: SecurityAuditPanelProps) {
  const {
    logs,
    loading,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedSeverity,
    setSelectedSeverity,
    autoRefresh,
    setAutoRefresh,
    lastRefreshedAt,
    refresh,
    exportAuditCsv,
    exportAuditPdf,
  } = useAuditLogs(adminId, company);

  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10;

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const paginatedLogs = logs.slice(pageStart, pageStart + PAGE_SIZE);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedSeverity]);

  const categoryOptions: { label: string; value: AuditCategory }[] = [
    { label: "All Activity", value: "ALL" },
    { label: "Authentication", value: "AUTHENTICATION" },
    { label: "MFA & Device", value: "MFA_SECURITY" },
    { label: "SSO Launches", value: "SSO_ACCESS" },
    { label: "Admin Operations", value: "ADMIN_OPS" },
    { label: "Billing", value: "BILLING" },
    { label: "Client Telemetry", value: "USER_TELEMETRY" },
  ];

  const severityOptions: { label: string; value: AuditSeverity }[] = [
    { label: "All Levels", value: "ALL" },
    { label: "Info", value: "INFO" },
    { label: "Warnings", value: "WARN" },
    { label: "Security Alerts", value: "SECURITY_ALERT" },
  ];

  const getSeverityBadge = (severity: string) => {
    switch (severity.toUpperCase()) {
      case "SECURITY_ALERT":
      case "CRITICAL":
        return "bg-rose-500/10 text-rose-400 border-rose-500/30";
      case "WARN":
        return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      default:
        return "bg-cyan-500/10 text-cyan-400 border-cyan-500/30";
    }
  };

  const getCategoryBadge = (category: string) => {
    switch (category.toUpperCase()) {
      case "AUTHENTICATION":
        return "bg-blue-500/10 text-blue-300 border-blue-500/30";
      case "MFA_SECURITY":
        return "bg-cyan-500/10 text-cyan-300 border-cyan-500/30";
      case "SSO_ACCESS":
        return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";
      case "ADMIN_OPS":
        return "bg-purple-500/10 text-purple-300 border-purple-500/30";
      case "BILLING":
        return "bg-amber-500/10 text-amber-300 border-amber-500/30";
      case "USER_TELEMETRY":
        return "bg-slate-500/10 text-slate-300 border-slate-500/30";
      default:
        return "bg-slate-500/10 text-slate-300 border-slate-500/30";
    }
  };

  return (
    <div className="space-y-6">
      {/* Metrics & Control Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-[#070b16] border border-white/10">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-center text-slate-300">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">Security & Audit Event Stream</h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-900 text-slate-300 border border-white/10">
                {logs.length} Recorded
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live audit logging of all identity verifications, MFA challenges, button interactions, and tenant administrative changes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Auto Refresh Toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
              autoRefresh
                ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                : "bg-slate-900 border-white/10 text-slate-400 hover:text-white"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? "bg-cyan-400 animate-pulse" : "bg-slate-500"}`} />
            <span>{autoRefresh ? "Live 8s Polling" : "Polling Paused"}</span>
          </button>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={() => refresh()}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-500/30 text-slate-300 hover:text-white text-xs font-medium transition-all cursor-pointer"
          >
            <svg className={`w-3.5 h-3.5 text-cyan-400 ${loading ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>Refresh</span>
          </button>

          {/* CSV Export Button */}
          <button
            type="button"
            onClick={exportAuditCsv}
            disabled={logs.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-500/30 text-slate-200 text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Export CSV</span>
          </button>

          {/* Readable Table / PDF Export Button */}
          <button
            type="button"
            onClick={exportAuditPdf}
            disabled={logs.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>Export PDF / Table</span>
          </button>
        </div>
      </div>

      {/* Filter Matrix */}
      <div className="space-y-3 p-5 rounded-2xl bg-[#070b16] border border-white/10">
        {/* Search Bar */}
        <div className="relative">
          <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search audit records by actor email, action type, IP address, or event details..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-24 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 focus:border-white/30 focus:outline-none text-xs text-white placeholder-slate-500 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-white/5 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">Category:</span>
            {categoryOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSelectedCategory(opt.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedCategory === opt.value
                    ? "bg-white/15 text-white border border-white/25"
                    : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Severity Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">Severity:</span>
            {severityOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setSelectedSeverity(opt.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedSeverity === opt.value
                    ? "bg-white/15 text-white border border-white/30"
                    : "bg-slate-900/60 text-slate-400 hover:text-white border border-transparent hover:border-white/10"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Log Feed Table */}
      <div className="rounded-2xl bg-[#070b16] border border-white/10 overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-8 h-8 mx-auto mb-3 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
            <p className="text-xs text-slate-400">Loading company security events...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="text-sm font-bold text-white mb-1">No Security Events Found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              No audit logs match your selected filter criteria. Activity will stream here automatically as users interact with the system.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile / Narrow Stacked List (no horizontal swipe) */}
            <div className="md:hidden divide-y divide-white/5">
              {paginatedLogs.map((record) => {
                const isExpanded = expandedLogId === record.id;
                return (
                  <div
                    key={record.id}
                    onClick={() => {
                      setShowRawJson(false);
                      setExpandedLogId(isExpanded ? null : record.id);
                    }}
                    className="p-4 space-y-2 hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase font-bold ${getCategoryBadge(record.category)}`}>
                          {record.actionType}
                        </span>
                        <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase ${getSeverityBadge(record.severity)}`}>
                          {record.severity}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">{record.createdAt}</span>
                    </div>
                    <div className="text-xs font-semibold text-white break-all">
                      {record.userEmail || "System Daemon"}
                      {record.company ? <span className="text-[10px] text-slate-500 font-mono ml-1.5">@{record.company}</span> : null}
                    </div>
                    <p className="text-xs text-slate-300 break-words">
                      {record.details || "No metadata description provided."}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[10px] font-mono text-slate-500">
                      <span className="truncate">{record.ipAddress || "127.0.0.1"}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowRawJson(false);
                          setExpandedLogId(record.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-300 hover:text-white cursor-pointer shrink-0"
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (fixed layout, wraps cleanly, no horizontal scroll) */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-slate-950/60 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                    <th className="py-3 px-3 w-[15%]">Timestamp</th>
                    <th className="py-3 px-3 w-[18%]">Actor</th>
                    <th className="py-3 px-3 w-[20%]">Action &amp; Category</th>
                    <th className="py-3 px-3 w-[27%]">Resource / Summary</th>
                    <th className="py-3 px-3 w-[12%]">Network</th>
                    <th className="py-3 px-3 w-[8%] text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {paginatedLogs.map((record) => {
                    const isExpanded = expandedLogId === record.id;
                    return (
                      <tr
                        key={record.id}
                        className="hover:bg-white/[0.02] transition-colors group cursor-pointer"
                        onClick={() => {
                          setShowRawJson(false);
                          setExpandedLogId(isExpanded ? null : record.id);
                        }}
                      >
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-400 break-words">
                          {record.createdAt}
                        </td>

                        <td className="py-3 px-3 break-words">
                          <div className="font-semibold text-white break-all">
                            {record.userEmail || "System Daemon"}
                          </div>
                          {record.company && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              @{record.company}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border uppercase font-bold break-all ${getCategoryBadge(record.category)}`}>
                              {record.actionType}
                            </span>
                            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase ${getSeverityBadge(record.severity)}`}>
                              {record.severity}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-slate-200 font-medium line-clamp-2 break-words">
                            {record.details || "No metadata description provided."}
                          </div>
                          {record.targetResource && (
                            <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                              Target: {record.targetResource}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono text-[11px] text-slate-400 break-all">
                          <div>{record.ipAddress || "127.0.0.1"}</div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {record.userAgent || "Unknown"}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowRawJson(false);
                              setExpandedLogId(record.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 hover:border-white/25 text-[11px] text-slate-300 hover:text-white transition-all cursor-pointer"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar (10 per page) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-white/10 bg-slate-950/50 text-xs text-slate-400">
              <span className="font-mono text-[11px]">
                Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, logs.length)} of {logs.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg bg-slate-900 border border-white/10 text-slate-200 hover:border-white/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-mono text-[11px] text-slate-300 px-1">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded-lg bg-slate-900 border border-white/10 text-slate-200 hover:border-white/25 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}

        {/* Centered Inspection Modal Card for Selected Log */}
        {expandedLogId !== null && (() => {
          const selectedRecord = logs.find((l) => l.id === expandedLogId);
          if (!selectedRecord) return null;
          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
              onClick={() => setExpandedLogId(null)}
            >
              <div
                className="w-full max-w-xl rounded-2xl bg-[#070b16] border border-white/15 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase font-bold ${getCategoryBadge(selectedRecord.category)}`}>
                        {selectedRecord.actionType}
                      </span>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border uppercase ${getSeverityBadge(selectedRecord.severity)}`}>
                        {selectedRecord.severity}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        #{selectedRecord.id}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-400 mt-1">
                      {selectedRecord.createdAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedLogId(null)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 hover:border-white/25 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-900/60 border border-white/10">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                      Summary / Details
                    </div>
                    <div className="text-sm text-white leading-relaxed break-words">
                      {selectedRecord.details || "No details recorded."}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-900/40 border border-white/10">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Actor</div>
                      <div className="text-white font-semibold mt-0.5 break-all">
                        {selectedRecord.userEmail || "System Daemon"}
                      </div>
                      {selectedRecord.company && (
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          @{selectedRecord.company}
                        </div>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/40 border border-white/10">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Target Resource</div>
                      <div className="text-slate-200 font-mono mt-0.5 break-words">
                        {selectedRecord.targetResource || "N/A"}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        Category: {selectedRecord.category}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/40 border border-white/10 sm:col-span-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Network &amp; Client</div>
                      <div className="text-slate-200 font-mono mt-0.5">
                        IP: {selectedRecord.ipAddress || "127.0.0.1"}
                        {selectedRecord.userAgent ? ` — ${summarizeUserAgent(selectedRecord.userAgent)}` : ""}
                      </div>
                      {selectedRecord.userAgent && (
                        <div className="text-[10px] font-mono text-slate-500 mt-1 break-all">
                          {selectedRecord.userAgent}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowRawJson((prev) => !prev)}
                      className="text-[11px] font-mono text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      {showRawJson ? "Hide Raw JSON" : "Show Raw JSON"}
                    </button>
                    {showRawJson && (
                      <pre className="mt-2 p-3 rounded-xl bg-black border border-white/10 text-slate-300 font-mono text-[11px] overflow-x-auto max-h-48">
                        {JSON.stringify(selectedRecord, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
