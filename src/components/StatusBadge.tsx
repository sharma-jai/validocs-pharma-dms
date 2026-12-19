"use client";

import { ROLE_LABELS, STATUS_META } from "@/lib/constants";

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const colors: Record<string, string> = {
    ADMIN: "bg-purple-50 text-purple-800 border-purple-200",
    APPROVER: "bg-emerald-50 text-emerald-800 border-emerald-200",
    REVIEWER: "bg-amber-50 text-amber-800 border-amber-200",
    AUTHOR: "bg-sky-50 text-sky-800 border-sky-200",
    READER: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
        colors[role] ?? colors.READER
      }`}
    >
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}
