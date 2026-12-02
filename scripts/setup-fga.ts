import "./env";
import { readFileSync } from "node:fs";
import { OpenFgaClient, CredentialsMethod } from "@openfga/sdk";
import { transformer } from "@openfga/syntax-transformer";

// One-time (and per model change) setup: publish fga/model.fga as a NEW immutable
// model version and print its id. Models are immutable in FGA; apps pin the id
// (FGA_MODEL_ID) so a publish never changes live decisions until you opt in.
const need = ["FGA_API_URL", "FGA_CLIENT_ID", "FGA_CLIENT_SECRET"];
const miss = need.filter((k) => !process.env[k]);
if (miss.length) { console.error(`Missing ${miss.join(", ")} in .env.local`); process.exit(1); }

const base = {
  apiUrl: process.env.FGA_API_URL!,
  credentials: { method: CredentialsMethod.ClientCredentials, config: {
    apiTokenIssuer: process.env.FGA_API_TOKEN_ISSUER ?? "auth.fga.dev",
    apiAudience: process.env.FGA_API_AUDIENCE ?? "https://api.us1.fga.dev/",
    clientId: process.env.FGA_CLIENT_ID!, clientSecret: process.env.FGA_CLIENT_SECRET! } },
} as const;

async function main() {
  let storeId = process.env.FGA_STORE_ID;
  if (!storeId) {
    const c = new OpenFgaClient(base);
    storeId = (await c.createStore({ name: "mclane360-credits-pov" })).id!;
    console.log(`Created store. Put in .env.local:  FGA_STORE_ID=${storeId}`);
  }
  const c = new OpenFgaClient({ ...base, storeId });
  const model = transformer.transformDSLToJSONObject(readFileSync("fga/model.fga", "utf8"));
  const r = await c.writeAuthorizationModel(model as any);
  console.log(`Published model. Put in .env.local:  FGA_MODEL_ID=${r.authorization_model_id}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
