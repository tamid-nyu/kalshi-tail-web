import { NextRequest } from "next/server";
import { forward, json, sameOrigin } from "../../../../../lib/member";
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ detail: "Same-origin requests required" }, 403);
  const text = await req.text();
  if (text.length > 512) return json({ detail: "Invalid request" }, 400);
  const r = await forward("auth/code", { method: "POST", body: text, contentType: "application/json" });
  return new Response(r.text, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
