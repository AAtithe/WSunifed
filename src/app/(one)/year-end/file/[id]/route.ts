import { getCurrentUser } from "@/server/auth";
import { store } from "@/server/store";

// A year-end document, for someone in the group it belongs to. The store is read by the
// person's own group, so another group's file is simply not found.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (!user.caps.has("yearend")) return new Response("Not part of your role.", { status: 403 });
  const f = await store().getFile(user.orgId, (await ctx.params).id);
  if (!f || f.purpose !== "yearend") return new Response("Not found.", { status: 404 });
  return new Response(new Uint8Array(f.bytes), {
    headers: {
      "Content-Type": f.type,
      "Content-Disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`,
      "Content-Length": String(f.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
