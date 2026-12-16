import { From, PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { isConfigured } from "@/server/connectors/http";
import { threadsFor } from "@/server/features/messages";
import { getPortal } from "@/server/portal";
import { AS_AT } from "@/server/portal/demo";
import { date, initials } from "@/lib/format";
import { NewThread, Reply } from "./Forms";

export const metadata = { title: "Messages" };

const PILL = { waiting_on_you: ["Atrisk", "Waiting on you"], open: ["Active", "With your team"], resolved: ["Done", "Resolved"] } as const;

export default async function Requests() {
  const user = await requireCap("requests");
  const p = await getPortal(user);
  const { threads, error } = await threadsFor(user, p);
  const canWrite = user.side === "CLIENT" || user.staffAccess === "write";
  const live = isConfigured("wsop");
  return (
    <>
      <PageHead title="Messages" sub="Talk to the people who keep your books. Every message is kept, against the figures it is about." />
      <div className="wrap one">
        {error && <div className="note bad">WSOP did not answer: {error} Messages you write here are still kept and will reach your team.</div>}
        <div className="home-grid">
          <div>
            {threads.length === 0 && <div className="allclear"><b>No conversations yet.</b>Write to your team on the right.</div>}
            {threads.map((t) => (
              <Panel key={t.id} id={t.id} title={t.subject} right={<span className={"pill " + PILL[t.status][0]}>{PILL[t.status][1]}</span>}>
                {t.messages.map((m, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, marginBottom: 14 }}>
                    <span className="acctav" style={{ background: m.side === "WS" ? "var(--navy)" : "var(--coral)", color: m.side === "WS" ? "#fff" : "var(--navy)", width: 32, height: 32 }}>{initials(m.from)}</span>
                    <div style={{ minWidth: 0 }}><div style={{ fontSize: 12.5 }}><b style={{ color: "var(--navy)" }}>{m.from}</b> <span className="dash">· {date(m.at)} {m.at.length > 10 ? m.at.slice(11, 16) : ""}</span></div><div style={{ lineHeight: 1.6, marginTop: 2, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</div></div>
                  </div>
                ))}
                {canWrite && <Reply thread={t.id} subject={t.subject} />}
              </Panel>
            ))}
          </div>
          <div>
            {canWrite && (
              <Panel title="Write to your team" sub={`It goes to ${p.org.team[0].name} and stays here with the reply`}>
                <NewThread />
              </Panel>
            )}
            <Panel title="Your team" sub="Or write to any of them directly" right={<From source={{ product: "wsop", live, asAt: live ? new Date().toISOString() : AS_AT }} />}>
              {p.org.team.map((m) => (
                <div key={m.email} className="person" style={{ marginBottom: 8 }}>
                  <span className="av">{m.initials}</span>
                  <span style={{ minWidth: 0 }}><div className="nm">{m.name}</div><div className="rl">{m.role}</div><a href={`mailto:${m.email}`} style={{ fontSize: 12 }}>{m.email}</a></span>
                </div>
              ))}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
