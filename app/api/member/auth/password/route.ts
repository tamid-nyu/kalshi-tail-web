import { NextRequest, NextResponse } from "next/server";
import { MEMBER_COOKIE, forward, json, memberCookie, sameOrigin } from "../../../../../lib/member";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ detail: "Same-origin requests required" }, 403);
  const text = await req.text();
  if (text.length > 1024) return json({ detail: "Invalid request" }, 400);
  const r = await forward("auth/password", { method: "POST", body: text, contentType: "application/json" });
  if (r.status !== 200)
    return new Response(r.text, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const { token, member, must_change } = JSON.parse(r.text);
  const res = NextResponse.json({ member, must_change }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(MEMBER_COOKIE, token, memberCookie);
  return res;
}
