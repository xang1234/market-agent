-- The balance sheet line that holds each finance lease a 10-K states for its
-- balance date, by metric key, null where nothing on file names it (#949):
-- finance leases count as debt, once. An empty object is a 10-K that states
-- none. Null on a failure, and on a read stored before this column.

alter table balance_sheet_face_reads add column if not exists finance_lease_lines jsonb;
alter table balance_sheet_face_reads drop constraint if exists balance_sheet_face_reads_finance_lease_check;
alter table balance_sheet_face_reads add constraint balance_sheet_face_reads_finance_lease_check
  check (finance_lease_lines is null or (failure is null and jsonb_typeof(finance_lease_lines) = 'object'));
