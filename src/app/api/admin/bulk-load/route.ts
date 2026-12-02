import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { bulkLoad } from "@/lib/bulk";

// POST /api/admin/bulk-load - only the CDH sync service identity may call it.
// (Service identities are authenticated machine clients, not FGA users.)
export async function POST(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  if (!me.isSystem) return json({ error: "Forbidden: bulk load is restricted to the CDH sync service" }, 403);
  try { return json(await bulkLoad(me.id)); } catch (e) { return failClosed(e); }
}
