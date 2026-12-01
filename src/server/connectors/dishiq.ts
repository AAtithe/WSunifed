import "server-only";
import type { OrgRefs } from "../orgs";
import type { Dish, DiscountLine } from "../features/menu-data";
import { productFetch, toPence } from "./http";

// WS Insights DishIQ (src/app/api/dishiq/*). GET /api/dishiq/dishes and
// /api/dishiq/discounts take siteIds, from and to, as /api/dishiq/labour does. Prices and
// costs come in pounds. WS One does its own menu engineering on what comes back, so the
// quadrants are worked the same way live and in the demonstration.

export interface DishIqDish { dish_id: string | number; name: string; category?: string | null; price: number | string; cost: number | string; quantity: number | string }
export interface DishIqDiscount { site_id: string | number; reason: string; type?: "discount" | "void" | string; count: number | string; amount: number | string }

export function mapDish(d: DishIqDish): Dish & { units: number } {
  return { id: String(d.dish_id), name: d.name, category: d.category ?? "Other", price: toPence(d.price), cost: toPence(d.cost), units: Math.round(Number(d.quantity)) };
}

export function mapDiscount(d: DishIqDiscount): DiscountLine {
  return { siteId: String(d.site_id), reason: d.reason, kind: d.type === "void" ? "void" : "discount", count: Math.round(Number(d.count)), amount: Math.abs(toPence(d.amount)) };
}

export async function liveMenu(refs: OrgRefs, siteIds: string[], from: string, to: string) {
  const query = { siteIds: siteIds.join(","), from, to, client: refs.insightsClientId };
  const [dishes, discounts] = await Promise.all([
    productFetch<{ dishes?: DishIqDish[] } | DishIqDish[]>("insights", "/api/dishiq/dishes", { query }),
    productFetch<{ discounts?: DishIqDiscount[] } | DishIqDiscount[]>("insights", "/api/dishiq/discounts", { query }),
  ]);
  return {
    dishes: (Array.isArray(dishes) ? dishes : dishes.dishes ?? []).map(mapDish),
    discounts: (Array.isArray(discounts) ? discounts : discounts.discounts ?? []).map(mapDiscount),
  };
}
