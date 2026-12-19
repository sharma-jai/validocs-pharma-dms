"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  FileEdit,
  GitPullRequestDraft,
  GitCompare,
  ShieldCheck,
  Printer,
  History,
  MessageSquare,
  Ban,
  CheckCircle2,
  Send,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { WordDocumentEditor } from "@/components/WordDocumentEditor";
import { DocumentCompareView } from "@/components/DocumentCompareView";
import { ParallelWorkflowPanel, WorkflowItem } from "@/components/ParallelWorkflowPanel";
import { ControlledPdfPreview } from "@/components/ControlledPdfPreview";
import { ESignatureModal } from "@/components/ESignatureModal";
import { DOC_TYPE_LABELS } from "@/lib/constants";

interface DocumentDetail {
  id: string;
  docNumber: string;
  title: string;
  docType: string;
  department: string;
  status: string;
  currentVersionNumber: string;
  effectiveDate: string | null;
  nextReviewDate: string | null;
  summary: string;
  owner: { id: string; fullName: string; email: string; title: string; role: string };
  checkedOutBy: { id: string; fullName: string; email: string } | null;
  versions: Array<{
    id: string;
    versionNumber: string;
    status: string;
    contentHtml: string;
    contentHash: string;
    changeSummary: string;
    createdAt: string;
    createdBy: { fullName: string; title: string };
    signatures: Array<{
      id: string;
      signerFullName: string;
      signerTitle: string;
      signerEmail: string;
      signerRole: string;
      meaning: string;
      comment: string;
      documentHash: string;
      signatureHash: string;
      signedAt: string;
    }>;
  }>;
  workflows: WorkflowItem[];
  signatures: Array<{
    id: string;
    signerFullName: string;
    signerTitle: string;
    signerEmail: string;
    signerRole: string;
    meaning: string;
    comment: string;
    documentHash: string;
    signatureHash: string;
    signedAt: string;
    version: { versionNumber: string };
  }>;
  comments: Array<{
    id: string;
    sectionRef: string;
    body: string;
    resolved: boolean;
    createdAt: string;
    author: { fullName: string; title: string; role: string };
    version: { versionNumber: string };
  }>;
  auditLogs: Array<{
    id: string;
    sequenceNumber: number;
    timestamp: string;
    actorName: string;
    actorRole: string;
    category: string;
    action: string;
    entityRef: string;
    fieldChanged: string;
    oldValue: string;
    newValue: string;
    reason: string;
    entryHash: string;
  }>;
}

type TabKey = "editor" | "workflow" | "compare" | "signatures" | "pdf" | "audit" | "comments";

function DocumentWorkspaceContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = String(params.id || "");
  const initialTab = (searchParams.get("tab") as TabKey) || "editor";

  const [user, setUser] = useState<SessionUser | null>(null);
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [obsoleteOpen, setObsoleteOpen] = useState(false);

  // Review comments state
  const [commentSection, setCommentSection] = useState("Section 3 — Procedure");
  const [commentBody, setCommentBody] = useState("");
  const [addingComment, setAddingComment] = useState(false);

  const loadDocument = useCallback(async () => {
    if (!id) return;
    const res = await fetch(`/api/documents/${id}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setDoc(data.document);
      if (data.document?.versions?.length > 0) {
        setSelectedVersionId((prev) =>
          data.document.versions.some((v: { id: string }) => v.id === prev)
            ? prev
            : data.document.versions[0].id
        );
      }
    }
  }, [id]);

  useEffect(() => {
    if (user) loadDocument();
  }, [user, loadDocument]);

  const activeVersion =
    doc?.versions.find((v) => v.id === selectedVersionId) ?? doc?.versions[0] ?? null;

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentBody.trim() || !activeVersion) return;
    setAddingComment(true);
    try {
      const res = await fetch(`/api/documents/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId: activeVersion.id,
          sectionRef: commentSection,
          body: commentBody.trim(),
        }),
      });
      if (res.ok) {
        setCommentBody("");
        await loadDocument();
      }
    } finally {
      setAddingComment(false);
    }
  }

  async function handleToggleCommentResolved(commentId: string, resolved: boolean) {
    await fetch(`/api/documents/${id}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, resolved }),
    });
    await loadDocument();
  }

  async function handleObsoleteConfirm(payload: {
    signatureEmail: string;
    signaturePassword: string;
    meaning: string;
    comment: string;
  }) {
    const res = await fetch(`/api/documents/${id}/obsolete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, reason: payload.comment }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to retire document.");
    await loadDocument();
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; badge?: string }> = [
    { key: "editor", label: "Word Editor (.docx)", icon: FileEdit },
    {
      key: "workflow",
      label: "Parallel Workflow",
      icon: GitPullRequestDraft,
      badge:
        doc?.status === "IN_REVIEW" || doc?.status === "PENDING_FINAL_APPROVAL"
          ? "ACTIVE"
          : undefined,
    },
    {
      key: "compare",
      label: "Compare Versions",
      icon: GitCompare,
      badge: doc && doc.versions.length > 1 ? String(doc.versions.length) : undefined,
    },
    {
      key: "signatures",
      label: "21 CFR Part 11 E-Signatures",
      icon: ShieldCheck,
      badge: doc ? String(doc.signatures.length) : undefined,
    },
    { key: "pdf", label: "Controlled PDF View", icon: Printer },
    {
      key: "comments",
      label: "Review Comments",
      icon: MessageSquare,
      badge: doc ? String(doc.comments.length) : undefined,
    },
    { key: "audit", label: "Audit Trail", icon: History },
  ];

  return (
    <AppShell onUserLoaded={setUser}>
      {!doc || !activeVersion || !user ? (
        <div className="p-12 text-center text-sm text-slate-500">
          Loading controlled document workspace...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Document Header Card */}
          <div className="no-print bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/documents"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-pharma-700"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Documents
                  </Link>
                  <span className="text-slate-300">/</span>
                  <span className="font-mono text-sm font-bold text-pharma-800">
                    {doc.docNumber}
                  </span>
                  <StatusBadge status={doc.status} />
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                    {DOC_TYPE_LABELS[doc.docType] || doc.docType}
                  </span>
                </div>
                <h1 className="text-xl font-bold text-slate-900">{doc.title}</h1>
                <p className="text-xs text-slate-500">
                  Department: <strong>{doc.department}</strong> • Owner:{" "}
                  <strong>{doc.owner.fullName}</strong> • Effective:{" "}
                  <strong>
                    {doc.effectiveDate
                      ? new Date(doc.effectiveDate).toISOString().split("T")[0]
                      : "Pending"}
                  </strong>{" "}
                  • Next Review:{" "}
                  <strong>
                    {doc.nextReviewDate
                      ? new Date(doc.nextReviewDate).toISOString().split("T")[0]
                      : "TBD"}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Version Selector */}
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Viewing Version:
                  </span>
                  <select
                    value={activeVersion.id}
                    onChange={(e) => setSelectedVersionId(e.target.value)}
                    className="text-xs font-mono font-bold text-slate-900 bg-transparent focus:outline-none"
                  >
                    {doc.versions.map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.versionNumber} ({v.status})
                      </option>
                    ))}
                  </select>
                </div>

                {doc.status === "EFFECTIVE" &&
                  ["ADMIN", "APPROVER"].includes(user.role) && (
                    <button
                      type="button"
                      onClick={() => setObsoleteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Retire / Obsolete
                    </button>
                  )}
              </div>
            </div>

            {/* Tab Bar */}
            <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-3">
              {tabs.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                      active
                        ? "bg-pharma-600 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                    {t.badge && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          active
                            ? "bg-white/20 text-white"
                            : t.badge === "ACTIVE"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB CONTENT */}
          {activeTab === "editor" && (
            <WordDocumentEditor
              documentId={doc.id}
              docNumber={doc.docNumber}
              docTitle={doc.title}
              docStatus={activeVersion.id === doc.versions[0].id ? doc.status : activeVersion.status}
              versionId={activeVersion.id}
              versionNumber={activeVersion.versionNumber}
              initialHtml={activeVersion.contentHtml}
              checkedOutBy={doc.checkedOutBy}
              currentUserId={user.id}
              currentUserRole={user.role}
              onRefresh={loadDocument}
            />
          )}

          {activeTab === "workflow" && (
            <ParallelWorkflowPanel
              documentId={doc.id}
              docNumber={doc.docNumber}
              docStatus={doc.status}
              latestVersion={doc.versions[0]}
              workflows={doc.workflows}
              currentUser={user}
              onRefresh={loadDocument}
            />
          )}

          {activeTab === "compare" && (
            <DocumentCompareView documentId={doc.id} versions={doc.versions} />
          )}

          {activeTab === "signatures" && (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    21 CFR Part 11 Electronic Signature Manifestation Ledger
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every signature cryptographically binds signer identity, UTC timestamp,
                    signature meaning, and SHA-256 document content hash (§11.50 &amp; §11.70).
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Version</th>
                      <th className="px-5 py-3 font-semibold">Printed Signer Name &amp; Role</th>
                      <th className="px-5 py-3 font-semibold">Meaning of Signature</th>
                      <th className="px-5 py-3 font-semibold">Timestamp (UTC)</th>
                      <th className="px-5 py-3 font-semibold">SHA-256 Signature Binding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.signatures.map((sig) => (
                      <tr key={sig.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3.5 font-mono font-bold text-pharma-800">
                          v{sig.version.versionNumber}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-slate-900">{sig.signerFullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {sig.signerTitle} ({sig.signerEmail})
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-slate-900">{sig.meaning}</div>
                          {sig.comment && (
                            <div className="text-[11px] text-slate-600 italic mt-0.5">
                              &ldquo;{sig.comment}&rdquo;
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-slate-700 whitespace-nowrap">
                          {new Date(sig.signedAt).toISOString().replace("T", " ").slice(0, 19)} UTC
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[11px]">
                          <div className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {sig.signatureHash.slice(0, 18)}...
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Doc: {sig.documentHash.slice(0, 14)}...
                          </div>
                        </td>
                      </tr>
                    ))}
                    {doc.signatures.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                          No electronic signatures recorded yet. Submit this Draft into a Parallel
                          Approval Workflow to execute the first Part 11 signature.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "pdf" && (
            <ControlledPdfPreview
              documentId={doc.id}
              docNumber={doc.docNumber}
              title={doc.title}
              docType={doc.docType}
              department={doc.department}
              ownerName={doc.owner.fullName}
              effectiveDate={doc.effectiveDate}
              nextReviewDate={doc.nextReviewDate}
              version={activeVersion}
            />
          )}

          {activeTab === "comments" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm h-fit">
                <h3 className="font-bold text-slate-900 text-sm mb-3">
                  Add Controlled Review Annotation (v{activeVersion.versionNumber})
                </h3>
                <form onSubmit={handleAddComment} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Document Section Reference
                    </label>
                    <input
                      type="text"
                      value={commentSection}
                      onChange={(e) => setCommentSection(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Review Observation / Comment
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder="Enter technical, QA, or regulatory review comment..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={addingComment}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Post Review Comment (Audit Logged)
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-sm divide-y divide-slate-100">
                <div className="px-5 py-3.5 bg-slate-50 font-bold text-slate-900 text-sm">
                  Review Discussion Thread ({doc.comments.length})
                </div>
                {doc.comments.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No review comments logged for this document yet.
                  </div>
                ) : (
                  doc.comments.map((c) => (
                    <div key={c.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">{c.author.fullName}</span>
                          <span className="text-slate-400">•</span>
                          <span className="font-mono text-[11px] text-pharma-700">
                            v{c.version.versionNumber} • {c.sectionRef}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700">{c.body}</p>
                        <div className="text-[11px] text-slate-400">
                          {new Date(c.createdAt).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCommentResolved(c.id, !c.resolved)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                          c.resolved
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {c.resolved ? "Resolved ✓" : "Mark Resolved"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === "audit" && (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 text-sm">
                  Immutable Document Audit Trail ({doc.docNumber})
                </h2>
                <a
                  href={`/api/audit?documentId=${doc.id}&format=csv`}
                  className="text-xs font-semibold text-pharma-700 hover:underline"
                >
                  Export Document Audit CSV &darr;
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Seq</th>
                      <th className="px-4 py-3 font-semibold">UTC Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Change (Old &rarr; New)</th>
                      <th className="px-4 py-3 font-semibold">Reason / Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-slate-500">
                          #{log.sequenceNumber}
                        </td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-700">
                          {new Date(log.timestamp).toISOString().replace("T", " ").slice(0, 19)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{log.actorName}</div>
                          <div className="text-[10px] text-slate-500">{log.actorRole}</div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-pharma-800 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="px-4 py-3">
                          {log.fieldChanged ? (
                            <span className="font-mono text-[11px]">
                              <span className="text-slate-500">{log.fieldChanged}:</span>{" "}
                              {log.oldValue && (
                                <span className="text-rose-700 line-through mr-1">
                                  {log.oldValue}
                                </span>
                              )}
                              <span className="text-emerald-700 font-semibold">{log.newValue}</span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs">{log.reason || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <ESignatureModal
            isOpen={obsoleteOpen}
            onClose={() => setObsoleteOpen(false)}
            title="Retire Controlled Document to Obsolete"
            actionLabel="Sign & Mark Obsolete"
            docNumber={doc.docNumber}
            versionNumber={doc.currentVersionNumber}
            contentHash={doc.versions[0].contentHash}
            userEmail={user.email}
            userFullName={user.fullName}
            userTitle={user.title}
            defaultMeaning="Retired – Document Marked Obsolete"
            lockMeaning
            requireComment
            variant="reject"
            onConfirm={handleObsoleteConfirm}
          />
        </div>
      )}
    </AppShell>
  );
}

export default function DocumentDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <DocumentWorkspaceContent />
    </Suspense>
  );
}
