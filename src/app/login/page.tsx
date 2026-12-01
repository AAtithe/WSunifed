import { redirect } from "next/navigation";
import { getCurrentUser, isDemo } from "@/server/auth";
import { demoPeople, ROLE_LABEL } from "@/server/directory";
import { initials } from "@/lib/format";
import { safeNext } from "@/lib/wsop-sso";
import { LinkForm } from "./LinkForm";
import { demoSignIn } from "./actions";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next, error } = await searchParams;
  const staff = Boolean(process.env.WSOP_SSO_KEYS);

  return (
    <main className="signin">
      <section className="si-art">
        <svg className="bg-lines" viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          {Array.from({ length: 30 }, (_, i) => <line key={i} x1="0" x2="800" y1={i * 30} y2={i * 30} stroke="rgba(140,174,192,.10)" />)}
          <path d="M-20,880 C140,872 220,840 330,846 S530,800 630,806 S760,770 840,750" fill="none" stroke="var(--coral)" strokeWidth="2.5" opacity=".6" />
          <path d="M-20,895 C140,890 230,868 360,866 S560,836 660,832 S780,806 840,796" fill="none" stroke="var(--wsblue)" strokeWidth="1.5" strokeDasharray="6 6" opacity=".5" />
        </svg>
        <img className="wm" src="/brand/ws-wordmark-reversed.svg" alt="Williams, Stanley & Co" />
        <div className="rule" />
        <h1>Numbers that <em>shape</em> your business, not just report on it.</h1>
        <p>Payroll, supplier bills, the weekly flash, the books, VAT and your team at Williams, Stanley & Co. One sign-in, one place, every week.</p>
        <div className="si-products">
          <span>Performance</span><span>Payroll and tronc</span><span>Bills</span><span>Books and close</span><span>Tax</span><span>Documents</span>
        </div>
        <div className="si-card" aria-hidden="true">
          <div className="k">What every Monday looks like</div>
          <div className="row"><span>Sales vs budget</span><b>+4.2%</b></div>
          <div className="row"><span>Labour</span><b>29.8%</b></div>
          <div className="row"><span>Pack delivered</span><b>Day 3</b></div>
        </div>
      </section>

      <section className="si-form">
        <div className="in">
          <img className="mono-mark" src="/brand/ws-monogram.svg" alt="" />
          <h2>Sign in to WS One</h2>
          <p className="lead">We will email you a link. No password to remember.</p>
          {error && <div className="note bad">{error}</div>}
          <LinkForm next={safeNext(next, "")} />

          <div className="or">Williams, Stanley & Co staff</div>
          {staff ? (
            <a className="btn big" href={`/sso/wsop/start?next=${encodeURIComponent(safeNext(next))}`}>
              <img src="/brand/ws-monogram.svg" alt="" /> Sign in with WSOP
            </a>
          ) : (
            <button className="btn big" disabled title="Set WSOP_SSO_KEYS to turn on staff sign-in">Sign in with WSOP</button>
          )}

          {isDemo() && (
            <div className="demo-people">
              <div className="h">Try it as someone at a demonstration group</div>
              {demoPeople().map((p) => (
                <form key={p.email} action={demoSignIn}>
                  <input type="hidden" name="email" value={p.email} />
                  <button className="who"><span className="av">{initials(p.name)}</span><span><b>{p.name}</b><span>{ROLE_LABEL[p.memberships[0].role]}{p.memberships[0].sites ? ", Shoreditch only" : ""}{p.memberships.length > 1 ? `, and ${p.memberships.length - 1} other group` : ""}</span></span></button>
                </form>
              ))}
            </div>
          )}
          <p className="fine">Links work once and last 20 minutes. Sessions end after 12 hours. Williams, Stanley & Co, chartered accountants for hospitality, London.</p>
        </div>
      </section>
    </main>
  );
}
