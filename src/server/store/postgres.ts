import { Pool } from "pg";
import type { Store, StoredEvent, StoredFile } from "./types";

// The production store. Schema is db/schema.sql, applied by `npm run db:migrate`.
export function postgresStore(url: string): Store {
  const pool = new Pool({ connectionString: url, max: 5, ssl: /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: true } : undefined });
  const q = <R extends object = Record<string, unknown>>(text: string, values: unknown[] = []) => pool.query<R & Record<string, unknown>>(text, values);

  const toEvent = (r: Record<string, any>): StoredEvent<any> => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: Number(r.id), orgId: r.org_id, kind: r.kind, key: r.key, data: r.data,
    actor: r.actor_email ? { email: r.actor_email, name: r.actor_name ?? r.actor_email } : null, at: new Date(r.at).toISOString(),
  });
  const toFile = (r: Record<string, any>): StoredFile => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: r.id, orgId: r.org_id, purpose: r.purpose, ref: r.ref, name: r.name, type: r.type, size: r.size, sha256: r.sha256, byEmail: r.by_email, at: new Date(r.at).toISOString(),
  });

  return {
    async append({ orgId, kind, key = "", data, actor = null }) {
      const r = await q("insert into events (org_id, kind, key, data, actor_email, actor_name) values ($1,$2,$3,$4,$5,$6) returning *",
        [orgId, kind, key, JSON.stringify(data ?? {}), actor?.email ?? null, actor?.name ?? null]);
      return toEvent(r.rows[0]);
    },
    async events({ orgId, kinds, key, limit = 500 }) {
      const where = ["org_id is not distinct from $1"]; const v: unknown[] = [orgId];
      if (kinds) { v.push(kinds); where.push(`kind = any($${v.length})`); }
      if (key !== undefined) { v.push(key); where.push(`key = $${v.length}`); }
      v.push(limit);
      const r = await q(`select * from events where ${where.join(" and ")} order by at desc, id desc limit $${v.length}`, v);
      return r.rows.map(toEvent);
    },
    async getSetting<T>(orgId: string, key: string) {
      const r = await q<{ value: T }>("select value from settings where org_id = $1 and key = $2", [orgId, key]);
      return r.rows[0] ? (r.rows[0].value as T) : null;
    },
    async setSetting(orgId, key, value, actor) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(`insert into settings (org_id, key, value, updated_by) values ($1,$2,$3,$4)
          on conflict (org_id, key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, [orgId, key, JSON.stringify(value), actor.email]);
        await client.query("insert into events (org_id, kind, key, data, actor_email, actor_name) values ($1,'setting',$2,$3,$4,$5)",
          [orgId, key, JSON.stringify({ value }), actor.email, actor.name]);
        await client.query("commit");
      } catch (e) { await client.query("rollback"); throw e; } finally { client.release(); }
    },
    async spend(ref, expiresAt) {
      await q("delete from spent_refs where expires_at < now()");
      const r = await q("insert into spent_refs (ref, expires_at) values ($1, $2) on conflict do nothing returning ref", [ref, new Date(expiresAt)]);
      return r.rowCount === 1;
    },
    async mfaGet(email) {
      const r = await q("select * from mfa where email = $1", [email.toLowerCase()]);
      const x = r.rows[0] as Record<string, any> | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
      return x ? { secretSeal: x.secret_seal, recovery: x.recovery, enrolledAt: new Date(x.enrolled_at).toISOString() } : null;
    },
    async mfaSet(email, rec) {
      await q(`insert into mfa (email, secret_seal, recovery) values ($1,$2,$3)
        on conflict (email) do update set secret_seal = excluded.secret_seal, recovery = excluded.recovery, enrolled_at = now()`,
        [email.toLowerCase(), rec.secretSeal, JSON.stringify(rec.recovery)]);
    },
    async mfaUseRecovery(email, hash) {
      // One statement, so two uses of the same code at once cannot both succeed.
      const r = await q(`update mfa set recovery = recovery - $2::text where email = $1 and recovery ? $2::text returning email`, [email.toLowerCase(), hash]);
      return r.rowCount === 1;
    },
    async putFile(f) {
      const r = await q(`insert into files (id, org_id, purpose, ref, name, type, size, sha256, bytes, by_email) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        returning id, org_id, purpose, ref, name, type, size, sha256, by_email, at`, [f.id, f.orgId, f.purpose, f.ref, f.name, f.type, f.size, f.sha256, f.bytes, f.byEmail]);
      return toFile(r.rows[0]);
    },
    async getFile(orgId, id) {
      const r = await q("select * from files where org_id = $1 and id = $2", [orgId, id]);
      return r.rows[0] ? { ...toFile(r.rows[0]), bytes: r.rows[0].bytes as Buffer } : null;
    },
    async listFiles(orgId, purpose) {
      const r = await q("select id, org_id, purpose, ref, name, type, size, sha256, by_email, at from files where org_id = $1 and purpose = $2 order by at desc", [orgId, purpose]);
      return r.rows.map(toFile);
    },
  };
}
