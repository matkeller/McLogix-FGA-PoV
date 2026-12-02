import { json, failClosed } from "@/lib/api";
import { readChanges, fgaConfigured } from "@/lib/fga";

// FGA's own change feed: independent evidence of what changed, separate from our app audit table.
export async function GET() {
  if (!fgaConfigured()) return json({ error: "FGA not configured" }, 503);
  try {
    // One call per type keeps the demo's rate-limit footprint small.
    const types = ["store", "credit_request"];
    const all = await Promise.all(types.map((t) => readChanges(t, 15)));
    return json(all.flatMap((r) => r.changes ?? []).map((c) => ({ op: c.operation, ...c.tuple_key, at: c.timestamp })).sort((a, b) => String(b.at).localeCompare(String(a.at))));
  } catch (e) { return failClosed(e); }
}
