import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAuthorDocuments, getClientIp, getSessionUser } from "@/lib/auth";
import { generateControlledDocx, parseDocxBufferToHtml } from "@/lib/docx";
import { computeContentHash } from "@/lib/crypto";
import { htmlToStructuredText } from "@/lib/diff";
import { recordAuditLog } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const versionId = searchParams.get("versionId");

  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      owner: { select: { fullName: true } },
      versions: {
        orderBy: [{ majorVersion: "desc" }, { minorVersion: "desc" }],
        include: { signatures: { orderBy: { signedAt: "asc" } } },
      },
    },
  });

  if (!doc || doc.versions.length === 0) {
    return NextResponse.json({ error: "Document version not found." }, { status: 404 });
  }

  const version =
    doc.versions.find((v) => v.id === versionId) ?? doc.versions[0];

  const buffer = await generateControlledDocx({
    docNumber: doc.docNumber,
    title: doc.title,
    docType: doc.docType,
    department: doc.department,
    versionNumber: version.versionNumber,
    status: version.status,
    effectiveDate: doc.effectiveDate,
    nextReviewDate: doc.nextReviewDate,
    ownerName: doc.owner.fullName,
    contentHtml: version.contentHtml,
    contentHash: version.contentHash,
    signatures: version.signatures.map((s) => ({
      signerFullName: s.signerFullName,
      signerTitle: s.signerTitle,
      meaning: s.meaning,
      signedAt: s.signedAt,
      signatureHash: s.signatureHash,
    })),
  });

  await recordAuditLog({
    actor: user,
    category: "DOCUMENT",
    action: "DOCX_EXPORTED",
    documentId: doc.id,
    entityRef: `${doc.docNumber} v${version.versionNumber}`,
    reason: "Exported controlled Microsoft Word (.docx) copy with Part 11 metadata & signature page.",
    ipAddress: getClientIp(req),
  });

  const filename = `${doc.docNumber}_v${version.versionNumber}.docx`;
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAuthorDocuments(user.role)) {
    return NextResponse.json({ error: "Authoring role required to import .docx files." }, { status: 403 });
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
      { error: "Only Draft documents accept .docx import. Create a New Revision first." },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const changeSummary = String(
      formData.get("changeSummary") || "Imported content from Microsoft Word (.docx) file."
    ).trim();

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a valid .docx file." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json(
        { error: "Only Microsoft Word (.docx) files are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const { html, warnings } = await parseDocxBufferToHtml(buffer);

    const latest = doc.versions[0];
    const nextMajor = latest ? latest.majorVersion : 0;
    const nextMinor = latest ? latest.minorVersion + 1 : 1;
    const nextVersionNumber = `${nextMajor}.${nextMinor}`;
    const contentText = htmlToStructuredText(html);
    const contentHash = computeContentHash(html, nextVersionNumber);

    const createdVersion = await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: nextVersionNumber,
        majorVersion: nextMajor,
        minorVersion: nextMinor,
        status: "DRAFT",
        contentHtml: html,
        contentText,
        contentHash,
        changeSummary: `${changeSummary} (Source: ${file.name})`,
        createdById: user.id,
      },
    });

    await prisma.document.update({
      where: { id: doc.id },
      data: {
        currentVersionNumber: nextVersionNumber,
        summary: changeSummary,
      },
    });

    await recordAuditLog({
      actor: user,
      category: "VERSION",
      action: "DOCX_IMPORTED",
      documentId: doc.id,
      entityRef: `${doc.docNumber} v${nextVersionNumber}`,
      fieldChanged: "contentHtml",
      oldValue: latest?.versionNumber ?? "",
      newValue: `${nextVersionNumber} (${file.name})`,
      reason: changeSummary,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({
      version: createdVersion,
      warnings,
    });
  } catch (err) {
    console.error("DOCX import error:", err);
    return NextResponse.json(
      { error: "Failed to parse .docx file. Ensure it is a valid Word OOXML document." },
      { status: 400 }
    );
  }
}
