"use client";

import { Printer, ShieldCheck, Download } from "lucide-react";
import { DOC_TYPE_LABELS, STATUS_META } from "@/lib/constants";

interface ControlledPdfPreviewProps {
  documentId: string;
  docNumber: string;
  title: string;
  docType: string;
  department: string;
  ownerName: string;
  effectiveDate: string | null;
  nextReviewDate: string | null;
  version: {
    id: string;
    versionNumber: string;
    status: string;
    contentHtml: string;
    contentHash: string;
    signatures: Array<{
      id: string;
      signerFullName: string;
      signerTitle: string;
      signerEmail: string;
      meaning: string;
      comment: string;
      signedAt: string;
      signatureHash: string;
    }>;
  };
}

export function ControlledPdfPreview({
  documentId,
  docNumber,
  title,
  docType,
  department,
  ownerName,
  effectiveDate,
  nextReviewDate,
  version,
}: ControlledPdfPreviewProps) {
  const statusMeta = STATUS_META[version.status] ?? {
    label: version.status,
    watermark: version.status,
  };

  return (
    <div className="space-y-4">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Controlled PDF / Print Rendition (21 CFR Part 11 Manifestation)
          </h3>
          <p className="text-xs text-slate-500">
            Includes status watermark, SHA-256 content digest, and legally binding electronic
            signature manifestation page.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/documents/${documentId}/docx?versionId=${version.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Download .docx
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save Controlled PDF
          </button>
        </div>
      </div>

      {/* A4 Controlled Paper Preview */}
      <div className="print-surface relative bg-white border border-slate-300 shadow-md rounded-xl max-w-4xl mx-auto p-10 overflow-hidden">
        {/* Watermark */}
        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06] rotate-[-30deg]">
          <div className="text-5xl font-black tracking-widest text-slate-900 border-8 border-slate-900 px-8 py-4 uppercase">
            {statusMeta.watermark}
          </div>
        </div>

        {/* Controlled Header Table */}
        <div className="relative z-10 border-2 border-slate-800 mb-8">
          <div className="bg-pharma-900 text-white px-4 py-2.5 flex items-center justify-between">
            <span className="font-bold text-xs tracking-wider uppercase">
              ValiDocs Pharmaceutical Manufacturing — GMP Quality System
            </span>
            <span className="font-mono text-xs font-bold">
              {docNumber} | Rev v{version.versionNumber}
            </span>
          </div>
          <div className="p-4 border-b border-slate-300">
            <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
            <div className="p-2.5">
              <div className="text-[10px] uppercase font-semibold text-slate-500">Document Type</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {DOC_TYPE_LABELS[docType] || docType}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase font-semibold text-slate-500">Department</div>
              <div className="font-semibold text-slate-900 mt-0.5">{department}</div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase font-semibold text-slate-500">Lifecycle Status</div>
              <div className="font-semibold text-slate-900 mt-0.5">{statusMeta.label}</div>
            </div>
            <div className="p-2.5">
              <div className="text-[10px] uppercase font-semibold text-slate-500">Effective / Review</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {effectiveDate ? new Date(effectiveDate).toISOString().split("T")[0] : "Pending"} /{" "}
                {nextReviewDate ? new Date(nextReviewDate).toISOString().split("T")[0] : "TBD"}
              </div>
            </div>
          </div>
        </div>

        {/* Controlled Body */}
        <div
          className="relative z-10 pharma-doc-content"
          dangerouslySetInnerHTML={{ __html: version.contentHtml }}
        />

        {/* 21 CFR Part 11 Signature Manifestation Page */}
        <div className="relative z-10 mt-10 pt-6 border-t-2 border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              21 CFR Part 11 Electronic Signature Manifestation (§11.50 / §11.70)
            </h2>
            <span className="text-[11px] font-mono text-slate-500">
              Content SHA-256: {version.contentHash.slice(0, 20)}...
            </span>
          </div>

          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-800">
                <th className="border border-slate-300 px-3 py-2 text-left">Printed Name &amp; Title</th>
                <th className="border border-slate-300 px-3 py-2 text-left">Signature Meaning</th>
                <th className="border border-slate-300 px-3 py-2 text-left">Date / Time (UTC)</th>
                <th className="border border-slate-300 px-3 py-2 text-left">Crypto Hash</th>
              </tr>
            </thead>
            <tbody>
              {version.signatures.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-slate-300 px-3 py-4 text-center text-slate-500 italic">
                    No electronic signatures have been executed for version v{version.versionNumber} yet.
                  </td>
                </tr>
              ) : (
                version.signatures.map((sig) => (
                  <tr key={sig.id}>
                    <td className="border border-slate-300 px-3 py-2">
                      <div className="font-bold text-slate-900">{sig.signerFullName}</div>
                      <div className="text-[11px] text-slate-600">{sig.signerTitle}</div>
                    </td>
                    <td className="border border-slate-300 px-3 py-2">
                      <div className="font-medium text-slate-900">{sig.meaning}</div>
                      {sig.comment && (
                        <div className="text-[11px] text-slate-500 italic mt-0.5">{sig.comment}</div>
                      )}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-mono text-[11px]">
                      {new Date(sig.signedAt).toISOString().replace("T", " ").slice(0, 19)} UTC
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-mono text-[11px] text-emerald-800">
                      {sig.signatureHash.slice(0, 16)}...
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="mt-4 flex items-center justify-between text-[10px] text-slate-500">
            <span>Owner: {ownerName}</span>
            <span>
              Electronic signatures verified in ValiDocs eDMS. Printed copies are uncontrolled unless verified online.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
