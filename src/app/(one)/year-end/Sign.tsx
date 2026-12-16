"use client";
import { useTransition } from "react";
import { decide } from "@/app/(one)/actions";
import { flash } from "@/components/Decide";

// A director's approval: sent with the fingerprint of the figures it was given against,
// so the record shows exactly what was approved, and a change to the figures lapses it.
export function Sign({ target, figures, label, confirm, done }: { target: string; figures: string; label: string; confirm: string; done: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn primary" disabled={pending} onClick={() => {
      if (!window.confirm(confirm)) return;
      start(async () => {
        const r = await decide(target, "signed", "figures:" + figures);
        flash(r.ok ? done : r.error ?? "That did not go through.", r.ok);
      });
    }}>{pending ? "Sending..." : label}</button>
  );
}
