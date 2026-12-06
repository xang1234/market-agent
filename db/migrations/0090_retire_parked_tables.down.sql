-- Recreates the retired tables empty, as the schema defined them before 0090:
-- their rows are not recoverable. The two kept tables' foreign keys come back
-- NOT VALID, since rows kept through 0090 may name an agent or a run that no
-- longer exists.

create type finding_severity as enum ('low', 'medium', 'high', 'critical');

create table portfolios (
  portfolio_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  base_currency text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table portfolio_holdings (
  portfolio_holding_id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references portfolios(portfolio_id) on delete cascade,
  subject_kind subject_kind not null,
  subject_id uuid not null,
  quantity numeric not null,
  cost_basis numeric,
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index portfolio_holdings_subject_idx on portfolio_holdings(subject_kind, subject_id);

create table claim_clusters (
  cluster_id uuid primary key default gen_random_uuid(),
  canonical_signature text not null unique,
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  support_count integer not null default 0,
  contradiction_count integer not null default 0,
  aggregate_confidence numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table claim_cluster_members (
  claim_cluster_member_id uuid primary key default gen_random_uuid(),
  cluster_id uuid not null references claim_clusters(cluster_id) on delete cascade,
  claim_id uuid not null references claims(claim_id) on delete cascade,
  relation text not null check (relation in ('support', 'contradict')),
  created_at timestamptz not null default now(),
  unique (cluster_id, claim_id)
);
create index claim_cluster_members_claim_idx on claim_cluster_members(claim_id);

create table analyze_templates (
  template_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  prompt_template text not null,
  source_categories jsonb not null default '[]'::jsonb,
  added_subject_refs jsonb not null default '[]'::jsonb,
  block_layout_hint jsonb,
  peer_policy jsonb,
  disclosure_policy jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Each analyze_template_runs row is a sealed memo: the snapshot anchors
-- the evidence, blocks holds the rendered Block[] payload, and
-- template_version is pinned at run time so editing the template later
-- does not rewrite history. snapshot_id intentionally lacks ON DELETE
-- CASCADE (mirrors chat_messages): deleting a referenced snapshot must
-- fail loudly, not silently orphan the memo.
create table analyze_template_runs (
  run_id uuid primary key default gen_random_uuid(),
  template_id uuid not null references analyze_templates(template_id),
  template_version integer not null,
  playbook_id text,
  run_metadata jsonb not null default '{}'::jsonb,
  snapshot_id uuid not null references snapshots(snapshot_id),
  blocks jsonb not null,
  created_at timestamptz not null default now()
);
create index analyze_template_runs_template_created_idx
  on analyze_template_runs(template_id, created_at desc, run_id desc);
create index analyze_templates_user_template_idx
  on analyze_templates(user_id, template_id);
create index analyze_template_runs_playbook_created_idx
  on analyze_template_runs(playbook_id, created_at desc)
  where playbook_id is not null;

create table agents (
  agent_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  thesis text not null,
  universe jsonb not null,
  source_policy jsonb,
  cadence text not null,
  prompt_template text,
  alert_rules jsonb not null default '[]'::jsonb,
  watermarks jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table agent_thesis_versions (
  thesis_version_id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(agent_id) on delete cascade,
  version integer not null check (version > 0),
  thesis text not null check (length(btrim(thesis)) > 0),
  subject_ref jsonb not null check (jsonb_typeof(subject_ref) = 'object'),
  conditions jsonb not null check (jsonb_typeof(conditions) = 'array'),
  created_at timestamptz not null default now(),
  unique (agent_id, version)
);

create index agent_thesis_versions_agent_created_idx
  on agent_thesis_versions(agent_id, version desc);

create table agent_thesis_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  thesis_version_id uuid not null references agent_thesis_versions(thesis_version_id) on delete cascade,
  run_id uuid not null,
  snapshot_id uuid not null references snapshots(snapshot_id) on delete cascade,
  input_hash text not null check (length(btrim(input_hash)) between 1 and 512),
  results jsonb not null check (jsonb_typeof(results) = 'array'),
  model_version text,
  prompt_version text not null check (length(btrim(prompt_version)) > 0),
  assessed_at timestamptz not null default now(),
  unique (thesis_version_id, input_hash)
);

create index agent_thesis_assessments_version_assessed_idx
  on agent_thesis_assessments(thesis_version_id, assessed_at desc);


create table findings (
  finding_id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(agent_id) on delete cascade,
  snapshot_id uuid not null references snapshots(snapshot_id) on delete cascade,
  subject_refs jsonb not null,
  claim_cluster_ids jsonb not null default '[]'::jsonb,
  severity finding_severity not null,
  headline text not null,
  summary_blocks jsonb not null,
  created_at timestamptz not null default now()
);
-- findings must point at a sealed snapshot and remain user-facing artifacts.
create index findings_agent_created_idx on findings(agent_id, created_at desc);

create table screener_screens (
  screen_id uuid primary key,
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  definition jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  check (created_at <= updated_at)
);
create index screener_screens_user_updated_idx on screener_screens(user_id, updated_at desc);

alter table run_activities add constraint run_activities_agent_id_fkey
  foreign key (agent_id) references agents(agent_id) on delete cascade not valid;

create table agent_run_logs (
  agent_run_log_id uuid primary key default gen_random_uuid(),
  agent_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_ms integer,
  inputs_watermark jsonb,
  outputs_summary jsonb,
  status text not null default 'running',
  error text,
  claim_expires_at timestamptz
);
create index agent_run_logs_agent_started_idx on agent_run_logs(agent_id, started_at desc);
create unique index if not exists agent_run_logs_one_running_per_agent_idx
  on agent_run_logs(agent_id)
  where agent_id is not null
    and status = 'running'
    and ended_at is null;

create table alerts_fired (
  alert_fired_id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references agents(agent_id) on delete cascade,
  run_id uuid not null references agent_run_logs(agent_run_log_id) on delete cascade,
  rule_id text not null,
  finding_id uuid not null references findings(finding_id) on delete cascade,
  channels jsonb not null,
  trigger_refs jsonb not null,
  status text not null default 'pending_notification',
  notification_delivery jsonb not null default '{}'::jsonb,
  delivery_attempts integer not null default 0,
  last_delivery_error text,
  last_delivery_at timestamptz,
  fired_at timestamptz not null default now(),
  unique (agent_id, run_id, rule_id, finding_id),
  constraint alerts_fired_channels_array_chk check (jsonb_typeof(channels) = 'array'),
  constraint alerts_fired_trigger_refs_array_chk check (jsonb_typeof(trigger_refs) = 'array'),
  constraint alerts_fired_notification_delivery_object_chk check (jsonb_typeof(notification_delivery) = 'object'),
  constraint alerts_fired_delivery_attempts_nonnegative_chk check (delivery_attempts >= 0),
  constraint alerts_fired_status_chk check (status in ('pending_notification', 'delivering', 'notified', 'failed', 'acknowledged'))
);
create index alerts_fired_agent_fired_idx on alerts_fired(agent_id, fired_at desc);
create index alerts_fired_run_idx on alerts_fired(run_id);
create index alerts_fired_finding_idx on alerts_fired(finding_id);
create index alerts_fired_pending_delivery_idx on alerts_fired(fired_at asc) where status = 'pending_notification';

create table research_grids (
  grid_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  name text not null,
  description text,
  universe_spec jsonb not null,
  column_specs jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (created_at <= updated_at)
);

create table grid_runs (
  grid_run_id uuid primary key default gen_random_uuid(),
  grid_id uuid not null references research_grids(grid_id) on delete cascade,
  user_id uuid not null references users(user_id) on delete cascade,
  status text not null check (status in ('pending','running','partial','completed','failed')),
  as_of timestamptz not null,
  -- Frozen at start: [{column_instance_id, column_key, params, position}] (0050).
  column_instances jsonb check (column_instances is null or jsonb_typeof(column_instances) = 'array'),
  financial_mode text check (financial_mode in ('shadow', 'enforce')),
  cell_total integer not null default 0 check (cell_total >= 0),
  cell_done integer not null default 0 check (cell_done >= 0),
  dropped_row_count integer not null default 0 check (dropped_row_count >= 0),
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  check (cell_done <= cell_total),
  check (completed_at is null or completed_at >= started_at)
);

create table grid_rows (
  grid_row_id uuid primary key default gen_random_uuid(),
  grid_run_id uuid not null references grid_runs(grid_run_id) on delete cascade,
  row_number integer not null check (row_number >= 0),
  subject_ref jsonb not null,
  period_context jsonb,
  status text not null check (status in ('pending','resolved','failed')),
  created_at timestamptz not null default now(),
  unique (grid_run_id, row_number)
);

create table grid_cells (
  grid_cell_id uuid primary key default gen_random_uuid(),
  grid_row_id uuid not null references grid_rows(grid_row_id) on delete cascade,
  grid_run_id uuid not null references grid_runs(grid_run_id) on delete cascade,
  column_key text not null,
  column_instance_id text not null,
  status text not null check (status in ('pending','ok','missing_data','no_coverage','error')),
  display jsonb,
  snapshot_id uuid references snapshots(snapshot_id),
  primary_ref jsonb,
  coverage_flag text,
  computed_at timestamptz,
  financial_run_id uuid,
  financial_unit_id text,
  certificate_digest text check (certificate_digest is null or certificate_digest ~ '^[0-9a-f]{64}$'),
  financial_block jsonb,
  constraint grid_cells_row_instance_key unique (grid_row_id, column_instance_id),
  constraint grid_cells_financial_lineage check (
    (financial_run_id is null and financial_unit_id is null and certificate_digest is null and financial_block is null)
    or (financial_run_id is not null and financial_unit_id is not null and certificate_digest is not null and snapshot_id is not null
        and jsonb_typeof(financial_block) = 'object' and financial_block->>'kind' = 'financial_answer')
  )
);

create index research_grids_user_idx on research_grids(user_id);
create index grid_runs_grid_idx on grid_runs(grid_id, started_at desc);
create index grid_rows_run_idx on grid_rows(grid_run_id);
create index grid_cells_row_idx on grid_cells(grid_row_id);
create index grid_cells_snapshot_idx on grid_cells(snapshot_id);

create table artifact_ingestion_ledger (
  ledger_id          uuid primary key default gen_random_uuid(),
  provider           text not null,
  release_tag        text not null,
  market             text not null,
  schema_version     text not null,
  bundle_asset_name  text not null,
  sha256             text not null,
  as_of_date         date not null,
  source_id          uuid not null references sources(source_id),
  ingestion_batch_id uuid not null,
  rows_total         integer not null default 0 check (rows_total >= 0),
  rows_ingested      integer not null default 0 check (rows_ingested >= 0),
  rows_skipped       integer not null default 0 check (rows_skipped >= 0),
  status             text not null default 'succeeded' check (status in ('succeeded', 'partial', 'failed')),
  started_at         timestamptz not null,
  finished_at        timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  unique (release_tag, market, sha256),
  check (finished_at >= started_at)
);

create index artifact_ingestion_ledger_lookup_idx
  on artifact_ingestion_ledger(release_tag, market, as_of_date desc, finished_at desc);

-- Verified finance: definitions and run ledger (migration 0047).
create table financial_definition_versions (
  definition_version_id uuid primary key default gen_random_uuid(),
  catalog_version text not null check (length(btrim(catalog_version)) > 0),
  definition_kind text not null check (definition_kind in ('metric', 'ratio', 'operation')),
  definition_key text not null check (definition_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  definition_version text not null check (length(btrim(definition_version)) > 0),
  metric_id uuid references metrics(metric_id),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  definition_hash text not null check (definition_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (definition_kind, definition_key, definition_version)
);
create trigger financial_definition_versions_append_only
before update on financial_definition_versions
for each row execute function prevent_financial_record_update();

create table financial_plans (
  plan_id uuid primary key,
  user_id uuid not null references users(user_id) on delete cascade,
  origin_kind text not null check (origin_kind in ('chat_request', 'analyze_section', 'grid_run', 'thesis_condition', 'discovery_criterion', 'api_request')),
  origin_ref text not null check (length(btrim(origin_ref)) > 0),
  catalog_version text not null check (length(btrim(catalog_version)) > 0),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  semantic_hash text not null check (semantic_hash ~ '^[0-9a-f]{64}$'),
  binding_hash text not null check (binding_hash ~ '^[0-9a-f]{64}$'),
  interpretation text,
  created_at timestamptz not null default now(),
  unique (plan_id, user_id),
  constraint financial_plans_identity check (plan->>'plan_id' = plan_id::text)
);
create trigger financial_plans_append_only
before update on financial_plans
for each row execute function prevent_financial_record_update();

create table financial_runs (
  run_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(user_id) on delete cascade,
  parent_kind text not null check (parent_kind in ('chat_thread', 'analyze_memo_run', 'analyst_grid_run', 'thesis_version', 'discovery_run', 'screener_valuation_run')),
  parent_id uuid not null,
  parent_version text not null check (length(btrim(parent_version)) > 0),
  request_key text not null check (length(request_key) between 1 and 200),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  plan_id uuid not null,
  feature_mode text not null check (feature_mode in ('off', 'shadow', 'enforce')),
  knowledge_cutoff timestamptz not null,
  policies jsonb not null check (jsonb_typeof(policies) = 'object'),
  -- The source classes the run's authority allowed when it was reserved (#444):
  -- binding uses them on every attempt, and the seal re-checks them. A run that
  -- states none was granted SEC filings only, as every surface was before.
  allowed_source_classes text[] not null default '{sec_filing}'
    constraint financial_runs_allowed_source_classes check (
      cardinality(allowed_source_classes) > 0
      and allowed_source_classes <@ array['sec_filing', 'issuer_disclosure', 'licensed_fundamentals', 'market_data']::text[]
    ),
  replay_of_run_id uuid references financial_runs(run_id),
  execution_state text not null default 'pending'
    check (execution_state in ('pending', 'running', 'ready_to_seal', 'completed', 'failed', 'cancelled')),
  coverage_state text check (coverage_state in ('complete', 'partial', 'none')),
  bound_at timestamptz,
  lease_owner text,
  lease_epoch bigint not null default 0 check (lease_epoch >= 0),
  lease_expires_at timestamptz,
  cancel_requested_at timestamptz,
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references financial_plans(plan_id, user_id),
  unique (user_id, parent_kind, parent_id, request_key),
  constraint financial_runs_lease check ((lease_owner is null) = (lease_expires_at is null)),
  constraint financial_runs_failure check ((execution_state = 'failed') = (failure_code is not null))
);
create index financial_runs_owner_idx on financial_runs(user_id, created_at desc);
create index financial_runs_expired_lease_idx on financial_runs(lease_expires_at)
  where execution_state in ('pending', 'running');

create function guard_financial_run_update() returns trigger
language plpgsql
as $$
begin
  if (new.user_id, new.parent_kind, new.parent_id, new.parent_version, new.request_key, new.request_hash,
      new.plan_id, new.feature_mode, new.knowledge_cutoff, new.policies, new.allowed_source_classes, new.replay_of_run_id, new.created_at)
     is distinct from
     (old.user_id, old.parent_kind, old.parent_id, old.parent_version, old.request_key, old.request_hash,
      old.plan_id, old.feature_mode, old.knowledge_cutoff, old.policies, old.allowed_source_classes, old.replay_of_run_id, old.created_at) then
    raise exception 'financial_runs identity, plan, and policy columns are immutable';
  end if;
  if old.execution_state in ('completed', 'failed', 'cancelled') and new.execution_state is distinct from old.execution_state then
    raise exception 'financial run % is terminal (%)', old.run_id, old.execution_state;
  end if;
  if new.lease_epoch < old.lease_epoch then
    raise exception 'financial run lease epochs never decrease';
  end if;
  return new;
end;
$$;
create trigger financial_runs_guard
before update on financial_runs
for each row execute function guard_financial_run_update();

create table financial_run_units (
  run_id uuid not null references financial_runs(run_id) on delete cascade,
  unit_id text not null check (unit_id ~ '^[a-z][a-z0-9_]{0,63}$'),
  unit_kind text not null check (unit_kind in ('chat_section', 'analyze_section', 'grid_cell', 'thesis_condition', 'discovery_assessment', 'screener_valuation')),
  output_ids jsonb not null check (jsonb_typeof(output_ids) = 'array' and jsonb_array_length(output_ids) > 0),
  closure_node_ids jsonb not null check (jsonb_typeof(closure_node_ids) = 'array' and jsonb_array_length(closure_node_ids) > 0),
  closure_hash text not null check (closure_hash ~ '^[0-9a-f]{64}$'),
  state text not null default 'pending' check (state in ('pending', 'computed', 'sealed', 'rejected')),
  coverage_state text check (coverage_state in ('complete', 'partial', 'none')),
  rejection_code text,
  snapshot_id uuid references snapshots(snapshot_id),
  certificate_digest text check (certificate_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (run_id, unit_id),
  constraint financial_run_units_sealed check ((state = 'sealed') = (snapshot_id is not null and certificate_digest is not null)),
  constraint financial_run_units_rejected check ((state = 'rejected') = (rejection_code is not null))
);
create index financial_run_units_pending_idx on financial_run_units(run_id) where state in ('pending', 'computed');

create function guard_financial_run_unit_update() returns trigger
language plpgsql
as $$
begin
  if (new.run_id, new.unit_id, new.unit_kind, new.output_ids, new.closure_node_ids, new.closure_hash, new.created_at)
     is distinct from
     (old.run_id, old.unit_id, old.unit_kind, old.output_ids, old.closure_node_ids, old.closure_hash, old.created_at) then
    raise exception 'financial_run_units membership and closure are immutable';
  end if;
  if old.state in ('sealed', 'rejected') and new is distinct from old then
    raise exception 'financial run unit %/% is final (%)', old.run_id, old.unit_id, old.state;
  end if;
  return new;
end;
$$;
create trigger financial_run_units_guard
before update on financial_run_units
for each row execute function guard_financial_run_unit_update();

alter table computations add constraint computations_financial_run_id_fkey
  foreign key (financial_run_id) references financial_runs(run_id) on delete cascade not valid;

-- A bound input is a fact with its two proofs, or a price observation.
create table financial_run_inputs (
  run_id uuid not null references financial_runs(run_id) on delete cascade,
  input_slot text not null check (input_slot ~ '^[a-z][a-z0-9_]{0,63}$'),
  binding_status text not null check (binding_status in ('bound', 'gap')),
  fact_id uuid references facts(fact_id),
  publication_attestation_id uuid references source_publication_attestations(attestation_id),
  precision_attestation_id uuid references fact_precision_attestations(precision_attestation_id),
  price_observation_id uuid references price_observations(observation_id),
  bound_payload jsonb check (bound_payload is null or jsonb_typeof(bound_payload) = 'object'),
  payload_hash text check (payload_hash ~ '^[0-9a-f]{64}$'),
  gap_reason text,
  selection_policy_version text not null check (length(btrim(selection_policy_version)) > 0),
  candidate_set_digest text not null check (candidate_set_digest ~ '^[0-9a-f]{64}$'),
  candidate_count integer not null check (candidate_count >= 0),
  truncated boolean not null default false,
  bound_at timestamptz not null default now(),
  primary key (run_id, input_slot),
  constraint financial_run_inputs_binding check (
    (binding_status = 'bound' and bound_payload is not null and payload_hash is not null and gap_reason is null
       and ((fact_id is not null and publication_attestation_id is not null and precision_attestation_id is not null and price_observation_id is null)
         or (price_observation_id is not null and fact_id is null and publication_attestation_id is null and precision_attestation_id is null)))
    or (binding_status = 'gap' and gap_reason is not null and bound_payload is null and payload_hash is null)
  )
);
create trigger financial_run_inputs_append_only
before update on financial_run_inputs
for each row execute function prevent_financial_record_update();

create table financial_run_events (
  run_id uuid not null references financial_runs(run_id) on delete cascade,
  sequence bigint not null check (sequence > 0),
  event_kind text not null check (event_kind in (
    'run_created', 'lease_acquired', 'lease_expired', 'inputs_bound', 'unit_computed', 'unit_sealed', 'unit_rejected',
    'run_ready_to_seal', 'run_completed', 'run_failed', 'run_cancelled'
  )),
  unit_id text,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  primary key (run_id, sequence)
);
create trigger financial_run_events_append_only
before update on financial_run_events
for each row execute function prevent_financial_record_update();

create table financial_results (
  result_id uuid primary key default gen_random_uuid(),
  run_id uuid not null references financial_runs(run_id) on delete cascade,
  output_id text not null check (output_id ~ '^[a-z][a-z0-9_]{0,63}$'),
  node_id text not null check (node_id ~ '^[a-z][a-z0-9_]{0,63}$'),
  unit_id text not null,
  computation_id uuid,
  state text not null check (state in ('draft', 'finalized')),
  disposition text not null check (disposition in (
    'computed', 'verified', 'missing', 'unsupported', 'not_applicable', 'undefined', 'incompatible', 'blocked_dependency', 'execution_error'
  )),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  dependencies jsonb not null check (jsonb_typeof(dependencies) = 'array'),
  result_hash text not null check (result_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  unique (run_id, output_id),
  foreign key (run_id, unit_id) references financial_run_units(run_id, unit_id),
  foreign key (computation_id, run_id) references computations(computation_id, financial_run_id),
  constraint financial_results_state check (
    (state = 'draft' and disposition <> 'verified' and finalized_at is null)
    or (state = 'finalized' and disposition <> 'computed' and finalized_at is not null)
  )
);
create index financial_results_node_idx on financial_results(run_id, node_id);

-- Payloads and hashes never change. The only transition is draft -> finalized,
-- which may award 'verified' only to a computed result; finalized rows are frozen.
create function guard_financial_result_update() returns trigger
language plpgsql
as $$
begin
  if old.state = 'finalized' then
    raise exception 'finalized financial results are immutable';
  end if;
  if (new.result_id, new.run_id, new.output_id, new.node_id, new.unit_id, new.computation_id, new.payload, new.dependencies, new.result_hash, new.created_at)
     is distinct from
     (old.result_id, old.run_id, old.output_id, old.node_id, old.unit_id, old.computation_id, old.payload, old.dependencies, old.result_hash, old.created_at) then
    raise exception 'financial result payloads are immutable';
  end if;
  if new.state = 'finalized' and new.disposition is distinct from old.disposition
     and not (old.disposition = 'computed' and new.disposition = 'verified') then
    raise exception 'finalization may only verify a computed result';
  end if;
  return new;
end;
$$;
create trigger financial_results_guard
before update on financial_results
for each row execute function guard_financial_result_update();

create table snapshot_financial_runs (
  snapshot_id uuid not null references snapshots(snapshot_id) on delete cascade,
  run_id uuid not null,
  unit_id text not null,
  certificate jsonb not null check (jsonb_typeof(certificate) = 'object'),
  certificate_digest text not null check (certificate_digest ~ '^[0-9a-f]{64}$'),
  result_ids jsonb not null check (jsonb_typeof(result_ids) = 'array'),
  presentation_hash text not null check (presentation_hash ~ '^[0-9a-f]{64}$'),
  verifier_version text not null check (length(btrim(verifier_version)) > 0),
  created_at timestamptz not null default now(),
  primary key (snapshot_id, run_id, unit_id),
  unique (run_id, unit_id),
  foreign key (run_id, unit_id) references financial_run_units(run_id, unit_id)
);
create trigger snapshot_financial_runs_append_only
before update on snapshot_financial_runs
for each row execute function prevent_financial_record_update();

-- A certificate and its sealed unit must agree at commit, in either write order.
create function check_financial_certificate_unit() returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from financial_run_units u
     where u.run_id = new.run_id and u.unit_id = new.unit_id and u.state = 'sealed'
       and u.snapshot_id = new.snapshot_id and u.certificate_digest = new.certificate_digest
  ) then
    raise exception 'certificate for %/% does not match a sealed unit', new.run_id, new.unit_id;
  end if;
  return null;
end;
$$;
create constraint trigger snapshot_financial_runs_sealed_unit
after insert on snapshot_financial_runs
deferrable initially deferred
for each row execute function check_financial_certificate_unit();

create function check_financial_unit_certificate() returns trigger
language plpgsql
as $$
begin
  if new.state = 'sealed' and not exists (
    select 1 from snapshot_financial_runs c
     where c.run_id = new.run_id and c.unit_id = new.unit_id
       and c.snapshot_id = new.snapshot_id and c.certificate_digest = new.certificate_digest
  ) then
    raise exception 'sealed unit %/% has no matching certificate', new.run_id, new.unit_id;
  end if;
  return null;
end;
$$;
create constraint trigger financial_run_units_sealed_certificate
after insert or update on financial_run_units
deferrable initially deferred
for each row execute function check_financial_unit_certificate();

-- Verified numerical memo sections, written only by the finalization transaction
-- that seals their snapshot and certificate (0049).
create table analyze_run_financial_sections (
  analyze_run_id uuid not null references analyze_template_runs(run_id) on delete cascade,
  section_id text not null check (section_id ~ '^[a-z][a-z0-9_]{0,63}$'),
  financial_run_id uuid not null,
  unit_id text not null,
  snapshot_id uuid not null,
  certificate_digest text not null check (certificate_digest ~ '^[0-9a-f]{64}$'),
  block jsonb not null check (jsonb_typeof(block) = 'object' and block->>'kind' = 'financial_answer'),
  created_at timestamptz not null default now(),
  primary key (analyze_run_id, section_id),
  unique (financial_run_id, unit_id),
  -- A section is the sealed block itself; it goes with its certificate (0051).
  foreign key (snapshot_id, financial_run_id, unit_id) references snapshot_financial_runs(snapshot_id, run_id, unit_id) on delete cascade
);
create trigger analyze_run_financial_sections_append_only
before update on analyze_run_financial_sections
for each row execute function prevent_financial_record_update();

-- Certified grid cells reference their certificate (0050); declared here
-- because snapshot_financial_runs is created after grid_cells.
alter table grid_cells add constraint grid_cells_financial_certificate
  foreign key (snapshot_id, financial_run_id, financial_unit_id) references snapshot_financial_runs(snapshot_id, run_id, unit_id);
create unique index grid_cells_financial_unit_uidx on grid_cells(financial_run_id, financial_unit_id) where financial_run_id is not null;

-- Verified finance: erasure (0051). A deleted financial run takes its plan,
-- inputs, results, certificates, certificate snapshots, replays, and every
-- surface copy of its sealed block with it.

-- The engine: deleting a run removes what the plain cascades cannot — replays
-- that re-derive its values, then its certificates, results, and units, then
-- the certificate snapshots, which finalization creates for its unit alone.
-- Each surface's copy goes with the certificate (below).
create function erase_financial_run_dependents() returns trigger
language plpgsql
as $$
declare
  certificate_snapshots uuid[];
begin
  delete from financial_runs where replay_of_run_id = old.run_id;
  select coalesce(array_agg(snapshot_id), '{}') into certificate_snapshots
    from snapshot_financial_runs where run_id = old.run_id;
  delete from snapshot_financial_runs where run_id = old.run_id;
  delete from financial_results where run_id = old.run_id;
  delete from financial_run_units where run_id = old.run_id;
  delete from snapshots where snapshot_id = any(certificate_snapshots);
  return old;
end;
$$;
create trigger financial_runs_erase_dependents
before delete on financial_runs
for each row execute function erase_financial_run_dependents();

-- The plan holds the owner's words and thresholds; it goes with its last run.
create function erase_orphaned_financial_plan() returns trigger
language plpgsql
as $$
begin
  delete from financial_plans p
   where p.plan_id = old.plan_id and p.user_id = old.user_id
     and not exists (select 1 from financial_runs r where r.plan_id = old.plan_id and r.user_id = old.user_id);
  return null;
end;
$$;
create trigger financial_runs_erase_orphaned_plan
after delete on financial_runs
for each row execute function erase_orphaned_financial_plan();

-- Surface copies of a certificate's sealed block. Thesis and Discovery keep
-- only ids and hashes of the certificate, which then read as unavailable.

-- Memo sections cascade from their certificate (see analyze_run_financial_sections).

-- A chat answer is the assistant message carrying the certificate's snapshot.
create function erase_chat_financial_copy() returns trigger
language plpgsql
as $$
begin
  delete from chat_messages where snapshot_id = old.snapshot_id;
  update chat_threads set latest_snapshot_id = null where latest_snapshot_id = old.snapshot_id;
  return old;
end;
$$;
create trigger snapshot_financial_runs_erase_chat_copy
before delete on snapshot_financial_runs
for each row execute function erase_chat_financial_copy();

-- A grid cell stays in its grid, as an explicit gap with no value.
create function erase_grid_financial_copy() returns trigger
language plpgsql
as $$
begin
  update grid_cells
     set status = 'error', display = '{"value": "—", "tone": null}'::jsonb, snapshot_id = null, primary_ref = null,
         coverage_flag = 'financial_result_erased', financial_run_id = null, financial_unit_id = null,
         certificate_digest = null, financial_block = null
   where financial_run_id = old.run_id and financial_unit_id = old.unit_id;
  return old;
end;
$$;
create trigger snapshot_financial_runs_erase_grid_copy
before delete on snapshot_financial_runs
for each row execute function erase_grid_financial_copy();

-- Deleting a run's parent, or evidence a run bound, deletes the run. One
-- function for both: tg_argv names the financial_runs/financial_run_inputs
-- predicate and the deleted row's key column.
--
-- Parents: AFTER, so the parent's own cascades finish first and erasure never
-- touches a row being deleted. Evidence: BEFORE, because the run's inputs
-- reference the row. Precision attestations need no trigger: they are only
-- ever deleted by the cascade from their fact, whose trigger already ran.
create function erase_financial_runs_referencing() returns trigger
language plpgsql
as $$
begin
  execute format('delete from financial_runs where %s', tg_argv[0]) using (to_jsonb(old) ->> tg_argv[1])::uuid;
  return old;
end;
$$;
create trigger chat_threads_erase_financial_runs
after delete on chat_threads
for each row execute function erase_financial_runs_referencing($$parent_kind = 'chat_thread' and parent_id = $1$$, 'thread_id');
create trigger analyze_template_runs_erase_financial_runs
after delete on analyze_template_runs
for each row execute function erase_financial_runs_referencing($$parent_kind = 'analyze_memo_run' and parent_id = $1$$, 'run_id');
create trigger grid_runs_erase_financial_runs
after delete on grid_runs
for each row execute function erase_financial_runs_referencing($$parent_kind = 'analyst_grid_run' and parent_id = $1$$, 'grid_run_id');
create trigger agent_thesis_versions_erase_financial_runs
after delete on agent_thesis_versions
for each row execute function erase_financial_runs_referencing($$parent_kind = 'thesis_version' and parent_id = $1$$, 'thesis_version_id');
create trigger discovery_runs_erase_financial_runs
after delete on discovery_runs
for each row execute function erase_financial_runs_referencing($$parent_kind = 'discovery_run' and parent_id = $1$$, 'run_id');
create trigger facts_erase_financial_runs
before delete on facts
for each row execute function erase_financial_runs_referencing($$run_id in (select run_id from financial_run_inputs where fact_id = $1)$$, 'fact_id');
create trigger source_publication_attestations_erase_financial_runs
before delete on source_publication_attestations
for each row execute function erase_financial_runs_referencing($$run_id in (select run_id from financial_run_inputs where publication_attestation_id = $1)$$, 'attestation_id');

-- The screener's market cap and P/E (0071, #444). A batch certifies the
-- screener universe in runs of at most 25 issuers, each under its own
-- screener_valuation_runs row. One service user owns every such run:
-- financial_runs.user_id is required, and these runs belong to no person.
insert into users (user_id, email, display_name)
values ('00000000-0000-4000-8000-0000000005ee', 'screener-certification@system.invalid', 'Screener certification')
on conflict (user_id) do nothing;

-- One certification run: its cutoff, and the issuer each plan row values. A
-- unit id cannot hold a UUID, so a sealed figure finds its issuer here.
-- Deleting the row erases its financial run.
create table screener_valuation_runs (
  screener_valuation_run_id uuid primary key default gen_random_uuid(),
  as_of timestamptz not null,
  -- [{"row": 0, "issuer_id": "...", "listing_id": "..." or null, "timezone": "America/New_York"}]
  subjects jsonb not null check (jsonb_typeof(subjects) = 'array' and jsonb_array_length(subjects) between 1 and 25),
  created_at timestamptz not null default now()
);
create index screener_valuation_runs_as_of_idx on screener_valuation_runs(as_of);
create trigger screener_valuation_runs_erase_financial_runs
after delete on screener_valuation_runs
for each row execute function erase_financial_runs_referencing($$parent_kind = 'screener_valuation_run' and parent_id = $1$$, 'screener_valuation_run_id');

-- An issuer's latest certified market cap or P/E, or the gap the engine
-- sealed instead, written by the finalization transaction that seals it.
-- A refresh replaces the row, never with an older cutoff, and never a value
-- with a gap in the value's own session. The row goes with its certificate,
-- so erased evidence takes the value with it.
create table screener_certified_valuations (
  issuer_id uuid not null references issuers(issuer_id) on delete cascade,
  valuation text not null check (valuation in ('market_cap', 'pe_ratio')),
  knowledge_cutoff timestamptz not null,
  -- The last regular session the cutoff had closed, in the listing's zone.
  -- The screener shows the value until a later session closes.
  session_date date not null,
  value numeric,
  -- The price's currency; a P/E has none.
  currency text check (currency ~ '^[A-Z]{3}$'),
  reason_code text,
  -- The one active common-stock listing the figure is priced on; null when
  -- the issuer had several.
  listing_id uuid references listings(listing_id) on delete cascade,
  snapshot_id uuid not null,
  financial_run_id uuid not null,
  financial_unit_id text not null,
  primary key (issuer_id, valuation),
  unique (financial_run_id, financial_unit_id),
  constraint screener_certified_valuations_value check ((value is null) <> (reason_code is null)),
  constraint screener_certified_valuations_currency check ((currency is not null) = (valuation = 'market_cap' and value is not null)),
  constraint screener_certified_valuations_market_cap check (valuation <> 'market_cap' or value >= 0),
  foreign key (snapshot_id, financial_run_id, financial_unit_id) references snapshot_financial_runs(snapshot_id, run_id, unit_id) on delete cascade
);

-- Scenario price comparisons (0079, #224): which sealed P/E scenario a
-- comparison snapshot compares, and the hash of the comparison content it
-- sealed, written in the seal's transaction. A comparison copies its
-- scenario's certified values and the owner's P/E, so whatever deletes the
-- certificate deletes the comparison's chat message and snapshot (0051).
create table scenario_price_comparisons (
  snapshot_id uuid primary key references snapshots(snapshot_id) on delete cascade,
  scenario_snapshot_id uuid not null,
  scenario_run_id uuid not null,
  scenario_unit_id text not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  foreign key (scenario_snapshot_id, scenario_run_id, scenario_unit_id) references snapshot_financial_runs(snapshot_id, run_id, unit_id) on delete cascade
);
create index scenario_price_comparisons_scenario_idx on scenario_price_comparisons(scenario_snapshot_id, scenario_run_id, scenario_unit_id);
create trigger scenario_price_comparisons_append_only
before update on scenario_price_comparisons
for each row execute function prevent_financial_record_update();

-- BEFORE, like the chat copy's trigger: the comparison snapshots go first,
-- taking their bindings by cascade. The binding's own cascade covers what
-- this trigger misses: the trigger disabled, or an erasure under repeatable
-- read that does not see a binding committed after its snapshot. It removes
-- only the binding, so the comparison reads unproven, while its message and
-- snapshot remain.
create function erase_scenario_price_comparisons() returns trigger
language plpgsql
as $$
declare
  comparison_snapshots uuid[];
begin
  select coalesce(array_agg(snapshot_id), '{}') into comparison_snapshots
    from scenario_price_comparisons
   where scenario_snapshot_id = old.snapshot_id and scenario_run_id = old.run_id and scenario_unit_id = old.unit_id;
  delete from chat_messages where snapshot_id = any(comparison_snapshots);
  update chat_threads set latest_snapshot_id = null where latest_snapshot_id = any(comparison_snapshots);
  delete from snapshots where snapshot_id = any(comparison_snapshots);
  return old;
end;
$$;
create trigger snapshot_financial_runs_erase_price_comparisons
before delete on snapshot_financial_runs
for each row execute function erase_scenario_price_comparisons();

-- Calls (0082, ADR 0005, #604): the agent's opinion, stored unchanged, with
-- the certified run its inputs come from, the Call date, the owner settings
-- it used, a fingerprint of its bound inputs and the hash of the block its
-- seal generated. Whatever deletes the inputs' certificate deletes the Call's
-- chat message and snapshot (0051, as 0079 does for a comparison).
create table calls (
  snapshot_id uuid primary key references snapshots(snapshot_id) on delete cascade,
  inputs_snapshot_id uuid not null,
  inputs_run_id uuid not null,
  inputs_unit_id text not null,
  call_date date not null,
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  inputs_fingerprint text not null check (inputs_fingerprint ~ '^[0-9a-f]{64}$'),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  foreign key (inputs_snapshot_id, inputs_run_id, inputs_unit_id) references snapshot_financial_runs(snapshot_id, run_id, unit_id) on delete cascade
);
create index calls_inputs_idx on calls(inputs_snapshot_id, inputs_run_id, inputs_unit_id);
create trigger calls_append_only
before update on calls
for each row execute function prevent_financial_record_update();

-- BEFORE, like 0079's: the Call snapshots go first, taking their rows by
-- cascade; the row's own cascade covers an erasure this trigger misses.
create function erase_calls() returns trigger
language plpgsql
as $$
declare
  call_snapshots uuid[];
begin
  select coalesce(array_agg(snapshot_id), '{}') into call_snapshots
    from calls
   where inputs_snapshot_id = old.snapshot_id and inputs_run_id = old.run_id and inputs_unit_id = old.unit_id;
  delete from chat_messages where snapshot_id = any(call_snapshots);
  update chat_threads set latest_snapshot_id = null where latest_snapshot_id = any(call_snapshots);
  delete from snapshots where snapshot_id = any(call_snapshots);
  return old;
end;
$$;
create trigger snapshot_financial_runs_erase_calls
before delete on snapshot_financial_runs
for each row execute function erase_calls();
