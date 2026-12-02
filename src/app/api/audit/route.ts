import { db } from "@/lib/db";
import { json } from "@/lib/api";
export const GET = () => json(db.audit);
