import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageUsers, getClientIp, getSecurityPolicy, getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const policy = await getSecurityPolicy();
  return NextResponse.json({ policy });
}

export async function PATCH(req: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageUsers(actor.role)) {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const current = await getSecurityPolicy();
  const body = await req.json();

  const updated = await prisma.securityPolicy.update({
    where: { id: "default" },
    data: {
      sessionTimeoutMinutes: Number(body.sessionTimeoutMinutes ?? current.sessionTimeoutMinutes),
      maxFailedLoginAttempts: Number(body.maxFailedLoginAttempts ?? current.maxFailedLoginAttempts),
      lockoutDurationMinutes: Number(body.lockoutDurationMinutes ?? current.lockoutDurationMinutes),
      passwordMinLength: Number(body.passwordMinLength ?? current.passwordMinLength),
      passwordExpiryDays: Number(body.passwordExpiryDays ?? current.passwordExpiryDays),
      requireSignatureReason:
        typeof body.requireSignatureReason === "boolean"
          ? body.requireSignatureReason
          : current.requireSignatureReason,
      wordIntegrationMode: String(body.wordIntegrationMode ?? current.wordIntegrationMode),
      onlyofficeUrl: String(body.onlyofficeUrl ?? current.onlyofficeUrl),
    },
  });

  await recordAuditLog({
    actor,
    category: "SECURITY",
    action: "SECURITY_POLICY_UPDATED",
    entityRef: "21CFR_PART11_POLICY",
    fieldChanged: "securityPolicy",
    oldValue: `timeout=${current.sessionTimeoutMinutes}m, maxFail=${current.maxFailedLoginAttempts}, word=${current.wordIntegrationMode}`,
    newValue: `timeout=${updated.sessionTimeoutMinutes}m, maxFail=${updated.maxFailedLoginAttempts}, word=${updated.wordIntegrationMode}`,
    reason: String(body.reason || "Updated 21 CFR Part 11 security & Word integration configuration."),
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ policy: updated });
}
