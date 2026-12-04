import { NextRequest } from "next/server";
import {
  FARMER_COOKIE_NAME,
  getFarmerSessionFromRequest,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const farmer = await getFarmerSessionFromRequest(req);
  if (!farmer) {
    return Response.json({ authenticated: false });
  }
  return Response.json({
    authenticated: true,
    farmer: {
      account_id: farmer.account_id,
      farmer_id: farmer.farmer_id,
      display_name: farmer.display_name,
      phone_masked: farmer.phone_masked,
    },
  });
}

export async function POST() {
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": `${FARMER_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      },
    }
  );
}
