import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sendWeekly } from "@/server/features/briefing";

// The weekly Monday briefing (vercel.json crons). Vercel sends CRON_SECRET as a bearer
// token. An unset secret refuses everything: an unset secret is never an open door.
function authorised(req: Request): boolean {
  const want = process.env.CRON_SECRET;
  if (!want) return false;
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(\S+)\s*$/i);
  if (!m) return false;
  const a = Buffer.from(m[1]), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  const results = await sendWeekly();
  return NextResponse.json({ people: results.length, sent: results.filter((r) => r.sent).length, notSent: results.filter((r) => !r.sent).map((r) => ({ org: r.org, why: r.why })) });
}
