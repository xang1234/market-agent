-- Finance Research App schema pack
-- Target dialect: PostgreSQL 15+
-- Notes:
-- 1. App metadata may live in D1/Postgres. Evidence plane should live in Postgres.
-- 2. subject_kind + subject_id is used where a cross-table reference is required.
-- 3. Generated columns, partitioning, and advanced indexes are omitted where vendor-specific.
-- Table families:
-- reference and universe tables define reusable subject context and membership state.
-- evidence-plane relational tables hold provenance, facts, claims, events, and snapshots.
-- app metadata and orchestration tables support user state and workflow coordination.
-- raw document bytes live outside the relational schema and are referenced by metadata.
-- Identity contract:
-- issuer = reporting entity; instrument = tradable security definition; listing = venue-specific symbol.
-- ticker is a listing locator, not canonical identity.

create extension if not exists pgcrypto;

create type subject_kind as enum (
  'issuer', 'instrument', 'listing', 'theme', 'macro_topic', 'portfolio', 'screen', 'segment'
);

create type asset_type as enum (
  'common_stock', 'adr', 'etf', 'index', 'crypto', 'fx', 'bond'
);

create type source_kind as enum (
  'filing',
  'press_release',
  'transcript',
  'article',
  'research_note',
  'social_post',
  'upload',
  'internal',
  'reference_data',
  'market_data'
);

create type trust_tier as enum ('primary', 'secondary', 'tertiary', 'user');
create type document_kind as enum ('filing', 'transcript', 'article', 'research_note', 'social_post', 'thread', 'upload', 'press_release');
create type ir_source_type as enum (
  'rss',
  'atom',
  'sitemap',
  'html_index',
  'hosted_pattern',
  'manual_url'
);
create type ir_asset_kind as enum (
  'press_release',
  'presentation',
  'transcript'
);
create type parse_status as enum ('pending', 'parsed', 'failed', 'superseded');
create type fact_method as enum ('reported', 'derived', 'estimated', 'vendor', 'extracted', 'restated');
create type verification_status as enum ('authoritative', 'candidate', 'corroborated', 'disputed');
create type freshness_class as enum ('real_time', 'delayed_15m', 'eod', 'filing_time', 'stale');
create type coverage_level as enum ('full', 'partial', 'sparse', 'unavailable');
create type claim_modality as enum ('asserted', 'estimated', 'speculative', 'rumored', 'quoted');
create type claim_status as enum ('extracted', 'corroborated', 'disputed', 'rejected');
create type polarity as enum ('positive', 'negative', 'neutral', 'mixed');
create type impact_direction as enum ('positive', 'negative', 'mixed', 'unknown');
create type impact_horizon as enum ('near_term', 'medium_term', 'long_term');
create type event_status as enum ('reported', 'confirmed', 'canceled');
create type activity_stage as enum ('reading', 'investigating', 'found', 'dismissed');
create type watchlist_mode as enum ('manual', 'screen', 'agent', 'theme', 'portfolio');
create type chat_role as enum ('user', 'assistant', 'tool');

create table users (
  user_id uuid primary key default gen_random_uuid(),
  email text unique not null,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table issuers (
  issuer_id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  former_names jsonb not null default '[]'::jsonb,
  cik text,
  lei text,
  domicile text,
  sector text,
  industry text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index issuers_cik_idx on issuers(cik) where cik is not null;
create unique index issuers_lei_idx on issuers(lei) where lei is not null;

create table issuer_aliases (
  issuer_alias_id uuid primary key default gen_random_uuid(),
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  raw_name text not null,
  normalized_name text not null,
  match_reason text not null check (match_reason in ('legal_name', 'former_name')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index issuer_aliases_normalized_name_idx on issuer_aliases(normalized_name);
create unique index issuer_aliases_unique_idx on issuer_aliases(issuer_id, match_reason, raw_name);

-- Each issuer repair:issuer-splits merged away, with the issuer it merged
-- into (migration 0085). Readers of a saved issuer id follow it.
create table issuer_merges (
  dropped_issuer_id uuid primary key,
  kept_issuer_id uuid not null references issuers(issuer_id),
  merged_at timestamptz not null default now()
);
create index issuer_merges_kept_issuer_id_idx on issuer_merges(kept_issuer_id);

-- The issuer an id names now: the one it merged into, else itself.
create function current_issuer_id(issuer_id uuid) returns uuid
language sql stable
as $$
  select coalesce((select m.kept_issuer_id from issuer_merges m where m.dropped_issuer_id = issuer_id), issuer_id)
$$;

-- Every id that names the issuer target names now (migration 0092): merges are
-- one hop, so `col = any(issuer_family_ids($1))` matches what
-- `current_issuer_id(col) = current_issuer_id($1)` does, on an index of col.
create function issuer_family_ids(target uuid) returns uuid[]
language sql stable
as $$
  with keep as (select current_issuer_id(target) as id)
  select array(
    select id from keep
    union all
    select m.dropped_issuer_id from issuer_merges m, keep where m.kept_issuer_id = keep.id
  )
$$;

create function normalize_issuer_alias_name(alias_name text) returns text
language sql
immutable
as $$
  select btrim(
    regexp_replace(
      regexp_replace(lower(alias_name), '[^[:alnum:][:space:]]+', ' ', 'g'),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );
$$;

create function refresh_issuer_aliases() returns trigger
language plpgsql
as $$
begin
  delete from issuer_aliases where issuer_id = new.issuer_id;

  insert into issuer_aliases (issuer_id, raw_name, normalized_name, match_reason)
  select new.issuer_id,
         new.legal_name,
         normalize_issuer_alias_name(new.legal_name),
         'legal_name'
   where normalize_issuer_alias_name(new.legal_name) <> ''
  on conflict do nothing;

  insert into issuer_aliases (issuer_id, raw_name, normalized_name, match_reason)
  select new.issuer_id,
         former_name.raw_name,
         normalize_issuer_alias_name(former_name.raw_name),
         'former_name'
    from (
      select value #>> '{}' as raw_name
        from jsonb_array_elements(new.former_names) as former_name(value)
       where jsonb_typeof(value) = 'string'
    ) as former_name
   where normalize_issuer_alias_name(former_name.raw_name) <> ''
  on conflict do nothing;

  return new;
end;
$$;

create trigger issuers_refresh_aliases
after insert or update of legal_name, former_names on issuers
for each row execute function refresh_issuer_aliases();

-- Instruments model the tradable security independent of venue so share classes,
-- ADRs, ETFs, bonds, and other instrument variants are not collapsed into issuer identity.
create table instruments (
  instrument_id uuid primary key default gen_random_uuid(),
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  asset_type asset_type not null,
  share_class text,
  isin text,
  figi_composite text,
  cusip text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index instruments_issuer_idx on instruments(issuer_id);
create unique index instruments_isin_idx on instruments(isin) where isin is not null;
create unique index instruments_figi_composite_idx on instruments(figi_composite) where figi_composite is not null;
create index instruments_cusip_idx on instruments(cusip) where cusip is not null;

-- Listings model venue-specific symbol state. Use listing identity for quotes, bars,
-- session state, and other market interactions that depend on exchange context.
create table listings (
  listing_id uuid primary key default gen_random_uuid(),
  instrument_id uuid not null references instruments(instrument_id) on delete cascade,
  mic text not null,
  ticker text not null,
  trading_currency text not null,
  timezone text not null,
  active_from timestamptz,
  active_to timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (mic, ticker, active_from)
);
create index listings_instrument_idx on listings(instrument_id);
create index listings_ticker_idx on listings(ticker);

create table themes (
  theme_id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  membership_mode text not null check (membership_mode in ('manual', 'rule_based', 'inferred')),
  membership_spec jsonb,
  active_from timestamptz,
  active_to timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table theme_memberships (
  theme_membership_id uuid primary key default gen_random_uuid(),
  theme_id uuid not null references themes(theme_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  score numeric,
  rationale_claim_ids jsonb not null default '[]'::jsonb,
  effective_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (theme_id, subject_kind, subject_id)
);
-- Covering indexes for the list ORDER BY (score desc nulls last, effective_at asc).
-- The leading column also satisfies the WHERE filter, so a separate single-column
-- index would be redundant.
create index theme_memberships_theme_score_idx
  on theme_memberships(theme_id, score desc nulls last, effective_at asc);
create index theme_memberships_subject_score_idx
  on theme_memberships(subject_kind, subject_id, score desc nulls last, effective_at asc);

create table metrics (
  metric_id uuid primary key default gen_random_uuid(),
  metric_key text not null unique,
  display_name text not null,
  unit_class text not null,
  aggregation text not null,
  interpretation text not null,
  canonical_source_class text not null,
  definition_version integer not null default 1,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sources (
  source_id uuid primary key default gen_random_uuid(),
  provider text not null,
  kind source_kind not null,
  canonical_url text,
  trust_tier trust_tier not null,
  license_class text not null,
  retrieved_at timestamptz not null,
  content_hash text,
  user_id uuid references users(user_id) on delete cascade,
  created_at timestamptz not null default now()
);
create index sources_provider_kind_idx on sources(provider, kind);
create index sources_user_id_idx on sources(user_id) where user_id is not null;

create table issuer_profile_enrichments (
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  field_name text not null check (field_name in ('domicile', 'sector', 'industry')),
  field_value text not null check (length(field_value) > 0),
  source_id uuid not null references sources(source_id),
  provider text not null,
  retrieved_at timestamptz not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (issuer_id, field_name, source_id)
);
create index issuer_profile_enrichments_fresh_idx
  on issuer_profile_enrichments(issuer_id, field_name, retrieved_at desc);

create table market_quote_snapshots (
  quote_snapshot_id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(listing_id) on delete cascade,
  source_id uuid not null references sources(source_id),
  provider text not null,
  price numeric not null check (price > 0),
  prev_close numeric not null check (prev_close > 0),
  session_state text not null check (session_state in ('pre_market', 'regular', 'post_market', 'closed')),
  as_of timestamptz not null,
  delay_class text not null check (delay_class in ('real_time', 'delayed_15m', 'eod', 'unknown')),
  currency text not null,
  fetched_at timestamptz not null,
  expires_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, source_id, as_of)
);
create index market_quote_snapshots_fresh_idx
  on market_quote_snapshots(listing_id, expires_at desc, as_of desc);

create table market_bar_ranges (
  bar_range_id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(listing_id) on delete cascade,
  source_id uuid not null references sources(source_id),
  provider text not null,
  interval text not null check (interval in ('1m', '5m', '15m', '1h', '1d')),
  adjustment_basis text not null check (adjustment_basis in ('unadjusted', 'split_adjusted', 'split_and_div_adjusted')),
  range_start timestamptz not null,
  range_end timestamptz not null,
  as_of timestamptz not null,
  delay_class text not null check (delay_class in ('real_time', 'delayed_15m', 'eod', 'unknown')),
  currency text not null,
  fetched_at timestamptz not null,
  expires_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (range_start < range_end),
  unique (listing_id, source_id, interval, adjustment_basis, range_start, range_end)
);
create index market_bar_ranges_fresh_idx
  on market_bar_ranges(listing_id, interval, adjustment_basis, expires_at desc);

create table market_bars (
  bar_range_id uuid not null references market_bar_ranges(bar_range_id) on delete cascade,
  ts timestamptz not null,
  open numeric not null check (open > 0),
  high numeric not null check (high > 0),
  low numeric not null check (low > 0),
  close numeric not null check (close > 0),
  volume numeric not null check (volume >= 0),
  primary key (bar_range_id, ts),
  check (high >= low and high >= open and high >= close and low <= open and low <= close)
);

-- Stock splits per listing (#387), as the provider listed them at the last
-- complete fetch (split-repository.ts). The coverage row records that fetch, so
-- a reader can tell "checked, no split" from "never checked", which the events
-- table cannot.
create table listing_splits (
  listing_id uuid not null references listings(listing_id) on delete cascade,
  execution_date date not null,
  split_from numeric not null check (split_from > 0),
  split_to numeric not null check (split_to > 0),
  source_id uuid not null references sources(source_id),
  provider_ref text,
  created_at timestamptz not null default now(),
  primary key (listing_id, execution_date)
);

create table listing_split_coverage (
  listing_id uuid primary key references listings(listing_id) on delete cascade,
  checked_at timestamptz not null,
  source_id uuid not null references sources(source_id)
);

create table documents (
  document_id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources(source_id) on delete cascade,
  provider_doc_id text,
  kind document_kind not null,
  parent_document_id uuid references documents(document_id),
  conversation_id text,
  title text,
  author text,
  published_at timestamptz,
  lang text,
  content_hash text not null,
  raw_blob_id text not null,
  parse_status parse_status not null default 'pending',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A 10-K's read state per item (migration 0084).
  read_state jsonb check (read_state is null or jsonb_typeof(read_state) = 'object'),
  -- How the stored blob was made from the bytes sent, null when it is them
  -- (migration 0088). content_hash names the bytes sent, raw_blob_id the stored.
  raw_blob_transform text check (raw_blob_transform in ('sec_uuencoded_bodies_removed.v1'))
);
create unique index documents_content_hash_idx on documents(content_hash, raw_blob_id);
create index documents_source_idx on documents(source_id);
create index documents_published_idx on documents(published_at desc);
create index documents_parent_idx on documents(parent_document_id) where parent_document_id is not null;
create index documents_conversation_idx on documents(conversation_id) where conversation_id is not null;
create index documents_provider_doc_id_idx on documents(provider_doc_id) where deleted_at is null and provider_doc_id is not null;

create table ir_source_registry (
  ir_source_id uuid primary key default gen_random_uuid(),
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  source_type ir_source_type not null,
  url text not null check (url ~* '^https://'),
  provider_hint text,
  document_kind document_kind,
  enabled boolean not null default false,
  last_crawled_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  etag text,
  last_modified text,
  crawl_interval_seconds integer not null default 86400 check (crawl_interval_seconds > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (issuer_id, url)
);
create index ir_source_registry_enabled_idx
  on ir_source_registry(issuer_id, enabled, source_type);

create table ir_document_assets (
  ir_document_asset_id uuid primary key default gen_random_uuid(),
  ir_source_id uuid references ir_source_registry(ir_source_id) on delete set null,
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  document_id uuid not null references documents(document_id) on delete cascade,
  source_id uuid not null references sources(source_id) on delete cascade,
  asset_kind ir_asset_kind not null,
  canonical_url text not null check (canonical_url ~* '^https://'),
  hosted_provider text,
  issuer_attested boolean not null default true,
  content_type text,
  discovered_at timestamptz not null,
  fetched_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (issuer_id, canonical_url),
  unique (document_id)
);
create index ir_document_assets_issuer_kind_idx
  on ir_document_assets(issuer_id, asset_kind, fetched_at desc);
create index ir_document_assets_source_idx
  on ir_document_assets(source_id);

create table object_blob_gc_queue (
  raw_blob_id text primary key check (raw_blob_id ~ '^sha256:[0-9a-f]{64}$'),
  reason text not null check (reason in ('user_erasure', 'blob_rewrite')),
  source_user_id uuid references users(user_id) on delete set null,
  queued_at timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  last_checked_at timestamptz,
  deleted_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  updated_at timestamptz not null default now()
);
create index object_blob_gc_queue_pending_idx
  on object_blob_gc_queue(next_attempt_at, queued_at, raw_blob_id)
  where deleted_at is null;
create index object_blob_gc_queue_source_user_idx
  on object_blob_gc_queue(source_user_id)
  where source_user_id is not null;

create table mentions (
  mention_id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(document_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  prominence text not null check (prominence in ('headline', 'lead', 'body', 'incidental')),
  mention_count integer not null default 1,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now()
);
create index mentions_subject_idx on mentions(subject_kind, subject_id);
create index mentions_document_idx on mentions(document_id);
create unique index mentions_document_subject_prominence_idx
  on mentions(document_id, subject_kind, subject_id, prominence);

create table claims (
  claim_id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(document_id) on delete cascade,
  predicate text not null,
  text_canonical text not null,
  polarity polarity not null,
  modality claim_modality not null,
  reported_by_source_id uuid not null references sources(source_id),
  attributed_to_type text,
  attributed_to_id text,
  effective_time timestamptz,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  status claim_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  superseded_at timestamptz,
  enriched_at timestamptz,
  period_kind text check (period_kind in ('fiscal_q', 'fiscal_y')),
  period_end date,
  -- When the claim was bound to its period. A binding sets it to that moment,
  -- never earlier, so a lookup replayed at an earlier cutoff returns what it
  -- did then. For the same reason a period is set once, from null, and never
  -- changed or cleared (claims_period_bound_once): a correction supersedes the
  -- claim with a new one.
  period_bound_at timestamptz,
  -- When a rebind (extract:earnings-releases --rebind) read the explanation to
  -- bind its period, bound or not; null until read, and cleared by --retry on
  -- the unbound ones. Apart from enriched_at, which marks a deterministic 8-K
  -- claim processed.
  period_read_at timestamptz,
  -- When the extraction read an Item 2.02 claim's release for its figures
  -- (#733); null until read, so a release read before figures existed is read
  -- once more.
  figures_read_at timestamptz,
  -- How many reads of that release failed on the model's reply, and the run
  -- that made the last one (#948). A release never tried is read first, and a
  -- failed one waits longer before each next try. A transport error is no try.
  figures_tries integer not null default 0,
  figures_tried_at timestamptz,
  constraint claims_period_pair check (num_nulls(period_kind, period_end, period_bound_at) in (0, 3)),
  constraint claims_figures_tries_pair check (figures_tries >= 0 and (figures_tries = 0) = (figures_tried_at is null))
);
create function prevent_claim_period_rebinding() returns trigger
language plpgsql
as $$
begin
  if old.period_kind is not null
     and (new.period_kind is distinct from old.period_kind
          or new.period_end is distinct from old.period_end
          or new.period_bound_at is distinct from old.period_bound_at) then
    raise exception 'claims_period_bound_once: claim % is bound to its period; supersede it instead', old.claim_id;
  end if;
  return new;
end;
$$;
create trigger claims_period_bound_once
before update on claims
for each row execute function prevent_claim_period_rebinding();
create index claims_document_idx on claims(document_id);
create index claims_predicate_idx on claims(predicate);
create index claims_status_idx on claims(status);

create table claim_arguments (
  claim_argument_id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references claims(claim_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  role text not null,
  created_at timestamptz not null default now()
);
create index claim_arguments_subject_idx on claim_arguments(subject_kind, subject_id);
create index claim_arguments_claim_idx on claim_arguments(claim_id);

create table entity_impacts (
  entity_impact_id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references claims(claim_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  direction impact_direction not null,
  channel text not null check (channel in ('demand', 'pricing', 'supply_chain', 'regulation', 'competition', 'balance_sheet', 'sentiment')),
  horizon impact_horizon not null,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now()
);
create index entity_impacts_subject_idx on entity_impacts(subject_kind, subject_id);
create index entity_impacts_claim_idx on entity_impacts(claim_id);

create table claim_evidence (
  claim_evidence_id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references claims(claim_id) on delete cascade,
  document_id uuid not null references documents(document_id) on delete cascade,
  locator jsonb not null,
  excerpt_hash text,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now()
);
create index claim_evidence_claim_idx on claim_evidence(claim_id);

create table discovery_quote_claims (
  quote_key text primary key check (quote_key ~ '^sha256:[0-9a-f]{64}$'),
  operation_key text not null check (length(btrim(operation_key)) > 0),
  request_hash text not null check (request_hash ~ '^sha256:[0-9a-f]{64}$'),
  claim_id uuid not null unique references claims(claim_id) on delete restrict,
  document_id uuid not null references documents(document_id) on delete restrict,
  source_id uuid not null references sources(source_id) on delete restrict,
  document_hash text not null check (length(btrim(document_hash)) > 0),
  normalized_start integer not null check (normalized_start >= 0),
  quote_hash text not null check (quote_hash ~ '^sha256:[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index discovery_quote_claims_document_idx on discovery_quote_claims(document_id, quote_hash);

create table events (
  event_id uuid primary key default gen_random_uuid(),
  event_type text not null,
  occurred_at timestamptz not null,
  status event_status not null,
  source_claim_ids jsonb not null default '[]'::jsonb,
  source_ids jsonb not null default '[]'::jsonb,
  payload_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index events_type_occured_idx on events(event_type, occurred_at desc);

create table event_subjects (
  event_subject_id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(event_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  role text,
  created_at timestamptz not null default now()
);
create index event_subjects_subject_idx on event_subjects(subject_kind, subject_id);
create index event_subjects_event_idx on event_subjects(event_id);

-- Truth and evidence contract:
-- facts are immutable except through supersession or invalidation.
-- verification_status and source_id preserve provenance and promotion state for displayed values.
create table facts (
  fact_id uuid primary key default gen_random_uuid(),
  subject_kind subject_kind not null,
  subject_id uuid not null,
  metric_id uuid not null references metrics(metric_id),
  period_kind text not null check (period_kind in ('point', 'fiscal_q', 'fiscal_y', 'ttm', 'range')),
  period_start date,
  period_end date,
  fiscal_year integer,
  fiscal_period text,
  value_num numeric,
  value_text text,
  unit text not null,
  currency text,
  scale numeric not null default 1,
  as_of timestamptz not null,
  reported_at timestamptz,
  observed_at timestamptz not null,
  source_id uuid not null references sources(source_id),
  method fact_method not null,
  adjustment_basis text,
  definition_version integer not null default 1,
  verification_status verification_status not null,
  freshness_class freshness_class not null,
  coverage_level coverage_level not null,
  quality_flags jsonb not null default '[]'::jsonb,
  entitlement_channels jsonb not null default '["app"]'::jsonb,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  supersedes uuid references facts(fact_id),
  superseded_by uuid references facts(fact_id),
  invalidated_at timestamptz,
  ingestion_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index facts_subject_metric_idx on facts(subject_kind, subject_id, metric_id);
create index facts_metric_period_idx on facts(metric_id, period_end desc);
create index facts_asof_idx on facts(as_of desc);
create index facts_verification_idx on facts(verification_status);
create unique index facts_active_reported_identity_idx
  on facts(subject_kind, subject_id, metric_id, period_kind, fiscal_year, fiscal_period, source_id, method)
  where method = 'reported'
    and invalidated_at is null
    and superseded_by is null
    and fiscal_year is not null
    and fiscal_period is not null;
alter table facts add constraint facts_restated_supersedes
  check (method <> 'restated' or supersedes is not null);
create unique index facts_active_restated_identity_idx
  on facts(subject_kind, subject_id, metric_id, period_kind, fiscal_year, fiscal_period, source_id)
  where method = 'restated'
    and invalidated_at is null
    and superseded_by is null;

-- The quarter an earnings release reports, and when it was filed (#733). A
-- release with no such quarter has no row and no figures.
create table earnings_release_quarters (
  document_id uuid primary key references documents(document_id) on delete cascade,
  issuer_id uuid not null references issuers(issuer_id),
  quarter_end date not null,
  filed_on date not null,
  created_at timestamptz not null default now(),
  check (quarter_end < filed_on)
);
create index earnings_release_quarters_issuer_idx on earnings_release_quarters(issuer_id, quarter_end);

-- A guide for the quarter after its release's (claim_id names the guidance claim
-- it binds), or an actual its release reports for its own quarter (low = high), on
-- the basis its sentence states (#733).
create table earnings_release_figures (
  figure_id uuid primary key default gen_random_uuid(),
  document_id uuid not null references earnings_release_quarters(document_id) on delete cascade,
  claim_id uuid references claims(claim_id) on delete cascade,
  kind text not null check (kind in ('guidance', 'result')),
  metric text not null,
  basis text not null check (basis in ('gaap', 'non_gaap')),
  low numeric not null,
  high numeric not null,
  quote text not null,
  created_at timestamptz not null default now(),
  check (low <= high),
  check ((kind = 'guidance') = (claim_id is not null)),
  check (kind = 'guidance' or low = high),
  unique (document_id, kind, metric, basis, quote)
);

create table fact_review_queue (
  review_id uuid primary key default gen_random_uuid(),
  candidate jsonb not null,
  reason text not null,
  source_id uuid references sources(source_id) on delete set null,
  metric_id uuid references metrics(metric_id),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  threshold numeric not null check (threshold >= 0 and threshold <= 1),
  status text not null default 'queued' check (status in ('queued', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz,
  fact_id uuid references facts(fact_id),
  -- A release figure the extraction could not read for sure (#733); approving
  -- it stores the figure, whose id is cleared when its release is deleted.
  kind text not null default 'fact' check (kind in ('fact', 'release_figure')),
  release_figure_id uuid references earnings_release_figures(figure_id) on delete set null,
  constraint fact_review_queue_review_metadata_chk check (
    (
      status = 'queued'
      and reviewed_by is null
      and reviewed_at is null
      and fact_id is null
      and release_figure_id is null
    ) or (
      status = 'reviewed'
      and reviewed_by is not null
      and length(btrim(reviewed_by)) > 0
      and reviewed_at is not null
      and (
        (kind = 'fact' and fact_id is not null and release_figure_id is null)
        or (kind = 'release_figure' and fact_id is null)
      )
    ) or (
      status = 'dismissed'
      and reviewed_by is not null
      and length(btrim(reviewed_by)) > 0
      and reviewed_at is not null
      and fact_id is null
      and release_figure_id is null
    )
  )
);
create index fact_review_queue_status_created_idx on fact_review_queue(status, created_at);
create index fact_review_queue_source_idx on fact_review_queue(source_id) where source_id is not null;
create index fact_review_queue_metric_idx on fact_review_queue(metric_id) where metric_id is not null;

create table fact_review_actions (
  action_id uuid primary key default gen_random_uuid(),
  review_id uuid not null references fact_review_queue(review_id),
  action text not null check (action in ('approved', 'rejected', 'edited')),
  reviewer_id text not null check (length(btrim(reviewer_id)) > 0),
  notes text,
  candidate_before jsonb not null,
  candidate_after jsonb,
  fact_id uuid references facts(fact_id),
  created_at timestamptz not null default now()
);
create index fact_review_actions_review_created_idx on fact_review_actions(review_id, created_at);
create index fact_review_actions_reviewer_created_idx on fact_review_actions(reviewer_id, created_at desc);

create table evidence_bundles (
  bundle_id uuid primary key,
  bundle jsonb not null,
  created_at timestamptz not null default now()
);

create function prevent_evidence_bundle_modification() returns trigger
language plpgsql
as $$
begin
  raise exception 'evidence_bundles are immutable and cannot be modified or deleted';
end;
$$;

create trigger evidence_bundles_immutable
before update or delete on evidence_bundles
for each row execute function prevent_evidence_bundle_modification();

create table computations (
  computation_id uuid primary key default gen_random_uuid(),
  formula_id text not null,
  code_version text not null,
  input_refs jsonb not null,
  output_ref jsonb not null,
  created_at timestamptz not null default now()
);

-- claims remain evidence-layer assertions rather than canonical truth.
create table snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  subject_refs jsonb not null,
  fact_refs jsonb not null default '[]'::jsonb,
  claim_refs jsonb not null default '[]'::jsonb,
  event_refs jsonb not null default '[]'::jsonb,
  document_refs jsonb not null default '[]'::jsonb,
  series_specs jsonb not null default '[]'::jsonb,
  source_ids jsonb not null default '[]'::jsonb,
  tool_call_ids jsonb not null default '[]'::jsonb,
  tool_call_result_hashes jsonb not null default '[]'::jsonb,
  as_of timestamptz not null,
  basis text not null,
  normalization text not null,
  coverage_start timestamptz,
  allowed_transforms jsonb not null,
  model_version text,
  -- A child, such as an answer's filed cause, is deleted with its parent.
  -- A child snapshot is never referenced directly; it is reached only through
  -- its parent, and children are one level deep.
  parent_snapshot uuid references snapshots(snapshot_id) on delete cascade
);
create index snapshots_created_idx on snapshots(created_at desc);
create index snapshots_parent_idx on snapshots(parent_snapshot) where parent_snapshot is not null;

create table watchlists (
  watchlist_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  mode watchlist_mode not null,
  is_default boolean not null default false,
  membership_spec jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint watchlists_default_manual_mode_chk check (not is_default or mode = 'manual')
);
create unique index watchlists_default_per_user_idx on watchlists(user_id) where is_default;

create function ensure_default_manual_watchlist() returns trigger
language plpgsql
as $$
begin
  insert into watchlists (user_id, name, mode, is_default)
  values (new.user_id, 'Watchlist', 'manual', true)
  on conflict do nothing;
  return new;
end;
$$;

create trigger users_default_manual_watchlist
after insert on users
for each row execute function ensure_default_manual_watchlist();

create table watchlist_members (
  watchlist_member_id uuid primary key default gen_random_uuid(),
  watchlist_id uuid not null references watchlists(watchlist_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  position integer,
  created_at timestamptz not null default now(),
  unique (watchlist_id, subject_kind, subject_id)
);
create index watchlist_members_subject_idx on watchlist_members(subject_kind, subject_id);

create table run_activities (
  run_activity_id uuid primary key default gen_random_uuid(),
  user_id uuid references users(user_id) on delete cascade,
  -- The retired agents table's id (#845): it references nothing now.
  agent_id uuid not null,
  stage activity_stage not null,
  subject_refs jsonb not null,
  source_refs jsonb not null default '[]'::jsonb,
  summary text not null,
  ts timestamptz not null default now()
);
create index run_activities_agent_ts_idx on run_activities(agent_id, ts desc);
create index run_activities_user_ts_idx on run_activities(user_id, ts desc) where user_id is not null;

create table chat_threads (
  thread_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  primary_subject_kind subject_kind,
  primary_subject_id uuid,
  title text,
  latest_snapshot_id uuid references snapshots(snapshot_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index chat_threads_user_updated_idx on chat_threads(user_id, updated_at desc);

create table chat_messages (
  message_id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads(thread_id) on delete cascade,
  role chat_role not null,
  snapshot_id uuid not null references snapshots(snapshot_id),
  blocks jsonb not null,
  content_hash text not null,
  created_at timestamptz not null default now(),
  answered_by text,
  research_scope jsonb,
  work_summary json
);
create index chat_messages_thread_created_idx on chat_messages(thread_id, created_at);
create index chat_messages_snapshot_idx on chat_messages(snapshot_id);

create table tool_call_logs (
  tool_call_id uuid primary key default gen_random_uuid(),
  thread_id uuid,
  agent_id uuid,
  tool_name text not null,
  args jsonb not null,
  result_hash text,
  duration_ms integer,
  status text not null,
  error_code text,
  created_at timestamptz not null default now()
);
create index tool_call_logs_thread_idx on tool_call_logs(thread_id, created_at desc);
create index tool_call_logs_agent_idx on tool_call_logs(agent_id, created_at desc);

create table citation_logs (
  citation_log_id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references snapshots(snapshot_id) on delete cascade,
  block_id text not null,
  ref_kind text not null,
  ref_id uuid not null,
  source_id uuid,
  created_at timestamptz not null default now()
);
create index citation_logs_snapshot_idx on citation_logs(snapshot_id);

create table verifier_fail_logs (
  verifier_fail_log_id uuid primary key default gen_random_uuid(),
  thread_id uuid,
  snapshot_id uuid,
  reason_code text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create table eval_run_results (
  eval_run_result_id uuid primary key default gen_random_uuid(),
  suite_name text not null,
  model_version text not null,
  prompt_version text not null,
  result_json jsonb not null,
  created_at timestamptz not null default now()
);

create table edgar_crawl_ledger (
  ledger_id        uuid primary key default gen_random_uuid(),
  form             text not null,
  index_date       date not null,
  status           text not null default 'succeeded' check (status in ('succeeded', 'partial', 'failed')),
  filings_total    integer not null default 0 check (filings_total >= 0),
  filings_ingested integer not null default 0 check (filings_ingested >= 0),
  filings_skipped  integer not null default 0 check (filings_skipped >= 0),
  -- One {accession, cause} per filing whose handler failed (#769).
  failures         jsonb not null default '[]'::jsonb
                     constraint edgar_crawl_ledger_failures_check check (jsonb_typeof(failures) = 'array'),
  started_at       timestamptz not null,
  finished_at      timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (form, index_date),
  check (filings_ingested + filings_skipped = filings_total),
  check (finished_at >= started_at),
  constraint edgar_crawl_ledger_cause_check check ((status = 'succeeded') = (failures = '[]'::jsonb))
);

create index edgar_crawl_ledger_form_date_idx
  on edgar_crawl_ledger(form, index_date desc);

create table insider_transactions (
  insider_transaction_id uuid primary key default gen_random_uuid(),
  issuer_id         uuid not null references issuers(issuer_id) on delete cascade,
  insider_name      text not null,
  insider_role      text not null,
  insider_cik       text,
  transaction_date  date not null,
  transaction_code  text not null,
  transaction_type  text not null,
  acquired_disposed text not null check (acquired_disposed in ('A', 'D')),
  shares            numeric not null check (shares >= 0),
  price             numeric,
  value             numeric,
  source_id         uuid not null references sources(source_id),
  accession         text not null,
  period_of_report  date,
  filed_at          timestamptz not null,
  created_at        timestamptz not null default now()
);
create index insider_transactions_issuer_date_idx on insider_transactions(issuer_id, transaction_date desc);
create index insider_transactions_issuer_filed_idx on insider_transactions(issuer_id, filed_at desc);
create index insider_transactions_supersede_idx on insider_transactions(issuer_id, period_of_report, insider_cik);

-- 13F institutional holdings (superinvestor-seeded v1) read model. One aggregated
-- row per (filer, issuer, reporting period); only CUSIP-resolvable holdings are
-- stored. Notable period-over-period changes are gated into claims by the handler.
create table institutional_holdings (
  institutional_holding_id uuid primary key default gen_random_uuid(),
  filer_cik      text not null,
  filer_name     text not null,
  issuer_id      uuid not null references issuers(issuer_id) on delete cascade,
  cusip          text not null,
  shares         numeric not null check (shares >= 0),
  value_usd      numeric not null check (value_usd >= 0),
  filing_period  date not null,
  filing_date    date not null,
  source_id      uuid not null references sources(source_id),
  accession      text not null,
  created_at     timestamptz not null default now(),
  unique (filer_cik, issuer_id, filing_period)
);

create index institutional_holdings_issuer_period_idx on institutional_holdings(issuer_id, filing_period desc);
create index institutional_holdings_filer_period_idx on institutional_holdings(filer_cik, filing_period desc);

-- Every (filer, period) a 13F was ingested for, including periods storing no holdings
-- rows, so prior-period change detection doesn't skip an empty quarter (fra-zpet).
create table institutional_filing_periods (
  filer_cik      text not null,
  filing_period  date not null,
  -- The 13F-HR/A RESTATEMENT that replaced this period, if any: an original arriving
  -- later (out-of-order backfill) is stale and must not overwrite it.
  restated_accession text,
  primary key (filer_cik, filing_period)
);

create table discovery_campaigns (
  campaign_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  question text not null check (length(btrim(question)) between 20 and 4000),
  current_brief_version integer not null default 0 check (current_brief_version >= 0),
  archived_at timestamptz, draft_lock_token uuid, draft_lock_until timestamptz,
  draft_request_ledger jsonb not null default '[]'::jsonb check (jsonb_typeof(draft_request_ledger) = 'array'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);
create table discovery_briefs (
  brief_id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references discovery_campaigns(campaign_id) on delete cascade,
  version integer not null check (version > 0), brief jsonb not null check (jsonb_typeof(brief) = 'object'),
  content_hash text not null check (content_hash ~ '^sha256:[0-9a-f]{64}$'), approved_at timestamptz,
  created_at timestamptz not null default now(), unique (campaign_id, version), unique (brief_id, campaign_id)
);
create function prevent_discovery_approved_brief_mutation() returns trigger language plpgsql as $$
begin
  if old.approved_at is not null and new is distinct from old then raise exception 'approved discovery briefs are immutable'; end if;
  return new;
end;
$$;
create trigger discovery_briefs_immutable before update on discovery_briefs
for each row execute function prevent_discovery_approved_brief_mutation();
create table discovery_runs (
  run_id uuid primary key default gen_random_uuid(), campaign_id uuid not null, user_id uuid not null, brief_id uuid not null, request_key uuid not null,
  status text not null check (status in ('queued','running','completed','partial','failed','cancelled')),
  stage text not null check (stage in ('queued','discovery','research','finalization')), policy_version text not null check (length(btrim(policy_version)) > 0),
  model_config jsonb not null default '[]'::jsonb check (jsonb_typeof(model_config) = 'array'), limits jsonb not null check (jsonb_typeof(limits) = 'object'),
  usage jsonb not null check (jsonb_typeof(usage) = 'object'), phase_usage jsonb not null default '{}'::jsonb check (jsonb_typeof(phase_usage) = 'object'),
  checkpoint jsonb not null check (jsonb_typeof(checkpoint) = 'object'), coverage jsonb not null check (jsonb_typeof(coverage) = 'object'),
  lease_owner text, lease_epoch bigint not null default 0 check (lease_epoch >= 0), lease_expires_at timestamptz,
  next_event_sequence bigint not null default 0 check (next_event_sequence >= 0), cancel_requested_at timestamptz, started_at timestamptz, finished_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (campaign_id, user_id) references discovery_campaigns(campaign_id, user_id) on delete cascade,
  foreign key (brief_id, campaign_id) references discovery_briefs(brief_id, campaign_id) on delete restrict,
  unique (run_id, campaign_id)
);
create unique index discovery_request_identity on discovery_runs(campaign_id, request_key);
create unique index discovery_one_active_run_per_user on discovery_runs(user_id) where status in ('queued','running');
create index discovery_runs_campaign_created_idx on discovery_runs(campaign_id, created_at desc, run_id desc);
create table discovery_quote_claim_refs (
  quote_key text not null references discovery_quote_claims(quote_key) on delete cascade,
  run_id uuid not null references discovery_runs(run_id) on delete cascade,
  operation_key text not null check (length(btrim(operation_key)) > 0),
  request_hash text not null check (request_hash ~ '^sha256:[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (quote_key, operation_key)
);
create index discovery_quote_claim_refs_run_idx on discovery_quote_claim_refs(run_id, quote_key);
create table discovery_candidates (
  candidate_id uuid primary key, run_id uuid not null references discovery_runs(run_id) on delete cascade,
  lead_key text not null check (length(btrim(lead_key)) > 0), issuer_id uuid references issuers(issuer_id), listing_id uuid references listings(listing_id),
  identity_display jsonb check (identity_display is null or jsonb_typeof(identity_display) = 'object'), origins jsonb not null check (jsonb_typeof(origins) = 'array'),
  mechanism_ids jsonb not null check (jsonb_typeof(mechanism_ids) = 'array'), lead_hit_ids jsonb not null check (jsonb_typeof(lead_hit_ids) = 'array'),
  reason_codes jsonb not null check (jsonb_typeof(reason_codes) = 'array'), first_seen jsonb not null check (jsonb_typeof(first_seen) = 'array' and jsonb_array_length(first_seen) = 2),
  seed boolean not null, primary_domain_lead boolean not null, name text not null check (length(btrim(name)) > 0),
  state text not null check (state in ('unresolved_identity','discovered','not_selected','researching','shortlisted','eligible_not_shortlisted','excluded','needs_evidence','research_error')),
  selection_ordinal integer check (selection_ordinal between 1 and 25), analyst_output jsonb check (analyst_output is null or jsonb_typeof(analyst_output) = 'object'),
  skeptic_output jsonb check (skeptic_output is null or jsonb_typeof(skeptic_output) = 'object'), assessment jsonb check (assessment is null or jsonb_typeof(assessment) = 'object'),
  research_packet jsonb check (research_packet is null or jsonb_typeof(research_packet) = 'object'),
  research_packet_hash text check (research_packet_hash is null or research_packet_hash ~ '^sha256:[0-9a-f]{64}$'),
  snapshot_id uuid references snapshots(snapshot_id), rank integer check (rank is null or rank between 1 and 10),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((issuer_id is null and listing_id is null) or (issuer_id is not null and listing_id is not null)),
  constraint discovery_research_packet_pair check ((research_packet is null) = (research_packet_hash is null))
);
create unique index discovery_candidate_issuer on discovery_candidates(run_id, issuer_id) where issuer_id is not null;
create unique index discovery_candidate_lead on discovery_candidates(run_id, lead_key);
create unique index discovery_shortlist_rank on discovery_candidates(run_id, rank) where rank is not null;
create table discovery_attempts (
  attempt_id uuid primary key default gen_random_uuid(), campaign_id uuid not null references discovery_campaigns(campaign_id) on delete cascade, run_id uuid,
  operation_key text not null check (length(btrim(operation_key)) > 0), request_hash text not null check (request_hash ~ '^sha256:[0-9a-f]{64}$'),
  attempt_number integer not null check (attempt_number in (1,2)), resource text not null check (resource in ('search','document','identity','financial','model')),
  phase text not null check (phase in ('draft','discovery','research','verification')), candidate_id uuid references discovery_candidates(candidate_id) on delete cascade, model_initial boolean not null default false, model_role text check (model_role is null or model_role in ('analyst','skeptic')), reserved_worker_id text, reserved_lease_epoch bigint check (reserved_lease_epoch is null or reserved_lease_epoch >= 0),
  constraint discovery_attempts_initial_model_role check ((model_initial and model_role is not null) or (not model_initial and model_role is null)),
  outcome text not null check (outcome in ('reserved','success','error','unknown')), result jsonb check (result is null or jsonb_typeof(result) in ('object','array','string','number','boolean','null')), result_hash text, tool_call_id uuid,
  reserved_at timestamptz not null default now(), completed_at timestamptz,
  foreign key (run_id, campaign_id) references discovery_runs(run_id, campaign_id) on delete cascade,
  unique (campaign_id, operation_key, attempt_number)
);
create table discovery_events (
  run_id uuid not null references discovery_runs(run_id) on delete cascade, sequence bigint not null check (sequence > 0),
  candidate_id uuid references discovery_candidates(candidate_id) on delete cascade,
  stage text not null check (stage in ('queued','discovery','research','finalization')),
  event_kind text not null check (event_kind in ('search_completed','lead_resolved','document_acquired','criterion_assessed','skeptic_completed','budget_exhausted','run_resumed','run_finalized')),
  summary text not null check (length(btrim(summary)) between 1 and 2000), citation_refs jsonb not null check (jsonb_typeof(citation_refs) = 'array'),
  learning_concept_id text, created_at timestamptz not null default now(), primary key (run_id, sequence)
);

-- Verified finance: evidence attestations (migration 0046).
create function prevent_financial_record_update() returns trigger
language plpgsql
as $$
begin
  raise exception '% rows are append-only; record a superseding row instead', tg_table_name;
end;
$$;

-- Facts are referenced together with their source so an attestation can only
-- describe the source a fact actually came from.
create unique index facts_fact_source_uidx on facts(fact_id, source_id);

create table source_publication_attestations (
  attestation_id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources(source_id) on delete cascade,
  document_id uuid references documents(document_id) on delete cascade,
  source_version_hash text not null check (source_version_hash ~ '^[0-9a-f]{64}$'),
  available_not_before timestamptz,
  available_no_later_than timestamptz not null,
  timing_precision text not null check (timing_precision in ('instant', 'date', 'observed_public')),
  source_timezone text not null check (length(btrim(source_timezone)) > 0),
  proof_method text not null check (proof_method in ('controlled_public_fetch', 'provider_publication_mapping', 'accession_bound_archive', 'fixture_declaration')),
  proof_ref text not null check (length(btrim(proof_ref)) > 0),
  proof_hash text not null check (proof_hash ~ '^[0-9a-f]{64}$'),
  mapping_version text not null check (length(btrim(mapping_version)) > 0),
  attested_at timestamptz not null default now(),
  supersedes uuid references source_publication_attestations(attestation_id),
  supersession_reason text check (supersession_reason in ('correction', 'reclassification')),
  constraint source_publication_attestations_bounds check (available_not_before is null or available_not_before <= available_no_later_than),
  constraint source_publication_attestations_supersession check ((supersedes is null) = (supersession_reason is null))
);
create unique index source_publication_attestations_successor_uidx on source_publication_attestations(supersedes) where supersedes is not null;
create index source_publication_attestations_version_idx on source_publication_attestations(source_id, source_version_hash);
create trigger source_publication_attestations_append_only
before update on source_publication_attestations
for each row execute function prevent_financial_record_update();
create function require_fixture_source_for_fixture_proof() returns trigger
language plpgsql
as $$
begin
  if new.proof_method = 'fixture_declaration'
     and not exists (select 1 from sources where source_id = new.source_id and provider = 'golden_fixture') then
    raise exception 'a fixture_declaration proof may only attest a golden_fixture source';
  end if;
  return new;
end;
$$;
create trigger source_publication_attestations_fixture_source
before insert on source_publication_attestations
for each row execute function require_fixture_source_for_fixture_proof();

create table fact_precision_attestations (
  precision_attestation_id uuid primary key default gen_random_uuid(),
  fact_id uuid not null,
  source_id uuid not null,
  precision_class text not null check (precision_class in ('source_token_preserved', 'revalidated_against_source', 'legacy_unverified', 'derived_from_source_tokens')),
  raw_token text check (raw_token is null or length(raw_token) between 1 and 256),
  token_proof_hash text check (token_proof_hash is null or token_proof_hash ~ '^[0-9a-f]{64}$'),
  value_text text check (value_text is null or value_text ~ '^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$'),
  scale_text text check (scale_text is null or scale_text ~ '^(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$'),
  source_locator text,
  validation_method text not null check (length(btrim(validation_method)) > 0),
  attested_at timestamptz not null default now(),
  supersedes uuid references fact_precision_attestations(precision_attestation_id),
  -- A derived value's proof (#481): each input's token and filing, which sum
  -- exactly to the stored value; raw_token holds that sum.
  derivation jsonb,
  foreign key (fact_id, source_id) references facts(fact_id, source_id) on delete cascade,
  constraint fact_precision_attestations_proof check (
    precision_class = 'legacy_unverified'
    or (raw_token is not null and token_proof_hash is not null and value_text is not null and scale_text is not null)
  ),
  constraint fact_precision_attestations_derivation
    check ((precision_class = 'derived_from_source_tokens') = (derivation is not null) and (derivation is null or jsonb_typeof(derivation) = 'object'))
);
create unique index fact_precision_attestations_successor_uidx on fact_precision_attestations(supersedes) where supersedes is not null;
-- One chain per fact: a single root, each proof superseded at most once.
create unique index fact_precision_attestations_root_uidx on fact_precision_attestations(fact_id) where supersedes is null;
create index fact_precision_attestations_fact_idx on fact_precision_attestations(fact_id, attested_at desc);
create trigger fact_precision_attestations_append_only
before update on fact_precision_attestations
for each row execute function prevent_financial_record_update();

create table fact_financial_contexts (
  fact_id uuid primary key references facts(fact_id) on delete cascade,
  context_version text not null check (length(btrim(context_version)) > 0),
  period_type text not null check (period_type in ('duration', 'instant')),
  dimension_scope text not null check (dimension_scope in ('consolidated', 'segment')),
  dimension_members jsonb not null default '[]'::jsonb check (jsonb_typeof(dimension_members) = 'array'),
  reporting_basis text not null check (reporting_basis in ('as_reported', 'as_restated')),
  adjustment_basis text not null check (adjustment_basis in ('unadjusted', 'split_adjusted', 'as_filed')),
  -- An as-filed EPS or share count is on the split basis of this filing date.
  as_filed_on date,
  share_basis text not null check (share_basis in ('basic', 'diluted', 'not_applicable')),
  fiscal_calendar_version text not null check (length(btrim(fiscal_calendar_version)) > 0),
  disclosure_relation text not null check (disclosure_relation in ('original', 'economic_restatement', 'extraction_correction', 'unverified_restatement')),
  source_context_ref text,
  created_at timestamptz not null default now(),
  constraint fact_financial_contexts_dimensions check ((dimension_scope = 'segment') = (jsonb_array_length(dimension_members) > 0)),
  constraint fact_financial_contexts_as_filed check ((adjustment_basis = 'as_filed') = (as_filed_on is not null))
);
create trigger fact_financial_contexts_append_only
before update on fact_financial_contexts
for each row execute function prevent_financial_record_update();

-- Content hashes are stored as bare hex or `sha256:<hex>`; proofs name the hex.
create function normalized_content_hash(content_hash text) returns text
language sql immutable
as $$
  select case when content_hash ~ '^(sha256:)?[0-9a-f]{64}$' then regexp_replace(content_hash, '^sha256:', '') end
$$;

-- A proof chain's current proof is the row nothing supersedes. Readers use
-- these views instead of repeating the anti-join.
create view current_source_publication_attestations as
select p.*
  from source_publication_attestations p
 where not exists (select 1 from source_publication_attestations newer where newer.supersedes = p.attestation_id);

create view current_fact_precision_attestations as
select a.*
  from fact_precision_attestations a
 where not exists (select 1 from fact_precision_attestations newer where newer.supersedes = a.precision_attestation_id);

-- A share price as one provider response stated it (#444, migration 0069), so
-- the financial engine can bind it as a certified input. price_text is the
-- provider's exact token, and body_sha256 hashes the whole response it came in.
-- known_at is the earliest instant the capture proves the price was public,
-- null when it proves none. Rows are insert-only: capturing the same statement
-- again is the same row (price_observations_identity), and a revised price is a
-- new row, known later.
create table price_observations (
  observation_id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(listing_id),
  source_id uuid not null references sources(source_id),
  kind text not null check (kind in ('last_trade', 'session_close')),
  price_text text not null check (
    case when price_text ~ '^(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$' then price_text::numeric > 0 else false end
  ),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  observed_at timestamptz not null,
  known_at timestamptz,
  fetched_at timestamptz not null,
  body_sha256 text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  -- A price is on the split basis of its own trade date; binding restates it.
  adjustment_basis text not null default 'unadjusted' check (adjustment_basis = 'unadjusted'),
  created_at timestamptz not null default now(),
  constraint price_observations_known_at check (known_at is null or (known_at >= observed_at and known_at <= fetched_at)),
  constraint price_observations_identity unique (listing_id, source_id, kind, observed_at, price_text)
);
create trigger price_observations_append_only
before update or delete on price_observations
for each row execute function prevent_financial_record_update();

-- Verified finance: computation lineage (migration 0048). The engine that
-- wrote it is retired (#845); the columns keep what it recorded.
alter table computations add column financial_run_id uuid;
alter table computations add column node_id text;
alter table computations add column operation_version text;
alter table computations add column numeric_policy_version text;
alter table computations add column definition_versions jsonb;
alter table computations add column output_hash text;
alter table computations add constraint computations_financial_lineage check (
  (financial_run_id is null and node_id is null and operation_version is null and numeric_policy_version is null
     and definition_versions is null and output_hash is null)
  or (financial_run_id is not null and node_id ~ '^[a-z][a-z0-9_]{0,63}$' and operation_version is not null
     and numeric_policy_version is not null and jsonb_typeof(definition_versions) = 'object'
     and output_hash ~ '^[0-9a-f]{64}$')
);
create unique index computations_financial_node_uidx on computations(financial_run_id, node_id) where financial_run_id is not null;
create unique index computations_financial_run_uidx on computations(computation_id, financial_run_id);

create function guard_financial_computation_update() returns trigger
language plpgsql
as $$
begin
  if old.financial_run_id is not null or new.financial_run_id is not null then
    raise exception 'financial computations are immutable';
  end if;
  return new;
end;
$$;
create trigger computations_financial_immutable
before update on computations
for each row execute function guard_financial_computation_update();

-- A business or geographic segment of an issuer: the subject of segment facts
-- (subject_kind = 'segment', subject_id = segment_id), so consolidated readers
-- (subject_kind = 'issuer') never see them.
create table segments (
  segment_id uuid primary key default gen_random_uuid(),
  issuer_id uuid not null references issuers(issuer_id),
  axis text not null check (axis in ('business', 'geography')),
  name text not null,
  -- A sub-segment's parent (e.g. Compute within Data Center); top-level
  -- segments, the ones a breakdown sums, have none. The parent must be the
  -- same issuer's segment on the same axis (composite key below).
  parent_segment_id uuid,
  definition_as_of timestamptz not null,
  created_at timestamptz not null default now(),
  -- A redefined segment (new parent or scope, same name) is a new version, so
  -- facts keep the definition they were reported under.
  unique (issuer_id, axis, name, definition_as_of),
  unique (segment_id, issuer_id, axis),
  foreign key (parent_segment_id, issuer_id, axis) references segments(segment_id, issuer_id, axis)
);

-- SEC acceptance metadata, kept apart from publication proof: nothing reads
-- it for eligibility at a cutoff (migration 0056).
create table sec_filing_acceptances (
  acceptance_id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources(source_id) on delete cascade,
  accession text not null check (accession ~ '^[0-9]{10}-[0-9]{2}-[0-9]{6}$'),
  -- The value exactly as the submissions feed gave it.
  raw_value text not null,
  -- Null while the feed's time zone is unestablished (sec-acceptance.ts), or
  -- when the value conflicts with another seen for the accession.
  parsed_at timestamptz,
  timing_precision text check (timing_precision in ('instant', 'date')),
  source_timezone text check (source_timezone is null or length(btrim(source_timezone)) > 0),
  evidence_ref text not null check (length(btrim(evidence_ref)) > 0),
  evidence_hash text not null check (evidence_hash ~ '^[0-9a-f]{64}$'),
  -- Every other value seen for this accession, in this feed or recorded before.
  conflicts jsonb not null default '[]'::jsonb check (jsonb_typeof(conflicts) = 'array'),
  -- The insert's own time, not its transaction's: a writer that waited on the
  -- filing's lock inserts after the one it waited for (sec-acceptance.ts).
  recorded_at timestamptz not null default clock_timestamp(),
  constraint sec_filing_acceptances_parsed check ((parsed_at is null) = (timing_precision is null) and (parsed_at is null) = (source_timezone is null)),
  constraint sec_filing_acceptances_conflicts check (jsonb_array_length(conflicts) = 0 or parsed_at is null)
);
create index sec_filing_acceptances_accession_idx on sec_filing_acceptances(accession, recorded_at desc);
create trigger sec_filing_acceptances_append_only
before update on sec_filing_acceptances
for each row execute function prevent_financial_record_update();

-- A balance-sheet line a 10-K's own XBRL proves absent on its balance date
-- (#807): the filing's balance-sheet statement presents only us-gaap monetary
-- lines, and none is the component's concept. Net cash and total debt read a
-- component an earlier filing reported as unknown, never zero, unless one of
-- these proves it absent (services/fundamentals/src/sec-balance-absence.ts).
create table balance_line_absences (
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
create trigger balance_line_absences_append_only
before update on balance_line_absences
for each row execute function prevent_financial_record_update();

-- What a 10-K's balance-sheet face presents that may hold debt (migration 0093,
-- #886). One row per read of a 10-K's renderer index (MetaLinks.json) for its
-- own balance date: the face lines on the debt side that nothing reads, or why
-- the face could not be read. Total debt, net cash and EV at that date are
-- withheld while the newest read names such a line or a failure.
create table balance_sheet_face_reads (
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
  ),
  -- The debt lines the 10-K states for the date on no line of its balance sheet that no presented
  -- debt line accounts for (#890, migration 0094). Null on a failure, and on a read stored before 0094.
  off_face_debt_lines text[],
  constraint balance_sheet_face_reads_off_face_check check (failure is null or off_face_debt_lines is null),
  -- The balance sheet line that holds each finance lease the 10-K states for the date, by metric key, null where
  -- nothing names it; empty when it states none (#949, migration 0096). Null on a failure, and on a read stored before 0096.
  finance_lease_lines jsonb,
  constraint balance_sheet_face_reads_finance_lease_check check (finance_lease_lines is null or (failure is null and jsonb_typeof(finance_lease_lines) = 'object')),
  -- The amount the 10-K states for each unread us-gaap line, and at most the liabilities: LiabilitiesAndStockholdersEquity
  -- less the equity totals that add into it, null where it doesn't stand (spec 2026-12-22, migration 0097). Both null on a
  -- failure, and on a read stored before 0097.
  unread_debt_amounts jsonb,
  liabilities_ceiling jsonb,
  constraint balance_sheet_face_reads_debt_bound_check check (
    (unread_debt_amounts is null or (failure is null and jsonb_typeof(unread_debt_amounts) = 'array'))
    -- A missing key reads as null, which a check passes: coalesce makes it a violation.
    and (liabilities_ceiling is null or coalesce(failure is null and jsonb_typeof(liabilities_ceiling) = 'object'
      and jsonb_typeof(liabilities_ceiling -> 'value') = 'string' and jsonb_typeof(liabilities_ceiling -> 'subtracted') = 'array', false))
  )
);
create trigger balance_sheet_face_reads_append_only
before update on balance_sheet_face_reads
for each row execute function prevent_financial_record_update();

-- The newest filing date in any SEC companyfacts download stored for an
-- issuer: an older download stores no figure inferred from a missing
-- noncontrolling interest (migration 0077).
create table sec_issuer_downloads (
  issuer_id uuid primary key references issuers(issuer_id) on delete cascade,
  newest_filed date not null
);

-- Analyst consensus captures (migration 0080).
-- Analyst consensus captured once a day from a dev provider (Finviz), one row
-- per field. These are attributed analyst expectations, never reported facts,
-- so they stay out of facts. A row is never rewritten: a later day's figure is
-- a new row, and a cell Finviz showed empty keeps its row with a null value.
-- fiscal_period names the fiscal period the field covers only when it follows
-- from the issuer's reported periods on file; fiscal_period_basis says how.
create table consensus_captures (
  capture_id uuid primary key default gen_random_uuid(),
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  listing_id uuid not null references listings(listing_id) on delete cascade,
  source_id uuid not null references sources(source_id),
  captured_on date not null,
  retrieved_at timestamptz not null,
  field_key text not null check (field_key in (
    'eps_next_q', 'eps_next_y', 'eps_growth_this_y', 'eps_growth_next_y', 'eps_growth_next_5y', 'target_price', 'recommendation_mean'
  )),
  raw_label text not null,
  raw_value text not null,
  value numeric,
  unit text not null check (unit in ('usd_per_share', 'percent', 'usd', 'recommendation_1_to_5')),
  fiscal_period text,
  fiscal_period_basis text,
  constraint consensus_captures_fiscal_period_pair check ((fiscal_period is null) = (fiscal_period_basis is null)),
  unique (issuer_id, source_id, captured_on, field_key)
);
create index consensus_captures_listing_idx on consensus_captures(listing_id);
create trigger consensus_captures_append_only
before update on consensus_captures
for each row execute function prevent_financial_record_update();

-- Daily close captures (migration 0081).
-- Ten years of daily closes captured from a dev provider (yfinance), to anchor
-- a Call's exit multiple against the company's own history (ADR 0005). These
-- closes are split adjusted, so a later split restates every earlier close:
-- they are never certified and stay out of price_observations and market_bars.
-- A capture is a whole set of closes dated by captured_on, the UTC day the
-- provider answered. Rows are never rewritten: a later day's capture is a new
-- set, a same-day rerun inserts nothing, and a reader takes the latest
-- captured_on per listing and source. close_text is the provider's exact token.
create table daily_close_captures (
  listing_id uuid not null references listings(listing_id) on delete cascade,
  source_id uuid not null references sources(source_id),
  captured_on date not null,
  retrieved_at timestamptz not null,
  trade_date date not null,
  close_text text not null check (
    case when close_text ~ '^(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$' then close_text::numeric > 0 else false end
  ),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  adjustment_basis text not null check (adjustment_basis = 'split_adjusted'),
  primary key (listing_id, source_id, captured_on, trade_date)
);
create trigger daily_close_captures_append_only
before update on daily_close_captures
for each row execute function prevent_financial_record_update();

-- Non-GAAP reconciliations of stored earnings releases (migration 0086).
-- The GAAP to non-GAAP reconciliations of each stored earnings release (an
-- Item 2.02 8-K), for the quarter it reports (services/evidence/src/
-- sec-non-gaap-reconciliations.ts). One row per release read, so the row also
-- marks it read: a release that reconciles nothing keeps a row with no lines,
-- and one whose quarter could not be dated keeps a null quarter_end. Each line
-- is a cell of the release's own tables, in the scale the table states.
-- The issuer and the filing date are the release's Item 2.02 claim's, which
-- issuer merges move, so this table names neither.
create table non_gaap_reconciliations (
  document_id uuid primary key references documents(document_id) on delete cascade,
  quarter_end date,
  revenue jsonb,
  reconciliations jsonb not null check (jsonb_typeof(reconciliations) = 'array'),
  read_at timestamptz not null default now()
);

-- Read-path indexes (migration 0092).
create index price_observations_latest_idx
  on price_observations(listing_id, source_id, observed_at desc, known_at desc) where known_at is not null;
create index price_observations_unknown_pub_idx
  on price_observations(listing_id, observed_at) where known_at is null;
create index market_quote_snapshots_listing_fetched_idx
  on market_quote_snapshots(listing_id, fetched_at desc, as_of desc);
create index market_quote_snapshots_listing_asof_idx
  on market_quote_snapshots(listing_id, as_of desc, fetched_at desc);
create index market_bar_ranges_lookup_idx
  on market_bar_ranges(listing_id, interval, adjustment_basis, range_start, range_end, fetched_at desc);
create index documents_live_published_idx
  on documents(published_at desc nulls last, document_id desc) where deleted_at is null;
create index documents_raw_blob_id_idx on documents(raw_blob_id);
create index sources_canonical_url_idx on sources(canonical_url) where canonical_url is not null;
create index issuer_aliases_normalized_name_pattern_idx
  on issuer_aliases(normalized_name text_pattern_ops);
create index instruments_upper_cusip_idx on instruments(upper(cusip)) where cusip is not null;
create index instruments_us_isin_cusip_idx
  on instruments(upper(substr(isin, 3, 9))) where isin like 'US%';
create index institutional_holdings_accession_idx on institutional_holdings(accession);
create index claims_reported_by_source_idx
  on claims(reported_by_source_id) where superseded_at is null;
create index events_source_ids_gin_idx on events using gin (source_ids);
