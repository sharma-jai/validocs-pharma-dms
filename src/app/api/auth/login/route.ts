import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import { createSessionCookie, getClientIp, getSecurityPolicy } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const ipAddress = getClientIp(req);

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const policy = await getSecurityPolicy();
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      await recordAuditLog({
        actor: { fullName: "Unknown User", email, role: "UNAUTHENTICATED" },
        category: "AUTH",
        action: "LOGIN_FAILED",
        entityRef: email,
        reason: "Account not found.",
        ipAddress,
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      await recordAuditLog({
        actor: user,
        category: "SECURITY",
        action: "LOGIN_BLOCKED_INACTIVE",
        entityRef: user.email,
        reason: "Deactivated user attempted login.",
        ipAddress,
      });
      return NextResponse.json(
        { error: "This account has been deactivated. Contact System Administration." },
        { status: 403 }
      );
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minsLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      await recordAuditLog({
        actor: user,
        category: "SECURITY",
        action: "LOGIN_BLOCKED_LOCKED",
        entityRef: user.email,
        reason: `Account locked (${minsLeft} min remaining).`,
        ipAddress,
      });
      return NextResponse.json(
        {
          error: `Account is locked due to repeated failed login attempts. Try again in ${minsLeft} minute(s) or contact System Admin.`,
        },
        { status: 423 }
      );
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= policy.maxFailedLoginAttempts;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + policy.lockoutDurationMinutes * 60 * 1000)
        : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      await recordAuditLog({
        actor: user,
        category: shouldLock ? "SECURITY" : "AUTH",
        action: shouldLock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
        entityRef: user.email,
        fieldChanged: "failedLoginAttempts",
        oldValue: String(user.failedLoginAttempts),
        newValue: String(nextAttempts),
        reason: shouldLock
          ? `Reached ${policy.maxFailedLoginAttempts} failed attempts; account locked for ${policy.lockoutDurationMinutes} minutes per 21 CFR Part 11 security policy.`
          : "Invalid password supplied.",
        ipAddress,
      });

      return NextResponse.json(
        {
          error: shouldLock
            ? `Account locked for ${policy.lockoutDurationMinutes} minutes after ${policy.maxFailedLoginAttempts} failed login attempts.`
            : `Invalid email or password (${policy.maxFailedLoginAttempts - nextAttempts} attempt(s) remaining before lockout).`,
        },
        { status: shouldLock ? 423 : 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    await createSessionCookie({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    await recordAuditLog({
      actor: user,
      category: "AUTH",
      action: "LOGIN_SUCCESS",
      entityRef: user.email,
      reason: "Authenticated session established.",
      ipAddress,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        title: user.title,
        department: user.department,
        role: user.role,
        sessionTimeoutMinutes: policy.sessionTimeoutMinutes,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication error." }, { status: 500 });
  }
}
