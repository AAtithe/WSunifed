"use client";
import { useActionState, useEffect, useRef } from "react";
import { reply, startThread, type MsgState } from "./actions";

export function Reply({ thread, subject }: { thread: string; subject: string }) {
  const [state, action, pending] = useActionState<MsgState, FormData>(reply, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state.at, state.ok]);
  return (
    <form ref={ref} action={action}>
      <input type="hidden" name="thread" value={thread} />
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <textarea name="text" rows={2} maxLength={4000} placeholder="Reply..." aria-label={`Reply to ${subject}`} required />
        <button className="btn primary" disabled={pending}>{pending ? "Sending..." : "Send"}</button>
      </div>
      {state.error && <div className="msg err" role="alert">{state.error}</div>}
      {state.ok && <div className="msg ok" role="status">{state.ok}</div>}
    </form>
  );
}

export function NewThread() {
  const [state, action, pending] = useActionState<MsgState, FormData>(startThread, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state.at, state.ok]);
  return (
    <form ref={ref} action={action} id="new">
      <label className="cap" style={{ display: "block", marginBottom: 4 }} htmlFor="subj">Subject</label>
      <input id="subj" name="subject" type="text" maxLength={140} placeholder="For example: a new supplier for Bath" required />
      <label className="cap" style={{ display: "block", margin: "10px 0 4px" }} htmlFor="body">Message</label>
      <textarea id="body" name="text" rows={4} maxLength={4000} required />
      <div className="mactions"><button className="btn primary" disabled={pending}>{pending ? "Sending..." : "Send to your team"}</button></div>
      {state.error && <div className="msg err" role="alert">{state.error}</div>}
      {state.ok && <div className="msg ok" role="status">{state.ok}</div>}
    </form>
  );
}
