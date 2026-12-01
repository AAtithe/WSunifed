import QRCode from "qrcode";
import { PageHead, Panel } from "@/components/Bits";
import { mfaRequired, requireUser } from "@/server/auth";
import { DECIDING, ROLE_LABEL } from "@/server/directory";
import { store } from "@/server/store";
import { otpauthUri } from "@/server/totp";
import { date } from "@/lib/format";
import { Enrol, Verify } from "./MfaForms";

export const metadata = { title: "Security" };

export default async function Security() {
  const user = await requireUser();
  const rec = await store().mfaGet(user.email);
  const decides = DECIDING.some((c) => user.caps.has(c));
  async function qr(secret: string) {
    "use server";
    return QRCode.toString(otpauthUri(secret, user.email), { type: "svg", margin: 1, color: { dark: "#003359", light: "#ffffff" } });
  }
  const signins = (await store().events({ orgId: user.orgId, kinds: ["signin", "mfa"], limit: 200 })).filter((e) => e.actor?.email === user.email).slice(0, 8);
  return (
    <>
      <PageHead title="Security" sub="How you sign in, and the second step that protects approvals and signatures" />
      <div className="wrap one">
        <div className="two">
          <Panel title="Authenticator" sub={decides ? "Your role approves or signs, so this protects your group's money and filings" : "Optional for your role"}>
            {rec ? (
              <>
                <p style={{ marginTop: 0 }}>Set up on {date(rec.enrolledAt)}. {rec.recovery.length} recovery code{rec.recovery.length === 1 ? "" : "s"} left.</p>
                {user.mfaVerified ? <div className="note" style={{ borderLeftColor: "var(--green)" }}><b>Confirmed for this session.</b> You can approve and sign until you sign out or 12 hours pass.</div> : <Verify />}
              </>
            ) : <Enrol qr={qr} />}
            {mfaRequired() && decides && !rec && <div className="note warn" style={{ marginTop: 14 }}>Approvals and signatures stay closed until your authenticator is set up.</div>}
            {!mfaRequired() && <p className="cap" style={{ marginTop: 14 }}>In this demonstration the second step is optional. For clients it is required for every role that approves or signs.</p>}
          </Panel>
          <Panel title="You" pad={false}>
            <table><tbody>
              <tr><td>Name</td><td><b>{user.name}</b></td></tr>
              <tr><td>Email</td><td>{user.email}</td></tr>
              <tr><td>Signs in with</td><td>{user.side === "WS" ? "WSOP" : "An emailed link, no password"}</td></tr>
              {user.orgs.map((o) => <tr key={o.id}><td>{o.name}</td><td>{ROLE_LABEL[o.role]}</td></tr>)}
            </tbody></table>
            <div className="panel-b" style={{ borderTop: "1px solid var(--line)" }}>
              <div className="dsec"><h4>Recent sign-ins and confirmations</h4></div>
              {signins.length ? signins.map((e) => <div key={e.id} className="cap" style={{ margin: "2px 0" }}>{date(e.at)} {e.at.slice(11, 16)} · {e.kind === "signin" ? "Signed in" : e.key === "verified" ? "Confirmed with authenticator" : e.key === "enrolled" ? "Set up authenticator" : "A code was refused"}</div>) : <div className="cap">None recorded yet.</div>}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
