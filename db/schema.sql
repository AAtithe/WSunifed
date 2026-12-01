-- WS One's own tables. Additive only: every statement is safe to run again, and a
-- release never alters or drops a column that holds data. Applied by
-- `npm run db:migrate` (WS_ONE_DATABASE_URL), never by the app on its own.

-- One append-only log: decisions, signatures, messages, ratings, consents, settings
-- changes and sign-ins. State is folded from it (the latest decision for a key wins),
-- never stored beside it, so the record is the audit trail.
create table if not exists events (
  id          bigserial primary key,
  org_id      text,
  kind        text not null,
  key         text not null default '',
  data        jsonb not null default '{}'::jsonb,
  actor_email text,
  actor_name  text,
  at          timestamptz not null default now()
);
create index if not exists events_org_kind_at on events (org_id, kind, at desc);
create index if not exists events_org_key on events (org_id, key);

create or replace function wsone_refuse_change() returns trigger language plpgsql as $$
begin
  raise exception 'events are append only: write a new event instead';
end $$;
drop trigger if exists events_append_only on events;
create trigger events_append_only before update or delete on events
  for each row execute function wsone_refuse_change();

create table if not exists settings (
  org_id     text not null,
  key        text not null,
  value      jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (org_id, key)
);

-- Single-use references: sign-in links, WSOP statements, briefing approval links.
create table if not exists spent_refs (
  ref        text primary key,
  expires_at timestamptz not null
);
create index if not exists spent_refs_expiry on spent_refs (expires_at);

-- Two-factor secrets, sealed with WS_ONE_SECRET (AES-256-GCM); recovery codes hashed.
create table if not exists mfa (
  email       text primary key,
  secret_seal text not null,
  recovery    jsonb not null default '[]'::jsonb,
  enrolled_at timestamptz not null default now()
);

-- Files people add (bills, year-end documents). Kept in Postgres, as the deal room keeps
-- its documents, with their SHA-256 so the same file is recognised twice.
create table if not exists files (
  id          text primary key,
  org_id      text not null,
  purpose     text not null,
  ref         text not null default '',
  name        text not null,
  type        text not null,
  size        integer not null,
  sha256      text not null,
  bytes       bytea not null,
  by_email    text,
  at          timestamptz not null default now()
);
create index if not exists files_org_purpose on files (org_id, purpose, at desc);
