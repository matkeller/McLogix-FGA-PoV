import "./env";
import { bulkLoad } from "../src/lib/bulk";

// Wrapped in main(): the project is CommonJS for tsx, so no top-level await.
async function main() {
  console.log("Bulk loading CDH seed into FGA...");
  console.log(await bulkLoad());
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
