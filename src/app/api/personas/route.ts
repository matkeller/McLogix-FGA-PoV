import { personas } from "@/lib/seed";
import { json } from "@/lib/api";
export const GET = () => json(personas);
