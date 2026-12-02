import { NextRequest } from "next/server";
import { actor, isResp, json, failClosed } from "@/lib/api";
import { reset } from "@/lib/bulk";

export async function POST(req: NextRequest) {
  const me = actor(req);
  if (isResp(me)) return me;
  if (!me.isSystem) return json({ error: "Forbidden: reset is restricted to the CDH sync service" }, 403);
  try { return json(await reset(me.id)); } catch (e) { return failClosed(e); }
}
