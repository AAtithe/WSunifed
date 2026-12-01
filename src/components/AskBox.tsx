"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

// The small ask box in the top bar: a question goes to /ask, which answers it.
export function AskBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <>
    {/* Hidden on small screens, where the top bar has no room; Ask is in the menu there. */}
    <form className="askbox" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { router.push("/ask?q=" + encodeURIComponent(q.trim())); setQ(""); } }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask WS One..." aria-label="Ask WS One a question" maxLength={600}
        style={{ height: 36, borderRadius: 9, minWidth: 0, width: 220, background: "var(--bg)" }} />
    </form>
    </>
  );
}
