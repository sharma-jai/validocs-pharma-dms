import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { signSessionToken, verifySessionToken } from "./crypto";

export const SESSION_COOKIE_NAME = "validocs_session";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  title: string;
  department: string;
  role: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  sessionTimeoutMinutes: number;
}

export function getClientIp(req?: NextRequest | Request): string {
  if (!req) return "127.0.0.1";
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "127.0.0.1";
}

export async function getSecurityPolicy() {
  let policy = await prisma.securityPolicy.findUnique({
    where: { id: "default" },
  });
  if (!policy) {
    policy = await prisma.securityPolicy.create({
      data: { id: "default" },
    });
  }
  return policy;
}

export async function createSessionCookie(user: {
  id: string;
  email: string;
  role: string;
}) {
  const now = Date.now();
  const token = signSessionToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    iat: now,
    lastActivity: now,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const policy = await getSecurityPolicy();
  const timeoutMs = policy.sessionTimeoutMinutes * 60 * 1000;
  if (Date.now() - payload.lastActivity > timeoutMs) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      title: true,
      department: true,
      role: true,
      isActive: true,
      lockedUntil: true,
      lastLoginAt: true,
    },
  });

  if (!user || !user.isActive) return null;
  if (user.lockedUntil && user.lockedUntil > new Date()) return null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    title: user.title,
    department: user.department,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    sessionTimeoutMinutes: policy.sessionTimeoutMinutes,
  };
}

export function canAuthorDocuments(role: string): boolean {
  return ["ADMIN", "AUTHOR", "APPROVER"].includes(role);
}

export function canManageUsers(role: string): boolean {
  return role === "ADMIN";
}

export function canFinalApprove(role: string): boolean {
  return ["ADMIN", "APPROVER"].includes(role);
}
