import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { check, batchCheck, writeTuples, describeCheck } from "@/lib/fga";
import { db, audit, nextId, storeById } from "@/lib/db";
import type { Tuple } from "@/lib/seed";

// GET /api/credits - only credits the caller may view (per-resource decision).
export async function GET(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  try {
    const allowed = await batchCheck(db.credits.map((c) => ({ user: `user:${me.id}`, relation: "can_view", object: `credit_request:${c.id}` })));
    return json(db.credits.filter((_, i) => allowed[i]));
  } catch (e) { return failClosed(e); }
}

// POST /api/credits  { storeId, amount, reason }
export async function POST(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  const body = await req.json().catch(() => ({}));
  const store = storeById(body.storeId);
  if (!store || !(body.amount > 0)) return json({ error: "storeId and a positive amount are required" }, 400);

  try {
    // STEP 1 - AUTHORIZE. The caller asked to create a credit request on this
    // store. Ask FGA the single question that matters; the app holds no role logic.
    const q = { user: `user:${me.id}`, relation: "can_manage_credits", object: `store:${store.id}` };
    const allowed = await check(q);
    if (!allowed) {
      audit({ actor: me.id, action: `create credit on ${store.id}`, allowed: false, detail: "DENIED by FGA", fgaCheck: describeCheck(q) });
      return json({ error: "Forbidden: you are not authorized to request credits for this store", fgaCheck: describeCheck(q), allowed: false }, 403);
    }

    // STEP 2 - ALLOWED -> update the local database (system of record for the request).
    const credit = { id: nextId("cr"), storeId: store.id, requestedBy: me.id, amount: body.amount, reason: body.reason ?? "", createdAt: new Date().toISOString() };
    db.credits.push(credit);

    // STEP 3 - mirror the new resource into FGA so per-resource checks work
    // (requester can view own request; store managers can view all of them).
    const tuples: Tuple[] = [
      { user: `store:${store.id}`, relation: "parent_store", object: `credit_request:${credit.id}` },
      { user: `user:${me.id}`, relation: "requester", object: `credit_request:${credit.id}` },
    ];
    try { await writeTuples(tuples); } catch (e) {
      // DB and FGA are two systems: compensate rather than leave an unreadable row.
      db.credits.pop();
      throw e;
    }
    db.runtimeTuples.push(...tuples);
    audit({ actor: me.id, action: `create credit ${credit.id} on ${store.id}`, allowed: true, detail: "created", fgaCheck: describeCheck(q), tupleChange: tuples.map((t) => `+ ${t.user} ${t.relation} ${t.object}`).join(" | ") });
    return json({ credit, fgaCheck: describeCheck(q), allowed: true, tuplesWritten: tuples }, 201);
  } catch (e) { return failClosed(e); }
}
