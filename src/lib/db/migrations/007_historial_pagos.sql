-- Historial de pagos y detalles del negocio en tablas propias (D26). El estado completo de cada demo sigue en
-- demo_state (D11/D16); estas tablas lo reflejan por movimiento para consultarlo y exportarlo, y de aquí
-- leen /resumen y /historial. demo_key es la fila de demo_state: 'francisco' (WhatsApp, MCP) o 's:<uuid>'.
-- Montos como numeric (nunca float). Solo el servidor (service_role) lee y escribe: RLS sin políticas públicas.

-- Movimientos de plata: el historial de pagos. origen = 'ejemplo' (historial ficticio de 2026 para el
-- resumen), 'belo' (Belo simulado: pagos, gastos e ingresos) o 'agente' (operaciones aprobadas en Belo).
create table if not exists movimientos (
  demo_key text not null,
  id text not null,
  fecha timestamptz not null,
  descripcion text not null,
  tipo text not null check (tipo in ('ingreso', 'gasto')),
  monto numeric(18, 2) not null check (monto >= 0),
  moneda text not null check (moneda in ('COLt', 'USDT')),
  monto_cop numeric(18, 2) not null check (monto_cop >= 0),
  categoria text,
  fuente text,
  contraparte text,
  operacion text not null default 'transfer',
  estado text not null,
  origen text not null check (origen in ('ejemplo', 'belo', 'agente')),
  actualizado timestamptz not null default now(),
  primary key (demo_key, id)
);
create index if not exists movimientos_demo_fecha on movimientos (demo_key, fecha desc);

-- Bitácora del agente: cada propuesta con su operación en Belo (lo que muestra /historial).
create table if not exists operaciones_agente (
  demo_key text not null,
  propuesta_id text not null,
  regla text not null,
  accion text not null,
  monto numeric(18, 2) not null,
  moneda text not null check (moneda in ('COLt', 'USDT')),
  destino text,
  calculo text not null,
  estado text not null,
  belo_ref text,
  vence timestamptz,
  actualizado timestamptz not null default now(),
  primary key (demo_key, propuesta_id)
);
create index if not exists operaciones_agente_demo on operaciones_agente (demo_key, vence desc);

-- Metas y sobres de cada demo (lo apartado para impuestos, ahorro, viaje...).
create table if not exists metas (
  demo_key text not null,
  id text not null,
  nombre text not null,
  tipo text not null,
  saldo numeric(18, 2) not null,
  objetivo numeric(18, 2),
  moneda text not null check (moneda in ('COLt', 'USDT')),
  fecha_meta date,
  actualizado timestamptz not null default now(),
  primary key (demo_key, id)
);

alter table movimientos enable row level security;
alter table operaciones_agente enable row level security;
alter table metas enable row level security;
grant all on movimientos, operaciones_agente, metas to service_role;

-- Para limpiar sesiones viejas después del hackathon (igual que demo_state):
--   delete from movimientos where demo_key like 's:%' and actualizado < now() - interval '7 days';
--   delete from operaciones_agente where demo_key like 's:%' and actualizado < now() - interval '7 days';
--   delete from metas where demo_key like 's:%' and actualizado < now() - interval '7 days';
