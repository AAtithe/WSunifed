"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ask } from "./actions";
import type { Answer } from "@/server/features/ask-engine";

const PRODUCT: Record<string, string> = { insights: "WS Insights", teampay: "TeamPay", autoap: "Autonomous AP", signal: "Signal", wsop: "WSOP" };

interface Turn { q: string; a: Answer | null }

export function AskThread({ suggested, initial, firstName }: { suggested: string[]; initial: string; firstName: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  function send(question: string) {
    const text = question.trim();
    if (!text || pending) return;
    setQ("");
    setTurns((t) => [...t, { q: text, a: null }]);
    start(async () => {
      const a = await ask(text);
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a } : x)));
    });
  }

  useEffect(() => { if (initial && !asked.current) { asked.current = true; send(initial); } }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns]);

  return (
    <div className="ask">
      {!turns.length && (
        <div className="ask-empty">
          <h2>What would you like to know, {firstName}?</h2>
          <p>Ask about sales, labour, bills, payroll, cash, VAT or the close. Every answer comes from your own figures, and says where.</p>
          <div className="ask-sugg">{suggested.map((s) => <button key={s} className="chip-btn" onClick={() => send(s)}>{s}</button>)}</div>
        </div>
      )}
      <div className="ask-thread" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className="ask-turn">
            <div className="ask-q">{t.q}</div>
            <div className="ask-a">
              {t.a ? (
                <>
                  {t.a.text.split(/\n\n+/).map((para, k) => <p key={k}>{para}</p>)}
                  {t.a.citations.length > 0 && (
                    <div className="ask-cites">
                      {t.a.citations.map((c) => <Link key={c.href + c.label} href={c.href} className="ask-cite"><span>{c.label}</span><em>{PRODUCT[c.product]}</em></Link>)}
                    </div>
                  )}
                  <div className="ask-meta">{t.a.mode === "claude" ? "Answered by Claude from your figures" : "Answered directly from your figures"}{t.a.products.length ? ` · from ${t.a.products.map((p) => PRODUCT[p]).join(", ")}` : ""}</div>
                </>
              ) : <div className="ask-typing"><span /><span /><span /></div>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="ask-box" onSubmit={(e) => { e.preventDefault(); send(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your figures..." aria-label="Your question" maxLength={600} />
        <button className="btn primary" disabled={pending || !q.trim()}>{pending ? "Looking..." : "Ask"}</button>
      </form>
      {turns.length > 0 && <div className="ask-sugg small">{suggested.slice(0, 3).map((s) => <button key={s} className="chip-btn" onClick={() => send(s)} disabled={pending}>{s}</button>)}</div>}
    </div>
  );
}
