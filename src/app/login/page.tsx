"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FlaskConical,
  Lock,
  Mail,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { RoleBadge } from "@/components/StatusBadge";

const DEMO_ACCOUNTS = [
  {
    name: "Marcus Sterling",
    email: "author@validocs-pharma.com",
    role: "AUTHOR",
    desc: "Edit Drafts, Import/Export .docx, Start Parallel Review",
  },
  {
    name: "David Chen",
    email: "reviewer.reg@validocs-pharma.com",
    role: "REVIEWER",
    desc: "Pending Parallel Review on SOP-MFG-001 v1.1",
  },
  {
    name: "Dr. Hannah Brooks",
    email: "reviewer.qc@validocs-pharma.com",
    role: "REVIEWER",
    desc: "Pending Parallel Review on SOP-MFG-001 v1.1",
  },
  {
    name: "Dr. Robert Alvarez",
    email: "qa.approver@validocs-pharma.com",
    role: "APPROVER",
    desc: "Final QA Approval UNLOCKED on BMR-PRD-204 v2.0",
  },
  {
    name: "Dr. Elena Vance",
    email: "admin@validocs-pharma.com",
    role: "ADMIN",
    desc: "RBAC Users, Lockout Control, Part 11 Policy & Word Config",
  },
];

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const timedOut = searchParams.get("reason") === "timeout";

  const [email, setEmail] = useState("qa.approver@validocs-pharma.com");
  const [password, setPassword] = useState("PharmaDemo2026!");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        return;
      }
      router.replace("/");
    } catch {
      setError("Network error while authenticating.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-pharma-950 via-pharma-900 to-slate-900 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/20">
        {/* Left Info & Demo Accounts Column */}
        <div className="lg:col-span-7 bg-slate-900 text-slate-100 p-8 sm:p-10 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-400 to-pharma-600 flex items-center justify-center shadow-lg">
                <FlaskConical className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">ValiDocs eDMS</h1>
                <p className="text-xs text-sky-300 font-medium">
                  21 CFR Part 11 Compliant Pharmaceutical Document Management System
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                "21 CFR Part 11 E-Signatures (Re-Auth + Meaning)",
                "Parallel Multi-Reviewer Approval Workflows",
                "MS Word (.docx) Editor, Import & Controlled Export",
                "Version Redline Comparison & Hash-Chained Audit Trail",
              ].map((item) => (
                <div
                  key={item}
                  className="bg-slate-800/70 border border-slate-700/80 rounded-lg p-2.5 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="text-slate-200 leading-snug">{item}</span>
                </div>
              ))}
            </div>

            {/* Interactive Demo Persona Picker */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Live Demo Accounts (Click to Autofill)
                </h2>
                <span className="text-[11px] font-mono text-slate-400">
                  Pwd: PharmaDemo2026!
                </span>
              </div>
              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const selected = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword("PharmaDemo2026!");
                        setError("");
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-3 ${
                        selected
                          ? "bg-pharma-800/70 border-sky-400"
                          : "bg-slate-800/50 border-slate-700/70 hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {acc.name}{" "}
                          <span className="font-normal text-slate-400">({acc.email})</span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{acc.desc}</div>
                      </div>
                      <RoleBadge role={acc.role} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              All login attempts, lockouts (5 failures), and e-signatures are recorded in the
              immutable SHA-256 hash-chained audit trail.
            </span>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-pharma-700 bg-pharma-50 border border-pharma-200 px-2.5 py-1 rounded-full mb-3">
              <Lock className="w-3 h-3" />
              GMP Validated Access Control
            </span>
            <h2 className="text-2xl font-bold text-slate-900">Secure Sign In</h2>
            <p className="text-sm text-slate-500 mt-1">
              Authenticate to access controlled SOPs, batch records, and Part 11 workflows.
            </p>
          </div>

          {timedOut && (
            <div className="mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Your session automatically locked after inactivity per 21 CFR Part 11 security
                policy. Please sign in again.
              </span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Corporate Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
                />
              </div>
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-pharma-600 hover:bg-pharma-700 text-white font-semibold text-sm rounded-lg shadow-sm disabled:opacity-60 transition"
            >
              {loading ? "Authenticating..." : "Sign In to ValiDocs eDMS"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700">Tip for Testing Lockout Control:</p>
            <p>
              Enter an incorrect password 5 times to trigger automatic Part 11 account lockout,
              then sign in as <strong>Dr. Elena Vance (Admin)</strong> to view the security audit
              event and unlock the account.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <LoginContent />
    </Suspense>
  );
}
