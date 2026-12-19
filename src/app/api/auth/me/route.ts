import { NextResponse } from "next/server";
import { createSessionCookie, getSecurityPolicy, getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  // Sliding session refresh on active API calls
  await createSessionCookie({
    id: user.id,
    email: user.email,
    role: user.role,
  });

  const policy = await getSecurityPolicy();
  return NextResponse.json({
    user,
    policy,
  });
}
