-- Estado compartido de la demo (mock de Belo, reloj, vigía, propuestas) en una fila por usuario.
-- En Vercel cada ruta puede correr en una instancia distinta, así que la memoria no basta.
-- `version` evita que dos peticiones al mismo tiempo se pisen (control optimista).

create table if not exists demo_state (
  user_id text primary key references users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table demo_state enable row level security;
grant all on demo_state to service_role;
