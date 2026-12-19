import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canAuthorDocuments, getClientIp, getSessionUser } from "@/lib/auth";
import { computeContentHash } from "@/lib/crypto";
import { htmlToStructuredText } from "@/lib/diff";
import { recordAuditLog } from "@/lib/audit";
import { DOC_TYPE_PREFIX } from "@/lib/constants";

function getStarterTemplateHtml(title: string, docType: string, department: string): string {
  return `<h1>1. Purpose &amp; Scope</h1>
<p>This controlled ${docType.replace(/_/g, " ")} defines standardized GMP requirements for <strong>${title}</strong> within the ${department} department in compliance with 21 CFR Part 211 and 21 CFR Part 11.</p>
<h1>2. Responsibilities</h1>
<ul>
<li><strong>Document Owner:</strong> Maintain technical accuracy and initiate periodic reviews.</li>
<li><strong>Quality Assurance:</strong> Verify regulatory alignment, review electronic audit trails, and grant final GMP release.</li>
</ul>
<h1>3. Procedure</h1>
<p>Enter step-by-step controlled instructions here, or click <strong>Import .docx</strong> above to load an existing Microsoft Word document directly into this controlled editor.</p>
<h1>4. References &amp; Records</h1>
<ul>
<li>21 CFR Part 11 — Electronic Records; Electronic Signatures</li>
<li>ICH Q10 — Pharmaceutical Quality System</li>
</ul>`;
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || "";
  const docType = searchParams.get("docType") || "";
  const department = searchParams.get("department") || "";
  const search = (searchParams.get("search") || "").trim();

  const where: Record<string, unknown> = {};
  if (status && status !== "ALL") where.status = status;
  if (docType && docType !== "ALL") where.docType = docType;
  if (department && department !== "ALL") where.department = department;
  if (search) {
    where.OR = [
      { docNumber: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
      { department: { contains: search, mode: "insensitive" } },
      { summary: { contains: search, mode: "insensitive" } },
    ];
  }

  const documents = await prisma.document.findMany({
    where,
    include: {
      owner: { select: { id: true, fullName: true, email: true, role: true } },
      checkedOutBy: { select: { id: true, fullName: true, email: true } },
      workflows: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          tasks: { select: { id: true, status: true, assigneeId: true } },
        },
      },
      _count: { select: { versions: true, signatures: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ documents });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAuthorDocuments(user.role)) {
    return NextResponse.json(
      { error: "Only Authors, QA Approvers, or Admins can create controlled documents." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const docType = String(body.docType || "SOP").trim();
    const department = String(body.department || user.department).trim();
    const summary = String(body.summary || "").trim();
    const reviewCycleMonths = Number(body.reviewCycleMonths || 24);

    if (!title) {
      return NextResponse.json({ error: "Document title is required." }, { status: 400 });
    }

    let docNumber = String(body.docNumber || "").trim().toUpperCase();
    if (!docNumber) {
      const prefix = DOC_TYPE_PREFIX[docType] || "DOC";
      const deptCode = department
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
        .slice(0, 3);
      const count = (await prisma.document.count()) + 101;
      docNumber = `${prefix}-${deptCode || "GMP"}-${count}`;
    }

    const exists = await prisma.document.findUnique({ where: { docNumber } });
    if (exists) {
      return NextResponse.json(
        { error: `Document number ${docNumber} already exists.` },
        { status: 409 }
      );
    }

    const contentHtml =
      String(body.contentHtml || "").trim() ||
      getStarterTemplateHtml(title, docType, department);
    const contentText = htmlToStructuredText(contentHtml);
    const contentHash = computeContentHash(contentHtml, "0.1");

    const created = await prisma.document.create({
      data: {
        docNumber,
        title,
        docType,
        department,
        status: "DRAFT",
        currentVersionNumber: "0.1",
        ownerId: user.id,
        reviewCycleMonths,
        summary: summary || `Initial controlled draft of ${title}.`,
        versions: {
          create: {
            versionNumber: "0.1",
            majorVersion: 0,
            minorVersion: 1,
            status: "DRAFT",
            contentHtml,
            contentText,
            contentHash,
            changeSummary: "Initial controlled draft creation.",
            createdById: user.id,
          },
        },
      },
      include: {
        versions: true,
        owner: { select: { id: true, fullName: true, email: true } },
      },
    });

    await recordAuditLog({
      actor: user,
      category: "DOCUMENT",
      action: "DOCUMENT_CREATED",
      documentId: created.id,
      entityRef: `${created.docNumber} v0.1`,
      fieldChanged: "status",
      oldValue: "",
      newValue: "DRAFT",
      reason: summary || `Created new ${docType} document.`,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    console.error("Create document error:", err);
    return NextResponse.json({ error: "Failed to create document." }, { status: 500 });
  }
}
