-- D15 fase 3: la regla fx_alert (avisar cuando el dólar está alto para cambiar) entra en la tabla rules.
-- Params (jsonb): { minAboveAvgPercent: "3", convertPercent: "50", minFreeUsdt: "50" }.

alter table rules drop constraint if exists rules_type_check;
alter table rules add constraint rules_type_check
  check (type in ('idle_balance','round_up','payday','income_split','fx_alert','daily_cap','monthly_cap'));
