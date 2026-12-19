"use client";

import { useEffect, useState } from "react";
import { GitCompare, Columns2, FileDiff, ArrowRight } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

interface VersionOption {
  id: string;
  versionNumber: string;
  status: string;
  createdAt: string;
  changeSummary: string;
}

interface CompareResponse {
  leftVersion: {
    id: string;
    versionNumber: string;
    status: string;
    createdAt: string;
    createdBy: string;
    changeSummary: string;
    contentHash: string;
  };
  rightVersion: {
    id: string;
    versionNumber: string;
    status: string;
    createdAt: string;
    createdBy: string;
    changeSummary: string;
    contentHash: string;
  };
  diff: {
    wordTokens: Array<{ value: string; added?: boolean; removed?: boolean }>;
    sideBySideRows: Array<{
      leftLineNumber: number | null;
      rightLineNumber: number | null;
      leftText: string;
      rightText: string;
      type: "unchanged" | "added" | "removed" | "modified";
    }>;
    stats: {
      addedWords: number;
      removedWords: number;
      unchangedWords: number;
      percentChanged: number;
      totalChanges: number;
    };
  };
}

export function DocumentCompareView({
  documentId,
  versions,
}: {
  documentId: string;
  versions: VersionOption[];
}) {
  const sortedAsc = [...versions].reverse();
  const [leftId, setLeftId] = useState(
    sortedAsc.length >= 2 ? sortedAsc[sortedAsc.length - 2].id : sortedAsc[0]?.id || ""
  );
  const [rightId, setRightId] = useState(sortedAsc[sortedAsc.length - 1]?.id || "");
  const [mode, setMode] = useState<"redline" | "split">("redline");
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!leftId || !rightId) return;
    let active = true;
    setLoading(true);
    fetch(
      `/api/documents/${documentId}/compare?leftVersionId=${leftId}&rightVersionId=${rightId}`,
      { cache: "no-store" }
    )
      .then((r) => r.json())
      .then((d) => {
        if (active && d.diff) setData(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentId, leftId, rightId]);

  if (versions.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <GitCompare className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="font-semibold text-slate-900">Single Version Only</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Check in a second version in the Word Editor (or import a `.docx`) to run live redline
          and side-by-side comparisons.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Selector & Mode Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Baseline Version (Old)
            </label>
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
          </div>

          <ArrowRight className="w-4 h-4 text-slate-400 mt-4" />

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Revised Version (New)
            </label>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-medium"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* View Toggle */}
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode("redline")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition ${
              mode === "redline"
                ? "bg-white text-pharma-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileDiff className="w-3.5 h-3.5" />
            Unified Word Redline
          </button>
          <button
            type="button"
            onClick={() => setMode("split")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition ${
              mode === "split"
                ? "bg-white text-pharma-800 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            Side-by-Side Split
          </button>
        </div>
      </div>

      {/* Stats Summary */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Words Added</div>
            <div className="text-xl font-bold text-emerald-700 mt-0.5">
              +{data.diff.stats.addedWords}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Words Removed</div>
            <div className="text-xl font-bold text-rose-700 mt-0.5">
              -{data.diff.stats.removedWords}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Change Magnitude</div>
            <div className="text-xl font-bold text-pharma-800 mt-0.5">
              {data.diff.stats.percentChanged}%
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">Distinct Edits</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5">
              {data.diff.stats.totalChanges}
            </div>
          </div>
        </div>
      )}

      {/* Diff Surface */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        {loading || !data ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Computing controlled version comparison...
          </div>
        ) : mode === "redline" ? (
          <div>
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-800">
                  Redline Comparison: v{data.leftVersion.versionNumber} &rarr; v
                  {data.rightVersion.versionNumber}
                </span>
                <StatusBadge status={data.rightVersion.status} />
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 font-medium">
                    Inserted text
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 line-through font-medium">
                    Deleted text
                  </span>
                </span>
              </div>
            </div>
            <div className="p-6 sm:p-8 leading-7 text-[15px] whitespace-pre-wrap font-normal text-slate-800">
              {data.diff.wordTokens.map((tok, idx) => {
                if (tok.added) {
                  return (
                    <ins
                      key={idx}
                      className="bg-emerald-100 text-emerald-950 no-underline px-0.5 rounded font-medium border-b-2 border-emerald-400"
                    >
                      {tok.value}
                    </ins>
                  );
                }
                if (tok.removed) {
                  return (
                    <del
                      key={idx}
                      className="bg-rose-100 text-rose-900 line-through px-0.5 rounded"
                    >
                      {tok.value}
                    </del>
                  );
                }
                return <span key={idx}>{tok.value}</span>;
              })}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="grid grid-cols-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              <div className="px-4 py-2.5 border-r border-slate-200">
                Baseline: v{data.leftVersion.versionNumber} ({data.leftVersion.createdBy})
              </div>
              <div className="px-4 py-2.5">
                Revised: v{data.rightVersion.versionNumber} ({data.rightVersion.createdBy})
              </div>
            </div>
            <div className="divide-y divide-slate-100 text-sm">
              {data.diff.sideBySideRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-2">
                  <div
                    className={`px-4 py-2 border-r border-slate-200 flex gap-3 ${
                      row.type === "removed" || row.type === "modified"
                        ? "bg-rose-50/80 text-rose-950"
                        : "bg-white text-slate-700"
                    }`}
                  >
                    <span className="text-[11px] font-mono text-slate-400 w-6 shrink-0 select-none">
                      {row.leftLineNumber ?? ""}
                    </span>
                    <span className="whitespace-pre-wrap break-words">{row.leftText}</span>
                  </div>
                  <div
                    className={`px-4 py-2 flex gap-3 ${
                      row.type === "added" || row.type === "modified"
                        ? "bg-emerald-50/80 text-emerald-950"
                        : "bg-white text-slate-700"
                    }`}
                  >
                    <span className="text-[11px] font-mono text-slate-400 w-6 shrink-0 select-none">
                      {row.rightLineNumber ?? ""}
                    </span>
                    <span className="whitespace-pre-wrap break-words">{row.rightText}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
