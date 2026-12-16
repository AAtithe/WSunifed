import "server-only";
import { cache } from "react";
import type { CurrentUser } from "../auth";
import { liveCashOutlook } from "../connectors/cashflow";
import { ConnectorError } from "../connectors/http";
import { orgSpec } from "../orgs";
import { isLive } from "../portal/products";
import type { Portal } from "../portal/types";
import { store } from "../store";
import { DEFAULT_THRESHOLDS, type Thresholds } from "./alerts-engine";
import { forecast, inputsFromPortal, NO_LEVERS, type CashForecast, type Levers } from "./cash-engine";
import type { Feature } from "./types";
import { date, money } from "@/lib/format";

export const FORECAST_START = "2026-11-30";
export const FORECAST_WEEKS = 13;

// A group's alert thresholds, defaults filled in for anything never set. The cash floor
// the forecast draws is the one set here.
export async function loadThresholds(orgId: string): Promise<Thresholds> {
  return { ...DEFAULT_THRESHOLDS, ...((await store().getSetting<Partial<Thresholds>>(orgId, "alerts.thresholds")) ?? {}) };
}

// The forecast for this person's group: Autonomous AP's cash outlook for bills when it is
// connected, the portal's bills and the demonstration assumptions otherwise.
export async function cashFor(user: CurrentUser, p: Portal, levers: Levers = NO_LEVERS): Promise<CashForecast> {
  const spec = orgSpec(user.orgId);
  const t = await loadThresholds(user.orgId);
  let opts: Parameters<typeof inputsFromPortal>[1] = { start: FORECAST_START, weeks: FORECAST_WEEKS };
  const extraNotes: string[] = [];
  if (spec && isLive("autoap")) {
    try {
      opts = { ...opts, ...(await liveCashOutlook(spec.refs, FORECAST_START, FORECAST_WEEKS)) };
      extraNotes.push("Supplier bills, in hand and expected, are Autonomous AP's cash outlook.");
    } catch (e) {
      extraNotes.push(`Autonomous AP's cash outlook could not be read (${e instanceof ConnectorError ? e.message : "error"}), so supplier spend is estimated from the bills shown in WS One.`);
    }
  }
  const inputs = inputsFromPortal(p, opts);
  inputs.notes.push(...extraNotes);
  return forecast(inputs, t.cashFloor, levers);
}

const baseFor = cache(async (user: CurrentUser, p: Portal) => cashFor(user, p));

export const feature: Feature = {
  key: "cash",
  async actions(user, p) {
    if (!user.caps.has("cash")) return [];
    const f = await baseFor(user, p);
    if (!f.belowFloor.length) return [];
    const first = f.belowFloor[0];
    return [{
      id: "cash:floor", product: "signal", title: `Cash falls below your ${money(f.floor)} floor`,
      detail: `From the week of ${date(first.start, false)}; lowest ${money(f.low.closing)} in the week of ${date(f.low.start, false)}`,
      amount: f.low.closing - f.floor, due: first.start, href: "/cash", urgency: "soon",
    }];
  },
  async badge(user, p) {
    if (!user.caps.has("cash")) return 0;
    return (await baseFor(user, p)).belowFloor.length ? 1 : 0;
  },
  async jumps(user, p) {
    if (!user.caps.has("cash")) return [];
    const f = await baseFor(user, p);
    return [
      { label: `Cash low point, week of ${date(f.low.start, false)}`, href: "/cash#low", group: "Cash" },
      { label: "What if sales drop 10%", href: "/cash?sales=-10", group: "Cash" },
      { label: "What if we pay suppliers two weeks later", href: "/cash?delay=14", group: "Cash" },
    ];
  },
};
