import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canManageUsers, getClientIp, getSessionUser } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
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
      passwordChangedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageUsers(actor.role)) {
    return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.fullName || "").trim();
    const title = String(body.title || "").trim();
    const department = String(body.department || "Quality Assurance").trim();
    const role = String(body.role || "REVIEWER").trim();
    const password = String(body.password || "PharmaDemo2026!");

    if (!email || !fullName || !title) {
      return NextResponse.json(
        { error: "Full name, email, and job title are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    const created = await prisma.user.create({
      data: {
        email,
        fullName,
        title,
        department,
        role,
        passwordHash: hashPassword(password),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        title: true,
        department: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actor,
      category: "ADMIN",
      action: "USER_CREATED",
      entityRef: created.email,
      fieldChanged: "role",
      newValue: `${created.role} (${created.department})`,
      reason: `Provisioned user ${created.fullName} with RBAC role ${created.role}.`,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json({ error: "Failed to create user." }, { status: 500 });
  }
}
