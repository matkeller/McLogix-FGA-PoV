import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { check, writeTuples, describeCheck } from "@/lib/fga";
import { db, audit } from "@/lib/db";
import { brands, stores } from "@/lib/seed";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = actor(req);
  if (isResp(me)) return me;
  const { id } = await params;
  const r = db.restrictions.find((x) => x.id === id);
  if (!r) return json({ error: "Not found" }, 404);
  const customerId = r.scopeType === "customer" ? r.scopeId : r.scopeType === "brand" ? brands.find((x) => x.id === r.scopeId)!.customerId : stores.find((x) => x.id === r.scopeId)!.customerId;
  try {
    // Same authority as creating it: lifting a restriction is as sensitive as setting one.
    const q = r.scopeType === "store"
      ? { user: `user:${me.id}`, relation: "can_administer_access", object: `store:${r.scopeId}` }
      : { user: `user:${me.id}`, relation: "corporate", object: `customer:${customerId}` };
    if (!(await check(q))) {
      audit({ actor: me.id, action: `lift ${id}`, allowed: false, detail: "DENIED by FGA", fgaCheck: describeCheck(q) });
      return json({ error: "Forbidden", fgaCheck: describeCheck(q), allowed: false }, 403);
    }
    await writeTuples([], [r.tuple]);
    db.restrictions = db.restrictions.filter((x) => x.id !== id);
    db.runtimeTuples = db.runtimeTuples.filter((t) => !(t.user === r.tuple.user && t.relation === r.tuple.relation && t.object === r.tuple.object));
    audit({ actor: me.id, action: `lift ${id}`, allowed: true, detail: "restriction removed", fgaCheck: describeCheck(q), tupleChange: `- ${r.tuple.user} ${r.tuple.relation} ${r.tuple.object}` });
    return json({ lifted: id, fgaCheck: describeCheck(q), allowed: true });
  } catch (e) { return failClosed(e); }
}
