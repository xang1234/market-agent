-- Read-path indexes and a sargable issuer-family helper (migration 0092).

-- Every id that names the issuer target names now: the issuer it merged into
-- (or itself), plus each issuer merged into that one. Merges are one hop
-- (0085), so `col = any(issuer_family_ids($1))` holds exactly when
-- `current_issuer_id(col) = current_issuer_id($1)`, and an index on col serves it.
create or replace function issuer_family_ids(target uuid) returns uuid[]
language sql stable
as $$
  with keep as (select current_issuer_id(target) as id)
  select array(
    select id from keep
    union all
    select m.dropped_issuer_id from issuer_merges m, keep where m.kept_issuer_id = keep.id
  )
$$;

create index if not exists price_observations_latest_idx
  on price_observations(listing_id, source_id, observed_at desc, known_at desc) where known_at is not null;
create index if not exists price_observations_unknown_pub_idx
  on price_observations(listing_id, observed_at) where known_at is null;
create index if not exists market_quote_snapshots_listing_fetched_idx
  on market_quote_snapshots(listing_id, fetched_at desc, as_of desc);
create index if not exists market_quote_snapshots_listing_asof_idx
  on market_quote_snapshots(listing_id, as_of desc, fetched_at desc);
create index if not exists market_bar_ranges_lookup_idx
  on market_bar_ranges(listing_id, interval, adjustment_basis, range_start, range_end, fetched_at desc);
create index if not exists documents_live_published_idx
  on documents(published_at desc nulls last, document_id desc) where deleted_at is null;
create index if not exists documents_raw_blob_id_idx on documents(raw_blob_id);
create index if not exists sources_canonical_url_idx on sources(canonical_url) where canonical_url is not null;
create index if not exists issuer_aliases_normalized_name_pattern_idx
  on issuer_aliases(normalized_name text_pattern_ops);
create index if not exists instruments_upper_cusip_idx on instruments(upper(cusip)) where cusip is not null;
create index if not exists instruments_us_isin_cusip_idx
  on instruments(upper(substr(isin, 3, 9))) where isin like 'US%';
create index if not exists institutional_holdings_accession_idx on institutional_holdings(accession);
create index if not exists claims_reported_by_source_idx
  on claims(reported_by_source_id) where superseded_at is null;
create index if not exists events_source_ids_gin_idx on events using gin (source_ids);
