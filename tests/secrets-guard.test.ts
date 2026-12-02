// Guards that keep FGA credentials out of git. Runs offline in CI and locally.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const SKIP = new Set(["node_modules", ".next", ".git"]);
function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) {
    if (SKIP.has(f)) continue;
    const p = path.join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

describe("secret safety", () => {
  it(".gitignore blocks env files but allows .env.example", () => {
    const gi = readFileSync(path.join(root, ".gitignore"), "utf8");
    expect(gi).toMatch(/^\.env$/m);
    expect(gi).toMatch(/^\.env\.\*$/m);
    expect(gi).toMatch(/^!\.env\.example$/m);
  });

  it(".env.example contains no secret values", () => {
    const lines = readFileSync(path.join(root, ".env.example"), "utf8").split("\n");
    for (const k of ["FGA_CLIENT_ID", "FGA_CLIENT_SECRET", "FGA_STORE_ID", "FGA_MODEL_ID"]) {
      expect(lines.find((l) => l.startsWith(k + "="))).toBe(k + "=");
    }
  });

  it("no env file is tracked by git (when in a git repo)", () => {
    if (!existsSync(path.join(root, ".git"))) return;
    const tracked = execSync("git ls-files", { cwd: root }).toString().split("\n");
    expect(tracked.filter((f) => /(^|\/)\.env(\..*)?$/.test(f) && !f.endsWith(".env.example"))).toEqual([]);
  });

  it("no hard-coded client secrets or tokens in source", () => {
    // FGA client secrets are long random strings; flag assignments of long literals.
    const re = /(client_?secret|api_?token|authorization)["']?\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}["']/i;
    const hits = walk(root).filter((f) => /\.(ts|tsx|js|mjs|json|md|yaml|yml)$/.test(f) && !f.endsWith("package-lock.json") && !f.endsWith("secrets-guard.test.ts"))
      .filter((f) => re.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
