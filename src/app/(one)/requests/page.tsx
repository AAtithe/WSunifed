import { PageHead, Panel } from "@/components/Bits";
import { requireCap } from "@/server/auth";
import { getPortal } from "@/server/portal";
import { date, initials } from "@/lib/format";

export const metadata = { title: "Messages" };

const PILL = { waiting_on_you: ["Atrisk", "Waiting on you"], open: ["Active", "Open"], resolved: ["Done", "Resolved"] } as const;

export default async function Requests() {
  const user = await requireCap("requests");
  const p = await getPortal(user);
  return (
    <>
      <PageHead title="Messages" sub="Talk to the people who keep your books. Every answer stays here, against the figures it is about." />
      <div className="wrap one">
        <div className="home-grid">
          <div>
            {p.threads.map((t) => (
              <Panel key={t.id} id={t.id} title={t.subject} right={<span className={"pill " + PILL[t.status][0]}>{PILL[t.status][1]}</span>}>
                {t.messages.map((m, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, marginBottom: 14 }}>
                    <span className="acctav" style={{ background: m.side === "WS" ? "var(--navy)" : "var(--coral)", color: m.side === "WS" ? "#fff" : "var(--navy)", width: 32, height: 32 }}>{initials(m.from)}</span>
                    <div><div style={{ fontSize: 12.5 }}><b style={{ color: "var(--navy)" }}>{m.from}</b> <span className="dash">· {date(m.at)}</span></div><div style={{ lineHeight: 1.6, marginTop: 2 }}>{m.text}</div></div>
                  </div>
                ))}
                {t.status !== "resolved" && (
                  <form style={{ display: "flex", gap: 8 }}>
                    <input type="text" placeholder="Reply..." aria-label={`Reply to ${t.subject}`} />
                    <button className="btn primary" type="button" disabled title="Replies send once WSOP messaging is connected">Send</button>
                  </form>
                )}
              </Panel>
            ))}
          </div>
          <Panel title="Your team" sub="Write to any of them directly">
            {p.org.team.map((m) => (
              <div key={m.email} className="person" style={{ marginBottom: 8 }}>
                <span className="av">{m.initials}</span>
                <span style={{ minWidth: 0 }}><div className="nm">{m.name}</div><div className="rl">{m.role}</div><a href={`mailto:${m.email}`} style={{ fontSize: 12 }}>{m.email}</a></span>
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </>
  );
}
