import { NextRequest } from "next/server";
import { getSessionUserFromRequest, SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return Response.json({ authenticated: false, user: null });
  }
  return Response.json({
    authenticated: true,
    user: { id: user.id, name: user.name, role: user.role, email: user.email },
  });
}

export async function POST() {
  const res = Response.json({ ok: true });
  res.headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
  return res;
}
