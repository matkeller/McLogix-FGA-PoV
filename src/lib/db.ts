// In-memory "CDH + app" database. A globalThis singleton so Next dev hot
// reloads and separate route bundles share ONE instance. State is lost on
// restart by design (PoV); FGA holds the authorization projection.
import { Tuple, stores, assignments, initialPolicies } from "./seed";

export type Credit = { id: string; storeId: string; requestedBy: string; amount: number; reason: string; createdAt: string };
export type Delegation = { id: string; storeId: string; grantedBy: string; delegateId: string; grantTime: string; durationSec: number; tuple: Tuple };
export type Restriction = { id: string; scopeType: "customer" | "brand" | "store"; scopeId: string; target: string; createdBy: string; tuple: Tuple };
export type AuditEntry = { at: string; actor: string; action: string; allowed: boolean; detail: string; fgaCheck?: string; tupleChange?: string };

type DB = {
  credits: Credit[]; delegations: Delegation[]; restrictions: Restriction[]; audit: AuditEntry[];
  // Ledger of tuples written at RUNTIME so "reset" can undo them precisely.
  runtimeTuples: Tuple[]; seq: number; bulkLoaded: boolean;
};

const g = globalThis as unknown as { __db?: DB };
export const db: DB = (g.__db ??= { credits: [], delegations: [], restrictions: [], audit: [], runtimeTuples: [], seq: 1, bulkLoaded: false });

export const nextId = (p: string) => `${p}_${db.seq++}`;
export const audit = (e: Omit<AuditEntry, "at">) => { db.audit.unshift({ at: new Date().toISOString(), ...e }); db.audit.length = Math.min(db.audit.length, 200); };
export const storeById = (id: string) => stores.find((s) => s.id === id);
export { stores, assignments, initialPolicies };
