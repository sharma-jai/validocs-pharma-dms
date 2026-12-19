export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "System Administrator",
  AUTHOR: "Document Author",
  REVIEWER: "Quality Reviewer",
  APPROVER: "QA Final Approver",
  READER: "Controlled Reader",
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  SOP: "Standard Operating Procedure (SOP)",
  BATCH_RECORD: "Master Batch Manufacturing Record (BMR)",
  WORK_INSTRUCTION: "Work Instruction (WI)",
  VALIDATION_PROTOCOL: "Validation Protocol (IQ/OQ/PQ)",
  SPECIFICATION: "Material / Product Specification",
  POLICY: "Quality Policy",
};

export const DOC_TYPE_PREFIX: Record<string, string> = {
  SOP: "SOP",
  BATCH_RECORD: "BMR",
  WORK_INSTRUCTION: "WI",
  VALIDATION_PROTOCOL: "VAL",
  SPECIFICATION: "SPEC",
  POLICY: "POL",
};

export const STATUS_META: Record<
  string,
  { label: string; badgeClass: string; dotClass: string; watermark: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
    watermark: "DRAFT — NOT FOR GMP USE",
  },
  IN_REVIEW: {
    label: "In Parallel Review",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    watermark: "IN REVIEW — UNCONTROLLED DRAFT",
  },
  PENDING_FINAL_APPROVAL: {
    label: "Pending Final QA Approval",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    dotClass: "bg-indigo-600",
    watermark: "PENDING QA RELEASE",
  },
  APPROVED: {
    label: "Approved (Pending Effective)",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
    dotClass: "bg-sky-600",
    watermark: "APPROVED — PRE-EFFECTIVE",
  },
  EFFECTIVE: {
    label: "Effective (GMP Active)",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-600",
    watermark: "CONTROLLED EFFECTIVE COPY",
  },
  SUPERSEDED: {
    label: "Superseded",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
    dotClass: "bg-orange-500",
    watermark: "SUPERSEDED — HISTORICAL RECORD ONLY",
  },
  OBSOLETE: {
    label: "Obsolete / Retired",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    dotClass: "bg-rose-600",
    watermark: "OBSOLETE — DO NOT USE",
  },
};

export const SIGNATURE_MEANINGS = [
  "Authored & Submitted for Technical Review",
  "Reviewed – Technical & Manufacturing Accuracy",
  "Reviewed – Regulatory & 21 CFR Part 11 Compliance",
  "Reviewed – Quality Control Verification",
  "Approved – Final QA Release for GMP Use",
  "Rejected – Revisions Required Prior to Approval",
  "Retired – Document Marked Obsolete",
];

export const DEPARTMENTS = [
  "Quality Assurance",
  "Sterile Manufacturing",
  "Regulatory Affairs",
  "Quality Control",
  "Validation & CSV",
  "Packaging & Labeling",
];
