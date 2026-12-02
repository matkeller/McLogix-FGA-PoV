import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { check, writeTuples, describeCheck } from "@/lib/fga";
import { db, audit, nextId } from "@/lib/db";
import { brands, stores } from "@/lib/seed";
import type { Tuple } from "@/lib/seed";

export const GET = () => json(db.restrictions);

// POST /api/restrictions { scopeType: customer|brand|store, scopeId, target: "*"|userId }
//                     or { scopeType: "brand", scopeId, policy: "assistant_manager_credits_restricted" }
// Customer/brand-specific rules (RQ-006). A restriction ALWAYS wins over grants.
export async function POST(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  const b = await req.json().catch(() => ({}));
  const { scopeType, scopeId } = b as { scopeType: "customer" | "brand" | "store"; scopeId: string };
  const brand = brands.find((x) => x.id === scopeId);
  const store = stores.find((x) => x.id === scopeId);
  const customerId = scopeType === "customer" ? scopeId : scopeType === "brand" ? brand?.customerId : store?.customerId;
  if (!["customer", "brand", "store"].includes(scopeType) || !customerId || (scopeType === "brand" && !brand) || (scopeType === "store" && !store)) return json({ error: "valid scopeType and scopeId required" }, 400);

  const relation = b.policy ?? "credits_blocked";
  if (b.policy && (b.policy !== "assistant_manager_credits_restricted" || scopeType !== "brand")) return json({ error: "policy is only supported on brands" }, 400);
  const target = b.policy ? "user:*" : b.target === "*" ? "user:*" : `user:${b.target}`;

  try {
    // STEP 1 - AUTHORIZE. Customer/brand rules are a customer-corporate decision;
    // store-level blocks may also be set by the store's admins.
    const q = scopeType === "store"
      ? { user: `user:${me.id}`, relation: "can_administer_access", object: `store:${scopeId}` }
      : { user: `user:${me.id}`, relation: "corporate", object: `customer:${customerId}` };
    if (!(await check(q))) {
      audit({ actor: me.id, action: `restrict ${scopeType}:${scopeId}`, allowed: false, detail: "DENIED by FGA", fgaCheck: describeCheck(q) });
      return json({ error: "Forbidden: only corporate (or store admins for a store) may set restrictions", fgaCheck: describeCheck(q), allowed: false }, 403);
    }
    // STEP 2 - local DB, STEP 3 - FGA tuple.
    const tuple: Tuple = { user: target, relation, object: `${scopeType}:${scopeId}` };
    const r = { id: nextId("rs"), scopeType, scopeId, target: b.policy ?? target, createdBy: me.id, tuple };
    db.restrictions.push(r);
    try { await writeTuples([tuple]); } catch (e) { db.restrictions.pop(); throw e; }
    db.runtimeTuples.push(tuple);
    audit({ actor: me.id, action: `restrict ${scopeType}:${scopeId} (${relation} ${target})`, allowed: true, detail: "restriction added", fgaCheck: describeCheck(q), tupleChange: `+ ${tuple.user} ${tuple.relation} ${tuple.object}` });
    return json({ restriction: r, fgaCheck: describeCheck(q), allowed: true, tuplesWritten: [tuple] }, 201);
  } catch (e) { return failClosed(e); }
}
