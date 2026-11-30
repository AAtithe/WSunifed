// House rules for words and numbers: British dates written "4 Dec 2026", money in
// pounds from integer pence, negatives in brackets, an absent figure is a dash.

export function money(pence: number | null | undefined, opts: { dp?: 0 | 2; brackets?: boolean } = {}): string {
  if (pence === null || pence === undefined || Number.isNaN(pence)) return "–";
  const dp = opts.dp ?? 0;
  const v = Math.abs(pence) / 100;
  const s = "£" + v.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  if (pence < 0) return opts.brackets === false ? "-" + s : `(${s})`;
  return s;
}

export function compact(pence: number): string {
  const v = Math.abs(pence) / 100;
  const s = v >= 1_000_000 ? `£${(v / 1_000_000).toFixed(2)}m` : v >= 10_000 ? `£${(v / 1000).toFixed(1)}k` : `£${Math.round(v).toLocaleString("en-GB")}`;
  return pence < 0 ? `(${s})` : s;
}

export const pct = (n: number, dp = 1) => `${n.toFixed(dp)}%`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const toDate = (iso: string) => new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso);

export function date(iso: string | null | undefined, withYear = true): string {
  if (!iso) return "–";
  const d = toDate(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? " " + d.getUTCFullYear() : ""}`;
}

export const day = (iso: string) => DAYS[toDate(iso).getUTCDay()];
export const shortDay = (iso: string) => DAYS[toDate(iso).getUTCDay()].slice(0, 3);
export const monthShort = (iso: string) => MONTHS[toDate(iso).getUTCMonth()].slice(0, 3);
export const dayNum = (iso: string) => toDate(iso).getUTCDate();

export function daysUntil(iso: string, today: string): number {
  return Math.round((toDate(iso.slice(0, 10)).getTime() - toDate(today).getTime()) / 86_400_000);
}

export function dueWords(iso: string | null, today: string): string {
  if (!iso) return "";
  const n = daysUntil(iso, today);
  if (n < 0) return `${-n} day${n === -1 ? "" : "s"} late`;
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  if (n < 7) return `Due ${day(iso)}`;
  return `Due ${date(iso, false)}`;
}

export const delta = (a: number, b: number) => (b === 0 ? 0 : ((a - b) / Math.abs(b)) * 100);
export const signed = (n: number, dp = 1) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(dp)}%`;
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

// The figures are as at this date; screens compare against it rather than the
// server clock, so the demonstration reads the same on any day.
export const TODAY = "2026-11-30";
