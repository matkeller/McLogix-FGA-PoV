import { NextRequest, NextResponse } from "next/server";
import { personas, Persona } from "./seed";
import { fgaConfigured } from "./fga";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

/**
 * Simulated login. The persona picker sends X-Demo-User. In production this is
 * the verified Okta OIDC subject (an opaque, immutable id - never an email).
 * AUTHENTICATION is simulated here; AUTHORIZATION is real and always goes to FGA.
 */
export function actor(req: NextRequest): Persona | NextResponse {
  const id = req.headers.get("x-demo-user");
  const p = personas.find((x) => x.id === id);
  if (!p) return json({ error: "Unknown or missing X-Demo-User header" }, 401);
  if (!fgaConfigured()) return json({ error: "FGA not configured. Copy .env.example to .env.local and run npm run fga:setup" }, 503);
  return p;
}
export const isResp = (x: unknown): x is NextResponse => x instanceof NextResponse;

/** FGA/transport failures fail CLOSED: no decision => no access. */
export function failClosed(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return json({ error: "Authorization service unavailable; request denied", detail: msg }, 503);
}
