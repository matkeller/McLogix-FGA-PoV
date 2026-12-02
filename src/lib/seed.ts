// =============================================================================
// Seed data = the "CDH" stand-in (ADR-001: CDH is the source of truth for
// user<->store relationships). FGA never invents relationships; it receives a
// projection of this data. Deliberately tiny so the bulk load stays well under
// trial-tenant rate/quantity limits. ALL names are fictional placeholders.
// =============================================================================

export type Tuple = {
  user: string;
  relation: string;
  object: string;
  condition?: { name: string; context: Record<string, unknown> };
};

export type Persona = {
  id: string; // opaque FGA user id (never an email: some users have none)
  name: string;
  title: string;
  isSystem?: boolean; // the CDH sync service; not an FGA user
  note: string;
};

export const personas: Persona[] = [
  { id: "u_alice", name: "Alice", title: "Associate (Acme Gas #1001)", note: "Can see deliveries, cannot request credits" },
  { id: "u_bob", name: "Bob", title: "Shift Lead (Acme Gas #1001)", note: "Can see deliveries, cannot request credits" },
  { id: "u_carol", name: "Carol", title: "Assistant Manager (Acme Gas #1001)", note: "Can request credits; cannot administer access" },
  { id: "u_dave", name: "Dave", title: "General Manager (Acme Gas #1001)", note: "Can request credits and delegate access in own store" },
  { id: "u_erin", name: "Erin", title: "District Manager (Acme North group)", note: "Inherits stores via group" },
  { id: "u_frank", name: "Frank", title: "Corporate (Acme Convenience)", note: "Inherits every Acme store via customer" },
  { id: "u_casey", name: "Casey", title: "BU Corporate (Convenience BU)", note: "Inherits every customer in the business unit" },
  { id: "u_gina", name: "Gina", title: "General Manager (Zeta Grill #3001)", note: "Zeta brand allows GMs" },
  { id: "u_ivy", name: "Ivy", title: "Assistant Manager (Zeta Grill #3001)", note: "Zeta brand policy blocks assistant managers" },
  { id: "svc_cdh_sync", name: "CDH Sync", title: "System: CDH bulk loader", isSystem: true, note: "Service identity for the bulk load / reset" },
];

export const businessUnits = [
  { id: "bu_conv", name: "Convenience" },
  { id: "bu_food", name: "Foodservice" },
];
export const customers = [
  { id: "c_acme", name: "Acme Convenience", buId: "bu_conv" },
  { id: "c_zeta", name: "Zeta Foods", buId: "bu_food" },
];
export const brands = [
  { id: "b_acme_gas", name: "Acme Gas", customerId: "c_acme" },
  { id: "b_acme_express", name: "Acme Express", customerId: "c_acme" },
  { id: "b_zeta_grill", name: "Zeta Grill", customerId: "c_zeta" },
];
export const groups = [
  { id: "g_acme_north", name: "Acme North", customerId: "c_acme" },
  { id: "g_acme_south", name: "Acme South", customerId: "c_acme" },
  { id: "g_zeta_all", name: "Zeta All", customerId: "c_zeta" },
];
export const stores = [
  { id: "s_1001", name: "Acme Gas #1001", customerId: "c_acme", brandId: "b_acme_gas", groupIds: ["g_acme_north"] },
  { id: "s_1002", name: "Acme Gas #1002", customerId: "c_acme", brandId: "b_acme_gas", groupIds: ["g_acme_south"] },
  { id: "s_2001", name: "Acme Express #2001", customerId: "c_acme", brandId: "b_acme_express", groupIds: ["g_acme_north"] },
  { id: "s_3001", name: "Zeta Grill #3001", customerId: "c_zeta", brandId: "b_zeta_grill", groupIds: ["g_zeta_all"] },
  { id: "s_3002", name: "Zeta Grill #3002", customerId: "c_zeta", brandId: "b_zeta_grill", groupIds: ["g_zeta_all"] },
];

// user -> scope assignments, as CDH would report them.
export const assignments: { userId: string; relation: string; objectType: "store" | "group" | "customer" | "business_unit"; objectId: string }[] = [
  { userId: "u_alice", relation: "associate", objectType: "store", objectId: "s_1001" },
  { userId: "u_bob", relation: "shift_lead", objectType: "store", objectId: "s_1001" },
  { userId: "u_carol", relation: "assistant_manager", objectType: "store", objectId: "s_1001" },
  { userId: "u_dave", relation: "general_manager", objectType: "store", objectId: "s_1001" },
  { userId: "u_erin", relation: "district_manager", objectType: "group", objectId: "g_acme_north" },
  { userId: "u_frank", relation: "corporate", objectType: "customer", objectId: "c_acme" },
  { userId: "u_casey", relation: "corporate", objectType: "business_unit", objectId: "bu_conv" },
  { userId: "u_gina", relation: "general_manager", objectType: "store", objectId: "s_3001" },
  { userId: "u_ivy", relation: "assistant_manager", objectType: "store", objectId: "s_3001" },
];

// Brand policy flags that ship with the initial load (RQ-006).
export const initialPolicies = [{ brandId: "b_zeta_grill", flag: "assistant_manager_credits_restricted" }];

/**
 * Project the CDH data into FGA tuples. Why a pure function: the bulk load and
 * the reconciliation check both use it, so "what FGA should contain" has exactly
 * one definition.
 */
export function seedTuples(): Tuple[] {
  const t: Tuple[] = [];
  for (const c of customers) t.push({ user: `business_unit:${c.buId}`, relation: "parent_business_unit", object: `customer:${c.id}` });
  for (const b of brands) t.push({ user: `customer:${b.customerId}`, relation: "parent_customer", object: `brand:${b.id}` });
  for (const g of groups) t.push({ user: `customer:${g.customerId}`, relation: "parent_customer", object: `group:${g.id}` });
  for (const s of stores) {
    t.push({ user: `customer:${s.customerId}`, relation: "parent_customer", object: `store:${s.id}` });
    t.push({ user: `brand:${s.brandId}`, relation: "parent_brand", object: `store:${s.id}` });
    for (const g of s.groupIds) t.push({ user: `group:${g}`, relation: "parent_group", object: `store:${s.id}` });
  }
  for (const a of assignments) t.push({ user: `user:${a.userId}`, relation: a.relation, object: `${a.objectType}:${a.objectId}` });
  for (const p of initialPolicies) t.push({ user: "user:*", relation: p.flag, object: `brand:${p.brandId}` });
  return t;
}
