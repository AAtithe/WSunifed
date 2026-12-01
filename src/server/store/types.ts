// The store WS One keeps its own records in. Two implementations: memory (development,
// tests, a single demo instance) and Postgres (DATABASE_URL). Both pass tests/store.test.ts.

export interface Actor { email: string; name: string }

export interface StoredEvent<T = Record<string, unknown>> {
  id: number;
  orgId: string | null;
  kind: string;
  key: string;
  data: T;
  actor: Actor | null;
  at: string;
}

export interface StoredFile {
  id: string; orgId: string; purpose: string; ref: string;
  name: string; type: string; size: number; sha256: string; byEmail: string | null; at: string;
}

export interface MfaRecord { secretSeal: string; recovery: string[]; enrolledAt: string }

export interface Store {
  append<T extends object>(e: { orgId: string | null; kind: string; key?: string; data?: T; actor?: Actor | null }): Promise<StoredEvent<T>>;
  events<T = Record<string, unknown>>(q: { orgId: string | null; kinds?: string[]; key?: string; limit?: number }): Promise<StoredEvent<T>[]>; // newest first
  getSetting<T>(orgId: string, key: string): Promise<T | null>;
  setSetting<T>(orgId: string, key: string, value: T, actor: Actor): Promise<void>;
  spend(ref: string, expiresAt: number): Promise<boolean>;
  mfaGet(email: string): Promise<MfaRecord | null>;
  mfaSet(email: string, rec: { secretSeal: string; recovery: string[] }): Promise<void>;
  mfaUseRecovery(email: string, hash: string): Promise<boolean>;
  putFile(f: Omit<StoredFile, "at"> & { bytes: Buffer }): Promise<StoredFile>;
  getFile(orgId: string, id: string): Promise<(StoredFile & { bytes: Buffer }) | null>;
  listFiles(orgId: string, purpose: string): Promise<StoredFile[]>;
}
