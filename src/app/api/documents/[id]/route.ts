import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAuthorDocuments, getClientIp, getSessionUser } from "@/lib/auth";
import { computeContentHash } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const document = await prisma.document.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, fullName: true, email: true, title: true, role: true } },
      checkedOutBy: { select: { id: true, fullName: true, email: true } },
      versions: {
        orderBy: [{ majorVersion: "desc" }, { minorVersion: "desc" }],
        include: {
          createdBy: { select: { id: true, fullName: true, email: true, title: true } },
          signatures: { orderBy: { signedAt: "asc" } },
        },
      },
      workflows: {
        orderBy: { createdAt: "desc" },
        include: {
          version: { select: { id: true, versionNumber: true, status: true } },
          initiatedBy: { select: { id: true, fullName: true, email: true, title: true } },
          finalApprover: { select: { id: true, fullName: true, email: true, title: true } },
          tasks: {
            orderBy: { createdAt: "asc" },
            include: {
              assignee: {
                select: { id: true, fullName: true, email: true, title: true, department: true },
              },
            },
          },
        },
      },
      signatures: {
        orderBy: { signedAt: "desc" },
        include: {
          version: { select: { versionNumber: true } },
        },
      },
      comments: {
        orderBy: { createdAt: "desc" },
        include: {
          author: { select: { id: true, fullName: true, title: true, role: true } },
          version: { select: { versionNumber: true } },
        },
      },
      auditLogs: {
        orderBy: { sequenceNumber: "desc" },
        take: 100,
      },
    },
  });

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  return NextResponse.json({ document });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      versions: { orderBy: [{ majorVersion: "desc" }, { minorVersion: "desc" }] },
    },
  });

  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const body = await req.json();
  const action = String(body.action || "");
  const ipAddress = getClientIp(req);

  // Action: Check-out lock
  if (action === "CHECKOUT") {
    if (!canAuthorDocuments(user.role)) {
      return NextResponse.json({ error: "Authoring role required to check out documents." }, { status: 403 });
    }
    if (doc.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only Draft documents can be checked out for editing. Create a New Revision first." },
        { status: 400 }
      );
    }
    if (doc.checkedOutById && doc.checkedOutById !== user.id) {
      return NextResponse.json(
        { error: "Document is currently checked out by another user." },
        { status: 409 }
      );
    }

    const updated = await prisma.document.update({
      where: { id },
      data: { checkedOutById: user.id, checkedOutAt: new Date() },
    });

    await recordAuditLog({
      actor: user,
      category: "DOCUMENT",
      action: "DOCUMENT_CHECKED_OUT",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${doc.currentVersionNumber}`,
      fieldChanged: "checkedOutBy",
      oldValue: "UNLOCKED",
      newValue: user.email,
      reason: String(body.reason || "Checked out for controlled Word editing."),
      ipAddress,
    });

    return NextResponse.json({ document: updated });
  }

  // Action: Cancel Check-out
  if (action === "CANCEL_CHECKOUT") {
    if (doc.checkedOutById !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only the lock holder or System Admin can release a check-out lock." },
        { status: 403 }
      );
    }

    const updated = await prisma.document.update({
      where: { id },
      data: { checkedOutById: null, checkedOutAt: null },
    });

    await recordAuditLog({
      actor: user,
      category: "DOCUMENT",
      action: "CHECKOUT_RELEASED",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${doc.currentVersionNumber}`,
      fieldChanged: "checkedOutBy",
      oldValue: doc.checkedOutById || "",
      newValue: "UNLOCKED",
      reason: String(body.reason || "Released document check-out lock."),
      ipAddress,
    });

    return NextResponse.json({ document: updated });
  }

  // Action: Create a New Revision from an Effective / Approved / Obsolete document
  if (action === "CREATE_REVISION") {
    if (!canAuthorDocuments(user.role)) {
      return NextResponse.json({ error: "Authoring privileges required to initiate a revision." }, { status: 403 });
    }
    if (doc.status === "IN_REVIEW" || doc.status === "PENDING_FINAL_APPROVAL") {
      return NextResponse.json(
        { error: "A workflow is already in progress for this document." },
        { status: 400 }
      );
    }

    const latest = doc.versions[0];
    if (!latest) {
      return NextResponse.json({ error: "No base version found." }, { status: 400 });
    }

    const nextMajor = latest.majorVersion;
    const nextMinor = latest.minorVersion + 1;
    const nextVerStr = `${nextMajor}.${nextMinor}`;
    const reason = String(body.reason || "Initiated controlled document revision.").trim();

    const newVersion = await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: nextVerStr,
        majorVersion: nextMajor,
        minorVersion: nextMinor,
        status: "DRAFT",
        contentHtml: latest.contentHtml,
        contentText: latest.contentText,
        contentHash: computeContentHash(latest.contentHtml, nextVerStr),
        changeSummary: reason,
        createdById: user.id,
      },
    });

    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: {
        status: "DRAFT",
        currentVersionNumber: nextVerStr,
        checkedOutById: user.id,
        checkedOutAt: new Date(),
      },
    });

    await recordAuditLog({
      actor: user,
      category: "VERSION",
      action: "REVISION_CREATED",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${nextVerStr}`,
      fieldChanged: "versionNumber",
      oldValue: latest.versionNumber,
      newValue: nextVerStr,
      reason,
      ipAddress,
    });

    return NextResponse.json({ document: updated, version: newVersion });
  }

  return NextResponse.json({ error: "Unsupported document action." }, { status: 400 });
}
