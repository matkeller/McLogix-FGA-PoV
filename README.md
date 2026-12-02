# McLane360 Customer Credits - Okta FGA Proof of Value

Localhost Next.js app + REST API + in-memory DB demonstrating Okta Fine Grained Authorization:
feature-level credits permission, store/group/brand/customer/business-unit scope, delegated admin with expiry,
and customer-specific restrictions (restriction wins).

> All data is fictional. Personas are a **placeholder catalog** until McLane's security matrix is supplied.

## What's here
| Path | Purpose |
|---|---|
| `fga/model.fga` | The FGA model, commented with the WHY |
| `fga/tests.fga.yaml` | Offline model tests (no tenant calls) |
| `src/app/api/**` | REST API; each mutating handler documents authorize -> DB -> tuple -> audit |
| `src/lib/fga.ts` | Only module calling FGA (pinned model, retries, fail-closed) |
| `src/lib/bulk.ts`, `scripts/` | Path 1: bulk load. Path 2 is the runtime API |
| `postman/` | Collection + environment (no secrets) |
| `docs/` | architecture, sequence diagrams, model deep dive |

## Setup
1. `npm install`
2. In the Okta FGA dashboard create a store and an authorized client (client credentials). Copy `.env.example` to `.env.local` and fill in
   `FGA_API_URL`, `FGA_CLIENT_ID`, `FGA_CLIENT_SECRET` (and `FGA_STORE_ID` if you created one).
3. `npm run model:validate && npm run model:test` (offline, free)
4. `npm run fga:setup` -> prints `FGA_STORE_ID` / `FGA_MODEL_ID`; add them to `.env.local`
5. `npm run fga:bulk-load` (or use the "Bulk load" button as **CDH Sync**)
6. `npm run dev` -> http://localhost:3100

## Using the app
Pick a persona top-right. **Stores & Credits** shows what FGA allows; try a forbidden store to see a denial.
**Delegation & Restrictions** exercises runtime tuple writes. **Test Runner** executes ~28 good/bad cases through the real API.
**Show sequence diagram** (header) renders `docs/sequence.md` on demand. **Audit** shows our audit log beside FGA's ReadChanges feed.
State resets with the "Reset runtime state" button (as CDH Sync) or on restart.

## Tests
- `npm run model:test` - offline FGA model tests
- `npm test` - secret-safety guards
- Test Runner tab / Postman collection (run folders in order) - live end-to-end

## Secret safety
`.gitignore` blocks `.env*` except `.env.example`. `tests/secrets-guard.test.ts` fails if an env file is tracked, `.env.example`
holds values, or secret-like literals appear in source. `npm run hooks:install` (after `git init`) adds a pre-commit hook.
Rotate any credential you ever paste into a chat or commit.

## Rate limits (trial tenant)
Tiny seed (~45 tuples, one Write call), BatchCheck/ListObjects instead of N Checks, sequential test runner with 120 ms pauses,
SDK retry on 429. Run the full Test Runner sparingly (~30 requests, ~60-80 FGA calls).

## Best-practice checklist
- Pinned authorization model id; models immutable and tested before publishing
- Relationships over per-user permissions; parents inherit down
- Separate capability for money-impacting action; explicit restriction that wins
- Time-boxed delegation via conditions; no delegation chaining; grant only what you hold
- Opaque user ids; idempotent batched writes; fail closed; one FGA module; AuthZEN-style facade
- Audit locally and via ReadChanges
