import { NextResponse } from "next/server";
import { chooseOrg } from "@/server/auth";

// From the Ctrl K palette: switch group, then go home.
export async function GET(req: Request, ctx: { params: Promise<{ orgId: string }> }) {
  await chooseOrg((await ctx.params).orgId);
  return NextResponse.redirect(new URL("/", req.url), { status: 303 });
}
