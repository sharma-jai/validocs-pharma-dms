import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, getClientIp, getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (user) {
    await recordAuditLog({
      actor: user,
      category: "AUTH",
      action: "LOGOUT",
      entityRef: user.email,
      reason: "User signed out of ValiDocs eDMS.",
      ipAddress: getClientIp(req),
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
