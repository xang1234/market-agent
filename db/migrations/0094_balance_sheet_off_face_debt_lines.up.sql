-- The debt lines a 10-K states for its balance date on no line of its balance
-- sheet that no presented debt line accounts for (#890): total debt may count
-- them twice. Null on a failure, and on a read stored before this column.

alter table balance_sheet_face_reads add column if not exists off_face_debt_lines text[];
alter table balance_sheet_face_reads drop constraint if exists balance_sheet_face_reads_off_face_check;
alter table balance_sheet_face_reads add constraint balance_sheet_face_reads_off_face_check
  check (failure is null or off_face_debt_lines is null);
