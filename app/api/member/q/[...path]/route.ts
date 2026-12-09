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
// Slice 3: publishing, feed, posts, comments, member pages.
ROUTES.GET.push(/^feed$/, new RegExp(`^(published|posts)/${ID}(/comments)?$`), new RegExp(`^members/${ID}$`));
ROUTES.POST.push(
  new RegExp(`^strategies/${ID}/(publish|unpublish)$`),
  /^posts$/,
  new RegExp(`^(posts|published)/${ID}/comments$`),
  new RegExp(`^(posts|comments)/${ID}/(hide|unhide)$`),
);
ROUTES.PATCH.push(new RegExp(`^(posts|comments)/${ID}$`));
ROUTES.DELETE.push(new RegExp(`^(posts|comments)/${ID}$`));
// Slice 2: dataset catalog and backtests.
const DATASET = "([0-9a-f-]{36}|[0-9a-f]{32}|lab-[a-z0-9-]{1,40})";
ROUTES.GET.push(/^datasets$/, new RegExp(`^datasets/${DATASET}$`), new RegExp(`^strategies/${ID}/(data|runs)$`), new RegExp(`^runs/${ID}$`));
ROUTES.POST.push(/^datasets$/, new RegExp(`^strategies/${ID}/(data|runs)$`));
// Slice 4: live paper trading and the leaderboard.
ROUTES.GET.push(/^leaderboard$/, new RegExp(`^strategies/${ID}/live$`), new RegExp(`^live/${ID}$`));
ROUTES.POST.push(new RegExp(`^strategies/${ID}/live$`));
ROUTES.DELETE.push(new RegExp(`^strategies/${ID}/live$`));
// Password: change it (or set one after a code sign-in).
ROUTES.POST.push(/^me\/password$/);
const QUERY = /^\?(cursor=[^&]{1,64}|limit=\d{1,3})(&(cursor=[^&]{1,64}|limit=\d{1,3}))?$/;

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
    const search = req.nextUrl.search;
    const query = search && QUERY.test(search) ? search : "";
    const r = await forward(path + query, { method: req.method, token, body, contentType: req.headers.get("content-type") });
    return new Response(r.text, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return json({ detail: "The TAMID Quant API did not answer in time" }, 502);
  }
}
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
