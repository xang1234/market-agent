alter table balance_sheet_face_reads drop constraint if exists balance_sheet_face_reads_debt_bound_check;
alter table balance_sheet_face_reads drop column if exists liabilities_ceiling;
alter table balance_sheet_face_reads drop column if exists unread_debt_amounts;
