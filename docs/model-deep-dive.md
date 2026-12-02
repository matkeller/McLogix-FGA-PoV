# Model deep dive

Source: `fga/model.fga` (commented), offline tests: `fga/tests.fga.yaml`.

## Shape
`business_unit -> customer -> (brand, group, store) -> credit_request`. Stores point UP at their parents; access flows DOWN
through tuple-to-userset (`corporate from parent_customer`). Adding a store = 3 parent tuples, zero user tuples.

| Requirement | Modeled by |
|---|---|
| RQ-001/002 credits, manage-only MVP | `store#can_manage_credits` |
| A-005 credits != delivery visibility | separate `can_view_delivery` (wider) |
| RQ-004 persona catalog | persona relations + `credit_persona` / `can_view_delivery` definitions |
| RQ-005 store/group/corporate/BU scope | parent relations, `corporate`, `district_manager from parent_group` |
| RQ-003 delegation, expiry, hierarchy | `delegate` with `not_expired` condition; `can_grant_credits = can_administer_access and can_manage_credits` |
| RQ-006 customer/brand rules | `credits_blocked` (customer/brand/store), brand flag `assistant_manager_credits_restricted` |
| RQ-008 / ADR-007 abstraction | AuthZEN-style facade + single `lib/fga.ts` |

## Design decisions and trade-offs
- **Restriction wins.** FGA has no deny; `but not is_blocked` gives explicit deny semantics. Trade-off: a block hides the grant
  rather than removing it, so lifting a block restores access. Intended (and tested).
- **Wildcard `user:*` as a flag.** Brand policy flags and "block everyone" are wildcard tuples. Cheap and readable, but
  wildcards cannot be used in `ListUsers` expansion; fine here because we only Check/ListObjects.
- **Policy as named switches, not new personas.** Customer variation is a small set of governed flags on brands
  (`assistant_manager_credits_restricted`). Adding a new flag = model change + review, which is the guardrail against persona sprawl (RQ-006).
- **Delegation expiry in a condition.** Correct even if cleanup lags. Cost: callers must pass `current_time`; our server injects it
  so a client can't extend its own window. Delegation hours are capped at 720.
- **No chaining.** `can_administer_access` excludes `delegate`; `can_grant_credits` also requires the grantor to hold the capability.
- **Groups are many-to-many with stores** so legacy customer groupings map 1:1 without restructuring. Group-to-group nesting is intentionally NOT modeled (avoids cycles); flatten legacy hierarchies at load time.
- **Opaque ids.** `user:u_<id>`; never emails.
- **Per-resource tuples only for credit_request**, enough to show per-object decisions without exploding tuple count.

## Edge cases to know
1. Store moves brands: delete old `parent_brand`, write new in ONE Write call so there is no window with wrong policy.
2. Persona demoted/removed in CDH: delete the assignment tuple; reconciliation (bulk load is idempotent; diff via Read) catches drift.
3. Delegate to someone already eligible: harmless; both paths grant.
4. Blocked user who is also corporate: still blocked (tested).
5. Clock skew: expiry compares server-supplied `current_time` to grant time; use one server clock.
6. FGA outage: all handlers fail CLOSED (503, no DB change).
7. DB/FGA split-brain: runtime handlers authorize -> DB -> FGA and compensate the DB row if the FGA write fails; production should use an outbox.
8. Model changes: models are immutable; publish new version, run tests, then flip `FGA_MODEL_ID`. Never auto-use "latest".
9. Per-write limit (100 tuples) and trial rate limits: loader batches and the SDK retries 429s.
10. Persona matrix is a placeholder until McLane supplies the real security matrix.

## Not modeled (by design)
Read-only/granular credit rights (post-MVP), approval workflows and ServiceNow handoff (workflow, not authorization),
customer-managed group editing UI, real OIDC login.
