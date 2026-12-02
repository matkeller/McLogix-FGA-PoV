import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { check, writeTuples, describeCheck } from "@/lib/fga";
import { db, audit, nextId, storeById } from "@/lib/db";
import { personas } from "@/lib/seed";
import type { Tuple } from "@/lib/seed";

export const GET = () => json(db.delegations);

// POST /api/delegations { storeId, delegateId, hours }
// Delegated administration (RQ-003): a store admin gives a colleague temporary
// credits access without McLane in the loop.
export async function POST(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  const b = await req.json().catch(() => ({}));
  const store = storeById(b.storeId);
  const target = personas.find((p) => p.id === b.delegateId && !p.isSystem);
  const hours = Number(b.hours ?? 1);
  if (!store || !target || !(hours > 0 && hours <= 24 * 30)) return json({ error: "storeId, delegateId and hours (0-720] required" }, 400);

  try {
    // STEP 1 - AUTHORIZE. The caller asked to delegate credits access on this
    // store. can_grant_credits = administer access AND hold the capability
    // ("grant only what you have"). Delegates fail this, so no chaining.
    const q = { user: `user:${me.id}`, relation: "can_grant_credits", object: `store:${store.id}` };
    if (!(await check(q))) {
      audit({ actor: me.id, action: `delegate ${store.id} -> ${target.id}`, allowed: false, detail: "DENIED by FGA", fgaCheck: describeCheck(q) });
      return json({ error: "Forbidden: you cannot delegate credits access in this scope", fgaCheck: describeCheck(q), allowed: false }, 403);
    }

    // STEP 2 - ALLOWED -> record the delegation in the local database.
    const grantTime = new Date().toISOString();
    const tuple: Tuple = {
      user: `user:${target.id}`, relation: "delegate", object: `store:${store.id}`,
      // Expiry lives IN the tuple's condition: no cleanup job needed for correctness.
      condition: { name: "not_expired", context: { grant_time: grantTime, grant_duration: `${Math.round(hours * 3600)}s` } },
    };
    const d = { id: nextId("dg"), storeId: store.id, grantedBy: me.id, delegateId: target.id, grantTime, durationSec: Math.round(hours * 3600), tuple };
    db.delegations.push(d);

    // STEP 3 - write the matching FGA tuple (compensate the DB row on failure).
    try { await writeTuples([tuple]); } catch (e) { db.delegations.pop(); throw e; }
    db.runtimeTuples.push(tuple);
    audit({ actor: me.id, action: `delegate ${store.id} -> ${target.id} (${hours}h)`, allowed: true, detail: "delegated", fgaCheck: describeCheck(q), tupleChange: `+ ${tuple.user} delegate ${tuple.object} [not_expired ${hours}h]` });
    return json({ delegation: d, fgaCheck: describeCheck(q), allowed: true, tuplesWritten: [tuple] }, 201);
  } catch (e) { return failClosed(e); }
}
