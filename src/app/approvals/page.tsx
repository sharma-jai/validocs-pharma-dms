"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  GitPullRequestDraft,
  CheckCircle2,
  Clock,
  Lock,
  Award,
  ArrowRight,
  Users,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";

interface DocWithWorkflow {
  id: string;
  docNumber: string;
  title: string;
  department: string;
  status: string;
  currentVersionNumber: string;
  workflows: Array<{
    id: string;
    status: string;
    finalApproverId: string;
    finalApprovalStatus: string;
    dueDate: string | null;
    tasks: Array<{ id: string; status: string; assigneeId: string }>;
  }>;
}

export default function ApprovalsPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [docs, setDocs] = useState<DocWithWorkflow[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/documents", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { documents: [] }))
      .then((d) => {
        if (active) setDocs(d.documents || []);
      })
      .finally(() => {
        if (active) setLoadingDocs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeWorkflowDocs = docs.filter(
    (d) => d.status === "IN_REVIEW" || d.status === "PENDING_FINAL_APPROVAL"
  );

  return (
    <AppShell onUserLoaded={setUser}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <GitPullRequestDraft className="w-6 h-6 text-pharma-600" />
            Parallel Multi-Reviewer Approval Center
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor simultaneous cross-functional reviews and Final QA Approval gates across the
            pharma site.
          </p>
        </div>

        <div className="bg-pharma-50 border border-pharma-200 rounded-xl p-4 text-xs text-pharma-900">
          <strong>Live Demo Walkthrough:</strong> Try opening{" "}
          <span className="font-mono font-bold">SOP-MFG-001 v1.1</span> (currently 1 of 3 parallel
          reviewers approved; Final QA is <strong>LOCKED</strong>) and use the top{" "}
          <strong>Demo Persona Switcher</strong> to sign as <strong>David Chen</strong> and{" "}
          <strong>Dr. Hannah Brooks</strong> to watch the Final QA Approval gate automatically
          unlock! Or sign <span className="font-mono font-bold">BMR-PRD-204 v2.0</span> right away
          as <strong>Dr. Robert Alvarez (QA Final Approver)</strong>.
        </div>

        <div className="space-y-4">
          {loadingDocs ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Loading active parallel approval workflows...
            </div>
          ) : activeWorkflowDocs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No active parallel review workflows right now. Open a Draft document (such as{" "}
              <code className="font-mono">WI-QC-009</code>) to launch a new parallel workflow.
            </div>
          ) : (
            activeWorkflowDocs.map((doc) => {
              const wf = doc.workflows[0];
              const total = wf?.tasks.length || 0;
              const approved = wf?.tasks.filter((t) => t.status === "APPROVED").length || 0;
              const myPending = wf?.tasks.some(
                (t) => t.assigneeId === user?.id && t.status === "PENDING"
              );
              const isFinalReady = doc.status === "PENDING_FINAL_APPROVAL";
              const myFinalSign = isFinalReady && wf?.finalApproverId === user?.id;

              return (
                <div
                  key={doc.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-pharma-800">
                        {doc.docNumber} v{doc.currentVersionNumber}
                      </span>
                      <StatusBadge status={doc.status} />
                      {myPending && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
                          PARALLEL REVIEW REQUIRED BY YOU
                        </span>
                      )}
                      {myFinalSign && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-600 text-white">
                          FINAL QA SIGN-OFF REQUIRED BY YOU
                        </span>
                      )}
                    </div>
                    <h2 className="font-bold text-slate-900 text-base">{doc.title}</h2>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-pharma-600" />
                        Parallel Reviews:{" "}
                        <strong>
                          {approved} / {total} Approved
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        {isFinalReady ? (
                          <>
                            <Award className="w-3.5 h-3.5 text-indigo-600" />
                            <span className="font-semibold text-indigo-700">
                              Final QA Gate: UNLOCKED
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                            <span>Final QA Gate: Locked until all parallel reviewers approve</span>
                          </>
                        )}
                      </span>
                      {wf?.dueDate && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Due: {new Date(wf.dueDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/documents/${doc.id}?tab=compare`}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      View Redline Diff
                    </Link>
                    <Link
                      href={`/documents/${doc.id}?tab=workflow`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Open Approval Gate
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
