import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { orgSpec } from "../orgs";
import type { Action } from "../portal/types";
import type { Feature } from "./types";
import { loadYearEnd, type YearEnd } from "./yearend-data";
import { date } from "@/lib/format";

export const yearEndFor = cache(async (orgId: string): Promise<YearEnd> => loadYearEnd(orgSpec(orgId)!));

// Who may send documents for the year end: those who act on the books, not a read-only board.
export const canSendYearEnd = (u: CurrentUser) => u.caps.has("yearend") && u.caps.has("books.lock") && u.side === "CLIENT";

const outstanding = (y: YearEnd) => y.requests.filter((r) => r.state === "requested");

export const feature: Feature = {
  key: "yearend",
  async actions(user) {
    if (!user.caps.has("yearend")) return [];
    const y = await yearEndFor(user.orgId);
    if (y.source.error) return [];
    const out: Action[] = [];
    if (user.caps.has("yearend.sign") && !y.signed.accounts)
      out.push({ id: "yearend:accounts", product: "signal", title: `Approve the accounts to ${date(y.yearEnd)}`, detail: `For Companies House by ${date(y.chDue)}`, amount: null, due: y.chDue, href: "/year-end", urgency: "soon" });
    if (user.caps.has("yearend.sign") && y.signed.accounts && !y.signed.ct600)
      out.push({ id: "yearend:ct600", product: "signal", title: "Approve the corporation tax return", detail: `Tax of ${(y.ct600.tax / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 })} to pay by ${date(y.ct600.payBy)}`, amount: y.ct600.tax, due: y.ct600.payBy, href: "/year-end#ct600", urgency: "soon" });
    const n = outstanding(y).length;
    if (canSendYearEnd(user) && n)
      out.push({ id: "yearend:requests", product: "signal", title: `Send ${n} document${n === 1 ? "" : "s"} for the year end`, detail: outstanding(y).map((r) => r.title.toLowerCase()).slice(0, 2).join(", ") + (n > 2 ? " and more" : ""), amount: null, due: null, href: "/year-end#requests", urgency: "later" });
    return out;
  },
  async badge(user) {
    if (!user.caps.has("yearend")) return 0;
    const y = await yearEndFor(user.orgId);
    return (user.caps.has("yearend.sign") ? (y.signed.accounts ? 0 : 1) + (y.signed.ct600 ? 0 : 1) : 0) + (canSendYearEnd(user) ? outstanding(y).length : 0);
  },
  async jumps(user) {
    if (!user.caps.has("yearend")) return [];
    return [{ label: "Year-end accounts", href: "/year-end", group: "Year end" }, { label: "Corporation tax return, CT600", href: "/year-end#ct600", group: "Year end" }, { label: "Year-end document requests", href: "/year-end#requests", group: "Year end" }];
  },
  decisions: {
    accounts: {
      cap: "yearend.sign", product: "signal",
      async check(user, _p, id) {
        const y = await yearEndFor(user.orgId);
        if (id !== y.id) return "Those are not this year's accounts.";
        if (y.source.error || !y.pl.length) return "The accounts cannot be read just now, so they cannot be approved.";
        if (y.signed.accounts && !y.signed.accounts.lapsed) return "The accounts are already approved.";
        if (y.checks.some((c) => c.state !== "pass")) return "Every check must be reviewed before the accounts can be approved.";
        return null;
      },
    },
    ct600: {
      cap: "yearend.sign", product: "signal",
      async check(user, _p, id) {
        const y = await yearEndFor(user.orgId);
        if (id !== y.id) return "That is not this year's return.";
        if (!y.signed.accounts || y.signed.accounts.lapsed) return "Approve the accounts first: the return is drawn from them.";
        if (y.signed.ct600 && !y.signed.ct600.lapsed) return "The return is already approved.";
        return null;
      },
    },
  },
};
