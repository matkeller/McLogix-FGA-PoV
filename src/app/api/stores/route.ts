import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { listObjects, batchCheck } from "@/lib/fga";
import { stores } from "@/lib/seed";

// GET /api/stores - "which stores can I see, and what may I do there?"
// WHY ListObjects: FGA computes the visible set from relationships (including
// inherited group/customer/BU scope). We never scan our DB and Check each row.
// WHY BatchCheck second: one round trip answers the per-store button states.
export async function GET(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  try {
    const visible = (await listObjects(`user:${me.id}`, "can_view_delivery", "store")).map((o) => o.split(":")[1]);
    const rows = stores.filter((s) => visible.includes(s.id));
    const checks = rows.flatMap((s) => [
      { user: `user:${me.id}`, relation: "can_manage_credits", object: `store:${s.id}` },
      { user: `user:${me.id}`, relation: "can_grant_credits", object: `store:${s.id}` },
    ]);
    const res = await batchCheck(checks);
    return json(rows.map((s, i) => ({ ...s, canViewDelivery: true, canManageCredits: res[i * 2], canGrantCredits: res[i * 2 + 1] })));
  } catch (e) { return failClosed(e); }
}
