import type { CurrentUser } from "../auth";
import type { Capability } from "../directory";
import type { Action, Portal, ProductKey } from "../portal/types";

// One feature of WS One. A feature owns its files (src/server/features/<key>.ts, its page
// under src/app/(one)/<route>, its tests) and tells the shell what it adds here.
export interface Feature {
  key: string;
  // "Needs you" items this feature raises for this person.
  actions?(user: CurrentUser, p: Portal): Promise<Action[]>;
  // The number on its sidebar entry.
  badge?(user: CurrentUser, p: Portal): Promise<number>;
  // Search entries for the Ctrl K palette.
  jumps?(user: CurrentUser, p: Portal): Promise<{ label: string; href: string; group: string }[]>;
  // Decisions this feature accepts through the shared decide action: kind -> what it needs.
  decisions?: Record<string, { cap: Capability; product: ProductKey; check(user: CurrentUser, p: Portal, id: string, decided: Map<string, { state: string }>): Promise<string | null> }>;
}
