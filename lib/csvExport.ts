import type { AdminUser } from "@/types/admin";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(val: string | number | null | undefined): string {
  let str = String(val ?? "");
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportCsvRows(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  if (typeof window === "undefined" || rows.length === 0) return;

  const escapedRows = rows.map((row) => row.map(escapeCsvCell).join(","));
  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...escapedRows].join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportUsersToCsv(users: AdminUser[]): void {
  if (users.length === 0) return;

  const headers = [
    "User ID",
    "Full Name",
    "Email Address",
    "Security Role",
    "MFA Status",
    "Assigned Service Count",
    "Assigned Services",
    "Enrollment Date",
  ];

  const rows = users.map((u) => [
    u.id,
    u.fullName || "N/A",
    u.email,
    u.role,
    u.mfaEnabled ? "ACTIVE" : "UNPAIRED",
    u.assignedServicesCount,
    u.assignedServiceNames?.join("; ") || "None",
    u.createdAt,
  ]);

  const dateStr = new Date().toISOString().split("T")[0];
  exportCsvRows(`sentinel-iam-users-${dateStr}.csv`, headers, rows);
}

export function summarizeUserAgent(ua: string | null | undefined): string {
  if (!ua) return "";
  const s = ua.trim();
  if (!s) return "";
  let browser = "Client";
  const edge = s.match(/Edg\/(\d+)/);
  const chrome = s.match(/Chrome\/(\d+)/);
  const firefox = s.match(/Firefox\/(\d+)/);
  const safari = s.match(/Version\/(\d+).*Safari/);
  if (edge) browser = `Edge ${edge[1]}`;
  else if (chrome) browser = `Chrome ${chrome[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;
  else if (s.toLowerCase().includes("okhttp") || s.toLowerCase().includes("expo")) browser = "Mobile App";

  let os = "";
  if (s.includes("Windows")) os = "Windows";
  else if (s.includes("Android")) os = "Android";
  else if (s.includes("iPhone") || s.includes("iPad")) os = "iOS";
  else if (s.includes("Mac OS")) os = "macOS";
  else if (s.includes("Linux")) os = "Linux";

  return os ? `${browser} (${os})` : browser === "Client" ? s.slice(0, 60) : browser;
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

export function exportTableReportPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  if (typeof window === "undefined" || rows.length === 0) return;
  const win = window.open("", "_blank", "width=1100,height=800");
  if (!win) {
    window.print();
    return;
  }

  const ths = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const trs = rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
    )
    .join("");

  const generated = new Date().toLocaleString();
  win.document.open();
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { font-size: 18px; margin: 0; letter-spacing: 0.02em; }
    .sub { font-size: 12px; color: #475569; margin: 4px 0 0; }
    .meta { font-size: 11px; color: #475569; text-align: right; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; color: #0f172a; text-align: left; padding: 8px; border: 1px solid #cbd5e1; font-weight: 700; text-transform: uppercase; font-size: 10px; }
    td { padding: 7px 8px; border: 1px solid #e2e8f0; vertical-align: top; word-break: break-word; }
    tr:nth-child(even) td { background: #f8fafc; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <p class="sub">${escapeHtml(subtitle)}</p>
    </div>
    <div class="meta">
      <div>Records: ${rows.length}</div>
      <div>Generated: ${escapeHtml(generated)}</div>
    </div>
  </div>
  <table>
    <thead><tr>${ths}</tr></thead>
    <tbody>${trs}</tbody>
  </table>
  <script>window.onload = function() { window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
