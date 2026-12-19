"use client";

import { useState } from "react";
import { ShieldCheck, Lock, AlertTriangle, X, KeyRound } from "lucide-react";
import { SIGNATURE_MEANINGS } from "@/lib/constants";

interface ESignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  actionLabel: string;
  docNumber: string;
  versionNumber: string;
  contentHash: string;
  userEmail: string;
  userFullName: string;
  userTitle: string;
  defaultMeaning: string;
  lockMeaning?: boolean;
  requireComment?: boolean;
  variant?: "approve" | "reject" | "neutral";
  onConfirm: (payload: {
    signatureEmail: string;
    signaturePassword: string;
    meaning: string;
    comment: string;
  }) => Promise<void>;
}

export function ESignatureModal({
  isOpen,
  onClose,
  title,
  actionLabel,
  docNumber,
  versionNumber,
  contentHash,
  userEmail,
  userFullName,
  userTitle,
  defaultMeaning,
  lockMeaning = false,
  requireComment = false,
  variant = "approve",
  onConfirm,
}: ESignatureModalProps) {
  const [meaning, setMeaning] = useState(defaultMeaning);
  const [comment, setComment] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (requireComment && !comment.trim()) {
      setError("A rationale / comment is required for this regulated action.");
      return;
    }
    if (!password) {
      setError("Password re-authentication is required under 21 CFR Part 11 §11.200.");
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm({
        signatureEmail: userEmail,
        signaturePassword: password,
        meaning,
        comment: comment.trim(),
      });
      setPassword("");
      setComment("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Electronic signature failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="bg-pharma-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-pharma-700/70">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-semibold text-base leading-tight">{title}</h3>
              <p className="text-xs text-slate-300">
                21 CFR Part 11 Electronic Signature Manifestation (§11.50 / §11.200)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded"
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Document & Signer Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Controlled Record:</span>
              <span className="font-semibold text-slate-900">
                {docNumber} — v{versionNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Authenticated Signer:</span>
              <span className="font-medium text-slate-900">
                {userFullName} ({userTitle})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Document SHA-256:</span>
              <span className="font-mono text-[11px] text-slate-700">
                {contentHash.slice(0, 24)}...
              </span>
            </div>
          </div>

          {/* Legal Attestation */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              <strong>Legal Attestation:</strong> By re-entering my credentials below, I
              certify that this electronic signature is the legally binding equivalent of my
              handwritten signature under <strong>21 CFR Part 11</strong>.
            </p>
          </div>

          {/* Meaning of Signature */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Meaning of Signature <span className="text-rose-600">*</span>
            </label>
            {lockMeaning ? (
              <input
                type="text"
                value={meaning}
                readOnly
                className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-300 rounded-lg text-slate-800 font-medium"
              />
            ) : (
              <select
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
              >
                {SIGNATURE_MEANINGS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Rationale / Comment */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Comment / Reason {requireComment && <span className="text-rose-600">*</span>}
            </label>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Document review verification notes or reason for action..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
            />
          </div>

          {/* Re-authentication */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Signer Account (Email)
              </label>
              <input
                type="email"
                value={userEmail}
                readOnly
                className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-300 rounded-lg text-slate-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Re-Authentication <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoFocus
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Demo password: <code className="bg-slate-100 px-1 rounded">PharmaDemo2026!</code>
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 text-sm font-semibold text-white rounded-lg shadow-sm disabled:opacity-60 transition ${
                variant === "reject"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : variant === "approve"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-pharma-600 hover:bg-pharma-700"
              }`}
            >
              {submitting ? "Verifying & Signing..." : actionLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
