"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Shield,
  Unlock,
  UserPlus,
  FileCode2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { AppShell, SessionUser } from "@/components/AppShell";
import { RoleBadge } from "@/components/StatusBadge";
import { DEPARTMENTS } from "@/lib/constants";

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  title: string;
  department: string;
  role: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
}

interface SecurityPolicyState {
  sessionTimeoutMinutes: number;
  maxFailedLoginAttempts: number;
  lockoutDurationMinutes: number;
  passwordMinLength: number;
  passwordExpiryDays: number;
  requireSignatureReason: boolean;
  wordIntegrationMode: string;
  onlyofficeUrl: string;
}

export default function AdminPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [policy, setPolicy] = useState<SecurityPolicyState | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // New user form
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDept, setNewDept] = useState("Quality Assurance");
  const [newRole, setNewRole] = useState("REVIEWER");

  const isAdmin = user?.role === "ADMIN";

  const loadData = useCallback(async () => {
    const [uRes, pRes] = await Promise.all([
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/policy", { cache: "no-store" }),
    ]);
    if (uRes.ok) {
      const uData = await uRes.json();
      setUsers(uData.users || []);
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      setPolicy(pData.policy);
    }
  }, []);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: newFullName,
        email: newEmail,
        title: newTitle,
        department: newDept,
        role: newRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to provision user." });
      return;
    }
    setNewFullName("");
    setNewEmail("");
    setNewTitle("");
    setFeedback({
      type: "success",
      text: `Provisioned ${data.user.fullName} (${data.user.role}) with default password PharmaDemo2026! (audit logged).`,
    });
    await loadData();
  }

  async function handleUpdateUser(
    id: string,
    patch: { role?: string; isActive?: boolean; unlock?: boolean }
  ) {
    setFeedback(null);
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to update user." });
      return;
    }
    setFeedback({ type: "success", text: "User RBAC / security state updated and audit-logged." });
    await loadData();
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    if (!policy) return;
    setFeedback(null);
    const res = await fetch("/api/admin/policy", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(policy),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to save policy." });
      return;
    }
    setPolicy(data.policy);
    setFeedback({
      type: "success",
      text: "21 CFR Part 11 Security Policy & MS Word integration settings saved (audit logged).",
    });
  }

  return (
    <AppShell onUserLoaded={setUser}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            RBAC Administration, Part 11 Security &amp; MS Word Configuration
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage user roles, locked-out accounts, session timeouts, and compliant Microsoft Word
            editor integration
          </p>
        </div>

        {!isAdmin && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-xs flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Read-Only View (RBAC Enforced):</strong> Only{" "}
              <strong>System Administrators</strong> can modify roles, unlock accounts, or change
              security policies. Switch to <strong>Dr. Elena Vance (ADMIN)</strong> via the top Demo
              Persona Switcher to test admin controls.
            </span>
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
              feedback.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Users & RBAC Table */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-pharma-600" />
              User Directory &amp; Role-Based Access Control (21 CFR Part 11 §11.10(g))
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Department &amp; Title</th>
                  <th className="px-4 py-3 font-semibold">RBAC Role</th>
                  <th className="px-4 py-3 font-semibold">Security Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 font-medium">{u.department}</div>
                        <div className="text-[11px] text-slate-500">{u.title}</div>
                      </td>
                      <td className="px-4 py-3">
                        {isAdmin ? (
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white font-semibold"
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="AUTHOR">AUTHOR</option>
                            <option value="REVIEWER">REVIEWER</option>
                            <option value="APPROVER">APPROVER</option>
                            <option value="READER">READER</option>
                          </select>
                        ) : (
                          <RoleBadge role={u.role} />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isLocked ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                            LOCKED ({u.failedLoginAttempts} fails)
                          </span>
                        ) : u.isActive ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                            Deactivated
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {isAdmin && isLocked && (
                          <button
                            type="button"
                            onClick={() => handleUpdateUser(u.id, { unlock: true })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded"
                          >
                            <Unlock className="w-3 h-3" />
                            Unlock Account
                          </button>
                        )}
                        {isAdmin && u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => handleUpdateUser(u.id, { isActive: !u.isActive })}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                          >
                            {u.isActive ? "Deactivate" : "Reactivate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Grid: Provision User + Security Policy & MS Word Config */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Provision New User */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-4">
              <UserPlus className="w-4 h-4 text-pharma-600" />
              Provision New GxP User
            </h2>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Full Name (e.g., Dr. Sarah Lin)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
              <input
                type="email"
                required
                disabled={!isAdmin}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Corporate Email"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
              <input
                type="text"
                required
                disabled={!isAdmin}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Job Title (e.g., QA Validation Specialist)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  disabled={!isAdmin}
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  disabled={!isAdmin}
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="AUTHOR">Author</option>
                  <option value="REVIEWER">Quality Reviewer</option>
                  <option value="APPROVER">QA Final Approver</option>
                  <option value="ADMIN">System Admin</option>
                  <option value="READER">Controlled Reader</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={!isAdmin}
                className="w-full py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg disabled:opacity-50"
              >
                Create User Account (Audit Logged)
              </button>
            </form>
          </div>

          {/* 21 CFR Part 11 Policy & Word Integration */}
          {policy && (
            <form
              onSubmit={handleSavePolicy}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5"
            >
              <div>
                <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-3">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  21 CFR Part 11 Login &amp; Session Controls
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Inactivity Timeout (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      disabled={!isAdmin}
                      value={policy.sessionTimeoutMinutes}
                      onChange={(e) =>
                        setPolicy({ ...policy, sessionTimeoutMinutes: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Max Failed Logins
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={10}
                      disabled={!isAdmin}
                      value={policy.maxFailedLoginAttempts}
                      onChange={(e) =>
                        setPolicy({ ...policy, maxFailedLoginAttempts: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Lockout Duration (min)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      disabled={!isAdmin}
                      value={policy.lockoutDurationMinutes}
                      onChange={(e) =>
                        setPolicy({ ...policy, lockoutDurationMinutes: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-2">
                  <FileCode2 className="w-4 h-4 text-pharma-600" />
                  Microsoft Word (.docx) Integration Architecture
                </h2>
                <div className="space-y-3 text-xs">
                  <select
                    disabled={!isAdmin}
                    value={policy.wordIntegrationMode}
                    onChange={(e) =>
                      setPolicy({ ...policy, wordIntegrationMode: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-50 font-medium"
                  >
                    <option value="BUILT_IN_DOCX">
                      Built-In Controlled Web Editor + Native .docx Import/Export (Active Demo Mode)
                    </option>
                    <option value="ONLYOFFICE_SERVER">
                      Self-Hosted ONLYOFFICE Docs Server (Recommended Production Pharma Mode)
                    </option>
                    <option value="M365_WOPI">
                      Microsoft 365 / SharePoint WOPI Integration (Enterprise M365 Shops)
                    </option>
                  </select>

                  {policy.wordIntegrationMode === "ONLYOFFICE_SERVER" && (
                    <input
                      type="url"
                      disabled={!isAdmin}
                      value={policy.onlyofficeUrl}
                      onChange={(e) => setPolicy({ ...policy, onlyofficeUrl: e.target.value })}
                      placeholder="https://onlyoffice.internal.pharma.local"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
              </div>

              {isAdmin && (
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm"
                  >
                    Save Security &amp; Word Configuration
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}
