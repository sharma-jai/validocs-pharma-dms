"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Table as TableIcon,
  Undo,
  Redo,
  Download,
  Upload,
  Lock,
  Unlock,
  Save,
  FilePlus2,
  Info,
  CheckCircle2,
} from "lucide-react";

interface WordDocumentEditorProps {
  documentId: string;
  docNumber: string;
  docTitle: string;
  docStatus: string;
  versionId: string;
  versionNumber: string;
  initialHtml: string;
  checkedOutBy: { id: string; fullName: string; email: string } | null;
  currentUserId: string;
  currentUserRole: string;
  onRefresh: () => Promise<void>;
}

export function WordDocumentEditor({
  documentId,
  docNumber,
  docTitle,
  docStatus,
  versionId,
  versionNumber,
  initialHtml,
  checkedOutBy,
  currentUserId,
  currentUserRole,
  onRefresh,
}: WordDocumentEditorProps) {
  const canAuthor = ["ADMIN", "AUTHOR", "APPROVER"].includes(currentUserRole);
  const isDraft = docStatus === "DRAFT";
  const lockedByOther = Boolean(checkedOutBy && checkedOutBy.id !== currentUserId);
  const isEditable = canAuthor && isDraft && !lockedByOther;

  const [changeSummary, setChangeSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [showWordInfo, setShowWordInfo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Highlight,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialHtml,
    editable: isEditable,
    immediatelyRender: false,
  });

  useEffect(() => {
    if (editor) {
      editor.setEditable(isEditable);
    }
  }, [editor, isEditable]);

  useEffect(() => {
    if (editor && editor.getHTML() !== initialHtml) {
      editor.commands.setContent(initialHtml, false);
    }
  }, [editor, initialHtml, versionId]);

  async function handleCheckoutToggle(action: "CHECKOUT" | "CANCEL_CHECKOUT") {
    setFeedback(null);
    const res = await fetch(`/api/documents/${documentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Lock update failed." });
      return;
    }
    setFeedback({
      type: "success",
      text:
        action === "CHECKOUT"
          ? "Document checked out & locked exclusively to your session."
          : "Check-out lock released.",
    });
    await onRefresh();
  }

  async function handleCreateRevision() {
    const reason = window.prompt(
      "Enter Change Control / Reason for initiating a new controlled revision:",
      "Periodic technical update per CAPA / Change Control"
    );
    if (!reason) return;
    setFeedback(null);
    const res = await fetch(`/api/documents/${documentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_REVISION", reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error || "Failed to create revision." });
      return;
    }
    setFeedback({
      type: "success",
      text: `Created new Draft revision v${data.version.versionNumber}. Ready for editing.`,
    });
    await onRefresh();
  }

  async function handleSaveVersion(createNewMinor: boolean) {
    if (!editor) return;
    setFeedback(null);
    if (!changeSummary.trim()) {
      setFeedback({
        type: "error",
        text: "Please enter a Reason for Change / Change Summary (mandatory under 21 CFR Part 11).",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentHtml: editor.getHTML(),
          changeSummary: changeSummary.trim(),
          createNewMinor,
          releaseLock: createNewMinor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to save version." });
        return;
      }
      setChangeSummary("");
      setFeedback({
        type: "success",
        text: createNewMinor
          ? `Checked in as controlled version v${data.version.versionNumber} (SHA-256 hashed & audit logged).`
          : `Saved draft changes to v${data.version.versionNumber} (audit logged).`,
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDocxUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append(
        "changeSummary",
        changeSummary.trim() || `Imported Microsoft Word (.docx) file: ${file.name}`
      );
      const res = await fetch(`/api/documents/${documentId}/docx`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to import .docx." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Imported ${file.name} into controlled version v${data.version.versionNumber}.`,
      });
      setChangeSummary("");
      await onRefresh();
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const ToolbarBtn = ({
    onClick,
    active,
    title,
    children,
  }: {
    onClick: () => void;
    active?: boolean;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!isEditable}
      title={title}
      className={`p-1.5 rounded text-slate-700 hover:bg-slate-200/80 disabled:opacity-40 transition ${
        active ? "bg-pharma-100 text-pharma-800" : ""
      }`}
    >
      {children}
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Top Action & Word Integration Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Export .docx */}
          <a
            href={`/api/documents/${documentId}/docx?versionId=${versionId}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-pharma-600 hover:bg-pharma-700 text-white shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export Controlled .docx
          </a>

          {/* Import .docx */}
          {isEditable && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx"
                onChange={handleDocxUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition"
              >
                <Upload className="w-3.5 h-3.5 text-pharma-600" />
                {importing ? "Importing .docx..." : "Import MS Word (.docx)"}
              </button>
            </>
          )}

          {/* Check-out / Lock toggle */}
          {isDraft && canAuthor && !checkedOutBy && (
            <button
              type="button"
              onClick={() => handleCheckoutToggle("CHECKOUT")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
            >
              <Lock className="w-3.5 h-3.5" />
              Check Out (Lock)
            </button>
          )}
          {isDraft && checkedOutBy && (checkedOutBy.id === currentUserId || currentUserRole === "ADMIN") && (
            <button
              type="button"
              onClick={() => handleCheckoutToggle("CANCEL_CHECKOUT")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition"
            >
              <Unlock className="w-3.5 h-3.5" />
              Release Lock ({checkedOutBy.fullName})
            </button>
          )}

          {/* Create New Revision button for Effective/Approved/Obsolete docs */}
          {!isDraft &&
            canAuthor &&
            docStatus !== "IN_REVIEW" &&
            docStatus !== "PENDING_FINAL_APPROVAL" && (
              <button
                type="button"
                onClick={handleCreateRevision}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Create New Controlled Revision
              </button>
            )}
        </div>

        <button
          type="button"
          onClick={() => setShowWordInfo((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-pharma-700 hover:underline"
        >
          <Info className="w-3.5 h-3.5" />
          MS Word Architecture (ONLYOFFICE / WOPI Ready)
        </button>
      </div>

      {showWordInfo && (
        <div className="bg-pharma-50 border border-pharma-200 rounded-xl p-4 text-xs text-pharma-900 space-y-1.5">
          <div className="font-semibold text-sm">
            Recommended Compliant Microsoft Word Integration Architecture
          </div>
          <p>
            <strong>Active in Sandbox:</strong> Built-in controlled rich Word editor + bidirectional{" "}
            <code>.docx</code> import (<code>mammoth</code>) &amp; controlled <code>.docx</code>{" "}
            export (<code>docx</code>) with automatic Pharma headers and Part 11 signature tables.
          </p>
          <p>
            <strong>Production Enterprise Option:</strong> Plug-in self-hosted{" "}
            <strong>ONLYOFFICE Docs Server</strong> (or Microsoft 365 WOPI) via{" "}
            <code>Admin &rarr; Word Integration Config</code> for desktop-parity in-browser{" "}
            <code>.docx</code> Track Changes with zero uncontrolled local file downloads and
            server-side PDF/A locking upon QA Release.
          </p>
        </div>
      )}

      {!isEditable && (
        <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          {lockedByOther ? (
            <span>
              <strong>Read-Only (Checked Out):</strong> Currently locked for editing by{" "}
              <strong>{checkedOutBy?.fullName}</strong>.
            </span>
          ) : !isDraft ? (
            <span>
              <strong>Controlled Read-Only State ({docStatus}):</strong> GMP documents cannot be
              edited while In Review, Pending Approval, or Effective. Export as <code>.docx</code>{" "}
              or initiate a New Revision once workflow completes.
            </span>
          ) : (
            <span>
              <strong>Read-Only (RBAC):</strong> Your role ({currentUserRole}) has view/review
              permissions. Switch to Author via the Demo Persona Switcher to edit drafts.
            </span>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg px-4 py-2.5 text-xs font-medium flex items-center gap-2 border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Word Ribbon + Document Canvas */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        {/* Ribbon Toolbar */}
        {editor && (
          <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 flex flex-wrap items-center gap-1">
            <ToolbarBtn
              onClick={() => editor.chain().focus().undo().run()}
              title="Undo"
            >
              <Undo className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().redo().run()}
              title="Redo"
            >
              <Redo className="w-4 h-4" />
            </ToolbarBtn>
            <div className="w-px h-5 bg-slate-300 mx-1" />
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              active={editor.isActive("heading", { level: 1 })}
              title="Heading 1 (Section)"
            >
              <Heading1 className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              active={editor.isActive("heading", { level: 2 })}
              title="Heading 2 (Subsection)"
            >
              <Heading2 className="w-4 h-4" />
            </ToolbarBtn>
            <div className="w-px h-5 bg-slate-300 mx-1" />
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleBold().run()}
              active={editor.isActive("bold")}
              title="Bold"
            >
              <Bold className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleItalic().run()}
              active={editor.isActive("italic")}
              title="Italic"
            >
              <Italic className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              active={editor.isActive("underline")}
              title="Underline"
            >
              <UnderlineIcon className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleHighlight().run()}
              active={editor.isActive("highlight")}
              title="Highlight"
            >
              <Highlighter className="w-4 h-4" />
            </ToolbarBtn>
            <div className="w-px h-5 bg-slate-300 mx-1" />
            <ToolbarBtn
              onClick={() => editor.chain().focus().setTextAlign("left").run()}
              active={editor.isActive({ textAlign: "left" })}
              title="Align Left"
            >
              <AlignLeft className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().setTextAlign("center").run()}
              active={editor.isActive({ textAlign: "center" })}
              title="Align Center"
            >
              <AlignCenter className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().setTextAlign("right").run()}
              active={editor.isActive({ textAlign: "right" })}
              title="Align Right"
            >
              <AlignRight className="w-4 h-4" />
            </ToolbarBtn>
            <div className="w-px h-5 bg-slate-300 mx-1" />
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              active={editor.isActive("bulletList")}
              title="Bullet List"
            >
              <List className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              active={editor.isActive("orderedList")}
              title="Numbered List"
            >
              <ListOrdered className="w-4 h-4" />
            </ToolbarBtn>
            <ToolbarBtn
              onClick={() =>
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
              title="Insert Table"
            >
              <TableIcon className="w-4 h-4" />
            </ToolbarBtn>
          </div>
        )}

        {/* Simulated Controlled A4 Page Canvas */}
        <div className="bg-slate-100/70 p-6 sm:p-8">
          <div className="max-w-4xl mx-auto bg-white border border-slate-200 shadow-sm rounded-lg p-8 sm:p-10">
            {/* Controlled Header Block inside Word Canvas */}
            <div className="border border-slate-300 rounded-md overflow-hidden mb-6 text-xs">
              <div className="bg-pharma-900 text-white px-4 py-2 flex items-center justify-between font-semibold">
                <span>VALIDOCS PHARMA MANUFACTURING — CONTROLLED DOCUMENT</span>
                <span className="font-mono">
                  {docNumber} • v{versionNumber}
                </span>
              </div>
              <div className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-900 text-sm">
                {docTitle}
              </div>
            </div>

            <EditorContent editor={editor} className="pharma-doc-content min-h-[360px]" />
          </div>
        </div>

        {/* Check-In / Version Commit Bar */}
        {isEditable && (
          <div className="bg-slate-50 border-t border-slate-200 p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <div className="flex-1">
              <input
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="Mandatory 21 CFR Part 11 Reason for Change (e.g., Updated sterile filtration bubble point limit per CAPA-2026-12)..."
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-pharma-500 focus:border-pharma-500"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveVersion(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                Save Draft (v{versionNumber})
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveVersion(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-pharma-600 hover:bg-pharma-700 rounded-lg shadow-sm transition disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Check In New Minor Version
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
