import { NextRequest } from "next/server";
import { MEMBER_COOKIE, forward, json, sameOrigin } from "../../../../../lib/member";
export const runtime = "nodejs";
export const maxDuration = 300;

const ID = "[0-9a-f-]{36}";
const ROUTES: Record<string, RegExp[]> = {
  GET: [/^me$/, /^me\/tokens$/, /^interface$/, /^strategies$/, new RegExp(`^strategies/${ID}(/(source|versions))?$`)],
  POST: [/^me\/tokens$/, /^strategies$/, new RegExp(`^strategies/${ID}/write$`)],
  PATCH: [new RegExp(`^strategies/${ID}$`)],
  DELETE: [new RegExp(`^me/tokens/${ID}$`)],
};

async function proxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const token = req.cookies.get(MEMBER_COOKIE)?.value;
  if (!token) return json({ detail: "Sign in as a TAMID member" }, 401);
  if (req.method !== "GET" && !sameOrigin(req)) return json({ detail: "Same-origin requests required" }, 403);
  const path = (await context.params).path.join("/");
  if (!(ROUTES[req.method] || []).some((r) => r.test(path))) return json({ detail: "Not found" }, 404);
  const length = Number(req.headers.get("content-length") || 0);
  if (length > 4_200_000) return json({ detail: "One-pagers must be smaller than 4 MB" }, 413);
  try {
    const body = req.method === "GET" || req.method === "DELETE" ? undefined : await req.arrayBuffer();
    const r = await forward(path, { method: req.method, token, body, contentType: req.headers.get("content-type") });
    return new Response(r.text, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return json({ detail: "The TAMID Quant API did not answer in time" }, 502);
  }
}
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
