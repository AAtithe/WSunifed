"use client";
import { useState, useTransition } from "react";
import { sendToMe } from "./actions";

export function SendButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <span>
      <button className="btn ghost" disabled={pending} onClick={() => start(async () => setMsg(await sendToMe()))}>{pending ? "Sending..." : "Send it to me"}</button>
      {msg && <span className={"msg " + (msg.ok ? "ok" : "err")} style={{ color: "#fff", marginLeft: 10 }} role="status">{msg.message}</span>}
    </span>
  );
}
