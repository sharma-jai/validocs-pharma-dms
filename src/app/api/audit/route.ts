import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp, getSessionUser } from "@/lib/auth";
import { recordAuditLog, verifyAuditTrailIntegrity } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "";
  const documentId = searchParams.get("documentId") || "";
  const search = (searchParams.get("search") || "").trim();
  const format = searchParams.get("format") || "json";

  const where: Record<string, unknown> = {};
  if (category && category !== "ALL") where.category = category;
  if (documentId) where.documentId = documentId;
  if (search) {
    where.OR = [
      { actorName: { contains: search, mode: "insensitive" } },
      { actorEmail: { contains: search, mode: "insensitive" } },
      { action: { contains: search, mode: "insensitive" } },
      { entityRef: { contains: search, mode: "insensitive" } },
      { reason: { contains: search, mode: "insensitive" } },
      { newValue: { contains: search, mode: "insensitive" } },
    ];
  }

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { sequenceNumber: "desc" },
    take: 500,
  });

  if (format === "csv") {
    const headers = [
      "Sequence",
      "Timestamp (UTC)",
      "Actor Name",
      "Actor Email",
      "Role",
      "Category",
      "Action",
      "Entity",
      "Field Changed",
      "Old Value",
      "New Value",
      "Reason / Comment",
      "IP Address",
      "Entry SHA-256 Hash",
    ];
    const escapeCsv = (val: string) => `"${String(val || "").replace(/"/g, '""')}"`;
    const rows = logs.map((l) =>
      [
        l.sequenceNumber,
        l.timestamp.toISOString(),
        l.actorName,
        l.actorEmail,
        l.actorRole,
        l.category,
        l.action,
        l.entityRef,
        l.fieldChanged,
        l.oldValue,
        l.newValue,
        l.reason,
        l.ipAddress,
        l.entryHash,
      ]
        .map((v) => escapeCsv(String(v)))
        .join(",")
    );

    const csvContent = [headers.join(","), ...rows].join("\n");
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="validocs-21cfr-part11-audit-trail.csv"`,
      },
    });
  }

  return NextResponse.json({ logs });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await verifyAuditTrailIntegrity();
  await recordAuditLog({
    actor: user,
    category: "SECURITY",
    action: "AUDIT_INTEGRITY_VERIFIED",
    entityRef: "SYSTEM_AUDIT_CHAIN",
    fieldChanged: "chainIntegrity",
    newValue: result.valid ? "VALID_SHA256_CHAIN" : "INTEGRITY_ALERT",
    reason: `Verified ${result.totalEntries} immutable audit records.`,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ integrity: result });
}
