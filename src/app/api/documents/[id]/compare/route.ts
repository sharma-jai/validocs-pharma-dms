import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { compareDocumentTexts } from "@/lib/diff";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const leftVersionId = searchParams.get("leftVersionId");
  const rightVersionId = searchParams.get("rightVersionId");

  const versions = await prisma.documentVersion.findMany({
    where: { documentId: id },
    orderBy: [{ majorVersion: "asc" }, { minorVersion: "asc" }],
    include: {
      createdBy: { select: { fullName: true } },
    },
  });

  if (versions.length < 1) {
    return NextResponse.json({ error: "No versions available to compare." }, { status: 404 });
  }

  const left =
    versions.find((v) => v.id === leftVersionId) ??
    (versions.length >= 2 ? versions[versions.length - 2] : versions[0]);
  const right =
    versions.find((v) => v.id === rightVersionId) ?? versions[versions.length - 1];

  const diff = compareDocumentTexts(left.contentText, right.contentText);

  return NextResponse.json({
    leftVersion: {
      id: left.id,
      versionNumber: left.versionNumber,
      status: left.status,
      createdAt: left.createdAt,
      createdBy: left.createdBy.fullName,
      changeSummary: left.changeSummary,
      contentHash: left.contentHash,
    },
    rightVersion: {
      id: right.id,
      versionNumber: right.versionNumber,
      status: right.status,
      createdAt: right.createdAt,
      createdBy: right.createdBy.fullName,
      changeSummary: right.changeSummary,
      contentHash: right.contentHash,
    },
    diff,
  });
}
