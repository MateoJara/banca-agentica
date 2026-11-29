-- D15: la regla income_split (repartir el pago en dólares) entra en la tabla rules.
-- La restricción de 001 solo aceptaba los tipos originales y el seed fallaba al insertarla.
-- manual_transfer no se agrega a propósito: es un pedido directo, nunca una regla guardada.

alter table rules drop constraint if exists rules_type_check;
alter table rules add constraint rules_type_check
  check (type in ('idle_balance','round_up','payday','income_split','daily_cap','monthly_cap'));

-- D15: el estado del mock de Belo ahora guarda la tasa del dólar (copPerUsdt, avg30d, at)
alter table mock_belo_state add column if not exists fx jsonb;
