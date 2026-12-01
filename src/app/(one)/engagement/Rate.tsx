"use client";
import { useActionState, useState } from "react";
import { rate, type RateState } from "./actions";

const WORDS = ["", "Poor", "Below what we expect", "Fine", "Good", "Excellent"];

export function Rate({ pack, title }: { pack: string; title: string }) {
  const [score, setScore] = useState(0);
  const [state, action, pending] = useActionState<RateState, FormData>(rate, {});
  if (state.ok) return <div className="sent" role="status">{state.ok}</div>;
  return (
    <form action={action} id="rate">
      <input type="hidden" name="pack" value={pack} />
      <input type="hidden" name="score" value={score || ""} />
      <div className="cap" style={{ marginBottom: 8 }}>How was the {title.toLowerCase()}?</div>
      <div className="stars" role="radiogroup" aria-label="Score out of 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={score === n} aria-label={`${n}, ${WORDS[n]}`} className={n <= score ? "on" : ""} onClick={() => setScore(n)}>{n}</button>
        ))}
        <span className="cap" style={{ margin: "0 0 0 10px" }}>{score ? WORDS[score] : "Choose a score"}</span>
      </div>
      {score > 0 && (
        <>
          <textarea name="comment" rows={3} maxLength={1000} placeholder={score <= 3 ? "What should we have done differently?" : "Anything to keep doing, or add? (optional)"} style={{ marginTop: 10 }} />
          <div className="mactions"><button className="btn primary" disabled={pending}>{pending ? "Sending..." : "Send"}</button></div>
        </>
      )}
      {state.error && <div className="msg err">{state.error}</div>}
    </form>
  );
}
