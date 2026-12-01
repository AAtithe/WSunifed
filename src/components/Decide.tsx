"use client";
import { useTransition } from "react";
import { decide } from "@/app/(one)/actions";

// A decision button: sends the decision, and the shell shows the house toast. The toast
// lives in the shell because the decided item usually leaves the page as it re-reads.
export const flash = (text: string, ok: boolean) => window.dispatchEvent(new CustomEvent("ws-flash", { detail: { text, ok } }));
export function Decide({ target, decision, label, kind = "primary", confirm, done, note }: {
  target: string; decision: "approved" | "rejected" | "on_hold" | "signed" | "answered"; label: string;
  kind?: "primary" | "plain" | "danger" | "small"; confirm?: string; done: string; note?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <>
      <button
        className={"btn" + (kind === "primary" ? " primary" : kind === "danger" ? " danger" : kind === "small" ? " small" : "")}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const r = await decide(target, decision, note);
            flash(r.ok ? done : r.error ?? "That did not go through.", r.ok);
          });
        }}
      >
        {pending ? "Sending..." : label}
      </button>
    </>
  );
}
