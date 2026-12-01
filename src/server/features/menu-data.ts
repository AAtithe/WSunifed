import type { OrgSpec } from "../orgs";
import type { Source } from "../portal/types";
import { seed } from "./pulse-data";

// Menu engineering over the last four weeks: each dish's margin and popularity against the
// menu's own averages (Kasavana and Smith). Prices are what guests pay, VAT included;
// margin is worked on the price before VAT, as the ledger books it. Money is integer pence.

export type Quadrant = "star" | "ploughhorse" | "puzzle" | "dog";

export interface Dish { id: string; name: string; category: string; price: number; cost: number }
export interface DishLine extends Dish {
  units: number; netPrice: number; gpPct: number; marginEach: number; contribution: number; share: number; quadrant: Quadrant;
}
export interface DiscountLine { siteId: string; reason: string; kind: "discount" | "void"; count: number; amount: number }
export interface CourseLines { category: string; popularityLine: number; marginLine: number; units: number }
export interface Menu { source: Source; weeks: number; siteId: string | null; dishes: DishLine[]; popularityLine: number; marginLine: number; courses: CourseLines[]; discounts: DiscountLine[]; sales: number }

const RESTAURANT: Dish[] = [
  ["Market fish of the day", "Mains", 2450, 820], ["Roast chicken, bread sauce", "Mains", 1950, 540], ["Dry-aged sirloin", "Mains", 3400, 1460],
  ["Wild mushroom risotto", "Mains", 1750, 360], ["Crab linguine", "Mains", 2250, 910], ["Pork belly, apple", "Mains", 2100, 690],
  ["Burrata, blood orange", "Starters", 1100, 380], ["Salt cod croquetas", "Starters", 850, 190], ["Scallops, cauliflower", "Starters", 1500, 640],
  ["Chips, rosemary salt", "Sides", 550, 70], ["Seasonal greens", "Sides", 600, 140], ["Sticky toffee pudding", "Desserts", 850, 140],
  ["Chocolate fondant", "Desserts", 950, 260], ["Cheese plate", "Desserts", 1250, 520],
].map(([name, category, price, cost], i) => ({ id: "r" + i, name: name as string, category: category as string, price: price as number, cost: cost as number }));

const PUB: Dish[] = [
  ["Fish and chips", "Mains", 1850, 560], ["Steak and ale pie", "Mains", 1750, 470], ["8oz rump steak", "Mains", 2550, 1080],
  ["Sunday roast beef", "Mains", 2100, 820], ["Beer-battered halloumi", "Mains", 1550, 420], ["Chicken Kiev", "Mains", 1800, 610],
  ["Scotch egg", "Starters", 750, 180], ["Soup of the day", "Starters", 650, 110], ["Potted shrimps", "Starters", 950, 410],
  ["Triple-cooked chips", "Sides", 500, 70], ["Onion rings", "Sides", 450, 60], ["Sticky toffee pudding", "Desserts", 750, 130],
  ["Eton mess", "Desserts", 700, 160], ["Yorkshire cheese board", "Desserts", 1150, 470],
].map(([name, category, price, cost], i) => ({ id: "p" + i, name: name as string, category: category as string, price: price as number, cost: cost as number }));

export const dishesFor = (o: OrgSpec) => (/pub/i.test(o.kind) ? PUB : RESTAURANT);
export const netOf = (price: number) => Math.round((price * 100) / 120);

// Lines for one set of dishes: popular at 70% of an even share or more; high margin at the
// set's weighted average cash margin or more.
function lines(rows: (Dish & { units: number })[]) {
  const units = rows.reduce((a, r) => a + r.units, 0) || 1;
  const contribution = rows.reduce((a, r) => a + (netOf(r.price) - r.cost) * r.units, 0);
  return { units, marginLine: Math.round(contribution / units), popularityLine: (1 / Math.max(1, rows.length)) * 0.7 };
}

// Each dish is judged against its own course, as menu engineering does: a starter competes
// with starters, not with a steak. Judged against the whole menu every main would be a star
// and every side a dog. The menu-wide lines are kept for the headline figures.
export function engineer(rows: (Dish & { units: number })[]): { dishes: DishLine[]; popularityLine: number; marginLine: number; courses: CourseLines[] } {
  const all = lines(rows);
  const courses = [...new Set(rows.map((r) => r.category))].map((category) => ({ category, ...lines(rows.filter((r) => r.category === category)) }));
  const dishes = rows.map((r) => {
    const c = courses.find((x) => x.category === r.category)!;
    const netPrice = netOf(r.price), marginEach = netPrice - r.cost, share = r.units / c.units;
    const popular = share >= c.popularityLine, profitable = marginEach >= c.marginLine;
    const quadrant: Quadrant = popular ? (profitable ? "star" : "ploughhorse") : profitable ? "puzzle" : "dog";
    return { ...r, netPrice, marginEach, gpPct: netPrice ? (marginEach / netPrice) * 100 : 0, contribution: marginEach * r.units, share, quadrant };
  });
  return { dishes: dishes.sort((a, b) => b.contribution - a.contribution), popularityLine: all.popularityLine, marginLine: all.marginLine, courses };
}

const REASONS: [string, "discount" | "void", number][] = [
  ["Staff meal", "discount", 0.006], ["Manager's comp", "discount", 0.004], ["Service recovery", "discount", 0.003],
  ["Promotion or voucher", "discount", 0.009], ["Wrong order", "void", 0.002], ["Walk-out", "void", 0.0008], ["Kitchen error", "void", 0.0012],
];

export function buildMenu(o: OrgSpec, siteIds: string[], asAt: string, onlySite: string | null): Menu {
  const sites = o.sites.filter((s) => siteIds.includes(s.id) && (!onlySite || s.id === onlySite));
  const base = dishesFor(o);
  const rows = base.map((d) => {
    const pull = 0.35 + seed(o.id + d.id) * 1.4 + (d.category === "Mains" ? 0.8 : d.category === "Sides" ? 0.9 : 0);
    const units = sites.reduce((a, s) => a + Math.round((s.covers * 4 * pull * (0.85 + seed(s.id + d.id) * 0.3)) / base.length * 2.2), 0);
    return { ...d, units };
  });
  const { dishes, popularityLine, marginLine, courses } = engineer(rows);
  const sales = sites.reduce((a, s) => a + s.base * 4, 0);
  const discounts = sites.flatMap((s) => REASONS.map(([reason, kind, rate]) => {
    const amount = Math.round(s.base * 4 * rate * (0.7 + seed(s.id + reason) * 0.8));
    return { siteId: s.id, reason, kind, count: Math.max(1, Math.round(amount / (kind === "void" ? 2600 : 1900))), amount };
  }));
  return { source: { product: "insights", live: false, asAt }, weeks: 4, siteId: onlySite, dishes, popularityLine, marginLine, courses, discounts, sales };
}

export interface MenuAdvice { title: string; detail: string; impact: number | null }

// Three actions in words: the menu's own numbers, never a target from elsewhere.
export function adviseMenu(m: Menu): MenuAdvice[] {
  const out: MenuAdvice[] = [];
  const avg = (d: DishLine) => m.courses.find((c) => c.category === d.category)?.marginLine ?? m.marginLine;
  const each = (p: number) => "£" + (p / 100).toFixed(2);
  const course = (d: DishLine) => d.category.toLowerCase().replace(/s$/, "");
  const plough = m.dishes.filter((d) => d.quadrant === "ploughhorse").sort((a, b) => b.units - a.units)[0];
  if (plough) {
    // 50p on the menu is 42p before VAT; four weeks of the same volume.
    const impact = Math.round((50 * 100) / 120) * plough.units;
    out.push({ title: `Reprice ${plough.name}`, detail: `One of the best-selling ${course(plough)}s, but it makes ${each(plough.marginEach)} a plate against a ${course(plough)} average of ${each(avg(plough))}. 50p more on the menu at the same volume adds about this much margin over four weeks.`, impact });
  }
  const puzzle = m.dishes.filter((d) => d.quadrant === "puzzle").sort((a, b) => b.marginEach - a.marginEach)[0];
  if (puzzle) out.push({ title: `Sell more ${puzzle.name}`, detail: `It makes ${each(puzzle.marginEach)} a plate, above the ${course(puzzle)} average of ${each(avg(puzzle))}, but few guests order it. Move it up the menu, name it on the specials board, or brief the team to recommend it. Twenty more a week adds this much over four weeks.`, impact: puzzle.marginEach * 80 });
  const dog = m.dishes.filter((d) => d.quadrant === "dog").sort((a, b) => a.contribution - b.contribution)[0];
  if (dog) out.push({ title: `Rework or remove ${dog.name}`, detail: `Among the ${course(dog)}s it sells least and earns least: ${dog.units.toLocaleString("en-GB")} sold at ${each(dog.marginEach)} a plate, against a ${course(dog)} average of ${each(avg(dog))}. Taking it off shortens prep and stock without losing much.`, impact: null });
  return out.slice(0, 3);
}

