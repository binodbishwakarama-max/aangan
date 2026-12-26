import { nanoid } from "nanoid";
import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { COURTYARD_COOKIE_NAME } from "@/lib/quota/judge-cookie";
import { getStorage } from "@/lib/store";
import { createSeedCourtyard } from "@/lib/store/seed";
import { DEFAULT_COURTYARD_TTL_SECONDS } from "@/lib/store/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = nanoid(8);
  const courtyard = createSeedCourtyard(code);
  const storage = getStorage();

  await storage.saveCourtyard(courtyard, DEFAULT_COURTYARD_TTL_SECONDS);

  const env = getServerEnv();
  const targetUrl = new URL(`/c/${code}`, request.url);
  const response = NextResponse.redirect(targetUrl, 307);

  response.cookies.set(COURTYARD_COOKIE_NAME, code, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: DEFAULT_COURTYARD_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production" || env.isVercel,
  });

  return response;
}
