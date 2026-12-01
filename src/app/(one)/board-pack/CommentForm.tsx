"use client";
import { useActionState } from "react";
import { comment, type CommentState } from "./actions";

export function CommentForm({ section }: { section: string }) {
  const [state, action, pending] = useActionState<CommentState, FormData>(comment, {});
  return (
    <form action={action} key={state.n ?? 0}>
      <input type="hidden" name="section" value={section} />
      <div style={{ display: "flex", gap: 8 }}>
        <input type="text" name="text" maxLength={2000} placeholder="Add a comment or a question for the meeting" aria-label="Comment" required />
        <button className="btn" disabled={pending}>{pending ? "Adding..." : "Comment"}</button>
      </div>
      {state.error && <div className="msg err">{state.error}</div>}
    </form>
  );
}
