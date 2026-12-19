import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const commentText = String(body.body || "").trim();
  const sectionRef = String(body.sectionRef || "General").trim();
  const versionId = String(body.versionId || "");

  if (!commentText || !versionId) {
    return NextResponse.json({ error: "Comment text and version are required." }, { status: 400 });
  }

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });

  const comment = await prisma.documentComment.create({
    data: {
      documentId: id,
      versionId,
      authorId: user.id,
      sectionRef,
      body: commentText,
    },
    include: {
      author: { select: { id: true, fullName: true, title: true, role: true } },
      version: { select: { versionNumber: true } },
    },
  });

  await recordAuditLog({
    actor: user,
    category: "WORKFLOW",
    action: "REVIEW_COMMENT_ADDED",
    documentId: id,
    entityRef: `${doc.docNumber} v${comment.version.versionNumber}`,
    fieldChanged: sectionRef,
    newValue: commentText.slice(0, 140),
    reason: "Added controlled review comment.",
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ comment }, { status: 201 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const body = await req.json();
  const commentId = String(body.commentId || "");
  const resolved = Boolean(body.resolved);

  const comment = await prisma.documentComment.update({
    where: { id: commentId },
    data: { resolved },
  });

  const doc = await prisma.document.findUnique({ where: { id } });
  await recordAuditLog({
    actor: user,
    category: "WORKFLOW",
    action: resolved ? "COMMENT_RESOLVED" : "COMMENT_REOPENED",
    documentId: id,
    entityRef: doc?.docNumber || id,
    fieldChanged: "commentStatus",
    newValue: resolved ? "RESOLVED" : "OPEN",
    reason: `Review comment ${commentId.slice(0, 8)} updated.`,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ comment });
}
