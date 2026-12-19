"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  GitPullRequestDraft,
  ShieldCheck,
  Settings,
  LogOut,
  Clock,
  Users,
  FlaskConical,
  ChevronDown,
  Lock,
} from "lucide-react";
import { RoleBadge } from "./StatusBadge";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  title: string;
  department: string;
  role: string;
  sessionTimeoutMinutes: number;
}

const DEMO_PERSONAS = [
  { email: "author@validocs-pharma.com", label: "Marcus Sterling", role: "AUTHOR", hint: "Draft, Word Edit & Submit" },
  { email: "reviewer.mfg@validocs-pharma.com", label: "Priya Patel", role: "REVIEWER", hint: "Mfg Parallel Reviewer" },
  { email: "reviewer.reg@validocs-pharma.com", label: "David Chen", role: "REVIEWER", hint: "Regulatory Reviewer (Pending SOP-MFG-001)" },
  { email: "reviewer.qc@validocs-pharma.com", label: "Dr. Hannah Brooks", role: "REVIEWER", hint: "QC Reviewer (Pending SOP-MFG-001)" },
  { email: "qa.approver@validocs-pharma.com", label: "Dr. Robert Alvarez", role: "APPROVER", hint: "QA Final Approver (BMR-PRD-204 Ready!)" },
  { email: "admin@validocs-pharma.com", label: "Dr. Elena Vance", role: "ADMIN", hint: "CSV Admin, RBAC & Policies" },
];

export function AppShell({
  children,
  onUserLoaded,
}: {
  children: React.ReactNode;
  onUserLoaded?: (user: SessionUser) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(1800);

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (active && data.user) {
          setUser(data.user);
          setSecondsLeft((data.user.sessionTimeoutMinutes || 30) * 60);
          onUserLoaded?.(data.user);
        }
      } catch {
        router.replace("/login");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSession();
    return () => {
      active = false;
    };
  }, [pathname, router, onUserLoaded]);

  // Live Part 11 inactivity timer display
  useEffect(() => {
    if (!user) return;
    const resetTimer = () => setSecondsLeft((user.sessionTimeoutMinutes || 30) * 60);
    window.addEventListener("mousemove", resetTimer, { passive: true });
    window.addEventListener("keydown", resetTimer, { passive: true });

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          fetch("/api/auth/logout", { method: "POST" }).finally(() => {
            router.replace("/login?reason=timeout");
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
      window.removeEventListener("mousemove", resetTimer);
      window.removeEventListener("keydown", resetTimer);
    };
  }, [user, router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  async function handleQuickSwitch(email: string) {
    setSwitching(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "PharmaDemo2026!" }),
      });
      if (res.ok) {
        setSwitcherOpen(false);
        window.location.reload();
      }
    } finally {
      setSwitching(false);
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-pharma-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-600 font-medium">
            Verifying 21 CFR Part 11 Session...
          </p>
        </div>
      </div>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/documents", label: "Controlled Documents", icon: FileText },
    { href: "/approvals", label: "Parallel Approvals", icon: GitPullRequestDraft },
    { href: "/audit-trail", label: "21 CFR Part 11 Audit Trail", icon: ShieldCheck },
    { href: "/admin", label: "RBAC, Security & Word Config", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="no-print w-64 bg-pharma-950 text-slate-200 flex flex-col shrink-0 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800/80">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-400 to-pharma-600 flex items-center justify-center shadow-lg">
              <FlaskConical className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-white tracking-tight text-base leading-none">
                ValiDocs eDMS
              </div>
              <div className="text-[11px] text-sky-300/90 font-medium mt-1">
                21 CFR Part 11 • Pharma GMP
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? "bg-pharma-700/80 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Compliance Seal */}
        <div className="p-4 m-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 font-semibold">
            <Lock className="w-3.5 h-3.5" />
            <span>Part 11 Controls Active</span>
          </div>
          <p className="text-slate-400 leading-relaxed text-[11px]">
            SHA-256 hash-chained audit logs, credential re-auth e-signatures, and strict RBAC enforced.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
              <Clock className="w-3.5 h-3.5 text-pharma-600" />
              <span>Auto-Lock:</span>
              <span className="font-mono font-semibold text-slate-800">{formattedTime}</span>
            </div>

            {/* Demo Role Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-medium text-pharma-700 bg-pharma-50 hover:bg-pharma-100 border border-pharma-200 px-3 py-1.5 rounded-lg transition"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Demo Persona Switcher</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {switcherOpen && (
                <div className="absolute left-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">
                      Switch Active Pharma Persona
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Test Author → Parallel Reviewers → QA Final Approver end-to-end (audit-logged).
                    </p>
                  </div>
                  <div className="py-1">
                    {DEMO_PERSONAS.map((p) => {
                      const isCurrent = p.email === user.email;
                      return (
                        <button
                          key={p.email}
                          disabled={switching || isCurrent}
                          onClick={() => handleQuickSwitch(p.email)}
                          className={`w-full text-left px-3.5 py-2 flex items-start justify-between gap-2 hover:bg-slate-50 transition ${
                            isCurrent ? "bg-pharma-50/70" : ""
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {p.label} {isCurrent && "(Active)"}
                            </div>
                            <div className="text-[11px] text-slate-500">{p.hint}</div>
                          </div>
                          <RoleBadge role={p.role} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-slate-900 leading-tight">
                {user.fullName}
              </div>
              <div className="flex items-center justify-end gap-1.5 mt-0.5">
                <span className="text-[11px] text-slate-500">{user.department}</span>
                <RoleBadge role={user.role} />
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-2 rounded-lg border border-slate-200 transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
