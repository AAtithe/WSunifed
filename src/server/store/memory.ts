import type { Actor, MfaRecord, Store, StoredEvent, StoredFile } from "./types";

// Held in this instance. Correct on one server, in development and in tests; lost on
// restart. Production sets DATABASE_URL and gets the Postgres store instead.
export function memoryStore(): Store {
  const events: StoredEvent<any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const settings = new Map<string, unknown>();
  const spent = new Map<string, number>();
  const mfa = new Map<string, MfaRecord>();
  const files = new Map<string, StoredFile & { bytes: Buffer }>();
  let seq = 0;

  return {
    async append({ orgId, kind, key = "", data, actor = null }) {
      const e = { id: ++seq, orgId, kind, key, data: (data ?? {}) as never, actor: actor as Actor | null, at: new Date().toISOString() };
      events.push(e);
      return structuredClone(e);
    },
    async events({ orgId, kinds, key, limit = 500 }) {
      return events
        .filter((e) => e.orgId === orgId && (!kinds || kinds.includes(e.kind)) && (key === undefined || e.key === key))
        .slice().reverse().slice(0, limit).map((e) => structuredClone(e));
    },
    async getSetting<T>(orgId: string, key: string) {
      return settings.has(orgId + "|" + key) ? (structuredClone(settings.get(orgId + "|" + key)) as T) : null;
    },
    async setSetting(orgId, key, value, actor) {
      settings.set(orgId + "|" + key, structuredClone(value));
      await this.append({ orgId, kind: "setting", key, data: { value: value as unknown as object }, actor });
    },
    async spend(ref, expiresAt) {
      const now = Date.now();
      for (const [k, exp] of spent) if (exp < now) spent.delete(k);
      if (spent.has(ref)) return false;
      spent.set(ref, expiresAt);
      return true;
    },
    async mfaGet(email) { const r = mfa.get(email.toLowerCase()); return r ? structuredClone(r) : null; },
    async mfaSet(email, rec) { mfa.set(email.toLowerCase(), { ...rec, enrolledAt: new Date().toISOString() }); },
    async mfaUseRecovery(email, hash) {
      const r = mfa.get(email.toLowerCase());
      if (!r || !r.recovery.includes(hash)) return false;
      r.recovery = r.recovery.filter((h) => h !== hash);
      return true;
    },
    async putFile(f) {
      const rec = { ...f, at: new Date().toISOString() };
      files.set(f.orgId + "|" + f.id, rec);
      const { bytes: _b, ...meta } = rec; // eslint-disable-line @typescript-eslint/no-unused-vars
      return meta;
    },
    async getFile(orgId, id) { return files.get(orgId + "|" + id) ?? null; },
    async listFiles(orgId, purpose) {
      return [...files.values()].filter((f) => f.orgId === orgId && f.purpose === purpose)
        .sort((a, b) => b.at.localeCompare(a.at)).map(({ bytes: _b, ...m }) => m); // eslint-disable-line @typescript-eslint/no-unused-vars
    },
  };
}
