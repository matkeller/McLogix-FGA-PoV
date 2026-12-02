// Path 1 of 2 for tuple management: BULK LOAD. Simulates the one-time initial
// load of existing CDH relationships into FGA (go-live / disaster recovery).
// Path 2 (runtime) lives in the route handlers under src/app/api.
import { seedTuples } from "./seed";
import { writeTuples } from "./fga";
import { db, audit } from "./db";

export async function bulkLoad(actorId = "svc_cdh_sync") {
  const tuples = seedTuples();
  // Idempotent + batched (<=100/call): safe to re-run, cheap on trial limits.
  await writeTuples(tuples);
  db.bulkLoaded = true;
  audit({ actor: actorId, action: "bulk load", allowed: true, detail: `${tuples.length} tuples from CDH seed`, tupleChange: `+${tuples.length} tuples` });
  return { written: tuples.length };
}

// Demo reset: remove ONLY what runtime calls added (tracked in the ledger), so
// the seeded baseline in FGA stays intact and the next run starts clean.
export async function reset(actorId = "svc_cdh_sync") {
  const removed = db.runtimeTuples.length;
  await writeTuples([], db.runtimeTuples);
  db.runtimeTuples = []; db.credits = []; db.delegations = []; db.restrictions = [];
  audit({ actor: actorId, action: "reset demo state", allowed: true, detail: `removed ${removed} runtime tuples` });
  return { removed };
}
