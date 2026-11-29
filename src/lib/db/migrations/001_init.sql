-- H-51 Modelo de datos inicial (sección 6 del documento maestro).
-- Montos como numeric; viajan a la app como texto decimal.
-- RLS activado y sin políticas: solo el servidor (llave secreta) puede leer y escribir.

create table if not exists users (
  id text primary key,                 -- 'francisco'
  name text not null,
  phone text,                          -- número vinculado (whatsapp:+57...)
  prefs jsonb not null default '{}'::jsonb,
  sim_now timestamptz not null default now(),   -- reloj simulado de la demo
  created_at timestamptz not null default now()
);

create table if not exists rules (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  type text not null check (type in ('idle_balance','round_up','payday','daily_cap','monthly_cap')),
  params jsonb not null default '{}'::jsonb,
  active boolean not null default true
);

create table if not exists envelopes (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('goal','round_up','general')),
  target numeric(20,2),
  balance numeric(20,2) not null default 0,
  currency text not null default 'COLt' check (currency in ('COLt','USDT'))
);

create table if not exists proposals (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  rule_type text not null,
  action text not null check (action in ('convert','transfer_belotag','envelope_only')),
  amount numeric(20,2) not null,
  currency text not null check (currency in ('COLt','USDT')),
  "to" jsonb,
  inputs jsonb not null default '{}'::jsonb,
  calculation text,
  balance_after numeric(20,2),
  idem_key text not null unique,       -- usuario + tipo de regla + periodo
  status text not null default 'proposed'
    check (status in ('proposed','awaiting_approval','pending','success','failed','expired','rejected','blocked')),
  explanation text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists operations (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references proposals(id) on delete cascade,
  kind text not null,
  belo_ref text,
  approval_url text,
  status text not null
    check (status in ('proposed','awaiting_approval','pending','success','failed','expired','rejected','blocked')),
  updated_at timestamptz not null default now()
);

create table if not exists log_entries (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  channel text not null check (channel in ('web','whatsapp')),
  direction text not null check (direction in ('in','out')),
  body text not null,
  at timestamptz not null default now()
);

create table if not exists mock_belo_state (
  user_id text primary key references users(id) on delete cascade,
  balances jsonb not null,
  transactions jsonb not null,
  contacts jsonb not null
);

alter table users enable row level security;
alter table rules enable row level security;
alter table envelopes enable row level security;
alter table proposals enable row level security;
alter table operations enable row level security;
alter table log_entries enable row level security;
alter table messages enable row level security;
alter table mock_belo_state enable row level security;

-- Permisos: solo el rol del servidor (service_role). anon y authenticated no reciben nada.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
