import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { receiveBill, UPLOAD_LIMIT } from "@/server/features/intake";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, message: "Your session has ended. Sign in again." }, { status: 401 });
  if (Number(req.headers.get("content-length") ?? 0) > UPLOAD_LIMIT + 64 * 1024) return NextResponse.json({ ok: false, message: "The limit is 15 MB." }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, message: "Choose a file first." }, { status: 400 });
  const r = await receiveBill(user, { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) });
  return NextResponse.json({ ok: r.ok, message: r.message }, { status: r.ok ? 200 : 400 });
}
