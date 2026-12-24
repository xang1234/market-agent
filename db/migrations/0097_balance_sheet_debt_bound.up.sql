-- What bounds the debt a 10-K's balance sheet lines may hold (spec 2026-12-22):
-- the amount the 10-K states for each unread us-gaap line, and at most the
-- liabilities (LiabilitiesAndStockholdersEquity less the equity totals that add
-- into it), null where that ceiling doesn't stand. Both null on a failure, and
-- on a read stored before this column.

alter table balance_sheet_face_reads add column if not exists unread_debt_amounts jsonb;
alter table balance_sheet_face_reads add column if not exists liabilities_ceiling jsonb;
alter table balance_sheet_face_reads drop constraint if exists balance_sheet_face_reads_debt_bound_check;
alter table balance_sheet_face_reads add constraint balance_sheet_face_reads_debt_bound_check check (
  (unread_debt_amounts is null or (failure is null and jsonb_typeof(unread_debt_amounts) = 'array'))
  -- A missing key reads as null, which a check passes: coalesce makes it a violation.
  and (liabilities_ceiling is null or coalesce(failure is null and jsonb_typeof(liabilities_ceiling) = 'object'
    and jsonb_typeof(liabilities_ceiling -> 'value') = 'string' and jsonb_typeof(liabilities_ceiling -> 'subtracted') = 'array', false))
);
