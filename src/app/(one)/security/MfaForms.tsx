"use client";
import { useActionState, useState } from "react";
import { confirmEnrol, startEnrol, verify, type MfaState } from "./actions";

export function Enrol({ qr }: { qr: (secret: string) => Promise<string> }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [svg, setSvg] = useState<string>("");
  const [state, action, pending] = useActionState<MfaState, FormData>(confirmEnrol, {});
  if (state.recovery)
    return (
      <div>
        <div className="sent"><b>{state.ok}</b> Keep these recovery codes somewhere safe. Each works once if you lose your phone. They will not be shown again.</div>
        <div className="codes">{state.recovery.map((c) => <code key={c}>{c}</code>)}</div>
      </div>
    );
  if (!secret)
    return <button className="btn primary" onClick={async () => { const r = await startEnrol(); if ("secret" in r) { setSecret(r.secret); setSvg(await qr(r.secret)); } }}>Set up an authenticator</button>;
  return (
    <div className="enrol">
      <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <div>
        <ol className="cap" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Open Microsoft Authenticator, Google Authenticator or 1Password.</li>
          <li>Scan the code, or type this key: <code>{secret.replace(/(.{4})/g, "$1 ").trim()}</code></li>
          <li>Enter the six-digit code it shows.</li>
        </ol>
        <form action={action} className="toolbar">
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="123456" style={{ maxWidth: 140 }} required />
          <button className="btn primary" disabled={pending}>Confirm</button>
        </form>
        {state.error && <div className="msg err">{state.error}</div>}
      </div>
    </div>
  );
}

export function Verify() {
  const [state, action, pending] = useActionState<MfaState, FormData>(verify, {});
  return (
    <form action={action}>
      <div className="toolbar">
        <input name="code" autoComplete="one-time-code" placeholder="Six-digit code or a recovery code" style={{ maxWidth: 280 }} required />
        <button className="btn primary" disabled={pending}>Confirm it is me</button>
      </div>
      {state.error && <div className="msg err">{state.error}</div>}
      {state.ok && <div className="msg ok">{state.ok}</div>}
    </form>
  );
}
