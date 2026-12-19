import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAuthorDocuments, getClientIp, getSessionUser } from "@/lib/auth";
import { computeContentHash } from "@/lib/crypto";
import { htmlToStructuredText } from "@/lib/diff";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAuthorDocuments(user.role)) {
    return NextResponse.json({ error: "Authoring role required." }, { status: 403 });
  }

  const { id } = await context.params;
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      versions: { orderBy: [{ majorVersion: "desc" }, { minorVersion: "desc" }] },
    },
  });

  if (!doc) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (doc.status !== "DRAFT") {
    return NextResponse.json(
      { error: "Cannot save edits to a non-Draft document. Create a New Revision first." },
      { status: 400 }
    );
  }
  if (doc.checkedOutById && doc.checkedOutById !== user.id) {
    return NextResponse.json(
      { error: "Document is checked out by another user." },
      { status: 409 }
    );
  }

  const body = await req.json();
  const contentHtml = String(body.contentHtml || "").trim();
  const changeSummary = String(body.changeSummary || "").trim();
  const createNewMinor = body.createNewMinor !== false;
  const releaseLock = body.releaseLock !== false;

  if (!contentHtml) {
    return NextResponse.json({ error: "Document content cannot be empty." }, { status: 400 });
  }
  if (!changeSummary) {
    return NextResponse.json(
      { error: "A Reason for Change / Change Summary is mandatory under 21 CFR Part 11." },
      { status: 400 }
    );
  }

  const latest = doc.versions[0];
  const contentText = htmlToStructuredText(contentHtml);
  const ipAddress = getClientIp(req);

  if (createNewMinor) {
    const nextMajor = latest ? latest.majorVersion : 0;
    const nextMinor = latest ? latest.minorVersion + 1 : 1;
    const nextVersionNumber = `${nextMajor}.${nextMinor}`;
    const contentHash = computeContentHash(contentHtml, nextVersionNumber);

    const version = await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: nextVersionNumber,
        majorVersion: nextMajor,
        minorVersion: nextMinor,
        status: "DRAFT",
        contentHtml,
        contentText,
        contentHash,
        changeSummary,
        createdById: user.id,
      },
    });

    await prisma.document.update({
      where: { id: doc.id },
      data: {
        currentVersionNumber: nextVersionNumber,
        summary: changeSummary,
        checkedOutById: releaseLock ? null : user.id,
        checkedOutAt: releaseLock ? null : doc.checkedOutAt ?? new Date(),
      },
    });

    await recordAuditLog({
      actor: user,
      category: "VERSION",
      action: "DOCUMENT_CHECKIN",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${nextVersionNumber}`,
      fieldChanged: "versionNumber",
      oldValue: latest?.versionNumber ?? "none",
      newValue: nextVersionNumber,
      reason: changeSummary,
      ipAddress,
    });

    return NextResponse.json({ version }, { status: 201 });
  } else {
    if (!latest) {
      return NextResponse.json({ error: "No draft version found." }, { status: 404 });
    }
    const contentHash = computeContentHash(contentHtml, latest.versionNumber);
    const updated = await prisma.documentVersion.update({
      where: { id: latest.id },
      data: {
        contentHtml,
        contentText,
        contentHash,
        changeSummary,
      },
    });

    await recordAuditLog({
      actor: user,
      category: "VERSION",
      action: "DRAFT_SAVED",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${latest.versionNumber}`,
      fieldChanged: "contentHash",
      oldValue: latest.contentHash.slice(0, 12),
      newValue: contentHash.slice(0, 12),
      reason: changeSummary,
      ipAddress,
    });

    return NextResponse.json({ version: updated });
  }
}
