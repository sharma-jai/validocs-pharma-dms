"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Search,
  Download,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";

interface AuditEntry {
  id: string;
  sequenceNumber: number;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  category: string;
  action: string;
  entityRef: string;
  fieldChanged: string;
  oldValue: string;
  newValue: string;
  reason: string;
  ipAddress: string;
  prevHash: string;
  entryHash: string;
}

export default function AuditTrailPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [verifying, setVerifying] = useState(false);
  const [integrity, setIntegrity] = useState<{
    valid: boolean;
    totalEntries: number;
    latestHash: string | null;
    verifiedAt: string;
  } | null>(null);

  const loadLogs = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (category !== "ALL") params.set("category", category);
    const res = await fetch(`/api/audit?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
  }, [search, category]);

  useEffect(() => {
    if (user) loadLogs();
  }, [user, loadLogs]);

  async function handleVerifyIntegrity() {
    setVerifying(true);
    try {
      const res = await fetch("/api/audit", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setIntegrity(data.integrity);
        await loadLogs();
      }
    } finally {
      setVerifying(false);
    }
  }

  return (
    <AppShell onUserLoaded={setUser}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-emerald-600" />
              21 CFR Part 11 Immutable Audit Trail (§11.10(e))
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Append-only, time-stamped, SHA-256 hash-chained log of every regulated action across
              the system
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerifyIntegrity}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifying ? "animate-spin" : ""}`} />
              Verify SHA-256 Chain Integrity
            </button>
            <a
              href={`/api/audit?category=${category}&search=${encodeURIComponent(
                search
              )}&format=csv`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export Audit CSV
            </a>
          </div>
        </div>

        {integrity && (
          <div
            className={`rounded-xl border p-4 flex items-center justify-between gap-4 text-xs ${
              integrity.valid
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {integrity.valid ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <div>
                <div className="font-bold text-sm">
                  {integrity.valid
                    ? `Audit Chain Integrity Verified — All ${integrity.totalEntries} Records Intact`
                    : "Integrity Verification Alert Detected"}
                </div>
                <div className="font-mono text-[11px] opacity-80 mt-0.5">
                  Latest Head Hash: {integrity.latestHash} • Verified UTC:{" "}
                  {integrity.verifiedAt}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 shadow-sm">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by actor, document number, action, or reason..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Audit Categories</option>
            <option value="ESIGNATURE">Electronic Signatures</option>
            <option value="WORKFLOW">Parallel Workflows</option>
            <option value="DOCUMENT">Document Lifecycle</option>
            <option value="VERSION">Version Check-In / .docx</option>
            <option value="AUTH">Authentication</option>
            <option value="SECURITY">Security &amp; Lockouts</option>
            <option value="ADMIN">RBAC &amp; Admin</option>
          </select>
        </div>

        {/* Audit Table */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Seq</th>
                  <th className="px-3 py-2.5 font-semibold">UTC Timestamp</th>
                  <th className="px-3 py-2.5 font-semibold">Actor &amp; Role</th>
                  <th className="px-3 py-2.5 font-semibold">Category / Action</th>
                  <th className="px-3 py-2.5 font-semibold">Entity</th>
                  <th className="px-3 py-2.5 font-semibold">Change &amp; Reason</th>
                  <th className="px-3 py-2.5 font-semibold">SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-500">
                      #{log.sequenceNumber}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {new Date(log.timestamp).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-[10px] text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 mr-1">
                        {log.category}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-pharma-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                      {log.entityRef || "—"}
                    </td>
                    <td className="px-3 py-2.5 max-w-xs">
                      {log.fieldChanged && (
                        <div className="font-mono text-[11px] mb-0.5">
                          <span className="text-slate-500">{log.fieldChanged}:</span>{" "}
                          {log.oldValue && (
                            <span className="text-rose-700 line-through mr-1">{log.oldValue}</span>
                          )}
                          <span className="text-emerald-700 font-semibold">{log.newValue}</span>
                        </div>
                      )}
                      {log.reason && <div className="text-slate-600">{log.reason}</div>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                      <div>H: {log.entryHash.slice(0, 10)}</div>
                      <div className="text-slate-400">P: {log.prevHash.slice(0, 10)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
