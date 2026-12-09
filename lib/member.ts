import "server-only";
import { NextRequest, NextResponse } from "next/server";

// Member session: the API's opaque session token, kept in an HttpOnly cookie and never sent to client code.
export const MEMBER_COOKIE = "tq-member";
export const memberCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 30 * 24 * 60 * 60,
};
export const apiBase = () =>
  (process.env.NEXT_PUBLIC_API_URL || "https://tamid-quant-api.vercel.app").replace(/\/$/, "");

export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  return !origin || new URL(origin).host === req.headers.get("host");
}

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function forward(
  path: string,
  init: { method: string; token?: string; body?: BodyInit; contentType?: string | null },
) {
  const headers: Record<string, string> = {};
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.body && init.contentType) headers["Content-Type"] = init.contentType;
  const r = await fetch(`${apiBase()}/platform/${path}`, {
    method: init.method,
    headers,
    body: init.body,
    cache: "no-store",
    signal: AbortSignal.timeout(295000),
  });
  return { status: r.status, text: await r.text() };
}
