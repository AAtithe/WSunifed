import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { keepFile, UPLOAD_LIMIT } from "@/server/features/intake";
import { canSendYearEnd, yearEndFor } from "@/server/features/yearend";

// A document for a year-end request. Checked on the server whatever the page allowed:
// the person, the request, the size and what the bytes actually are.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, message: "Your session has ended. Sign in again." }, { status: 401 });
  if (!canSendYearEnd(user)) return NextResponse.json({ ok: false, message: "Your role cannot send year-end documents." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > UPLOAD_LIMIT + 64 * 1024) return NextResponse.json({ ok: false, message: "The limit is 15 MB." }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const ref = String(form?.get("ref") ?? "");
  const y = await yearEndFor(user.orgId);
  const item = y.requests.find((r) => r.key === ref);
  if (!item) return NextResponse.json({ ok: false, message: "That is not one of the documents asked for." }, { status: 400 });
  if (item.state === "accepted") return NextResponse.json({ ok: false, message: "That document has already been accepted." }, { status: 409 });
  if (!(file instanceof File)) return NextResponse.json({ ok: false, message: "Choose a file first." }, { status: 400 });
  const r = await keepFile(user, "yearend", ref, { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });
  if (!r.ok) return NextResponse.json({ ok: false, message: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, message: `${r.file.name} sent for ${item.title.toLowerCase()}. ${y.source.live ? "" : "Your accountant will see it in the year-end file."}`.trim() });
}
