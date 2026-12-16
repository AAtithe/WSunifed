import "server-only";
import { memoryStore } from "./memory";
import { postgresStore } from "./postgres";
import type { Store } from "./types";

export type { Actor, Store, StoredEvent, StoredFile } from "./types";

// One store per server instance: Postgres when WS_ONE_DATABASE_URL is set, memory otherwise.
// Deliberately not DATABASE_URL: that name is shared by other products' tooling, and WS One
// must never write into a database it does not own because a variable happened to be set.
const g = globalThis as unknown as { __wsoneStore?: Store };
const url = () => process.env.WS_ONE_DATABASE_URL;
export function store(): Store {
  g.__wsoneStore ??= url() ? postgresStore(url()!) : memoryStore();
  return g.__wsoneStore;
}
export const storeKind = () => (url() ? "Postgres" : "memory");
