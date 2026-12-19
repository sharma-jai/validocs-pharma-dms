import { prisma } from "./prisma";
import { computeAuditEntryHash } from "./crypto";

export interface RecordAuditParams {
  actor?: {
    id?: string | null;
    fullName: string;
    email: string;
    role: string;
  } | null;
  category:
    | "AUTH"
    | "DOCUMENT"
    | "VERSION"
    | "WORKFLOW"
    | "ESIGNATURE"
    | "ADMIN"
    | "SECURITY";
  action: string;
  documentId?: string | null;
  entityRef?: string;
  fieldChanged?: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  ipAddress?: string;
}

export async function recordAuditLog(params: RecordAuditParams) {
  const lastEntry = await prisma.auditLog.findFirst({
    orderBy: { sequenceNumber: "desc" },
    select: { sequenceNumber: true, entryHash: true },
  });

  const sequenceNumber = (lastEntry?.sequenceNumber ?? 0) + 1;
  const prevHash = lastEntry?.entryHash ?? "GENESIS_21CFR_PART11_VALIDOCS";
  const timestamp = new Date();
  const timestampIso = timestamp.toISOString();

  const actorName = params.actor?.fullName ?? "System";
  const actorEmail = params.actor?.email ?? "system@validocs-pharma.com";
  const actorRole = params.actor?.role ?? "SYSTEM";
  const entityRef = params.entityRef ?? "";
  const fieldChanged = params.fieldChanged ?? "";
  const oldValue = params.oldValue ?? "";
  const newValue = params.newValue ?? "";
  const reason = params.reason ?? "";
  const ipAddress = params.ipAddress ?? "127.0.0.1";

  const entryHash = computeAuditEntryHash({
    sequenceNumber,
    timestampIso,
    actorEmail,
    category: params.category,
    action: params.action,
    entityRef,
    fieldChanged,
    oldValue,
    newValue,
    reason,
    prevHash,
  });

  return prisma.auditLog.create({
    data: {
      sequenceNumber,
      timestamp,
      actorId: params.actor?.id ?? null,
      actorName,
      actorEmail,
      actorRole,
      category: params.category,
      action: params.action,
      documentId: params.documentId ?? null,
      entityRef,
      fieldChanged,
      oldValue,
      newValue,
      reason,
      ipAddress,
      prevHash,
      entryHash,
    },
  });
}

export async function verifyAuditTrailIntegrity() {
  const entries = await prisma.auditLog.findMany({
    orderBy: { sequenceNumber: "asc" },
  });

  let expectedPrevHash = "GENESIS_21CFR_PART11_VALIDOCS";
  const brokenSequences: number[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const expectedSeq = i + 1;
    const recomputed = computeAuditEntryHash({
      sequenceNumber: e.sequenceNumber,
      timestampIso: e.timestamp.toISOString(),
      actorEmail: e.actorEmail,
      category: e.category,
      action: e.action,
      entityRef: e.entityRef,
      fieldChanged: e.fieldChanged,
      oldValue: e.oldValue,
      newValue: e.newValue,
      reason: e.reason,
      prevHash: e.prevHash,
    });

    if (
      e.sequenceNumber !== expectedSeq ||
      e.prevHash !== expectedPrevHash ||
      e.entryHash !== recomputed
    ) {
      brokenSequences.push(e.sequenceNumber);
    }

    expectedPrevHash = e.entryHash;
  }

  return {
    valid: brokenSequences.length === 0,
    totalEntries: entries.length,
    brokenSequences,
    latestHash: entries.length > 0 ? entries[entries.length - 1].entryHash : null,
    verifiedAt: new Date().toISOString(),
  };
}
