"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Search,
  Lock,
  GitCompare,
  GitPullRequestDraft,
  X,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { DEPARTMENTS, DOC_TYPE_LABELS } from "@/lib/constants";

interface DocRow {
  id: string;
  docNumber: string;
  title: string;
  docType: string;
  department: string;
  status: string;
  currentVersionNumber: string;
  effectiveDate: string | null;
  nextReviewDate: string | null;
  updatedAt: string;
  owner: { fullName: string };
  checkedOutBy: { fullName: string } | null;
  _count: { versions: number; signatures: number };
}

export default function DocumentsPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [createOpen, setCreateOpen] = useState(false);

  // New document form state
  const [title, setTitle] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [docType, setDocType] = useState("SOP");
  const [department, setDepartment] = useState("Sterile Manufacturing");
  const [summary, setSummary] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  const fetchDocs = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (typeFilter !== "ALL") params.set("docType", typeFilter);
    const res = await fetch(`/api/documents?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setDocs(data.documents || []);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    if (user) fetchDocs();
  }, [user, fetchDocs]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setCreating(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, docNumber, docType, department, summary }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to create controlled document.");
        return;
      }
      setCreateOpen(false);
      router.push(`/documents/${data.document.id}`);
    } finally {
      setCreating(false);
    }
  }

  const canCreate = user && ["ADMIN", "AUTHOR", "APPROVER"].includes(user.role);

  return (
    <AppShell onUserLoaded={setUser}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Controlled Document Repository
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Full lifecycle management, Word (.docx) authoring, version diffing, and 21 CFR Part 11
              signatures
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              New Controlled Document
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 shadow-sm">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Document Number (SOP-MFG-001), title, or department..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Lifecycle States</option>
            <option value="DRAFT">Draft</option>
            <option value="IN_REVIEW">In Parallel Review</option>
            <option value="PENDING_FINAL_APPROVAL">Pending Final QA Approval</option>
            <option value="EFFECTIVE">Effective (GMP Active)</option>
            <option value="OBSOLETE">Obsolete</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Document Types</option>
            {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Repository Table */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Doc Number</th>
                  <th className="px-5 py-3.5 font-semibold">Document Title &amp; Type</th>
                  <th className="px-5 py-3.5 font-semibold">Department</th>
                  <th className="px-5 py-3.5 font-semibold">Rev</th>
                  <th className="px-5 py-3.5 font-semibold">Lifecycle Status</th>
                  <th className="px-5 py-3.5 font-semibold">Next Review</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/90 transition">
                    <td className="px-5 py-4 font-mono font-bold text-pharma-800 whitespace-nowrap">
                      <Link href={`/documents/${doc.id}`} className="hover:underline">
                        {doc.docNumber}
                      </Link>
                      {doc.checkedOutBy && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          <Lock className="w-2.5 h-2.5" />
                          {doc.checkedOutBy.fullName}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        href={`/documents/${doc.id}`}
                        className="font-semibold text-sm text-slate-900 hover:text-pharma-700"
                      >
                        {doc.title}
                      </Link>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {DOC_TYPE_LABELS[doc.docType] || doc.docType} • Owner: {doc.owner.fullName}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-slate-700">{doc.department}</td>
                    <td className="px-5 py-4 font-mono font-semibold text-slate-800">
                      v{doc.currentVersionNumber}
                      <div className="text-[10px] font-sans text-slate-400">
                        {doc._count.versions} ver / {doc._count.signatures} sig
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-5 py-4 text-slate-600 font-mono whitespace-nowrap">
                      {doc.nextReviewDate
                        ? new Date(doc.nextReviewDate).toISOString().split("T")[0]
                        : "—"}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/documents/${doc.id}?tab=compare`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-pharma-700 hover:bg-pharma-50"
                          title="Compare Versions"
                        >
                          <GitCompare className="w-4 h-4" />
                        </Link>
                        <Link
                          href={`/documents/${doc.id}?tab=workflow`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                          title="Parallel Approval Workflow"
                        >
                          <GitPullRequestDraft className="w-4 h-4" />
                        </Link>
                        <Link
                          href={`/documents/${doc.id}`}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-pharma-600 hover:text-white text-slate-800 transition"
                        >
                          Open
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
                {docs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      No controlled documents match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create New Controlled Document Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="bg-pharma-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-sky-300" />
                <h3 className="font-semibold text-base">Create Controlled GMP Document</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Document Title <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Environmental Monitoring of ISO Class 5 Filling Isolators"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Type
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Controlled Document Number (Optional — Auto-generated if blank)
                </label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="e.g., SOP-MFG-105"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Change Control / Creation Rationale
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Reason for creating this controlled document..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm"
                >
                  {creating ? "Creating Draft..." : "Create Draft v0.1"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
