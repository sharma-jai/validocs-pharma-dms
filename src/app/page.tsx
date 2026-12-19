"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileText,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Award,
  Users,
  Activity,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";

interface DashboardData {
  counts: {
    total: number;
    effective: number;
    inReview: number;
    pendingFinal: number;
    draft: number;
    myTasks: number;
  };
  documents: Array<{
    id: string;
    docNumber: string;
    title: string;
    docType: string;
    department: string;
    status: string;
    currentVersionNumber: string;
    nextReviewDate: string | null;
    owner: { fullName: string };
    _count: { versions: number; signatures: number };
  }>;
  pendingReviewTasks: Array<{
    id: string;
    roleLabel: string;
    workflow: {
      id: string;
      dueDate: string | null;
      document: { id: string; docNumber: string; title: string };
      version: { versionNumber: string };
      tasks: Array<{ id: string; status: string }>;
    };
  }>;
  pendingFinalWorkflows: Array<{
    id: string;
    dueDate: string | null;
    document: { id: string; docNumber: string; title: string };
    version: { versionNumber: string };
    tasks: Array<{ assignee: { fullName: string }; status: string }>;
  }>;
  recentAudit: Array<{
    id: string;
    sequenceNumber: number;
    timestamp: string;
    actorName: string;
    category: string;
    action: string;
    entityRef: string;
    reason: string;
  }>;
  integrity: {
    valid: boolean;
    totalEntries: number;
    latestHash: string | null;
  };
}

export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    if (!user) return;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.counts) setData(d);
      });
  }, [user]);

  return (
    <AppShell onUserLoaded={setUser}>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              GMP Document Control Dashboard
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              21 CFR Part 11 Pharmaceutical Quality System • Real-time lifecycle, parallel
              approvals, and audit integrity
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/documents"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm transition"
            >
              <FileText className="w-4 h-4" />
              Open Document Repository
            </Link>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>My Pending E-Signs</span>
              <AlertCircle className="w-4 h-4 text-pharma-600" />
            </div>
            <div className="text-3xl font-bold text-pharma-700 mt-2">
              {data?.counts.myTasks ?? "—"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Action required by you</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Effective GMP Docs</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-bold text-emerald-700 mt-2">
              {data?.counts.effective ?? "—"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Controlled &amp; active</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>In Parallel Review</span>
              <Users className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-3xl font-bold text-amber-700 mt-2">
              {data?.counts.inReview ?? "—"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Multi-reviewer gate active</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Final QA</span>
              <Award className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-3xl font-bold text-indigo-700 mt-2">
              {data?.counts.pendingFinal ?? "—"}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">All parallel reviews passed</div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm bg-gradient-to-br from-white to-emerald-50/40">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
              <span>Part 11 Audit Chain</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-bold text-emerald-700 mt-2">
              {data?.integrity.valid ? "100% Verified" : "Checking..."}
            </div>
            <div className="text-[11px] text-emerald-700/80 mt-1 font-mono">
              {data ? `${data.integrity.totalEntries} SHA-256 linked logs` : "..."}
            </div>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: My Pending E-Signature Tasks + Controlled Documents */}
          <div className="lg:col-span-8 space-y-6">
            {/* My Actionable E-Signature Tasks */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-pharma-600" />
                  My Pending Electronic Signatures &amp; Approvals
                </h2>
                <Link
                  href="/approvals"
                  className="text-xs font-semibold text-pharma-600 hover:underline"
                >
                  View All Workflows &rarr;
                </Link>
              </div>

              <div className="divide-y divide-slate-100">
                {data &&
                data.pendingReviewTasks.length === 0 &&
                data.pendingFinalWorkflows.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No pending e-signatures assigned directly to <strong>{user?.fullName}</strong>.
                    Use the <strong>Demo Persona Switcher</strong> in the top bar to switch to{" "}
                    <strong>David Chen (Regulatory Reviewer)</strong> or{" "}
                    <strong>Dr. Robert Alvarez (QA Final Approver)</strong> to sign active items.
                  </div>
                ) : (
                  <>
                    {data?.pendingFinalWorkflows.map((wf) => (
                      <div
                        key={wf.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-3 bg-indigo-50/40"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-600 text-white">
                              FINAL QA APPROVAL UNLOCKED
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-800">
                              {wf.document.docNumber} v{wf.version.versionNumber}
                            </span>
                          </div>
                          <div className="font-semibold text-sm text-slate-900 mt-1">
                            {wf.document.title}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            All {wf.tasks.length} parallel reviewers approved. Ready for final QA
                            Part 11 e-signature &amp; GMP release.
                          </div>
                        </div>
                        <Link
                          href={`/documents/${wf.document.id}?tab=workflow`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
                        >
                          Review &amp; Final Sign
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}

                    {data?.pendingReviewTasks.map((task) => {
                      const approved = task.workflow.tasks.filter(
                        (t) => t.status === "APPROVED"
                      ).length;
                      return (
                        <div
                          key={task.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900">
                                PARALLEL REVIEW ({approved}/{task.workflow.tasks.length} SIGNED)
                              </span>
                              <span className="font-mono text-xs font-bold text-slate-800">
                                {task.workflow.document.docNumber} v
                                {task.workflow.version.versionNumber}
                              </span>
                            </div>
                            <div className="font-semibold text-sm text-slate-900 mt-1">
                              {task.workflow.document.title}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              Assigned Role: <strong>{task.roleLabel}</strong>
                            </div>
                          </div>
                          <Link
                            href={`/documents/${task.workflow.document.id}?tab=workflow`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
                          >
                            Compare &amp; E-Sign
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            {/* Controlled Documents Table */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 text-sm">
                  Controlled Master Document Register
                </h2>
                <Link
                  href="/documents"
                  className="text-xs font-semibold text-pharma-600 hover:underline"
                >
                  Manage All &rarr;
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Doc #</th>
                      <th className="px-4 py-3 font-semibold">Title</th>
                      <th className="px-4 py-3 font-semibold">Rev</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data?.documents.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-mono font-bold text-pharma-800 whitespace-nowrap">
                          {doc.docNumber}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/documents/${doc.id}`}
                            className="font-semibold text-slate-900 hover:text-pharma-700"
                          >
                            {doc.title}
                          </Link>
                          <div className="text-[11px] text-slate-500">
                            {doc.department} • {doc._count.versions} version(s) •{" "}
                            {doc._count.signatures} Part 11 e-sig(s)
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                          v{doc.currentVersionNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={doc.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          <Link
                            href={`/documents/${doc.id}?tab=compare`}
                            className="text-pharma-700 hover:underline font-medium"
                          >
                            Compare
                          </Link>
                          <Link
                            href={`/documents/${doc.id}`}
                            className="text-slate-700 hover:text-slate-900 font-semibold"
                          >
                            Open &rarr;
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right: Live Immutable Audit Feed */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Live 21 CFR Part 11 Audit Feed
                </h2>
                <Link
                  href="/audit-trail"
                  className="text-xs font-semibold text-pharma-600 hover:underline"
                >
                  Full Log &rarr;
                </Link>
              </div>
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {data?.recentAudit.map((entry) => (
                  <div key={entry.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        #{entry.sequenceNumber} • {entry.action}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(entry.timestamp).toISOString().slice(0, 16).replace("T", " ")}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-800">
                      {entry.actorName}{" "}
                      {entry.entityRef && (
                        <span className="font-mono text-pharma-700">• {entry.entityRef}</span>
                      )}
                    </div>
                    {entry.reason && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{entry.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
