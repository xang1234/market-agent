import assert from "node:assert/strict";
import test from "node:test";

import { stableUuid } from "../src/chat-ids.ts";
import { buildTurnDossier, renderDossierMarkdown, type CompanyRead, type DossierEntry, type FactRow, type TurnDossier } from "../src/dossier.ts";
import type { DailyClose, FloorMath } from "../src/floor-math.ts";
import { AS_OF, companyRead, LISTING, ok, PRICE_SOURCE, quarter, SOURCE, year } from "./dossier-fixtures.ts";

const B = (billions: number) => String(BigInt(billions) * 1_000_000_000n);
const CLOSE = { value: "100", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" };
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };

// Calendar fiscal years. Quarterly diluted EPS of $0.75 from 2020 to 2025, so every TTM is $3.00, each filed 40 days after its period ends.
const QUARTER_ENDS = ["03-31", "06-30", "09-30", "12-31"] as const;
const filed = (end: string) => new Date(Date.parse(`${end}T00:00:00Z`) + 40 * 86_400_000).toISOString().slice(0, 10);
const EPS = [2020, 2021, 2022, 2023, 2024, 2025].flatMap((fy) => [
  ...QUARTER_ENDS.flatMap((end, i) => quarter(`${fy}-${end}`, fy, `Q${i + 1}`, { eps_diluted: "0.75" })),
  ...year(`${fy}-12-31`, fy, { eps_diluted: "3.00" }),
]).map((row) => ({ ...row, as_filed_on: filed(row.period_end!) }));
// The trailing four quarters, FY2025: $100B revenue at a 40% operating margin; FY2025 itself: 10B diluted shares.
const TRAILING = [
  ...QUARTER_ENDS.flatMap((end, i) => quarter(`2025-${end}`, 2025, `Q${i + 1}`, { revenue: B(25), operating_income: B(10) })),
  ...year("2025-12-31", 2025, { revenue: B(100), operating_income: B(40), net_income: B(30), weighted_average_diluted_shares: B(10) }),
];
// Fiscal years before the trailing quarters, on $100B revenue at the net margins given (percent): a median of 15%.
function history(margins: Readonly<Record<number, number>>): FactRow[] {
  return Object.entries(margins).flatMap(([fy, net]) => year(`${fy}-12-31`, Number(fy), { revenue: B(100), operating_income: B(30), net_income: B(net) }));
}
const SIX = { 2019: 10, 2020: 12, 2021: 14, 2022: 16, 2023: 18, 2024: 20 };
const ROWS = [...EPS, ...TRAILING, ...history(SIX)];

// A $60 close every weekday of the five years to 2026-08-31, with a $36 low on 2023-03-15: a trailing P/E of 12x on $3.00.
function weekdays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = Date.parse(`${from}T00:00:00Z`); day <= Date.parse(`${to}T00:00:00Z`); day += 86_400_000) {
    const date = new Date(day);
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) out.push(date.toISOString().slice(0, 10));
  }
  return out;
}
const close = (date: string, value = "60"): DailyClose => ({ date, close: value, source_id: PRICE_SOURCE, as_filed_on: "2026-08-31" });
const CLOSES = weekdays("2021-08-31", "2026-08-31").map((date) => close(date, date === "2023-03-15" ? "36" : "60"));

function build(rows: ReadonlyArray<FactRow>, overrides: Partial<CompanyRead> = {}): TurnDossier {
  return buildTurnDossier({ as_of: AS_OF, companies: [companyRead(rows, { price: ok(CLOSE), splits: SPLITS_NONE, daily_closes: ok(CLOSES), ...overrides })] });
}

function floorOf(dossier: TurnDossier): FloorMath {
  const section = dossier.companies[0]!.floor_math;
  assert.equal(section.status, "ok");
  return section.data;
}

// An entry as the writer's proof shows it.
function shown(dossier: TurnDossier, id: string | null): string {
  const entry = dossier.entries.get(id!) as Exclude<DossierEntry, { kind: "claim" }>;
  return `${entry.label}, ${entry.period}: ${entry.value_text}`;
}

const declined = (reading: { kind: string; reason_code?: string; text?: string }) => [reading.reason_code, reading.text];
const without = (rows: ReadonlyArray<FactRow>, metric: string, end: string, kind?: FactRow["period_kind"]) =>
  rows.filter((row) => row.metric_key !== metric || row.period_end !== end || (kind !== undefined && row.period_kind !== kind));

test("the EPS the price requires at 10x and at its own low P/E over five years of closes, and the nightmare case on flattened EPS below TTM EPS", () => {
  const dossier = build(ROWS);
  const floor = floorOf(dossier);
  assert.equal(floor.kind, "value");
  if (floor.kind !== "value") return;
  assert.equal(shown(dossier, floor.ttm_eps), "TTM diluted EPS, TTM to 2025-12-31: $3.00");
  const [ten, low] = floor.floors;
  assert.equal(ten!.kind === "value" && ten!.multiple, null, "10x is a stated multiple, not an entry");
  assert.equal(ten!.kind === "value" && shown(dossier, ten!.eps), "EPS the price requires at 10x, at the 2026-08-31 price: $10.00");
  assert.equal(low!.kind, "value");
  if (low!.kind !== "value") return;
  // $36 / $3.00 = 12x; $100 / 12 = $8.33.
  assert.equal(low!.label, "the lowest trailing P/E, 2021-08-31 to 2026-08-31 (the 2023-03-15 close on TTM EPS to 2022-12-31)");
  assert.equal(shown(dossier, low!.multiple), "Lowest trailing P/E, 2021-08-31 to 2026-08-31, 2023-03-15 close / TTM diluted EPS to 2022-12-31: 12.00x");
  assert.equal(shown(dossier, low!.eps), "EPS the price requires at the lowest trailing P/E, 2021-08-31 to 2026-08-31, at the 2026-08-31 price: $8.33");

  // 15% median net margin × $100B trailing revenue / 10B shares = $1.50, below $3.00: 10 × $1.50 = $15, 85% under $100.
  const night = floor.nightmare;
  assert.equal(night.kind, "value");
  if (night.kind !== "value") return;
  assert.equal(night.on, "flattened");
  assert.equal(shown(dossier, night.flattened), "Flattened EPS (mid-cycle net margin on trailing revenue), net margins FY2019 to FY2024; revenue for the four quarters to Q4 FY2025: $1.50");
  assert.equal(shown(dossier, night.price), "Nightmare case: 10x flattened EPS, net margins FY2019 to FY2024; revenue for the four quarters to Q4 FY2025: $15.00");
  assert.equal(shown(dossier, night.move), "Nightmare case's move from the 2026-08-31 price, at the 2026-08-31 price: -85.00%");
  assert.equal(night.milder_than_bear_floor, false);
});

test("margins not above mid-cycle: the nightmare case is 10x TTM EPS, and a move milder than -20% says so; exactly -20% does not", () => {
  // A 40% median net margin is $4.00 of flattened EPS, not below $3.00 TTM: 10 × $3.00 = $30, 70% under $100.
  const high = build([...EPS, ...TRAILING, ...history({ 2019: 36, 2020: 38, 2021: 40, 2022: 40, 2023: 42, 2024: 44 })]);
  const night = (floorOf(high) as Extract<FloorMath, { kind: "value" }>).nightmare;
  assert.equal(night.kind === "value" && night.on, "trailing");
  assert.equal(night.kind === "value" && shown(high, night.price), "Nightmare case: 10x TTM diluted EPS, TTM to 2025-12-31: $30.00");
  assert.equal(night.kind === "value" && shown(high, night.move), "Nightmare case's move from the 2026-08-31 price, at the 2026-08-31 price: -70.00%");

  const moveAt = (price: string) => {
    const dossier = build(ROWS, { price: ok({ ...CLOSE, value: price }) });
    const nightmare = (floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).nightmare;
    assert.equal(nightmare.kind, "value");
    return nightmare.kind === "value" ? [shown(dossier, nightmare.move).split(": ")[1], nightmare.milder_than_bear_floor] : [];
  };
  assert.deepEqual(moveAt("16"), ["-6.25%", true]);
  assert.deepEqual(moveAt("18.75"), ["-20.00%", false]);
  assert.deepEqual(moveAt("12"), ["25.00%", true]);
});

test("the section declines on EPS at or below zero, an unverified split history, a stale price, mixed currency, or no TTM", () => {
  const section = (dossier: TurnDossier) => declined(floorOf(dossier) as { kind: string });
  const loss = ROWS.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2025-12-31" && row.period_kind === "fiscal_y" ? { ...row, value: "-0.50" } : row));
  assert.deepEqual(section(build(loss)), ["non_positive_denominator",
    "Floor math is not computed: TTM diluted EPS to 2025-12-31 is -0.50 a share, so there are no earnings to hold a floor multiple against."]);
  assert.deepEqual(section(build(ROWS, { splits: null })), ["split_history_unverified",
    "Floor math is not computed: the split history is not verified through the cutoff, so the price and EPS cannot be put on one share basis."]);
  assert.deepEqual(section(build(ROWS, { price: ok({ ...CLOSE, trade_date: "2026-08-20" }) })), ["stale_input",
    "Floor math is not computed: the latest stored price is older than the last completed trading session."]);
  assert.deepEqual(section(build(ROWS, { price: ok({ ...CLOSE, currency: "EUR" }) })), ["incompatible_currency",
    "Floor math is not computed: TTM diluted EPS to 2025-12-31 is not all in EUR, the price's currency."]);
  assert.deepEqual(section(build(ROWS.filter((row) => row.metric_key !== "eps_diluted"))), ["missing_input", "Floor math is not computed: no diluted EPS is on file."]);
  // The latest end is a quarter; the fiscal year two quarters before it is on file, its quarters are not.
  const ahead = [...ROWS, ...quarter("2026-06-30", 2026, "Q2", { eps_diluted: "0.80" })];
  assert.equal(section(build(ahead))[0], "incomplete_quarter_set");
  assert.deepEqual(section(build(ROWS, { price: { status: "declined", reason_code: "missing_input", text: "No price is stored." } })), ["missing_input", "No price is stored."]);
  assert.equal(build(ROWS, { price: { status: "not_on_file" } }).companies[0]!.floor_math.status, "not_on_file");
});

test("a filer with no operating income line, as banks file, still gets flattened EPS and the nightmare case", () => {
  const dossier = build(ROWS.filter((row) => row.metric_key !== "operating_income"));
  const night = (floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).nightmare;
  assert.equal(night.kind, "value", night.kind === "declined" ? night.text : "");
  if (night.kind !== "value") return;
  assert.equal(shown(dossier, night.flattened), "Flattened EPS (mid-cycle net margin on trailing revenue), net margins FY2019 to FY2024; revenue for the four quarters to Q4 FY2025: $1.50");
  assert.equal(shown(dossier, night.move), "Nightmare case's move from the 2026-08-31 price, at the 2026-08-31 price: -85.00%");
});

test("the nightmare case declines without five fiscal years, diluted shares, revenue in the price's currency, or a positive median margin", () => {
  const nightmare = (dossier: TurnDossier) => declined((floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).nightmare);
  const { 2021: _gap, ...gapped } = SIX;
  assert.deepEqual(nightmare(build([...EPS, ...TRAILING, ...history(gapped)])), ["missing_input",
    "Flattened EPS needs the mid-cycle net margin: 3 consecutive fiscal years before the four quarters to Q4 FY2025 are on file with revenue and net income; 5 are needed."]);
  assert.deepEqual(nightmare(build(without(ROWS, "weighted_average_diluted_shares", "2025-12-31"))), ["ineligible_input",
    "Flattened EPS is not computed: the latest fiscal year's diluted share count is not on file, covers only some share classes, or is not on the price's split basis."]);
  assert.deepEqual(nightmare(build(history({ 2019: -10, 2020: -12, 2021: -14, 2022: 16, 2023: 18, 2024: -20 }).concat(EPS, TRAILING))), ["non_positive_base",
    "Flattened EPS is not computed: the median net margin is zero or negative."]);
  // Quarterly EPS and net income on file, as JPM files, but no quarterly revenue.
  const noQuarterRevenue = ROWS.filter((row) => row.metric_key !== "revenue" || row.period_kind !== "fiscal_q");
  assert.deepEqual(nightmare(build(noQuarterRevenue)), ["missing_input", "Flattened EPS needs the mid-cycle net margin: No fiscal quarter with revenue is on file."]);
  // EPS in euros beside a euro price, revenue in dollars.
  const euro = ROWS.map((row) => (row.metric_key === "eps_diluted" ? { ...row, currency: "EUR" } : row));
  assert.deepEqual(nightmare(build(euro, { price: ok({ ...CLOSE, currency: "EUR" }) })), ["incompatible_currency", "Flattened EPS is not computed: revenue is not in EUR, the price's currency."]);
});

test("the own-low floor reads the longest run of closes to the price with no gap over a week, two years at least and five at most", () => {
  const lowOf = (closes: ReadonlyArray<DailyClose>) => {
    const dossier = build(ROWS, { daily_closes: ok(closes) });
    const low = (floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).floors[1]!;
    return low.kind === "value" ? [low.label, shown(dossier, low.eps)] : declined(low);
  };
  const needs = "and the floor needs 2 years of closes, back to 2024-08-31.";
  // A $15 close the day before the five years is not read.
  assert.deepEqual(lowOf([close("2021-08-30", "15"), ...CLOSES]), [
    "the lowest trailing P/E, 2021-08-31 to 2026-08-31 (the 2023-03-15 close on TTM EPS to 2022-12-31)",
    "EPS the price requires at the lowest trailing P/E, 2021-08-31 to 2026-08-31, at the 2026-08-31 price: $8.33"]);
  // A gap in February 2024 ends the run there, leaving the 2023 low out: $60 / $3.00 = 20x.
  assert.deepEqual(lowOf(CLOSES.filter((row) => row.date < "2024-02-01" || row.date > "2024-02-09")), [
    "the lowest trailing P/E, 2024-02-12 to 2026-08-31 (the 2024-02-12 close on TTM EPS to 2023-12-31)",
    "EPS the price requires at the lowest trailing P/E, 2024-02-12 to 2026-08-31, at the 2026-08-31 price: $5.00"]);
  // Two years back is 2024-08-31: a run from a week after it still covers them, from eight days after it does not.
  const after = CLOSES.filter((row) => row.date >= "2024-09-09");
  assert.deepEqual(lowOf([close("2024-09-07"), ...after])[0], "the lowest trailing P/E, 2024-09-07 to 2026-08-31 (the 2024-09-07 close on TTM EPS to 2024-06-30)");
  assert.deepEqual(lowOf([close("2024-09-08"), ...after]), ["missing_input", `No stored daily close falls between 2021-08-31 and 2024-09-08, ${needs}`]);
  assert.deepEqual(lowOf(CLOSES.filter((row) => row.date >= "2025-12-19")), ["missing_input", `No stored daily close falls between 2021-08-31 and 2025-12-19, ${needs}`]);
  assert.deepEqual(lowOf(CLOSES.filter((row) => row.date <= "2026-08-20")), ["missing_input", `No stored daily close falls between 2026-08-20 and 2026-08-31, ${needs}`]);
  assert.deepEqual(lowOf([]), ["missing_input", `No stored daily close falls between 2021-08-31 and 2026-08-31, ${needs}`]);
});

test("the own-low floor declines on unreadable closes, a gap in the EPS, a TTM at or below zero inside the window, or a close off the split basis", () => {
  const low = (dossier: TurnDossier) => declined((floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).floors[1]!);
  assert.deepEqual(low(build(ROWS, { daily_closes: { status: "not_on_file" } }))[0], "missing_input");
  assert.deepEqual(low(build(ROWS, { daily_closes: { status: "read_failed", reason: "timeout" } })), ["read_failed", "The stored closes could not be read: timeout."]);

  // Q3 2025 not on file: October to December 2025 would read June's TTM.
  assert.deepEqual(low(build(without(ROWS, "eps_diluted", "2025-09-30"))), ["missing_input", "No diluted EPS period on file ends between 2025-06-30 and 2025-12-31."]);
  const crash = ROWS.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2023-03-31" ? { ...row, value: "-5.00" } : row));
  assert.deepEqual(low(build(crash)), ["non_positive_denominator", "TTM diluted EPS to 2023-03-31 is -2.75 a share, so the trailing P/E is undefined on part of 2021-08-31 to 2026-08-31."]);
  // FY2021 diluted EPS filed for continuing operations: January to March 2022 would read a TTM of another scope than today's.
  const scoped = ROWS.map((row) => (row.metric_key === "eps_diluted" && row.period_kind === "fiscal_y" && row.period_end === "2021-12-31" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row));
  assert.deepEqual(low(build(scoped)), ["incompatible_definition", "TTM diluted EPS to 2021-12-31 and to 2025-12-31 are filed under different scopes (continuing operations and total)."]);
  const late = CLOSES.map((row) => (row.date === "2022-05-02" ? { ...row, as_filed_on: "2026-09-04" } : row));
  assert.deepEqual(low(build(ROWS, { daily_closes: ok(late) })), ["incompatible_basis", "The 2022-05-02 close cannot be put on the cutoff's split basis."]);
  // The window's first sessions read a TTM to 2021-06-30, which needs 2020's quarters.
  assert.deepEqual(low(build(without(ROWS, "eps_diluted", "2020-06-30"))), ["incomplete_quarter_set",
    "Of the diluted EPS filed before the 2021-08-31 close: TTM diluted EPS to 2021-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file."]);
  assert.deepEqual(low(build(ROWS.filter((row) => row.metric_key !== "eps_diluted" || row.period_end! >= "2021-09-30"))), ["missing_input",
    "No diluted EPS on file was filed before the 2021-08-31 close."]);
});

test("a close reads only the diluted EPS filed before its session", () => {
  // The FY2022 10-K, with diluted EPS of $4.00 for the year and $1.75 for Q4: filed after the $36 close of 2023-03-15, the close
  // reads the TTM to 2022-09-30, $3.00, so 12x, not 9x.
  const tenK = { fiscal_y: "4.00", fiscal_q: "1.75" } as Readonly<Record<string, string>>;
  const lowAt = (filedOn: string) => {
    const dossier = build(ROWS.map((row) => (row.metric_key === "eps_diluted" && row.period_end === "2022-12-31" ? { ...row, value: tenK[row.period_kind]!, as_filed_on: filedOn } : row)));
    const low = (floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).floors[1]!;
    return low.kind === "value" ? shown(dossier, low.multiple) : declined(low);
  };
  const before = "Lowest trailing P/E, 2021-08-31 to 2026-08-31, 2023-03-15 close / TTM diluted EPS to 2022-09-30: 12.00x";
  assert.equal(lowAt("2023-03-20"), before);
  // A filing dated the session itself may have come after the close.
  assert.equal(lowAt("2023-03-15"), before);
  assert.equal(lowAt("2023-03-14"), "Lowest trailing P/E, 2021-08-31 to 2026-08-31, 2023-03-15 close / TTM diluted EPS to 2022-12-31: 9.00x");
});

test("the own low cites every bar range of its closes and every EPS figure its trailing P/Es read", () => {
  const older = stableUuid("floor-math-test:older-range");
  const dossier = build(ROWS, { daily_closes: ok(CLOSES.map((row) => (row.date < "2024-01-01" ? { ...row, source_id: older } : row))) });
  const low = (floorOf(dossier) as Extract<FloorMath, { kind: "value" }>).floors[1]!;
  assert.equal(low.kind, "value");
  if (low.kind !== "value") return;
  // The TTMs to 2021-06-30 through 2025-12-31 sum each fiscal year 2020 to 2025 and each year's first three quarters, never a fourth.
  const read = EPS.filter((row) => row.fiscal_period !== "Q4").map((row) => row.fact_id).sort();
  for (const [id, sources] of [[low.multiple, [SOURCE, older, PRICE_SOURCE]], [low.eps, [SOURCE, older, PRICE_SOURCE]]] as const) {
    const entry = dossier.entries.get(id!) as Extract<DossierEntry, { kind: "derived" }>;
    assert.deepEqual([...entry.operand_fact_ids].sort(), read);
    assert.deepEqual([...entry.source_ids].sort(), [...sources].sort());
    assert.equal(entry.bindings.length, read.length);
  }
});

test("a close stored before a split is restated to the cutoff's basis before it is held against EPS", () => {
  // A 2-for-1 split on 2024-06-03: a $50 close fetched 2024-01-02 is $25 on today's basis, and the $3.00 TTM to 2023-09-30, filed
  // before the split, is $1.50: 16.67x. Unrestated, the close would be 33.33x, above the $36 close's 24x.
  const splits = { ...SPLITS_NONE, splits: [{ execution_date: "2024-06-03", split_from: "1", split_to: "2", provider_ref: null }] };
  const closes = CLOSES.map((row) => (row.date === "2023-12-29" ? { ...row, close: "50", as_filed_on: "2024-01-02" } : row));
  const dossier = build(ROWS, { splits, daily_closes: ok(closes) });
  const floor = floorOf(dossier) as Extract<FloorMath, { kind: "value" }>;
  const low = floor.floors[1]!;
  assert.equal(low.kind === "value" && shown(dossier, low.multiple), "Lowest trailing P/E, 2021-08-31 to 2026-08-31, 2023-12-29 close / TTM diluted EPS to 2023-09-30: 16.67x");
});

test("the writer reads the floor math after the valuation, every value tagged, whatever order the rows and closes arrive in", () => {
  const markdown = renderDossierMarkdown(build(ROWS));
  assert.equal(renderDossierMarkdown(build([...ROWS].reverse(), { daily_closes: ok([...CLOSES].reverse()) })), markdown);
  assert.equal(renderDossierMarkdown(build([...ROWS.slice(40), ...ROWS.slice(0, 40)], { daily_closes: ok([...CLOSES.slice(700), ...CLOSES.slice(0, 700)]) })), markdown);
  const lines = markdown.split("\n");
  const at = lines.indexOf("### Floor math (arithmetic at stated floor P/Es, not a forecast)");
  assert.ok(at > lines.indexOf("### Valuation"), "after the valuation");
  assert.deepEqual(lines.slice(at + 1, at + 5).map((line) => line.replace(/ \[D\d+\]/gu, " [id]")), [
    "- TTM diluted EPS to 2025-12-31: $3.00 [id]",
    "- EPS the price requires at 10x: $10.00 [id]",
    "- EPS the price requires at the lowest trailing P/E, 2021-08-31 to 2026-08-31 (the 2023-03-15 close on TTM EPS to 2022-12-31), 12.00x [id]: $8.33 [id]",
    "- Nightmare case, 10x flattened EPS: $15.00 [id], -85.00% [id] from the 2026-08-31 price. Flattened EPS $1.50 [id] is below TTM diluted EPS.",
  ]);
  assert.equal(lines[at + 5], "", "no -20% line when the move is not milder");

  // EPS filed for continuing operations names its scope.
  const continuing = ROWS.map((row) => (row.metric_key === "eps_diluted" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row));
  assert.ok(renderDossierMarkdown(build(continuing)).split("\n").some((line) => line.startsWith("- TTM EPS (diluted, continuing operations, excludes discontinued operations) to 2025-12-31: $3.00 [D")));

  const mild = renderDossierMarkdown(build(ROWS, { price: ok({ ...CLOSE, value: "16" }) })).split("\n");
  assert.ok(mild.includes("- The nightmare move is milder than -20%."));
  const losing = renderDossierMarkdown(build(ROWS.map((row) => (row.metric_key === "eps_diluted" && row.period_kind === "fiscal_y" && row.period_end === "2025-12-31" ? { ...row, value: "-0.50" } : row)))).split("\n");
  const head = losing.indexOf("### Floor math (arithmetic at stated floor P/Es, not a forecast)");
  assert.equal(losing[head + 1], "- Floor math is not computed: TTM diluted EPS to 2025-12-31 is -0.50 a share, so there are no earnings to hold a floor multiple against.");
});
