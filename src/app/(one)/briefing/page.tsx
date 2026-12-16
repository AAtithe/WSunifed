import { headers } from "next/headers";
import { PageHead, Panel } from "@/components/Bits";
import { requireUser } from "@/server/auth";
import { store } from "@/server/store";
import { briefingFor } from "@/server/features/briefing";
import { date } from "@/lib/format";
import { SendButton } from "./SendButton";

export const metadata = { title: "Monday briefing" };

export default async function BriefingPage() {
  const user = await requireUser();
  const h = await headers();
  const base = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const b = await briefingFor(user, base);
  const sent = (await store().events<{ subject: string; sent: boolean; why: string | null }>({ orgId: user.orgId, kinds: ["briefing"], key: user.email, limit: 5 }));
  return (
    <>
      <PageHead title="Monday briefing" sub="The email you get at 7am every Monday: last week in three lines and what needs you, with one button each">
        <SendButton />
      </PageHead>
      <div className="wrap one">
        <div className="home-grid">
          <Panel title={b.subject} sub={`Preview for ${user.name}, as it will arrive`} pad={false}>
            <iframe title="Monday briefing preview" srcDoc={b.html} sandbox="allow-popups allow-popups-to-escape-sandbox" style={{ width: "100%", height: 980, border: 0, display: "block", background: "var(--bg)" }} />
          </Panel>
          <div>
            <Panel title="How it works">
              <p style={{ marginTop: 0, lineHeight: 1.6 }}>Each person gets their own view: a general manager sees their site, the payroll manager sees pay, the owner sees the group.</p>
              <p style={{ lineHeight: 1.6 }}>A pay run or tronc can be approved from the email. The button opens a page showing exactly what is being approved, works once and lasts 48 hours. Everything else opens WS One.</p>
              <p className="cap" style={{ marginBottom: 0 }}>Sent at 06:31 UTC on Mondays. Reply to the email to stop it.</p>
            </Panel>
            <Panel title="Sent to you" pad={false}>
              {sent.length ? (
                <table><tbody>{sent.map((e) => <tr key={e.id}><td>{date(e.at)} {e.at.slice(11, 16)}</td><td>{e.data.sent ? <span className="pill Done">Sent</span> : <span className="pill Unscheduled" title={e.data.why ?? ""}>Not sent</span>}</td></tr>)}</tbody></table>
              ) : <div className="emptyrow">None yet.</div>}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
