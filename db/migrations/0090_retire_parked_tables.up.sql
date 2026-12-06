-- Retire the financial engine's ledger and the parked feature tables (#845):
-- Agents, Analyze, grids, portfolios, the screener, claim clusters, scenario
-- price comparisons and Calls. No service has read or written them since the
-- Step 3 removals, and their rows go with them.
--
-- Two kept tables point into them. Each keeps its column and its rows and
-- loses only the foreign key: run_activities.agent_id (Home's activity feed
-- still reads past runs) and computations.financial_run_id (the engine's
-- lineage, which nothing reads).

-- These erased a deleted parent's financial runs; the runs are gone.
drop trigger if exists chat_threads_erase_financial_runs on chat_threads;
drop trigger if exists discovery_runs_erase_financial_runs on discovery_runs;
drop trigger if exists facts_erase_financial_runs on facts;
drop trigger if exists source_publication_attestations_erase_financial_runs on source_publication_attestations;

alter table run_activities drop constraint if exists run_activities_agent_id_fkey;
alter table computations drop constraint if exists computations_financial_run_id_fkey;

-- Dependents before what they reference. grid_cells references the
-- certificates, so the grids go first.
drop table if exists grid_cells, grid_rows, grid_runs, research_grids;
drop table if exists
  calls,
  scenario_price_comparisons,
  screener_certified_valuations,
  analyze_run_financial_sections,
  snapshot_financial_runs,
  financial_results,
  financial_run_events,
  financial_run_inputs,
  financial_run_units,
  financial_runs,
  financial_plans,
  financial_definition_versions,
  screener_valuation_runs;
drop table if exists screener_screens, artifact_ingestion_ledger;
drop table if exists alerts_fired, agent_run_logs, findings, agent_thesis_assessments, agent_thesis_versions, agents;
drop table if exists analyze_template_runs, analyze_templates;
drop table if exists portfolio_holdings, portfolios;
drop table if exists claim_cluster_members, claim_clusters;

drop function if exists erase_financial_runs_referencing();
drop function if exists erase_financial_run_dependents();
drop function if exists erase_orphaned_financial_plan();
drop function if exists erase_chat_financial_copy();
drop function if exists erase_grid_financial_copy();
drop function if exists erase_scenario_price_comparisons();
drop function if exists erase_calls();
drop function if exists check_financial_certificate_unit();
drop function if exists check_financial_unit_certificate();
drop function if exists guard_financial_run_update();
drop function if exists guard_financial_run_unit_update();
drop function if exists guard_financial_result_update();

drop type if exists finding_severity;

-- The service user that owned the screener's certification runs (0071).
delete from users where user_id = '00000000-0000-4000-8000-0000000005ee';
