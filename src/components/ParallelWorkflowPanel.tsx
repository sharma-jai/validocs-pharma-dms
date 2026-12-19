"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Send,
  XCircle,
  Users,
  Award,
  AlertCircle,
} from "lucide-react";
import { ESignatureModal } from "./ESignatureModal";
import { SessionUser } from "./AppShell";

export interface WorkflowTaskItem {
  id: string;
  assigneeId: string;
  roleLabel: string;
  status: string;
  comment: string;
  decidedAt: string | null;
  assignee: {
    id: string;
    fullName: string;
    email: string;
    title: string;
    department: string;
  };
}

export interface WorkflowItem {
  id: string;
  status: string;
  finalApprovalStatus: string;
  finalApprovedAt: string | null;
  dueDate: string | null;
  notes: string;
  createdAt: string;
  version: { id: string; versionNumber: string; status: string };
  initiatedBy: { id: string; fullName: string; email: string; title: string };
  finalApprover: { id: string; fullName: string; email: string; title: string };
  tasks: WorkflowTaskItem[];
}

interface UserOption {
  id: string;
  fullName: string;
  email: string;
  title: string;
  department: string;
  role: string;
  isActive: boolean;
}

export function ParallelWorkflowPanel({
  documentId,
  docNumber,
  docStatus,
  latestVersion,
  workflows,
  currentUser,
  onRefresh,
}: {
  documentId: string;
  docNumber: string;
  docStatus: string;
  latestVersion: { id: string; versionNumber: string; contentHash: string };
  workflows: WorkflowItem[];
  currentUser: SessionUser;
  onRefresh: () => Promise<void>;
}) {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selectedReviewers, setSelectedReviewers] = useState<string[]>([]);
  const [finalApproverId, setFinalApproverId] = useState<string>("");
  const [dueDate, setDueDate] = useState<string>(
    new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]
  );
  const [notes, setNotes] = useState<string>("");
  const [makeEffective, setMakeEffective] = useState<boolean>(true);
  const [banner, setBanner] = useState<string>("");

  // E-Signature Modal state
  const [sigModal, setSigModal] = useState<{
    open: boolean;
    mode: "START" | "PARALLEL_APPROVE" | "PARALLEL_REJECT" | "FINAL_APPROVE" | "FINAL_REJECT";
    workflowId?: string;
    title: string;
    actionLabel: string;
    defaultMeaning: string;
    variant: "approve" | "reject" | "neutral";
    requireComment: boolean;
  }>({
    open: false,
    mode: "START",
    title: "",
    actionLabel: "",
    defaultMeaning: "",
    variant: "approve",
    requireComment: false,
  });

  useEffect(() => {
    fetch("/api/admin/users")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.users)) {
          const active = d.users.filter((u: UserOption) => u.isActive);
          setUsers(active);
          const defaultReviewers = active
            .filter((u: UserOption) => u.role === "REVIEWER")
            .map((u: UserOption) => u.id);
          const defaultApprover = active.find((u: UserOption) => u.role === "APPROVER");
          setSelectedReviewers(defaultReviewers);
          if (defaultApprover) setFinalApproverId(defaultApprover.id);
        }
      });
  }, []);

  const activeWorkflow = workflows.find(
    (w) => w.status === "IN_PROGRESS" || w.status === "READY_FOR_FINAL_APPROVAL"
  );
  const latestWorkflow = activeWorkflow ?? workflows[0];

  function toggleReviewer(id: string) {
    setSelectedReviewers((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  }

  async function handleSignatureConfirm(payload: {
    signatureEmail: string;
    signaturePassword: string;
    meaning: string;
    comment: string;
  }) {
    setBanner("");
    if (sigModal.mode === "START") {
      const res = await fetch(`/api/documents/${documentId}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerIds: selectedReviewers,
          finalApproverId,
          dueDate,
          notes,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initiate workflow.");
      setBanner(
        `Parallel approval workflow started with ${selectedReviewers.length} simultaneous reviewers. Final QA Approval is locked until all approve.`
      );
      await onRefresh();
      return;
    }

    if (!sigModal.workflowId) return;
    const isFinal =
      sigModal.mode === "FINAL_APPROVE" || sigModal.mode === "FINAL_REJECT";
    const decision =
      sigModal.mode === "PARALLEL_REJECT" || sigModal.mode === "FINAL_REJECT"
        ? "REJECT"
        : "APPROVE";

    const res = await fetch(`/api/workflows/${sigModal.workflowId}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: isFinal ? "FINAL_APPROVAL" : "PARALLEL_REVIEW",
        decision,
        makeEffective,
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Electronic signature failed.");
    setBanner(data.message || "21 CFR Part 11 electronic signature recorded.");
    await onRefresh();
  }

  const canStartWorkflow =
    docStatus === "DRAFT" && ["ADMIN", "AUTHOR", "APPROVER"].includes(currentUser.role);

  return (
    <div className="space-y-6">
      {banner && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {/* ACTIVE OR LATEST WORKFLOW VISUALIZATION */}
      {latestWorkflow && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">
                  Parallel Approval Workflow — v{latestWorkflow.version.versionNumber}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    latestWorkflow.status === "APPROVED"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : latestWorkflow.status === "READY_FOR_FINAL_APPROVAL"
                      ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                      : latestWorkflow.status === "REJECTED"
                      ? "bg-rose-50 text-rose-800 border-rose-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  {latestWorkflow.status.replace(/_/g, " ")}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">{latestWorkflow.notes}</p>
            </div>
            {latestWorkflow.dueDate && (
              <div className="text-xs text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-lg">
                Target Due Date:{" "}
                <strong className="text-slate-900">
                  {new Date(latestWorkflow.dueDate).toLocaleDateString()}
                </strong>
              </div>
            )}
          </div>

          <div className="p-6 space-y-6">
            {/* 3-Stage Visual Pipeline */}
            {(() => {
              const totalTasks = latestWorkflow.tasks.length;
              const approvedTasks = latestWorkflow.tasks.filter(
                (t) => t.status === "APPROVED"
              ).length;
              const allParallelDone = totalTasks > 0 && approvedTasks === totalTasks;
              const myPendingTask = latestWorkflow.tasks.find(
                (t) => t.assigneeId === currentUser.id && t.status === "PENDING"
              );
              const canSignFinal =
                latestWorkflow.status === "READY_FOR_FINAL_APPROVAL" &&
                (latestWorkflow.finalApprover.id === currentUser.id ||
                  currentUser.role === "ADMIN");

              return (
                <>
                  {/* Visual Stepper Header */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Stage 1 */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                      <div className="flex items-center gap-2 text-emerald-800 font-semibold text-xs uppercase tracking-wider">
                        <CheckCircle2 className="w-4 h-4" />
                        Stage 1: Author Submission
                      </div>
                      <div className="mt-2 font-semibold text-slate-900 text-sm">
                        {latestWorkflow.initiatedBy.fullName}
                      </div>
                      <div className="text-xs text-slate-600">
                        Submitted &amp; e-signed on{" "}
                        {new Date(latestWorkflow.createdAt).toLocaleString()}
                      </div>
                    </div>

                    {/* Stage 2: Parallel Gate */}
                    <div
                      className={`rounded-xl border p-4 ${
                        allParallelDone
                          ? "border-emerald-200 bg-emerald-50/60"
                          : "border-amber-300 bg-amber-50/70"
                      }`}
                    >
                      <div
                        className={`flex items-center gap-2 font-semibold text-xs uppercase tracking-wider ${
                          allParallelDone ? "text-emerald-800" : "text-amber-800"
                        }`}
                      >
                        <Users className="w-4 h-4" />
                        Stage 2: Parallel Multi-Review Gate
                      </div>
                      <div className="mt-2 font-bold text-slate-900 text-lg">
                        {approvedTasks} of {totalTasks} Approved
                      </div>
                      <div className="w-full bg-white/80 h-2 rounded-full overflow-hidden mt-1.5 border border-slate-200">
                        <div
                          className={`h-full transition-all ${
                            allParallelDone ? "bg-emerald-600" : "bg-amber-500"
                          }`}
                          style={{
                            width: `${totalTasks ? Math.round((approvedTasks / totalTasks) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Stage 3: Final QA Gate */}
                    <div
                      className={`rounded-xl border p-4 ${
                        latestWorkflow.finalApprovalStatus === "APPROVED"
                          ? "border-emerald-200 bg-emerald-50/60"
                          : latestWorkflow.finalApprovalStatus === "PENDING"
                          ? "border-indigo-300 bg-indigo-50/70"
                          : "border-slate-200 bg-slate-100/70"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-xs uppercase tracking-wider text-slate-700">
                        {latestWorkflow.finalApprovalStatus === "LOCKED" ? (
                          <Lock className="w-4 h-4 text-slate-500" />
                        ) : (
                          <Award className="w-4 h-4 text-indigo-600" />
                        )}
                        Stage 3: Final QA Approval
                      </div>
                      <div className="mt-2 font-semibold text-slate-900 text-sm">
                        {latestWorkflow.finalApprover.fullName}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {latestWorkflow.finalApprovalStatus === "LOCKED"
                          ? "LOCKED until all parallel reviewers approve"
                          : latestWorkflow.finalApprovalStatus === "PENDING"
                          ? "UNLOCKED — Ready for Final QA E-Signature"
                          : latestWorkflow.finalApprovalStatus === "APPROVED"
                          ? `Released on ${
                              latestWorkflow.finalApprovedAt
                                ? new Date(latestWorkflow.finalApprovedAt).toLocaleString()
                                : ""
                            }`
                          : "Rejected"}
                      </div>
                    </div>
                  </div>

                  {/* Parallel Reviewers Cards */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Users className="w-4 h-4 text-pharma-600" />
                        Concurrent Parallel Reviewers (All Required Prior to Final Approval)
                      </h4>
                      {myPendingTask && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSigModal({
                                open: true,
                                mode: "PARALLEL_REJECT",
                                workflowId: latestWorkflow.id,
                                title: "Request Revisions (Reject Parallel Review)",
                                actionLabel: "Sign Rejection & Return to Draft",
                                defaultMeaning: "Rejected – Revisions Required Prior to Approval",
                                variant: "reject",
                                requireComment: true,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Request Changes
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSigModal({
                                open: true,
                                mode: "PARALLEL_APPROVE",
                                workflowId: latestWorkflow.id,
                                title: "Apply 21 CFR Part 11 Parallel Review Signature",
                                actionLabel: "Apply Electronic Signature & Approve",
                                defaultMeaning:
                                  currentUser.department === "Regulatory Affairs"
                                    ? "Reviewed – Regulatory & 21 CFR Part 11 Compliance"
                                    : currentUser.department === "Quality Control"
                                    ? "Reviewed – Quality Control Verification"
                                    : "Reviewed – Technical & Manufacturing Accuracy",
                                variant: "approve",
                                requireComment: false,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Sign My Parallel Review (Part 11)
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {latestWorkflow.tasks.map((task) => {
                        const isMe = task.assigneeId === currentUser.id;
                        return (
                          <div
                            key={task.id}
                            className={`rounded-xl border p-4 transition ${
                              task.status === "APPROVED"
                                ? "border-emerald-200 bg-emerald-50/30"
                                : task.status === "REJECTED"
                                ? "border-rose-200 bg-rose-50/40"
                                : isMe
                                ? "border-pharma-400 bg-pharma-50/40 ring-1 ring-pharma-300"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-semibold text-pharma-700">
                                  {task.roleLabel}
                                </div>
                                <div className="font-bold text-slate-900 text-sm mt-0.5">
                                  {task.assignee.fullName}
                                  {isMe && (
                                    <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 bg-pharma-600 text-white rounded">
                                      YOU
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {task.assignee.title}
                                </div>
                              </div>
                              {task.status === "APPROVED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" /> Signed
                                </span>
                              ) : task.status === "REJECTED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                                  <XCircle className="w-3 h-3" /> Rejected
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                  <Clock className="w-3 h-3" /> Pending
                                </span>
                              )}
                            </div>

                            {task.comment && (
                              <p className="mt-2.5 text-xs text-slate-700 bg-white border border-slate-200/80 rounded-lg p-2 italic">
                                &ldquo;{task.comment}&rdquo;
                              </p>
                            )}
                            {task.decidedAt && (
                              <div className="mt-2 text-[11px] text-slate-500 font-mono">
                                UTC: {new Date(task.decidedAt).toISOString().replace("T", " ").slice(0, 19)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Final QA Approval Box */}
                  <div
                    className={`rounded-xl border p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                      latestWorkflow.finalApprovalStatus === "PENDING"
                        ? "border-indigo-300 bg-indigo-50/50"
                        : latestWorkflow.finalApprovalStatus === "APPROVED"
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                        {latestWorkflow.finalApprovalStatus === "LOCKED" ? (
                          <Lock className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        )}
                        Final QA Approval Gate — {latestWorkflow.finalApprover.fullName} (
                        {latestWorkflow.finalApprover.title})
                      </div>
                      <p className="text-xs text-slate-600">
                        {latestWorkflow.finalApprovalStatus === "LOCKED"
                          ? `Gate is strictly locked by workflow rule. Waiting on ${
                              totalTasks - approvedTasks
                            } remaining parallel reviewer(s) to sign.`
                          : latestWorkflow.finalApprovalStatus === "PENDING"
                          ? "All parallel reviewers have completed their Part 11 e-signatures. QA Final Approver may now sign and release as EFFECTIVE."
                          : "Final QA Approval completed and recorded in the 21 CFR Part 11 signature manifestation."}
                      </p>
                      {canSignFinal && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-1">
                          <input
                            type="checkbox"
                            checked={makeEffective}
                            onChange={(e) => setMakeEffective(e.target.checked)}
                            className="rounded border-slate-300 text-pharma-600"
                          />
                          Immediately release as <strong>EFFECTIVE</strong> (auto-supersedes prior
                          Effective version)
                        </label>
                      )}
                    </div>

                    {canSignFinal ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSigModal({
                              open: true,
                              mode: "FINAL_REJECT",
                              workflowId: latestWorkflow.id,
                              title: "Reject Final QA Approval",
                              actionLabel: "Sign QA Rejection",
                              defaultMeaning: "Rejected – Revisions Required Prior to Approval",
                              variant: "reject",
                              requireComment: true,
                            })
                          }
                          className="px-3 py-2 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSigModal({
                              open: true,
                              mode: "FINAL_APPROVE",
                              workflowId: latestWorkflow.id,
                              title: "Final QA Approval & GMP Release (21 CFR Part 11)",
                              actionLabel: "Apply Final QA E-Signature & Release",
                              defaultMeaning: "Approved – Final QA Release for GMP Use",
                              variant: "approve",
                              requireComment: false,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
                        >
                          <Award className="w-4 h-4" />
                          Sign Final QA Approval
                        </button>
                      </div>
                    ) : (
                      latestWorkflow.finalApprovalStatus === "PENDING" && (
                        <div className="text-xs text-indigo-800 bg-white border border-indigo-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>
                            Switch to <strong>{latestWorkflow.finalApprover.fullName}</strong> via
                            the top Demo Persona Switcher to sign Final QA Approval.
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* START NEW PARALLEL APPROVAL WORKFLOW (FOR DRAFTS) */}
      {canStartWorkflow && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-5">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Send className="w-4 h-4 text-pharma-600" />
              Initiate Parallel Multi-Reviewer Approval Workflow (v{latestVersion.versionNumber})
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Select multiple reviewers who will review and e-sign simultaneously. Final QA
              Approval remains strictly locked until 100% of selected parallel reviewers approve.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                1. Select Parallel Reviewers (Concurrent Sign-Off Required)
              </label>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {users
                  .filter((u) => u.id !== finalApproverId)
                  .map((u) => {
                    const checked = selectedReviewers.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition ${
                          checked
                            ? "border-pharma-500 bg-pharma-50/50"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleReviewer(u.id)}
                            className="rounded border-slate-300 text-pharma-600"
                          />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">{u.fullName}</div>
                            <div className="text-[11px] text-slate-500">
                              {u.department} • {u.title}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {u.role}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  2. Select Final QA Approver (Unlocks After Parallel Review)
                </label>
                <select
                  value={finalApproverId}
                  onChange={(e) => setFinalApproverId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {users
                    .filter((u) => u.role === "APPROVER" || u.role === "ADMIN")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} — {u.title}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  3. Target Completion Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  4. Change Control / Routing Instructions
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Please verify updated critical process parameters and 21 CFR Part 11 alignment..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="button"
                disabled={selectedReviewers.length === 0 || !finalApproverId}
                onClick={() =>
                  setSigModal({
                    open: true,
                    mode: "START",
                    title: "Author E-Signature & Submit for Parallel Review",
                    actionLabel: "Apply Author E-Signature & Launch Workflow",
                    defaultMeaning: "Authored & Submitted for Technical Review",
                    variant: "neutral",
                    requireComment: false,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm disabled:opacity-50 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                E-Sign &amp; Launch Parallel Review ({selectedReviewers.length} Reviewers)
              </button>
            </div>
          </div>
        </div>
      )}

      <ESignatureModal
        isOpen={sigModal.open}
        onClose={() => setSigModal((s) => ({ ...s, open: false }))}
        title={sigModal.title}
        actionLabel={sigModal.actionLabel}
        docNumber={docNumber}
        versionNumber={latestVersion.versionNumber}
        contentHash={latestVersion.contentHash}
        userEmail={currentUser.email}
        userFullName={currentUser.fullName}
        userTitle={currentUser.title}
        defaultMeaning={sigModal.defaultMeaning}
        requireComment={sigModal.requireComment}
        variant={sigModal.variant}
        onConfirm={handleSignatureConfirm}
      />
    </div>
  );
}
