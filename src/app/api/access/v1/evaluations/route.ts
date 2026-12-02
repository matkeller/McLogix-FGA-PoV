import { NextRequest } from "next/server";
import { json, failClosed } from "@/lib/api";
import { batchCheck, fgaConfigured } from "@/lib/fga";

// Batch form of the AuthZEN evaluation (one FGA BatchCheck round trip).
export async function POST(req: NextRequest) {
  if (!fgaConfigured()) return json({ error: "FGA not configured" }, 503);
  const b = await req.json().catch(() => null);
  const evals: any[] = b?.evaluations;
  if (!Array.isArray(evals) || !evals.length || evals.length > 50) return json({ error: "evaluations[1..50] required" }, 400);
  const dflt = { subject: b.subject, resource: b.resource, action: b.action };
  const merged = evals.map((e) => ({ ...dflt, ...e }));
  if (merged.some((e) => !e.subject?.id || !e.action?.name || !e.resource?.id)) return json({ error: "each evaluation needs subject, action, resource" }, 400);
  try {
    const r = await batchCheck(merged.map((e) => ({ user: `${e.subject.type ?? "user"}:${e.subject.id}`, relation: e.action.name, object: `${e.resource.type}:${e.resource.id}` })));
    return json({ evaluations: r.map((decision) => ({ decision })) });
  } catch (e) { return failClosed(e); }
}
