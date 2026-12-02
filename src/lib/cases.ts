// Curated good (expect allow) and bad (expect deny) test cases that run through
// the REAL REST API as different personas. Each has a WHY so the run doubles
// as a lesson in how FGA reached the decision. Order matters: later steps
// build on earlier ones (e.g. delegate, use, revoke, use again).
export type State = { delegationId?: string; restrictionId?: string };
export type Case = {
  title: string; why: string; user: string; method: "GET" | "POST" | "DELETE";
  path: string | ((s: State) => string); body?: unknown; expect: number;
  capture?: (res: any, s: State) => void;
};

const credit = (storeId: string) => ({ storeId, amount: 42.5, reason: "Short-shipped case of item 1234" });

export const cases: Case[] = [
  { title: "GM requests a credit in own store", why: "general_manager on store => credit_persona => can_manage_credits", user: "u_dave", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 201 },
  { title: "Associate requests a credit (BAD)", why: "Associates may VIEW delivery but have no credits persona (A-005: separate permission)", user: "u_alice", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 403 },
  { title: "Shift lead requests a credit (BAD)", why: "shift_lead is view-only in the placeholder catalog", user: "u_bob", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 403 },
  { title: "Assistant manager requests a credit (Acme)", why: "Acme brand has no assistant-manager restriction", user: "u_carol", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 201 },
  { title: "Assistant manager at Zeta Grill (BAD)", why: "Brand policy flag assistant_manager_credits_restricted removes eligibility (RQ-006)", user: "u_ivy", method: "POST", path: "/api/credits", body: credit("s_3001"), expect: 403 },
  { title: "GM at Zeta Grill requests a credit", why: "Same brand policy does not affect GMs", user: "u_gina", method: "POST", path: "/api/credits", body: credit("s_3001"), expect: 201 },
  { title: "District manager in a store inherited via group", why: "district_manager on group g_acme_north + store parent_group tuple", user: "u_erin", method: "POST", path: "/api/credits", body: credit("s_2001"), expect: 201 },
  { title: "District manager outside own group (BAD)", why: "Group scope does not reach s_1002 (Acme South)", user: "u_erin", method: "POST", path: "/api/credits", body: credit("s_1002"), expect: 403 },
  { title: "Corporate user across customer stores", why: "corporate on customer c_acme covers every Acme store with zero per-store tuples", user: "u_frank", method: "POST", path: "/api/credits", body: credit("s_1002"), expect: 201 },
  { title: "Corporate user at another customer (BAD)", why: "Customer boundary: Acme corporate has nothing at Zeta", user: "u_frank", method: "POST", path: "/api/credits", body: credit("s_3002"), expect: 403 },
  { title: "BU corporate across customers in the BU", why: "business_unit -> customer -> store inheritance", user: "u_casey", method: "POST", path: "/api/credits", body: credit("s_2001"), expect: 201 },
  { title: "BU corporate outside own BU (BAD)", why: "Casey owns Convenience only; Zeta is Foodservice", user: "u_casey", method: "POST", path: "/api/credits", body: credit("s_3001"), expect: 403 },
  { title: "Assistant manager tries to delegate (BAD)", why: "can_grant_credits needs can_administer_access; assistant managers are not admins", user: "u_carol", method: "POST", path: "/api/delegations", body: { storeId: "s_1001", delegateId: "u_alice", hours: 1 }, expect: 403 },
  { title: "GM delegates in a store they don't run (BAD)", why: "Delegated admins act only inside their own scope", user: "u_dave", method: "POST", path: "/api/delegations", body: { storeId: "s_3001", delegateId: "u_alice", hours: 1 }, expect: 403 },
  { title: "GM delegates credits to an associate for 1h", why: "can_grant_credits ok; writes a delegate tuple with a not_expired condition", user: "u_dave", method: "POST", path: "/api/delegations", body: { storeId: "s_1001", delegateId: "u_alice", hours: 1 }, expect: 201, capture: (r, s) => { s.delegationId = r.delegation?.id; } },
  { title: "Delegate now requests a credit", why: "delegate tuple is live (condition true) => can_manage_credits", user: "u_alice", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 201 },
  { title: "Delegate tries to re-delegate (BAD)", why: "delegates are excluded from can_administer_access: no privilege chaining", user: "u_alice", method: "POST", path: "/api/delegations", body: { storeId: "s_1001", delegateId: "u_bob", hours: 1 }, expect: 403 },
  { title: "GM revokes the delegation", why: "can_administer_access; tuple deleted", user: "u_dave", method: "DELETE", path: (s) => `/api/delegations/${s.delegationId}`, expect: 200 },
  { title: "Former delegate requests a credit (BAD)", why: "tuple gone => back to view-only", user: "u_alice", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 403 },
  { title: "Associate sets a brand restriction (BAD)", why: "Only customer corporate may restrict a brand", user: "u_alice", method: "POST", path: "/api/restrictions", body: { scopeType: "brand", scopeId: "b_acme_express", target: "*" }, expect: 403 },
  { title: "Corporate blocks credits for brand Acme Express", why: "credits_blocked user:* on brand => restriction (RQ-006)", user: "u_frank", method: "POST", path: "/api/restrictions", body: { scopeType: "brand", scopeId: "b_acme_express", target: "*" }, expect: 201, capture: (r, s) => { s.restrictionId = r.restriction?.id; } },
  { title: "District manager is now blocked (BAD)", why: "RESTRICTION WINS: `but not is_blocked` overrides the group grant", user: "u_erin", method: "POST", path: "/api/credits", body: credit("s_2001"), expect: 403 },
  { title: "Even corporate is blocked by the restriction (BAD)", why: "Restriction wins over every persona, including the one who set it", user: "u_frank", method: "POST", path: "/api/credits", body: credit("s_2001"), expect: 403 },
  { title: "Other Acme Express-free stores unaffected", why: "Block is scoped to the brand: s_1001 is Acme Gas", user: "u_erin", method: "POST", path: "/api/credits", body: credit("s_1001"), expect: 201 },
  { title: "Corporate lifts the restriction", why: "Tuple deleted; inherited access returns", user: "u_frank", method: "DELETE", path: (s) => `/api/restrictions/${s.restrictionId}`, expect: 200 },
  { title: "District manager works again", why: "Grant was never removed, only masked", user: "u_erin", method: "POST", path: "/api/credits", body: credit("s_2001"), expect: 201 },
  { title: "Unknown user header (BAD)", why: "No identity => 401 before FGA is even asked", user: "u_nobody", method: "GET", path: "/api/stores", expect: 401 },
];
