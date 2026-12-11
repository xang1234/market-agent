import assert from "node:assert/strict";
import test from "node:test";

import { compareRationals, multiplyRationals } from "../../financial-core/src/rational.ts";
import { buildTurnDossier, decimalText, rational, renderDossierMarkdown, type CompanyRead, type DerivedEntry, type FactRow, type TurnDossier } from "../src/dossier.ts";
import { splitMove, yearsBefore, type PriceMoveSection, type WindowClose } from "../src/price-move.ts";
import { AS_OF, companyRead, LISTING, ok, PRICE_SOURCE, quarter, year } from "./dossier-fixtures.ts";

const r = (text: string) => rational(text)!;

test("the price ratio is the EPS ratio times the P/E ratio exactly, and the log shares sum to exactly 100", () => {
  // Price +60% with EPS +10%: P/E +45.45%, and ln(1.1) / ln(1.6) = 20.28% of the log move.
  const up = splitMove({ price: r("100"), eps: r("4") }, { price: r("160"), eps: r("4.4") });
  assert.equal(compareRationals(multiplyRationals(up.eps, up.pe)!, up.price), 0);
  assert.deepEqual([up.price, up.eps, up.pe].map(decimalText), ["1.6", "1.1", "1.4545454545"]);
  assert.deepEqual([decimalText(up.eps_share!), decimalText(up.pe_share!)], ["20.28", "79.72"]);
  // A fall while EPS rose: the P/E fell further than the price, so the shares leave 0 to 100.
  const down = splitMove({ price: r("100"), eps: r("4") }, { price: r("80"), eps: r("5") });
  assert.equal(compareRationals(multiplyRationals(down.eps, down.pe)!, down.price), 0);
  assert.deepEqual([decimalText(down.eps_share!), decimalText(down.pe_share!)], ["-100", "200"]);
  // A price that did not move has no move to share out.
  const flat = splitMove({ price: r("100"), eps: r("4") }, { price: r("100"), eps: r("5") });
  assert.deepEqual([flat.eps_share, flat.pe_share, decimalText(flat.pe)], [null, null, "0.8"]);
});

test("a window starts the same month and day years earlier, Feb 29 at Feb 28", () => {
  assert.equal(yearsBefore("2026-08-31", 3), "2023-08-31");
  assert.equal(yearsBefore("2028-02-29", 1), "2027-02-28");
  assert.equal(yearsBefore("2028-02-29", 4), "2024-02-29");
});

// Calendar fiscal years. Each filing is public 45 days after its period ends.
const filed = (rows: FactRow[]): FactRow[] => rows.map((row) => {
  const date = new Date(Date.parse(`${row.period_end}T00:00:00.000Z`) + 45 * 86_400_000).toISOString();
  return { ...row, reported_at: date, as_of: date };
});
const EPS: FactRow[] = filed([
  ...quarter("2026-06-30", 2026, "Q2", { eps_diluted: "1.20" }),
  ...quarter("2026-03-31", 2026, "Q1", { eps_diluted: "1.10" }),
  ...year("2025-12-31", 2025, { eps_diluted: "4.00" }),
  // Labels that lie: the quarters are found by end date, never by fiscal label.
  ...quarter("2025-06-30", 2025, "Q4", { eps_diluted: "1.00" }),
  ...quarter("2025-03-31", 2025, "Q3", { eps_diluted: "0.90" }),
  ...year("2024-12-31", 2024, { eps_diluted: "3.60" }),
  ...quarter("2024-06-30", 2024, "Q2", { eps_diluted: "0.85" }),
  ...quarter("2024-03-31", 2024, "Q1", { eps_diluted: "0.85" }),
  ...quarter("2023-06-30", 2023, "Q2", { eps_diluted: "0.60" }),
  ...quarter("2023-03-31", 2023, "Q1", { eps_diluted: "0.60" }),
  ...year("2022-12-31", 2022, { eps_diluted: "2.00" }),
  ...quarter("2022-06-30", 2022, "Q2", { eps_diluted: "0.50" }),
  ...quarter("2022-03-31", 2022, "Q1", { eps_diluted: "0.50" }),
]);
const LAST_CLOSE = { value: "178.40", trade_date: "2026-08-31", source_id: PRICE_SOURCE, kind: "market_bar" as const, as_filed_on: "2026-08-31", currency: "USD" };
const PRICE = ok(LAST_CLOSE);
const SPLITS_NONE = { status: "ok" as const, listing_id: LISTING, timezone: "America/New_York", checked_at: "2026-09-01T12:00:00.000Z", splits: [] };
const CLOSES: WindowClose[] = [
  { years: 1, date: "2025-08-29", close: "160", source_id: PRICE_SOURCE, as_filed_on: "2026-08-31" },
  { years: 3, date: "2023-08-31", close: "100", source_id: PRICE_SOURCE, as_filed_on: "2026-08-31" },
  { years: 5, date: "2021-08-31", close: "50", source_id: PRICE_SOURCE, as_filed_on: "2026-08-31" },
];
const read = (rows: FactRow[] = EPS, overrides: Partial<CompanyRead> = {}) =>
  companyRead(rows, { price: PRICE, splits: SPLITS_NONE, window_closes: ok(CLOSES), ...overrides });
const dossierOf = (company: CompanyRead) => buildTurnDossier({ as_of: AS_OF, companies: [company] });
const moveOf = (dossier: TurnDossier): PriceMoveSection => {
  const section = dossier.companies[0]!.price_move;
  assert.equal(section.status, "ok");
  return section.data;
};
const shown = (dossier: TurnDossier, id: string | null) => (dossier.entries.get(id!) as DerivedEntry).value_text;
// Each window's price, EPS, P/E and share texts, or its reason.
const outcomes = (dossier: TurnDossier) => {
  const move = moveOf(dossier);
  assert.equal(move.kind, "windows");
  return move.windows.map((window) => (window.kind === "value"
    ? [window.price, window.eps, window.pe, window.eps_share, window.pe_share].map((id) => shown(dossier, id))
    : `${window.reason_code}: ${window.text}`));
};
const BASE = [
  // 1y: 178.40 / 160 = +11.50%; TTM 4.40 / 3.80 = +15.79%; P/E 1.115 / (22/19) − 1 = −3.70%; ln shares 134.68% and −34.68%.
  ["11.50%", "15.79%", "-3.70%", "134.68%", "-34.68%"],
  // 3y: 178.40 / 100 = +78.40%; TTM 4.40 / 2.20 = +100%; P/E 1.784 / 2 − 1 = −10.80%; ln 2 / ln 1.784 = 119.74%.
  ["78.40%", "100.00%", "-10.80%", "119.74%", "-19.74%"],
  "missing_input: No diluted EPS period on file ends 5 years before 2026-06-30.",
];

test("each window splits the move to the dossier's price into TTM diluted EPS and trailing P/E, with fact refs", () => {
  const dossier = dossierOf(read());
  assert.deepEqual(outcomes(dossier), BASE);
  const move = moveOf(dossier);
  assert.equal(move.kind === "windows" && move.ttm_end, "2026-06-30");
  const three = move.kind === "windows" ? move.windows[1]! : null;
  assert.equal(three?.kind, "value");
  if (three?.kind !== "value") return;
  assert.equal(three.ttm_start, "2023-06-30");
  // TTM to 2026-06-30 = FY2025 + Q1 + Q2 2026 − Q1 − Q2 2025; TTM to 2023-06-30 likewise from FY2022.
  const factOf = (end: string) => EPS.find((row) => row.period_end === end)!.fact_id;
  const eps = dossier.entries.get(three.eps) as DerivedEntry;
  assert.deepEqual([...eps.operand_fact_ids].sort((a, b) => a.localeCompare(b)), ["2022-03-31", "2022-06-30", "2022-12-31", "2023-03-31", "2023-06-30", "2025-03-31", "2025-06-30", "2025-12-31", "2026-03-31", "2026-06-30"].map(factOf).sort((a, b) => a.localeCompare(b)));
  assert.equal(eps.numeric_value, "100");
  const price = dossier.entries.get(three.price) as DerivedEntry;
  assert.deepEqual([price.operand_fact_ids, price.source_ids], [[], [PRICE_SOURCE]]);
  assert.equal((dossier.entries.get(three.pe) as DerivedEntry).numeric_value, "-10.8");

  const markdown = renderDossierMarkdown(dossier);
  assert.match(markdown, /^- Over 3 years \(2023-08-31 close to the 2026-08-31 price; TTM EPS to 2023-06-30 and to 2026-06-30\): price 78\.40% \[D\d+\], from EPS 100\.00% \[D\d+\] compounded with P\/E -10\.80% \[D\d+\]; of the log move, EPS 119\.74% \[D\d+\] and P\/E -19\.74% \[D\d+\]$/mu);
  assert.match(markdown, /^- Over 5 years: not split\. No diluted EPS period on file ends 5 years before 2026-06-30\.$/mu);
});

test("the split, and the facts it cites, are the same whatever order the facts arrive in", () => {
  // A second filing of the latest quarter at the same figure: either may be cited, but always the same one.
  const twice = [...EPS, { ...EPS[0]!, fact_id: "00000000-0000-4000-8000-000000000906", period_start: "2026-04-02" }];
  const first = dossierOf(read(twice));
  for (const order of [[...twice].reverse(), [...twice].sort((a, b) => b.fact_id.localeCompare(a.fact_id))]) {
    const again = dossierOf(read(order));
    assert.equal(renderDossierMarkdown(again), renderDossierMarkdown(first));
    assert.deepEqual([...again.entries.values()].filter((entry) => entry.kind === "derived"), [...first.entries.values()].filter((entry) => entry.kind === "derived"));
  }
});

test("a split inside the window puts the EPS filed before it and an old close on the cutoff's basis; without verified split history nothing is split", () => {
  // A 10-for-1 split on 2024-06-10: EPS filed before it is on the old basis, ten times the new figure,
  // and the 3-year close comes from a range fetched before it, at ten times the split-adjusted close.
  const tenForOne = { ...SPLITS_NONE, splits: [{ execution_date: "2024-06-10", split_from: "1", split_to: "10", provider_ref: null }] };
  const asFiled = EPS.map((row) => (row.reported_at! < "2024-06-10" ? { ...row, value: decimalText(multiplyRationals(r(row.value), r("10"))!) } : row));
  const oldClose = CLOSES.map((close) => (close.years === 3 ? { ...close, close: "1000", as_filed_on: "2023-09-01" } : close));
  assert.deepEqual(outcomes(dossierOf(read(asFiled, { splits: tenForOne, window_closes: ok(oldClose) }))), BASE);
  // Read as if no split happened, the same figures say EPS fell tenfold.
  const unrestated = outcomes(dossierOf(read(asFiled, { window_closes: ok(oldClose) })));
  assert.notDeepEqual(unrestated, BASE);

  for (const splits of [null, { ...tenForOne, checked_at: "2026-08-01T00:00:00.000Z" }, { status: "gap" as const, reason_code: "split_history_missing" as const }]) {
    const move = moveOf(dossierOf(read(asFiled, { splits, window_closes: ok(oldClose) })));
    assert.deepEqual(move, {
      kind: "declined",
      reason_code: "split_history_unverified",
      text: "The price move is not split: the split history is not verified through the cutoff, so closes and EPS cannot be put on one share basis.",
    });
  }
});

type Case = Readonly<{ name: string; rows?: FactRow[]; overrides?: Partial<CompanyRead>; section?: string; windows?: ReadonlyArray<string | null> }>;
const withEps = (end: string, value: string, extra: Partial<FactRow> = {}) => EPS.map((row) => (row.period_end === end ? { ...row, value, ...extra } : row));
const without = (end: string) => EPS.filter((row) => row.period_end !== end);

// Every way a split declines: the whole section (section) or one window (windows; null keeps BASE).
const DECLINES: ReadonlyArray<Case> = [
  { name: "a declined price", overrides: { price: { status: "declined", reason_code: "stale_input", text: "The price is not shown: the latest stored price is older than the last completed trading session." } },
    section: "stale_input: The price is not shown: the latest stored price is older than the last completed trading session." },
  { name: "a price older than the last session", overrides: { price: ok({ ...LAST_CLOSE, kind: "price_observation", trade_date: "2026-08-28", as_filed_on: "2026-08-28" }) },
    section: "stale_input: The price move is not split: the latest stored price is older than the last completed trading session." },
  { name: "a price whose basis postdates the cutoff", overrides: { price: ok({ ...LAST_CLOSE, as_filed_on: "2026-09-02" }) },
    section: "split_history_unverified: The price move is not split: the split history is not verified through the cutoff, so closes and EPS cannot be put on one share basis." },
  { name: "no EPS on file", rows: [...quarter("2026-06-30", 2026, "Q2", { revenue: "100" })], section: "missing_input: The price move is not split: no diluted EPS is on file." },
  { name: "the latest TTM missing a quarter", rows: without("2025-03-31"),
    section: "incomplete_quarter_set: TTM diluted EPS to 2026-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file." },
  { name: "the latest TTM at or below zero", rows: withEps("2026-06-30", "-5.00"),
    section: "non_positive_denominator: TTM diluted EPS to 2026-06-30 is -1.80 a share, so the trailing P/E is undefined." },
  { name: "the latest TTM in another currency", rows: withEps("2026-03-31", "1.10", { currency: "EUR" }),
    section: "incompatible_currency: TTM diluted EPS to 2026-06-30 is not all in USD, the price's currency." },
  { name: "the latest TTM with no as-filed basis", rows: withEps("2025-12-31", "4.00", { adjustment_basis: "split_adjusted" }),
    section: "incompatible_basis: A diluted EPS figure in the TTM to 2026-06-30 has no verifiable as-filed split basis." },
  { name: "no close stored for the 1-year start", overrides: { window_closes: ok(CLOSES.filter((close) => close.years !== 1)) },
    windows: ["missing_input: No split-adjusted close is stored for the week to 2025-08-31.", null, null] },
  { name: "no closes on file at all", overrides: { window_closes: { status: "not_on_file" } },
    windows: ["missing_input: No split-adjusted close is stored for the week to 2025-08-31.", "missing_input: No split-adjusted close is stored for the week to 2023-08-31.", "missing_input: No split-adjusted close is stored for the week to 2021-08-31."] },
  { name: "a close the split history cannot restate",
    overrides: {
      window_closes: ok(CLOSES.map((close) => (close.years === 3 ? { ...close, as_filed_on: "2023-09-01" } : close))),
      // Two splits on one date make every basis before them incompatible.
      splits: { ...SPLITS_NONE, splits: [{ execution_date: "2023-09-02", split_from: "1", split_to: "2", provider_ref: null }, { execution_date: "2023-09-02", split_from: "2", split_to: "1", provider_ref: null }] },
    },
    windows: [null, "incompatible_basis: The 2023-08-31 close cannot be put on the cutoff's split basis.", null] },
  { name: "a start TTM missing a quarter", rows: without("2022-03-31"),
    windows: [null, "incomplete_quarter_set: TTM diluted EPS to 2023-06-30 cannot be formed: the fiscal year or quarters it sums are not all on file.", null] },
  { name: "a start TTM of exactly zero", rows: withEps("2022-12-31", "-0.20"),
    windows: [null, "non_positive_denominator: TTM diluted EPS to 2023-06-30 is 0.00 a share, so the trailing P/E is undefined.", null] },
  { name: "a start TTM in another currency", rows: withEps("2024-06-30", "0.85", { currency: "EUR" }),
    windows: ["incompatible_currency: TTM diluted EPS to 2025-06-30 is not all in USD, the price's currency.", null, null] },
  { name: "a start TTM with no as-filed basis", rows: withEps("2023-03-31", "0.60", { adjustment_basis: "split_adjusted" }),
    windows: [null, "incompatible_basis: A diluted EPS figure in the TTM to 2023-06-30 has no verifiable as-filed split basis.", null] },
  { name: "EPS from continuing operations since 2025",
    rows: EPS.map((row) => (row.period_end! >= "2025-01-01" ? { ...row, concept_scopes: ["continuing_operations_eps" as const] } : row)),
    windows: [
      "incompatible_definition: TTM diluted EPS to 2025-06-30 mixes EPS filed under different scopes (continuing operations and total).",
      "incompatible_definition: TTM diluted EPS to 2023-06-30 and to 2026-06-30 are filed under different scopes (continuing operations and total).",
      null,
    ] },
];

for (const decline of DECLINES) {
  test(`declines with its reason: ${decline.name}`, () => {
    const dossier = dossierOf(read(decline.rows, decline.overrides));
    if (decline.section !== undefined) {
      const move = moveOf(dossier);
      assert.equal(move.kind === "declined" ? `${move.reason_code}: ${move.text}` : move.kind, decline.section);
      assert.ok(renderDossierMarkdown(dossier).split("\n").includes(`- ${decline.section.slice(decline.section.indexOf(": ") + 2)}`));
      return;
    }
    assert.deepEqual(outcomes(dossier), decline.windows!.map((window, index) => window ?? BASE[index]));
  });
}

test("a failed or missing read says so instead of splitting", () => {
  const failed = dossierOf(read(EPS, { window_closes: { status: "read_failed", reason: "the read failed (SQLSTATE 57014)" } }));
  assert.deepEqual(failed.companies[0]!.price_move, { status: "read_failed", reason: "the read failed (SQLSTATE 57014)" });
  assert.match(renderDossierMarkdown(failed), /^Could not be read just now, so nothing is said about them: price move split \(the read failed \(SQLSTATE 57014\)\)\.$/mu);
  assert.equal(dossierOf(read(EPS, { price: { status: "not_on_file" } })).companies[0]!.price_move.status, "not_on_file");
  assert.equal(dossierOf(read([])).companies[0]!.price_move.status, "not_on_file");
});
