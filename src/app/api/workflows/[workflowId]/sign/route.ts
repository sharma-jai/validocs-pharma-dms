import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, getSessionUser } from "@/lib/auth";
import { computeContentHash, computeSignatureHash, verifyPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ workflowId: string }> }
) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { workflowId } = await context.params;
  const ipAddress = getClientIp(req);

  const workflow = await prisma.approvalWorkflow.findUnique({
    where: { id: workflowId },
    include: {
      document: true,
      version: true,
      tasks: {
        include: { assignee: { select: { id: true, fullName: true, email: true } } },
      },
    },
  });

  if (!workflow) {
    return NextResponse.json({ error: "Approval workflow not found." }, { status: 404 });
  }

  const body = await req.json();
  const stage = String(body.stage || "PARALLEL_REVIEW"); // PARALLEL_REVIEW | FINAL_APPROVAL
  const decision = String(body.decision || "APPROVE"); // APPROVE | REJECT
  const meaning = String(body.meaning || "").trim();
  const comment = String(body.comment || "").trim();
  const makeEffective = body.makeEffective !== false;
  const signatureEmail = String(body.signatureEmail || "").trim().toLowerCase();
  const signaturePassword = String(body.signaturePassword || "");

  if (!meaning) {
    return NextResponse.json(
      { error: "Signature meaning is mandatory under 21 CFR Part 11 §11.50." },
      { status: 400 }
    );
  }
  if (decision === "REJECT" && !comment) {
    return NextResponse.json(
      { error: "A rejection comment / rationale is mandatory when requesting changes." },
      { status: 400 }
    );
  }

  // 21 CFR Part 11 §11.200 Re-authentication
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
      documentId: workflow.documentId,
      entityRef: `${workflow.document.docNumber} v${workflow.version.versionNumber}`,
      reason: `Failed e-signature password re-verification on ${stage} (${decision}).`,
      ipAddress,
    });
    return NextResponse.json(
      { error: "Electronic signature authentication failed. Check your email and password." },
      { status: 401 }
    );
  }

  const signedAt = new Date();
  const signatureHash = computeSignatureHash({
    signerId: dbUser.id,
    signerEmail: dbUser.email,
    meaning,
    documentHash: workflow.version.contentHash,
    signedAtIso: signedAt.toISOString(),
  });

  // =========================================================================
  // STAGE 1: PARALLEL MULTI-REVIEWER APPROVAL
  // =========================================================================
  if (stage === "PARALLEL_REVIEW") {
    if (workflow.status !== "IN_PROGRESS") {
      return NextResponse.json(
        { error: "This parallel review stage is no longer active." },
        { status: 400 }
      );
    }

    const myTask = workflow.tasks.find(
      (t) => t.assigneeId === dbUser.id && t.status === "PENDING"
    );
    if (!myTask) {
      return NextResponse.json(
        { error: "You do not have a pending parallel review task on this workflow." },
        { status: 403 }
      );
    }

    const signature = await prisma.electronicSignature.create({
      data: {
        documentId: workflow.documentId,
        versionId: workflow.versionId,
        signerId: dbUser.id,
        signerFullName: dbUser.fullName,
        signerEmail: dbUser.email,
        signerTitle: dbUser.title,
        signerRole: dbUser.role,
        meaning,
        comment,
        documentHash: workflow.version.contentHash,
        signatureHash,
        ipAddress,
        signedAt,
      },
    });

    await prisma.approvalTask.update({
      where: { id: myTask.id },
      data: {
        status: decision === "APPROVE" ? "APPROVED" : "REJECTED",
        comment,
        decidedAt: signedAt,
        signatureId: signature.id,
      },
    });

    await recordAuditLog({
      actor: sessionUser,
      category: "ESIGNATURE",
      action: decision === "APPROVE" ? "PARALLEL_REVIEW_SIGNED" : "PARALLEL_REVIEW_REJECTED",
      documentId: workflow.documentId,
      entityRef: `${workflow.document.docNumber} v${workflow.version.versionNumber}`,
      fieldChanged: `parallelTask:${myTask.roleLabel}`,
      oldValue: "PENDING",
      newValue: decision === "APPROVE" ? "APPROVED" : "REJECTED",
      reason: `${meaning}${comment ? ` | ${comment}` : ""}`,
      ipAddress,
    });

    if (decision === "REJECT") {
      await prisma.approvalWorkflow.update({
        where: { id: workflow.id },
        data: { status: "REJECTED", finalApprovalStatus: "REJECTED" },
      });
      await prisma.documentVersion.update({
        where: { id: workflow.versionId },
        data: { status: "DRAFT" },
      });
      await prisma.document.update({
        where: { id: workflow.documentId },
        data: { status: "DRAFT" },
      });

      await recordAuditLog({
        actor: sessionUser,
        category: "WORKFLOW",
        action: "WORKFLOW_REJECTED_TO_DRAFT",
        documentId: workflow.documentId,
        entityRef: `${workflow.document.docNumber} v${workflow.version.versionNumber}`,
        fieldChanged: "status",
        oldValue: "IN_REVIEW",
        newValue: "DRAFT",
        reason: comment,
        ipAddress,
      });

      return NextResponse.json({
        status: "REJECTED",
        signature,
        message: "Document rejected with Part 11 e-signature and returned to Draft.",
      });
    }

    // Check if ALL parallel reviewers have now approved
    const refreshedTasks = await prisma.approvalTask.findMany({
      where: { workflowId: workflow.id },
    });
    const allParallelApproved =
      refreshedTasks.length > 0 && refreshedTasks.every((t) => t.status === "APPROVED");

    if (allParallelApproved) {
      await prisma.approvalWorkflow.update({
        where: { id: workflow.id },
        data: {
          status: "READY_FOR_FINAL_APPROVAL",
          finalApprovalStatus: "PENDING",
        },
      });
      await prisma.documentVersion.update({
        where: { id: workflow.versionId },
        data: { status: "PENDING_FINAL_APPROVAL" },
      });
      await prisma.document.update({
        where: { id: workflow.documentId },
        data: { status: "PENDING_FINAL_APPROVAL" },
      });

      await recordAuditLog({
        actor: sessionUser,
        category: "WORKFLOW",
        action: "FINAL_APPROVAL_GATE_UNLOCKED",
        documentId: workflow.documentId,
        entityRef: `${workflow.document.docNumber} v${workflow.version.versionNumber}`,
        fieldChanged: "status",
        oldValue: "IN_REVIEW",
        newValue: "PENDING_FINAL_APPROVAL",
        reason: `All ${refreshedTasks.length} parallel reviewers approved; Final QA Approval gate is now unlocked.`,
        ipAddress,
      });

      return NextResponse.json({
        status: "READY_FOR_FINAL_APPROVAL",
        signature,
        message:
          "All parallel reviewers have approved! Final QA Approval gate is now unlocked.",
      });
    }

    const approvedCount = refreshedTasks.filter((t) => t.status === "APPROVED").length;
    return NextResponse.json({
      status: "IN_PROGRESS",
      signature,
      message: `Parallel review e-signature recorded (${approvedCount} of ${refreshedTasks.length} reviewers approved).`,
    });
  }

  // =========================================================================
  // STAGE 2: FINAL QA APPROVAL GATE (STRICTLY GATED ON ALL PARALLEL REVIEWS)
  // =========================================================================
  if (stage === "FINAL_APPROVAL") {
    const allParallelApproved =
      workflow.tasks.length > 0 && workflow.tasks.every((t) => t.status === "APPROVED");

    if (!allParallelApproved || workflow.status !== "READY_FOR_FINAL_APPROVAL") {
      return NextResponse.json(
        {
          error:
            "Final QA Approval is LOCKED until 100% of assigned parallel reviewers have approved.",
        },
        { status: 400 }
      );
    }

    if (workflow.finalApproverId !== dbUser.id && dbUser.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only the assigned QA Final Approver can complete Final Approval." },
        { status: 403 }
      );
    }

    const signature = await prisma.electronicSignature.create({
      data: {
        documentId: workflow.documentId,
        versionId: workflow.versionId,
        signerId: dbUser.id,
        signerFullName: dbUser.fullName,
        signerEmail: dbUser.email,
        signerTitle: dbUser.title,
        signerRole: dbUser.role,
        meaning,
        comment,
        documentHash: workflow.version.contentHash,
        signatureHash,
        ipAddress,
        signedAt,
      },
    });

    if (decision === "REJECT") {
      await prisma.approvalWorkflow.update({
        where: { id: workflow.id },
        data: { status: "REJECTED", finalApprovalStatus: "REJECTED" },
      });
      await prisma.documentVersion.update({
        where: { id: workflow.versionId },
        data: { status: "DRAFT" },
      });
      await prisma.document.update({
        where: { id: workflow.documentId },
        data: { status: "DRAFT" },
      });

      await recordAuditLog({
        actor: sessionUser,
        category: "ESIGNATURE",
        action: "FINAL_APPROVAL_REJECTED",
        documentId: workflow.documentId,
        entityRef: `${workflow.document.docNumber} v${workflow.version.versionNumber}`,
        fieldChanged: "status",
        oldValue: "PENDING_FINAL_APPROVAL",
        newValue: "DRAFT",
        reason: `${meaning} | ${comment}`,
        ipAddress,
      });

      return NextResponse.json({
        status: "REJECTED",
        signature,
        message: "Final QA Approval rejected. Document returned to Draft.",
      });
    }

    // APPROVED -> Promote to Major Release (if minor > 0) and supersede any prior Effective version!
    const targetStatus = makeEffective ? "EFFECTIVE" : "APPROVED";
    let finalVersionNumber = workflow.version.versionNumber;
    let finalMajor = workflow.version.majorVersion;
    let finalMinor = workflow.version.minorVersion;

    if (workflow.version.minorVersion > 0) {
      finalMajor = workflow.version.majorVersion + 1;
      finalMinor = 0;
      finalVersionNumber = `${finalMajor}.0`;
    }

    const promotedHash = computeContentHash(workflow.version.contentHtml, finalVersionNumber);

    // Supersede any existing EFFECTIVE versions of this document
    if (makeEffective) {
      const priorEffective = await prisma.documentVersion.findMany({
        where: {
          documentId: workflow.documentId,
          status: "EFFECTIVE",
          id: { not: workflow.versionId },
        },
      });
      for (const prev of priorEffective) {
        await prisma.documentVersion.update({
          where: { id: prev.id },
          data: { status: "SUPERSEDED" },
        });
        await recordAuditLog({
          actor: sessionUser,
          category: "DOCUMENT",
          action: "VERSION_SUPERSEDED",
          documentId: workflow.documentId,
          entityRef: `${workflow.document.docNumber} v${prev.versionNumber}`,
          fieldChanged: "status",
          oldValue: "EFFECTIVE",
          newValue: "SUPERSEDED",
          reason: `Automatically superseded by GMP release of v${finalVersionNumber}.`,
          ipAddress,
        });
      }
    }

    await prisma.documentVersion.update({
      where: { id: workflow.versionId },
      data: {
        versionNumber: finalVersionNumber,
        majorVersion: finalMajor,
        minorVersion: finalMinor,
        status: targetStatus,
        contentHash: promotedHash,
      },
    });

    await prisma.approvalWorkflow.update({
      where: { id: workflow.id },
      data: {
        status: "APPROVED",
        finalApprovalStatus: "APPROVED",
        finalApprovedAt: signedAt,
      },
    });

    const nextReviewDate = new Date(signedAt);
    nextReviewDate.setMonth(
      nextReviewDate.getMonth() + (workflow.document.reviewCycleMonths || 24)
    );

    await prisma.document.update({
      where: { id: workflow.documentId },
      data: {
        status: targetStatus,
        currentVersionNumber: finalVersionNumber,
        effectiveDate: makeEffective ? signedAt : workflow.document.effectiveDate,
        nextReviewDate: makeEffective ? nextReviewDate : workflow.document.nextReviewDate,
      },
    });

    await recordAuditLog({
      actor: sessionUser,
      category: "ESIGNATURE",
      action: "FINAL_QA_APPROVAL_SIGNED",
      documentId: workflow.documentId,
      entityRef: `${workflow.document.docNumber} v${finalVersionNumber}`,
      fieldChanged: "status",
      oldValue: "PENDING_FINAL_APPROVAL",
      newValue: targetStatus,
      reason: `${meaning}${comment ? ` | ${comment}` : ""}`,
      ipAddress,
    });

    return NextResponse.json({
      status: targetStatus,
      versionNumber: finalVersionNumber,
      signature,
      message: makeEffective
        ? `Final QA Approval signed! Document promoted to v${finalVersionNumber} and released as EFFECTIVE.`
        : `Final QA Approval signed! Document promoted to v${finalVersionNumber} (Approved).`,
    });
  }

  return NextResponse.json({ error: "Invalid workflow stage." }, { status: 400 });
}
