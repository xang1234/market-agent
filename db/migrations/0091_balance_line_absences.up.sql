-- Balance-sheet lines a 10-K's own XBRL proves absent (#807).

create table if not exists balance_line_absences (
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  metric_id uuid not null references metrics(metric_id),
  period_end date not null,
  -- The 10-K, and the statement read: its role, from the renderer's index.
  source_id uuid not null references sources(source_id) on delete cascade,
  statement_role text not null check (length(btrim(statement_role)) > 0),
  evidence_ref text not null check (length(btrim(evidence_ref)) > 0),
  evidence_hash text not null check (evidence_hash ~ '^[0-9a-f]{64}$'),
  -- When the 10-K was filed, and when its index was read.
  reported_at timestamptz not null,
  observed_at timestamptz not null,
  primary key (issuer_id, metric_id, period_end, source_id)
);
drop trigger if exists balance_line_absences_append_only on balance_line_absences;
create trigger balance_line_absences_append_only
before update on balance_line_absences
for each row execute function prevent_financial_record_update();
