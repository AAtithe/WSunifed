"use client";
import { useActionState } from "react";
import { requestLink, type LinkState } from "./actions";

export function LinkForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(requestLink, {});
  if (state.sent)
    return (
      <div className="sent" role="status">
        <b>Check your inbox.</b> If {state.email} has a WS One account, a sign-in link is on its way. It works once and lasts 20 minutes.
        {state.devLink && <div className="devlink">Not emailed in this environment. <a href={state.devLink}>Open the link</a>.</div>}
      </div>
    );
  return (
    <form action={action}>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email">Work email</label>
      <input id="email" name="email" type="email" autoComplete="email" required placeholder="you@yourgroup.co.uk" autoFocus />
      <button className="btn primary big" disabled={pending}>{pending ? "Sending..." : "Email me a sign-in link"}</button>
      {state.error && <div className="msg err" role="alert">{state.error}</div>}
    </form>
  );
}
