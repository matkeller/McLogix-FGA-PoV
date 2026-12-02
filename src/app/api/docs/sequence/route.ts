import { readFile } from "node:fs/promises";
import path from "node:path";
import { json } from "@/lib/api";

// Single source of truth: the diagrams live in docs/sequence.md (readable on
// GitHub) and are served here for the on-demand modal in the UI.
export async function GET() {
  const md = await readFile(path.join(process.cwd(), "docs", "sequence.md"), "utf8");
  const diagrams = [...md.matchAll(/^##\s+(.+)\n+```mermaid\n([\s\S]*?)```/gm)].map((m) => ({ title: m[1].trim(), source: m[2].trim() }));
  return json(diagrams);
}
