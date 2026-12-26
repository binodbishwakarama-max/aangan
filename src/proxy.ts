import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import {
  JUDGE_COOKIE_NAME,
  signJudgeCookie,
  verifyJudgeToken,
} from "@/lib/quota/judge-cookie";

const JUDGE_COOKIE_MAX_AGE_SECONDS = 604_800; // 7 days

export function proxy(request: NextRequest): NextResponse {
  const candidate = request.nextUrl.searchParams.get("judge");
  if (!candidate) {
    return NextResponse.next();
  }

  const env = getServerEnv();
  if (!verifyJudgeToken(candidate, env.judgeBypassToken) || !env.judgeBypassToken) {
    return NextResponse.next();
  }

  const cleanUrl = request.nextUrl.clone();
  cleanUrl.searchParams.delete("judge");

  const response = NextResponse.redirect(cleanUrl, 302);
  response.cookies.set(JUDGE_COOKIE_NAME, signJudgeCookie(env.judgeBypassToken), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: JUDGE_COOKIE_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production" || env.isVercel,
  });

  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|samples).*)"],
};
