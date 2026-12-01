"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { flash } from "@/components/Decide";

// Sends one file to a WS One upload route and re-reads the page. Used for year-end
// documents and for bills.
export function Upload({ action, fields = {}, accept, label, compact = false }: { action: string; fields?: Record<string, string>; accept: string; label: string; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

  async function send(file: File | undefined) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { flash(`That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 15 MB.`, false); return; }
    setBusy(true);
    const body = new FormData();
    body.append("file", file);
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    const r = await fetch(action, { method: "POST", body }).then((x) => x.json()).catch(() => ({ ok: false, message: "That did not upload. Try again." }));
    setBusy(false);
    if (input.current) input.current.value = "";
    flash(r.message, r.ok);
    if (r.ok) router.refresh();
  }

  if (compact)
    return (
      <>
        <input ref={input} type="file" accept={accept} hidden onChange={(e) => send(e.target.files?.[0])} />
        <button className="btn small" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading..." : label}</button>
      </>
    );
  return (
    <div className={"drop" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files[0]); }}>
      <input ref={input} type="file" accept={accept} hidden onChange={(e) => send(e.target.files?.[0])} />
      <div className="drop-t">{busy ? "Uploading..." : "Drop a bill here"}</div>
      <div className="cap" style={{ margin: "2px 0 10px" }}>A PDF or a photo, up to 15 MB</div>
      <button className="btn primary" disabled={busy} onClick={() => input.current?.click()}>{label}</button>
    </div>
  );
}

export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  return <button className="btn small" onClick={async () => { await navigator.clipboard?.writeText(text).catch(() => null); flash("Copied.", true); }}>{label}</button>;
}
