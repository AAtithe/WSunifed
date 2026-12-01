import { redirect } from "next/navigation";
import { consumeLoginLink, startClientSession } from "@/server/auth";
import { safeNext } from "@/lib/wsop-sso";

export const metadata = { title: "Sign in" };

// A confirm page that signs in on POST, never on GET, so a mail scanner that opens
// the link cannot spend it (the deal room's rule).
async function complete(form: FormData) {
  "use server";
  const r = await consumeLoginLink(String(form.get("token") ?? ""));
  if (!r) redirect("/login?error=" + encodeURIComponent("That link has expired or has been used. Ask for a new one."));
  await startClientSession(r.email);
  redirect(safeNext(r.next));
}

export default async function Callback({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main className="signin" style={{ gridTemplateColumns: "1fr" }}>
      <section className="si-form" style={{ alignItems: "center" }}>
        <div className="in" style={{ textAlign: "center" }}>
          <img className="mono-mark" src="/brand/ws-monogram.svg" alt="Williams, Stanley & Co" />
          <h2>Welcome back</h2>
          <p className="lead">Press continue to open WS One.</p>
          <form action={complete}>
            <input type="hidden" name="token" value={token ?? ""} />
            <button className="btn primary big">Continue to WS One</button>
          </form>
        </div>
      </section>
    </main>
  );
}
