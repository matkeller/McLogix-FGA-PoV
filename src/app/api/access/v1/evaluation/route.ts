import { NextRequest } from "next/server";
import { json, failClosed } from "@/lib/api";
import { check, fgaConfigured } from "@/lib/fga";

// AuthZEN-style PDP facade (RQ-008 / ADR-007). Applications ask "can subject do
// action on resource?" and never learn FGA's vocabulary; swapping the engine
// later only changes this layer.   action.name == FGA relation.
export async function POST(req: NextRequest) {
  if (!fgaConfigured()) return json({ error: "FGA not configured" }, 503);
  const b = await req.json().catch(() => null);
  if (!b?.subject?.id || !b?.action?.name || !b?.resource?.id) return json({ error: "subject, action, resource required" }, 400);
  try {
    const decision = await check({ user: `${b.subject.type ?? "user"}:${b.subject.id}`, relation: b.action.name, object: `${b.resource.type}:${b.resource.id}` });
    return json({ decision });
  } catch (e) { return failClosed(e); }
}
