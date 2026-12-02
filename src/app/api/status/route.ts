import { json } from "@/lib/api";
import { fgaConfigured } from "@/lib/fga";
import { db } from "@/lib/db";
export const GET = () => json({ fgaConfigured: fgaConfigured(), bulkLoaded: db.bulkLoaded, runtimeTuples: db.runtimeTuples.length });
