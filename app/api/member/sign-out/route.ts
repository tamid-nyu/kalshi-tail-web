import { NextRequest, NextResponse } from "next/server";
import { MEMBER_COOKIE, forward, json, memberCookie, sameOrigin } from "../../../../lib/member";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ detail: "Same-origin requests required" }, 403);
  const token = req.cookies.get(MEMBER_COOKIE)?.value;
  if (token) await forward("auth/sign-out", { method: "POST", token }).catch(() => null);
  const res = NextResponse.json({ signedIn: false });
  res.cookies.set(MEMBER_COOKIE, "", { ...memberCookie, maxAge: 0 });
  return res;
}
