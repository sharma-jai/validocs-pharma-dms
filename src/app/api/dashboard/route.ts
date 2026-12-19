import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { verifyAuditTrailIntegrity } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [documents, pendingReviewTasks, pendingFinalWorkflows, recentAudit, integrity] =
    await Promise.all([
      prisma.document.findMany({
        include: {
          owner: { select: { id: true, fullName: true, email: true, role: true } },
          checkedOutBy: { select: { id: true, fullName: true } },
          _count: { select: { versions: true, signatures: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.approvalTask.findMany({
        where: {
          assigneeId: user.id,
          status: "PENDING",
          workflow: { status: "IN_PROGRESS" },
        },
        include: {
          workflow: {
            include: {
              document: { select: { id: true, docNumber: true, title: true, status: true } },
              version: { select: { id: true, versionNumber: true } },
              tasks: { select: { id: true, status: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.approvalWorkflow.findMany({
        where: {
          finalApproverId: user.id,
          status: "READY_FOR_FINAL_APPROVAL",
          finalApprovalStatus: "PENDING",
        },
        include: {
          document: { select: { id: true, docNumber: true, title: true, status: true } },
          version: { select: { id: true, versionNumber: true } },
          tasks: {
            include: { assignee: { select: { fullName: true } } },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.auditLog.findMany({
        orderBy: { sequenceNumber: "desc" },
        take: 12,
      }),
      verifyAuditTrailIntegrity(),
    ]);

  const counts = {
    total: documents.length,
    effective: documents.filter((d) => d.status === "EFFECTIVE").length,
    inReview: documents.filter((d) => d.status === "IN_REVIEW").length,
    pendingFinal: documents.filter((d) => d.status === "PENDING_FINAL_APPROVAL").length,
    draft: documents.filter((d) => d.status === "DRAFT").length,
    myTasks: pendingReviewTasks.length + pendingFinalWorkflows.length,
  };

  return NextResponse.json({
    counts,
    documents,
    pendingReviewTasks,
    pendingFinalWorkflows,
    recentAudit,
    integrity,
  });
}
