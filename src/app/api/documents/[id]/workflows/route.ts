import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAuthorDocuments, getClientIp, getSessionUser } from "@/lib/auth";
import { computeSignatureHash, verifyPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAuthorDocuments(sessionUser.role)) {
    return NextResponse.json(
      { error: "Authoring role required to submit documents for parallel review." },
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

  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (doc.status !== "DRAFT") {
    return NextResponse.json(
      { error: "Only Draft documents can be submitted into a parallel review workflow." },
      { status: 400 }
    );
  }

  const latestVersion = doc.versions[0];
  if (!latestVersion) {
    return NextResponse.json({ error: "No document version found." }, { status: 400 });
  }

  const body = await req.json();
  const reviewerIds: string[] = Array.isArray(body.reviewerIds)
    ? body.reviewerIds.filter((r: unknown) => typeof r === "string" && r.trim())
    : [];
  const finalApproverId = String(body.finalApproverId || "").trim();
  const dueDateStr = String(body.dueDate || "");
  const notes = String(body.notes || "").trim();
  const meaning = String(body.meaning || "Authored & Submitted for Technical Review").trim();
  const comment = String(body.comment || notes).trim();
  const signatureEmail = String(body.signatureEmail || "").trim().toLowerCase();
  const signaturePassword = String(body.signaturePassword || "");

  if (reviewerIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one parallel reviewer before submitting." },
      { status: 400 }
    );
  }
  if (!finalApproverId) {
    return NextResponse.json(
      { error: "Select a QA Final Approver." },
      { status: 400 }
    );
  }

  // 21 CFR Part 11 §11.200 Re-authentication Check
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
      entityRef: `${doc.docNumber} v${latestVersion.versionNumber}`,
      reason: "Failed 21 CFR Part 11 e-signature credential re-authentication during workflow submission.",
      ipAddress,
    });
    return NextResponse.json(
      { error: "Electronic signature authentication failed. Verify your email and password." },
      { status: 401 }
    );
  }

  const reviewers = await prisma.user.findMany({
    where: { id: { in: reviewerIds } },
  });

  if (reviewers.length === 0) {
    return NextResponse.json({ error: "No valid parallel reviewers found." }, { status: 400 });
  }

  const signedAt = new Date();
  const signatureHash = computeSignatureHash({
    signerId: dbUser.id,
    signerEmail: dbUser.email,
    meaning,
    documentHash: latestVersion.contentHash,
    signedAtIso: signedAt.toISOString(),
  });

  const signature = await prisma.electronicSignature.create({
    data: {
      documentId: doc.id,
      versionId: latestVersion.id,
      signerId: dbUser.id,
      signerFullName: dbUser.fullName,
      signerEmail: dbUser.email,
      signerTitle: dbUser.title,
      signerRole: dbUser.role,
      meaning,
      comment,
      documentHash: latestVersion.contentHash,
      signatureHash,
      ipAddress,
      signedAt,
    },
  });

  const workflow = await prisma.approvalWorkflow.create({
    data: {
      documentId: doc.id,
      versionId: latestVersion.id,
      status: "IN_PROGRESS",
      initiatedById: dbUser.id,
      finalApproverId,
      finalApprovalStatus: "LOCKED",
      dueDate: dueDateStr ? new Date(dueDateStr) : new Date(Date.now() + 7 * 86400000),
      notes:
        notes ||
        `Parallel review routed simultaneously to ${reviewers.length} reviewer(s) prior to Final QA Approval.`,
      tasks: {
        create: reviewers.map((rev) => ({
          assigneeId: rev.id,
          stage: "PARALLEL_REVIEW",
          roleLabel: `${rev.department} Review`,
          status: "PENDING",
          comment: "",
        })),
      },
    },
    include: {
      tasks: { include: { assignee: { select: { id: true, fullName: true, email: true, department: true } } } },
      finalApprover: { select: { id: true, fullName: true, email: true } },
    },
  });

  await prisma.documentVersion.update({
    where: { id: latestVersion.id },
    data: { status: "IN_REVIEW" },
  });

  await prisma.document.update({
    where: { id: doc.id },
    data: {
      status: "IN_REVIEW",
      checkedOutById: null,
      checkedOutAt: null,
    },
  });

  await recordAuditLog({
    actor: sessionUser,
    category: "ESIGNATURE",
    action: "ESIGNATURE_APPLIED",
    documentId: doc.id,
    entityRef: `${doc.docNumber} v${latestVersion.versionNumber}`,
    fieldChanged: "signature",
    newValue: `${meaning} (${signature.signatureHash.slice(0, 12)})`,
    reason: comment || meaning,
    ipAddress,
  });

  await recordAuditLog({
    actor: sessionUser,
    category: "WORKFLOW",
    action: "PARALLEL_WORKFLOW_STARTED",
    documentId: doc.id,
    entityRef: `${doc.docNumber} v${latestVersion.versionNumber}`,
    fieldChanged: "status",
    oldValue: "DRAFT",
    newValue: "IN_REVIEW",
    reason: `Routed to ${reviewers.length} parallel reviewers (${reviewers.map((r) => r.fullName).join(", ")}); Final QA Approval locked until all approve.`,
    ipAddress,
  });

  return NextResponse.json({ workflow, signature }, { status: 201 });
}
