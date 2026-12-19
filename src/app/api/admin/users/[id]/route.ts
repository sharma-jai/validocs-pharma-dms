import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageUsers, getClientIp, getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageUsers(actor.role)) {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const body = await req.json();
  const reason = String(body.reason || "Administrative RBAC / security update").trim();
  const ipAddress = getClientIp(req);

  const updates: Record<string, unknown> = {};
  const changes: Array<{ field: string; oldVal: string; newVal: string }> = [];

  if (typeof body.role === "string" && body.role !== target.role) {
    updates.role = body.role;
    changes.push({ field: "role", oldVal: target.role, newVal: body.role });
  }
  if (typeof body.isActive === "boolean" && body.isActive !== target.isActive) {
    updates.isActive = body.isActive;
    changes.push({
      field: "isActive",
      oldVal: String(target.isActive),
      newVal: String(body.isActive),
    });
  }
  if (body.unlock === true) {
    updates.failedLoginAttempts = 0;
    updates.lockedUntil = null;
    changes.push({
      field: "lockStatus",
      oldVal: target.lockedUntil ? "LOCKED" : "ACTIVE",
      newVal: "UNLOCKED",
    });
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ user: target });
  }

  const updated = await prisma.user.update({
    where: { id },
    data: updates,
    select: {
      id: true,
      email: true,
      fullName: true,
      title: true,
      department: true,
      role: true,
      isActive: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      lastLoginAt: true,
    },
  });

  for (const ch of changes) {
    await recordAuditLog({
      actor,
      category: ch.field === "lockStatus" ? "SECURITY" : "ADMIN",
      action:
        ch.field === "lockStatus"
          ? "ACCOUNT_UNLOCKED"
          : ch.field === "role"
          ? "USER_ROLE_CHANGED"
          : "USER_STATUS_CHANGED",
      entityRef: target.email,
      fieldChanged: ch.field,
      oldValue: ch.oldVal,
      newValue: ch.newVal,
      reason,
      ipAddress,
    });
  }

  return NextResponse.json({ user: updated });
}
