import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canFinalApprove, getClientIp, getSessionUser } from "@/lib/auth";
import { computeSignatureHash, verifyPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canFinalApprove(sessionUser.role)) {
    return NextResponse.json(
      { error: "Only QA Approvers or Admins can retire documents to Obsolete." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const ipAddress = getClientIp(req);
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      versions: { orderBy: [{ majorVersion: "desc" }, { minorVersion: "desc" }] },
    },
  });

  if (!doc || doc.versions.length === 0) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const body = await req.json();
  const reason = String(body.reason || body.comment || "").trim();
  const meaning = String(body.meaning || "Retired – Document Marked Obsolete").trim();
  const signatureEmail = String(body.signatureEmail || "").trim().toLowerCase();
  const signaturePassword = String(body.signaturePassword || "");

  if (!reason) {
    return NextResponse.json({ error: "A retirement reason is mandatory." }, { status: 400 });
  }

  const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } });
  if (
    !dbUser ||
    signatureEmail !== dbUser.email.toLowerCase() ||
    !verifyPassword(signaturePassword, dbUser.passwordHash)
  ) {
    await recordAuditLog({
      actor: sessionUser,
      category: "SECURITY",
      action: "ESIGNATURE_AUTH_FAILED",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${doc.currentVersionNumber}`,
      reason: "Failed Part 11 re-authentication while retiring document.",
      ipAddress,
    });
    return NextResponse.json({ error: "Electronic signature authentication failed." }, { status: 401 });
  }

  const latest = doc.versions[0];
  const signedAt = new Date();
  const signatureHash = computeSignatureHash({
    signerId: dbUser.id,
    signerEmail: dbUser.email,
    meaning,
    documentHash: latest.contentHash,
    signedAtIso: signedAt.toISOString(),
  });

  await prisma.electronicSignature.create({
    data: {
      documentId: doc.id,
      versionId: latest.id,
      signerId: dbUser.id,
      signerFullName: dbUser.fullName,
      signerEmail: dbUser.email,
      signerTitle: dbUser.title,
      signerRole: dbUser.role,
      meaning,
      comment: reason,
      documentHash: latest.contentHash,
      signatureHash,
      ipAddress,
      signedAt,
    },
  });

  await prisma.documentVersion.update({
    where: { id: latest.id },
    data: { status: "OBSOLETE" },
  });

  const prevStatus = doc.status;
  await prisma.document.update({
    where: { id: doc.id },
    data: { status: "OBSOLETE", checkedOutById: null, checkedOutAt: null },
  });

  await recordAuditLog({
    actor: sessionUser,
    category: "ESIGNATURE",
    action: "DOCUMENT_OBSOLETED",
    documentId: doc.id,
    entityRef: `${doc.docNumber} v${latest.versionNumber}`,
    fieldChanged: "status",
    oldValue: prevStatus,
    newValue: "OBSOLETE",
    reason,
    ipAddress,
  });

  return NextResponse.json({ ok: true });
}
