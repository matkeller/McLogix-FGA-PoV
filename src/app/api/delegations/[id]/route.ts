import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { check, writeTuples, describeCheck } from "@/lib/fga";
import { db, audit } from "@/lib/db";

// DELETE /api/delegations/:id - revoke early (expiry is automatic; revoke is the "now" button).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = actor(req);
  if (isResp(me)) return me;
  const { id } = await params;
  const d = db.delegations.find((x) => x.id === id);
  if (!d) return json({ error: "Not found" }, 404);
  try {
    // STEP 1 - AUTHORIZE: revoker must administer access in that store's scope.
    const q = { user: `user:${me.id}`, relation: "can_administer_access", object: `store:${d.storeId}` };
    if (!(await check(q))) {
      audit({ actor: me.id, action: `revoke ${id}`, allowed: false, detail: "DENIED by FGA", fgaCheck: describeCheck(q) });
      return json({ error: "Forbidden", fgaCheck: describeCheck(q), allowed: false }, 403);
    }
    // STEP 2/3 - remove the tuple first, then the DB row, so a failure never
    // leaves live access with no record of it.
    await writeTuples([], [d.tuple]);
    db.delegations = db.delegations.filter((x) => x.id !== id);
    db.runtimeTuples = db.runtimeTuples.filter((t) => !(t.user === d.tuple.user && t.relation === d.tuple.relation && t.object === d.tuple.object));
    audit({ actor: me.id, action: `revoke ${id}`, allowed: true, detail: "revoked", fgaCheck: describeCheck(q), tupleChange: `- ${d.tuple.user} delegate ${d.tuple.object}` });
    return json({ revoked: id, fgaCheck: describeCheck(q), allowed: true });
  } catch (e) { return failClosed(e); }
}
