// =============================================================================
// The ONLY module that talks to Okta FGA. Everything else goes through here, so:
//  - the pinned authorization_model_id is applied in one place (best practice:
//    pin the model so a new model version never changes decisions silently),
//  - rate-limit retry/backoff is configured once (trial tenants have low limits),
//  - swapping to another PDP later (ADR-007) touches one file.
// =============================================================================
import { OpenFgaClient, CredentialsMethod, ClientWriteRequestOnDuplicateWrites, ClientWriteRequestOnMissingDeletes } from "@openfga/sdk";
import type { Tuple } from "./seed";

const required = ["FGA_API_URL", "FGA_STORE_ID", "FGA_MODEL_ID", "FGA_CLIENT_ID", "FGA_CLIENT_SECRET"] as const;

export function fgaConfigured(): boolean {
  return required.every((k) => !!process.env[k]);
}

let _client: OpenFgaClient | undefined;
export function client(): OpenFgaClient {
  if (_client) return _client;
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`Missing env vars: ${missing.join(", ")} (see .env.example)`);
  _client = new OpenFgaClient({
    apiUrl: process.env.FGA_API_URL!,
    storeId: process.env.FGA_STORE_ID!,
    authorizationModelId: process.env.FGA_MODEL_ID!,
    credentials: {
      method: CredentialsMethod.ClientCredentials,
      config: {
        apiTokenIssuer: process.env.FGA_API_TOKEN_ISSUER ?? "auth.fga.dev",
        apiAudience: process.env.FGA_API_AUDIENCE ?? "https://api.us1.fga.dev/",
        clientId: process.env.FGA_CLIENT_ID!,
        clientSecret: process.env.FGA_CLIENT_SECRET!,
      },
    },
    // Trial tenants return 429 when limits are hit; let the SDK back off.
    retryParams: { maxRetry: 4, minWaitInMs: 300 },
  });
  return _client;
}

export type CheckInput = { user: string; relation: string; object: string };
export const describeCheck = (c: CheckInput) => `check(${c.user}, ${c.relation}, ${c.object})`;

// The delegation condition needs "now". It is supplied by the SERVER at check
// time (never by the caller) so a client cannot extend its own delegation.
const ctx = () => ({ current_time: new Date().toISOString() });

export async function check(c: CheckInput): Promise<boolean> {
  const r = await client().check({ ...c, context: ctx() });
  return r.allowed === true;
}

/** One round trip for many checks (best practice: BatchCheck over N Checks). */
export async function batchCheck(cs: CheckInput[]): Promise<boolean[]> {
  if (!cs.length) return [];
  const r = await client().batchCheck({
    checks: cs.map((c, i) => ({ ...c, context: ctx(), correlationId: String(i) })),
  });
  const out: boolean[] = new Array(cs.length).fill(false);
  for (const [id, v] of Object.entries(r.result ?? {})) out[Number(id)] = v.allowed === true; // missing/error => deny (fail closed)
  return out;
}

/** "Which stores can this user see?" - ListObjects, never a DB scan + N checks. */
export async function listObjects(user: string, relation: string, type: string): Promise<string[]> {
  const r = await client().listObjects({ user, relation, type, context: ctx() });
  return r.objects ?? [];
}

// Idempotent writes: duplicates / missing deletes are ignored so retries and
// re-runs of the bulk load are safe.
const idem = {
  conflict: {
    onDuplicateWrites: ClientWriteRequestOnDuplicateWrites.Ignore,
    onMissingDeletes: ClientWriteRequestOnMissingDeletes.Ignore,
  },
};
const MAX_PER_WRITE = 100; // FGA limit per Write call

export async function writeTuples(writes: Tuple[], deletes: Tuple[] = []): Promise<void> {
  for (let i = 0; i < Math.max(writes.length, deletes.length); i += MAX_PER_WRITE) {
    const w = writes.slice(i, i + MAX_PER_WRITE);
    const d = deletes.slice(i, i + MAX_PER_WRITE).map(({ user, relation, object }) => ({ user, relation, object }));
    if (!w.length && !d.length) continue;
    await client().write({ writes: w.length ? w : undefined, deletes: d.length ? d : undefined }, idem);
  }
}

// ReadChanges is per object type; callers pick the types they want to audit.
export async function readChanges(type: string, pageSize = 25) {
  return client().readChanges({ type }, { pageSize });
}
