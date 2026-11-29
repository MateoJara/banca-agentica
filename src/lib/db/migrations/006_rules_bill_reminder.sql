-- D15 fase 4: la regla bill_reminder (un día antes de que venza un pago fijo, propone pagarlo) entra
-- en la tabla rules. Params (jsonb): { daysBefore: "1" }. Los pagos fijos (bills) no van a la base.

alter table rules drop constraint if exists rules_type_check;
alter table rules add constraint rules_type_check
  check (type in ('idle_balance','round_up','payday','income_split','fx_alert','bill_reminder','daily_cap','monthly_cap'));
