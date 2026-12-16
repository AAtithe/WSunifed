import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { CurrentUser } from "../auth";
import type { Capability } from "../directory";
import { actionsFor } from "../portal";
import type { Portal, ProductKey } from "../portal/types";
import { PRODUCTS } from "../portal/products";
import { date, delta, money, pct, signed } from "@/lib/format";

// Ask WS One. Every answer comes from tools that read the person's own portal, which
// getPortal has already trimmed to their role and sites; each tool checks the capability
// again and refuses what the role does not hold. With ANTHROPIC_API_KEY set, Claude picks
// the tools and writes the answer; without it, a keyword answerer runs the same tools, so
// the demonstration works offline and every figure has one source either way.

export interface Citation { label: string; href: string; product: ProductKey }
export interface ToolResult { text: string; data?: unknown; citations: Citation[]; refused?: boolean }
export interface Answer { text: string; citations: Citation[]; products: ProductKey[]; mode: "claude" | "offline" }

interface ToolDef {
  name: string;
  description: string;
  cap: Capability | null;
  input: Record<string, { type: "string" | "integer"; description: string }>;
  run(p: Portal, user: CurrentUser, args: Record<string, unknown>): ToolResult;
}

const cite = (label: string, href: string, product: ProductKey): Citation => ({ label, href, product });
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ");
const siteFrom = (p: Portal, q: unknown) => {
  const t = norm(String(q ?? ""));
  return t ? p.org.sites.find((s) => norm(s.name).split(" ").some((w) => w.length > 3 && t.includes(w))) ?? null : null;
};

export const TOOLS: ToolDef[] = [
  {
    name: "sales_by_site", cap: "performance",
    description: "Last week's sales, budget, last year, gross profit %, labour %, prime cost %, covers and spend a head by site, with the twelve-week group trend. Optionally one site.",
    input: { site: { type: "string", description: "A site name, or empty for every site" } },
    run(p, _u, a) {
      const one = siteFrom(p, a.site);
      const rows = p.performance.sites.filter((s) => !one || s.siteId === one.id);
      if (!rows.length) return { text: "No site figures are available.", citations: [] };
      const name = (id: string) => p.org.sites.find((s) => s.id === id)?.name ?? id;
      const lines = rows.map((s) => `${name(s.siteId)}: sales ${money(s.sales)} (${signed(delta(s.sales, s.budget))} on budget, ${signed(delta(s.sales, s.lastYear))} on last year), GP ${pct(s.gpPct)}, labour ${pct(s.labourPct)}, prime cost ${pct(s.primeCostPct)}, ${s.covers.toLocaleString("en-GB")} covers at ${money(s.spendPerHead, { dp: 2 })} a head`);
      const t = p.performance.trend;
      const tail = !one && t.length ? ` Group sales for the week ending ${date(p.performance.weekEnding)}: ${money(t[t.length - 1].sales)} against a budget of ${money(t[t.length - 1].budget)}.` : "";
      return { text: `Week ending ${date(p.performance.weekEnding)}. ${lines.join(". ")}.${tail}`, data: rows, citations: [cite(one ? `${one.name} performance` : "Performance", one ? `/performance?site=${one.id}` : "/performance", "insights")] };
    },
  },
  {
    name: "profit_and_loss", cap: "performance",
    description: "Last week's group profit and loss against budget: turnover, cost of sales, gross profit, labour, controllable and non-controllable costs, EBITDA, plus the accountant's commentary.",
    input: {},
    run(p) {
      if (!p.performance.pl.length) return { text: "The group profit and loss is not part of your role.", citations: [], refused: true };
      const lines = p.performance.pl.map((l) => `${l.line} ${money(l.actual)} against ${money(l.budget)}`);
      return { text: `${lines.join("; ")}. Commentary: ${p.performance.commentary.join(" ")}`, citations: [cite("Profit and loss", "/performance", "insights")] };
    },
  },
  {
    name: "bills", cap: "bills",
    description: "Supplier bills, optionally for one supplier or status (pending, approved, rejected, on_hold, posted), with totals, due dates and any flags; also the next payment run and spend by the biggest suppliers over 30 days.",
    input: { supplier: { type: "string", description: "Part of a supplier name, or empty" }, status: { type: "string", description: "pending, approved, rejected, on_hold, posted, or empty" } },
    run(p, _u, a) {
      const s = norm(String(a.supplier ?? "")).trim(), st = String(a.status ?? "").trim();
      const items = p.bills.items.filter((b) => (!s || norm(b.supplier).includes(s)) && (!st || b.status === st));
      const spend = p.bills.topSuppliers.filter((x) => s && norm(x.name).includes(s));
      if (!items.length && !spend.length) return { text: s ? `No bills from a supplier matching "${a.supplier}" are on your list.` : "No bills match.", citations: [cite("Bills", "/bills", "autoap")] };
      const lines = items.map((b) => `${b.supplier} ${b.number}, ${money(b.total, { dp: 2 })}, due ${date(b.due)}, ${b.status.replace("_", " ")}${b.flags.length ? ` (flagged: ${b.flags.join("; ")})` : ""}`);
      const spendText = spend.map((x) => `${x.name} spend over the last 30 days: ${money(x.spend)}`).join(". ");
      const run = p.bills.nextPaymentRun.date ? ` Next payment run ${date(p.bills.nextPaymentRun.date)}: ${p.bills.nextPaymentRun.bills} bills, ${money(p.bills.nextPaymentRun.total)}.` : "";
      return { text: [spendText, lines.length ? `${items.length} bill${items.length === 1 ? "" : "s"}, ${money(items.reduce((x, b) => x + b.total, 0), { dp: 2 })} in all: ${lines.join("; ")}.` : ""].filter(Boolean).join(" ") + run, citations: [cite("Bills", "/bills", "autoap")] };
    },
  },
  {
    name: "pay_runs", cap: "payroll",
    description: "Recent pay runs with period, pay date, people, gross, tax and NI, pension, net, employer cost and status, and what changed in the pending run.",
    input: {},
    run(p) {
      if (!p.payroll.runs.length) return { text: "No pay runs are available.", citations: [cite("Payroll", "/payroll", "teampay")] };
      const lines = p.payroll.runs.map((r) => `${r.label} (${r.frequency.toLowerCase()}), paid ${date(r.payDate)}, ${r.employees} people, gross ${money(r.gross)}, tax and NI ${money(r.tax + r.ni)}, pension ${money(r.pension)}, net ${money(r.net)}, cost to you ${money(r.employerCost)}, ${r.status}${r.changes.length ? `; changes: ${r.changes.map((c) => c.label).join(", ")}` : ""}`);
      return { text: lines.join(". ") + ".", citations: [cite("Payroll", "/payroll", "teampay")] };
    },
  },
  {
    name: "tronc", cap: "payroll",
    description: "Tronc distributions: period, pot, points, value per point, people and status.",
    input: {},
    run(p) {
      const lines = p.payroll.tronc.map((t) => `${t.period}: pot ${money(t.pot)}, ${t.members} people, ${money(t.perPoint, { dp: 2 })} a point, ${t.status}`);
      return { text: lines.length ? lines.join(". ") + "." : "No tronc distributions are available.", citations: [cite("Tronc", "/payroll#tronc", "teampay")] };
    },
  },
  {
    name: "cash", cap: "books",
    description: "Cash in each bank account today, the total, how it moved over the last thirteen weeks, and what customers owe.",
    input: {},
    run(p) {
      if (!p.books.cash.length) return { text: "Cash is not available.", citations: [] };
      const total = p.books.cash.reduce((a, c) => a + c.balance, 0);
      const tr = p.books.cashTrend, first = tr[0];
      const owed = p.books.debtors.reduce((a, d) => a + d.total, 0), overdue = p.books.debtors.reduce((a, d) => a + d.overdue, 0);
      return {
        text: `Cash in bank ${money(total)}: ${p.books.cash.map((c) => `${c.account} (${c.bank}) ${money(c.balance)}`).join(", ")}.${first ? ` On ${date(first.date)} it was ${money(first.balance)}.` : ""} Customers owe ${money(owed)}, of which ${money(overdue)} is overdue. Books are locked through ${date(p.books.lockedThrough)}.`,
        citations: [cite("Books and close", "/books", "signal"), cite("Cash forecast", "/cash", "signal")],
      };
    },
  },
  {
    name: "vat_and_deadlines", cap: "tax",
    description: "The open VAT return with its nine boxes and due date, and every filing and payment deadline with amount, owner and status.",
    input: {},
    run(p) {
      const v = p.tax.vat;
      const dl = [...p.tax.deadlines].filter((d) => d.state !== "paid").sort((a, b) => a.due.localeCompare(b.due)).map((d) => `${d.label}, due ${date(d.due)}${d.amount !== null ? `, ${money(d.amount)}` : ""}, ${d.state.replace(/_/g, " ")}, ${d.owner}`);
      return { text: `VAT return ${v.period}: net VAT to pay ${money(v.boxes[4].value, { dp: 2 })}, due ${date(v.due)}, ${v.state === "filed" ? "filed" : "ready for signature"}. Deadlines: ${dl.join("; ")}.`, citations: [cite("Tax and deadlines", "/tax", "signal")] };
    },
  },
  {
    name: "close", cap: "books",
    description: "The month-end close: which period, when it starts, the day the pack is due, each step with its owner and state, the accountant's open questions.",
    input: {},
    run(p) {
      const c = p.books.close;
      return { text: `The ${c.period} close starts ${date(c.startsOn)}, pack on day ${c.lastPackDay}. ${c.steps.map((s) => `${s.label}: ${s.state}${s.note ? ` (${s.note})` : ""}, ${s.owner}`).join("; ")}. ${p.books.queries.length} open question${p.books.queries.length === 1 ? "" : "s"} from your accountant.`, citations: [cite("Books and close", "/books", "signal")] };
    },
  },
  {
    name: "documents", cap: "documents",
    description: "Documents in the library, newest first, and any waiting for a signature.",
    input: {},
    run(p) {
      const d = [...p.documents].sort((a, b) => b.date.localeCompare(a.date));
      return { text: d.map((x) => `${x.title} (${x.kind}, ${date(x.date)}, from ${x.from}${x.needsSignature ? ", waiting for your signature" : ""})`).join("; ") + ".", citations: [cite("Documents", "/documents", "wsop")] };
    },
  },
  {
    name: "messages", cap: "requests",
    description: "Message threads with the Williams, Stanley & Co team, their status and the latest message.",
    input: {},
    run(p) {
      return { text: p.threads.map((t) => `${t.subject} (${t.status.replace(/_/g, " ")}): ${t.messages[t.messages.length - 1].from} said "${t.messages[t.messages.length - 1].text}"`).join(" ") || "No messages.", citations: [cite("Messages", "/requests", "wsop")] };
    },
  },
  {
    name: "what_needs_me", cap: null,
    description: "Everything waiting on this person across payroll, bills, the books, tax and messages, most urgent first, with amounts and due dates.",
    input: {},
    run(p, u) {
      const acts = actionsFor(u, p);
      if (!acts.length) return { text: "Nothing is waiting on you.", citations: [cite("Today", "/", "wsop")] };
      return { text: acts.map((a) => `${a.title}: ${a.detail}${a.amount !== null ? `, ${money(a.amount)}` : ""}${a.due ? `, due ${date(a.due)}` : ""}`).join("; ") + ".", citations: acts.map((a) => cite(a.title, a.href, a.product)) };
    },
  },
];

export function runTool(name: string, p: Portal, user: CurrentUser, args: Record<string, unknown>): ToolResult {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { text: "No such tool.", citations: [], refused: true };
  if (t.cap && !user.caps.has(t.cap)) return { text: `That is outside your role (${PRODUCTS[t.cap === "payroll" ? "teampay" : t.cap === "bills" ? "autoap" : t.cap === "performance" ? "insights" : "signal"].name} figures are not shared with it).`, citations: [], refused: true };
  return t.run(p, user, args);
}

// The offline answerer: which tool a question means, by its words.
const INTENTS: { tool: string; words: RegExp }[] = [
  { tool: "what_needs_me", words: /\b(need|needs|waiting|to do|todo|approve|sign)\b.*\b(me|my|i)\b|\bwhat.*(waiting|needs)/ },
  { tool: "pay_runs", words: /\b(pay ?run|payroll|wages|salar|payslip)/ },
  { tool: "tronc", words: /\b(tronc|tips?|service charge)\b/ },
  { tool: "vat_and_deadlines", words: /\b(vat|deadline|hmrc|paye|corporation tax|filing|due)\b/ },
  { tool: "cash", words: /\b(cash|bank|balance|owe|debtor)/ },
  { tool: "close", words: /\b(close|month end|month-end|pack|lock)/ },
  { tool: "bills", words: /\b(bill|invoice|supplier|paid|spend|spent)/ },
  { tool: "profit_and_loss", words: /\b(p ?& ?l|profit|ebitda|loss|cost of sales)/ },
  { tool: "sales_by_site", words: /\b(sales|labour|labor|gp|gross|margin|covers|spend a head|site|week|budget)/ },
  { tool: "documents", words: /\b(document|letter|report|file)/ },
  { tool: "messages", words: /\b(message|thread|team|reply)/ },
];

export function offlineAnswer(question: string, p: Portal, user: CurrentUser): Answer {
  const q = norm(question);
  const matched = INTENTS.filter((i) => i.words.test(q)).map((i) => i.tool);
  const tools = matched.length ? matched.slice(0, 2) : ["what_needs_me"];
  const args: Record<string, unknown> = { site: question };
  const supplierWord = p.bills.items.map((b) => b.supplier).concat(p.bills.topSuppliers.map((s) => s.name)).find((n) => norm(n).split(" ").some((w) => w.length > 4 && q.includes(w)));
  if (supplierWord) { args.supplier = supplierWord.split(" ")[0]; if (!tools.includes("bills")) tools.unshift("bills"); }
  if (/\b(pending|waiting)\b/.test(q) && tools.includes("bills")) args.status = "pending";
  const results = tools.slice(0, 2).map((t) => runTool(t, p, user, args));
  const usable = results.filter((r) => !r.refused);
  const text = usable.length ? usable.map((r) => r.text).join("\n\n") : results[0].text;
  const citations = dedupe(results.flatMap((r) => r.citations));
  return { text: matched.length ? text : `I read that as "what needs me". ${text}`, citations, products: [...new Set(citations.map((c) => c.product))], mode: "offline" };
}

const dedupe = (c: Citation[]) => c.filter((x, i) => c.findIndex((y) => y.href === x.href) === i);

export const askModel = () => process.env.WS_ONE_ASK_MODEL || "claude-opus-5-5";

const SYSTEM = `You are WS One, the client app of Williams, Stanley & Co, accountants who work only for hospitality businesses. You answer an operator's questions about their own group.

Rules:
- Answer only from tool results. Never invent or estimate a figure; if the tools do not hold it, say so and say which screen or person can help.
- Every figure you give must be one a tool returned. After each figure, name the screen it came from in square brackets, for example [Bills].
- If a tool says something is outside the person's role, tell them plainly that their role does not include it.
- Write in British English, plainly and directly, in short paragraphs. No exclamation marks, no emojis, no em dashes. Money as £ with commas. Dates as "4 Dec 2026".
- Lead with the answer, then the one or two figures that support it, then what to do next if anything.`;

// The Claude answerer: a manual tool-use loop over the same tools, at most six rounds.
export async function claudeAnswer(question: string, p: Portal, user: CurrentUser): Promise<Answer> {
  const client = new Anthropic();
  const tools: Anthropic.Beta.BetaTool[] = TOOLS.filter((t) => !t.cap || user.caps.has(t.cap)).map((t) => ({
    name: t.name, description: t.description, strict: true,
    input_schema: { type: "object", properties: t.input, required: Object.keys(t.input), additionalProperties: false },
  }));
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: `${user.name} (${p.org.name}, today ${date("2026-11-30")}) asks: ${question}` }];
  const citations: Citation[] = [];
  for (let round = 0; round < 6; round++) {
    const res = await client.beta.messages.create({
      model: askModel(), max_tokens: 16000, system: SYSTEM, tools, messages,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (res.stop_reason === "refusal") return { text: "I cannot answer that one. Ask your client director, who can.", citations: [], products: [], mode: "claude" };
    if (res.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: res.content }); continue; }
    const uses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !uses.length) {
      const text = res.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n\n").trim();
      const c = dedupe(citations);
      return { text: text || "I could not find that in your figures.", citations: c, products: [...new Set(c.map((x) => x.product))], mode: "claude" };
    }
    messages.push({ role: "assistant", content: res.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = uses.map((u) => {
      const r = runTool(u.name, p, user, (u.input ?? {}) as Record<string, unknown>);
      citations.push(...r.citations);
      return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify({ text: r.text, screens: r.citations.map((c) => c.label) }), is_error: r.refused ?? false };
    });
    messages.push({ role: "user", content: results });
  }
  return { text: "That took more looking up than I allow for one question. Try asking it in two parts.", citations: dedupe(citations), products: [], mode: "claude" };
}

export async function answer(question: string, p: Portal, user: CurrentUser): Promise<Answer> {
  const q = question.trim().slice(0, 600);
  if (!q) return { text: "Ask a question about your group.", citations: [], products: [], mode: "offline" };
  if (!process.env.ANTHROPIC_API_KEY) return offlineAnswer(q, p, user);
  try {
    return await claudeAnswer(q, p, user);
  } catch (e) {
    const off = offlineAnswer(q, p, user);
    const why = e instanceof Anthropic.RateLimitError ? "busy" : e instanceof Anthropic.APIError ? "unavailable" : "unavailable";
    return { ...off, text: `The assistant is ${why} just now, so here are the figures directly.\n\n${off.text}` };
  }
}

export const SUGGESTED: Record<string, string[]> = {
  owner: ["What needs me this week?", "How did each site do last week?", "What do we owe in VAT and when?", "How much cash do we have?"],
  finance: ["Which bills are flagged?", "What changed in this week's pay run?", "Where is the November close?", "How much have we spent with our drinks supplier?"],
  gm: ["How did my site do last week?", "What is my labour against target?", "Which bills are waiting for me?"],
  payroll: ["What changed in this week's pay run?", "What is in the tronc pot?", "What needs me?"],
  board: ["How did each site do last week?", "What is last week's EBITDA against budget?", "How much cash do we have?"],
};
