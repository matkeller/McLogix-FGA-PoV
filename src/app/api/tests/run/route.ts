import { NextRequest } from "next/server";
import { json } from "@/lib/api";
import { cases, State } from "@/lib/cases";
import { fgaConfigured } from "@/lib/fga";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// POST /api/tests/run - executes the curated cases through THIS app's own REST
// API so the run exercises the same code path as a real caller (and Postman).
// Sequential + small pause: stays inside trial-tenant rate limits.
export async function POST(req: NextRequest) {
  if (!fgaConfigured()) return json({ error: "FGA not configured" }, 503);
  const origin = new URL(req.url).origin;
  const call = (user: string, method: string, path: string, body?: unknown) =>
    fetch(origin + path, { method, headers: { "content-type": "application/json", "x-demo-user": user }, body: body ? JSON.stringify(body) : undefined });

  await call("svc_cdh_sync", "POST", "/api/admin/bulk-load"); // ensure baseline (idempotent)
  await call("svc_cdh_sync", "POST", "/api/admin/reset");     // clean runtime state

  const state: State = {};
  const results = [];
  for (const c of cases) {
    const path = typeof c.path === "function" ? c.path(state) : c.path;
    const res = await call(c.user, c.method, path, c.body);
    const body: any = await res.json().catch(() => ({}));
    c.capture?.(body, state);
    results.push({ title: c.title, why: c.why, user: c.user, request: `${c.method} ${path}`, expected: c.expect, actual: res.status, pass: res.status === c.expect, fgaCheck: body.fgaCheck, tuples: body.tuplesWritten });
    await sleep(120);
  }
  await call("svc_cdh_sync", "POST", "/api/admin/reset");
  return json({ passed: results.filter((r) => r.pass).length, total: results.length, results });
}
