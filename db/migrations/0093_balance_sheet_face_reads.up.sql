-- What a 10-K's balance-sheet face presents that may hold debt (#886).

create table if not exists balance_sheet_face_reads (
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  period_end date not null,
  -- The 10-K, and the renderer's index of it (MetaLinks.json) read for its balance sheet.
  source_id uuid not null references sources(source_id) on delete cascade,
  evidence_ref text not null check (length(btrim(evidence_ref)) > 0),
  -- The index's hash, when it was fetched.
  evidence_hash text check (evidence_hash ~ '^[0-9a-f]{64}$'),
  -- The statement read, and its lines that may hold debt that nothing reads (empty: the debt side reads).
  statement_role text check (length(btrim(statement_role)) > 0),
  unread_debt_lines text[],
  -- Why the face was not read: the index could not be fetched, or it presents no single balance sheet.
  failure text check (length(btrim(failure)) > 0),
  -- When the 10-K was filed, and when its index was read or tried.
  reported_at timestamptz not null,
  observed_at timestamptz not null,
  primary key (issuer_id, period_end, source_id, observed_at),
  check (
    (failure is null and evidence_hash is not null and statement_role is not null and unread_debt_lines is not null)
    or (failure is not null and statement_role is null and unread_debt_lines is null)
  )
);
drop trigger if exists balance_sheet_face_reads_append_only on balance_sheet_face_reads;
create trigger balance_sheet_face_reads_append_only
before update on balance_sheet_face_reads
for each row execute function prevent_financial_record_update();
