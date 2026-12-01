"use client";
import { useState, useTransition } from "react";
import { recordConsent } from "./actions";

export function ConsentButtons({ given }: { given: boolean | null }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const send = (v: boolean) => start(async () => { const r = await recordConsent(v); setErr(r.ok ? null : r.error ?? "That did not go through."); });
  return (
    <div>
      <div className="mactions">
        {given !== true && <button className="btn primary" disabled={pending} onClick={() => send(true)}>Join the peer set</button>}
        {given !== false && <button className={"btn" + (given ? " danger" : "")} disabled={pending} onClick={() => send(false)}>{given ? "Withdraw our figures" : "Not now"}</button>}
      </div>
      {err && <div className="msg err">{err}</div>}
    </div>
  );
}
