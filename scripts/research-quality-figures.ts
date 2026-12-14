// The research-quality eval's figure check (#781): every numeral an answer states, found
// by code, labelled by a model (what each one is and which values on file it rests on),
// and judged by code against the frozen golden dataset, or against the companies' SEC
// companyfacts for a web run. It reads app, bare and web runs alike, from each completed
// turn as renderBlock shows it. The numerals and verdicts are financial-core's figure
// check (#800); this file holds the pointer, its labeller and the CLI.
//
//   node --experimental-strip-types scripts/research-quality-figures.ts check <run.json>... [--companyfacts <dir>]
//
// Writes <run>.figures.json beside each run, with its factual gate, and prints one line per
// run leading with that gate, then each wrong figure with its sentence.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import {
  AMD_Q2_2025_RELEASE,
  GOLDEN_AS_OF,
  GOLDEN_COMPANIES,
  GOLDEN_ISSUER_FACTS,
  goldenDailyBars,
  type GoldenCompany,
} from "../services/chat/test/golden/dataset.ts";
import {
  DERIVATIONS,
  atPrecisionOf,
  enumerateNumerals,
  verdictFor as judge,
  writtenLike,
  type Derivation,
  type FigureLabel,
  type Numeral,
  type Operand,
  type Scale,
  type Sign,
  type ValueOf,
  type Verdict,
} from "../services/financial-core/src/figure-check.ts";
import {
  US_GAAP_TO_METRIC_KEY,
  assertCompanyFacts,
  secFiscalYearWindow,
  selectSecConceptValue,
  type SecCompanyFacts,
} from "../services/fundamentals/src/sec-edgar.ts";
import { callMessages, type CallMessages, type Usage } from "./research-quality-bare.ts";
import { ROOT, Refusal, datasetRevision, factualGate, gateText, renderBlock, runCli, type FactualGate, type RunRecord } from "./research-quality-eval.ts";
import { readRun } from "./research-quality-pairs.ts";

// --- numerals ----------------------------------------------------------------------

// The text with each numeral marked by its id, for the labeller.
export const markNumerals = (text: string, numerals: ReadonlyArray<Numeral>) =>
  numerals.reduceRight((marked, n) => `${marked.slice(0, n.start)}⟦${n.id}:${n.text}⟧${marked.slice(n.end)}`, text);

// --- labels ------------------------------------------------------------------------

export const TICKERS = GOLDEN_COMPANIES.map((company) => company.ticker);
export const METRICS = [
  "revenue", "gross_profit", "operating_income", "net_income", "segment_revenue",
  "quote_price", "quote_prev_close", "bar_open", "bar_high", "bar_low", "bar_close", "bar_volume", "filed_claim",
] as const;
const FISCAL_PERIODS = ["Q1", "Q2", "Q3", "Q4", "FY"] as const;
const SEGMENTS = GOLDEN_COMPANIES.flatMap((company) => company.segments?.revenue.map(([name]) => name) ?? []);

// A pointer at one value on file.
export type GoldenRef = {
  company: string;
  metric: (typeof METRICS)[number];
  fiscal_year: number | null;
  fiscal_period: (typeof FISCAL_PERIODS)[number] | null;
  segment: string | null;
  // A daily bar's session date.
  date: string | null;
};
// Where a figure points for one period it claims.
export type PeriodClaim = { period: string; source: GoldenRef | null; operands: Operand<GoldenRef>[] };
// A figure as the labeller states it, saved as is in <run>.figures.json. also holds each
// other period it claims the same value for ("54.0% for four straight quarters"); a file
// saved before it existed has none.
export type LabelledFigure = PeriodClaim & {
  id: string;
  company: string | null;
  metric: string;
  basis: "reported" | "derived";
  derivation: Derivation | null;
  sign: Sign;
  scale: Scale;
  also?: PeriodClaim[];
};
export type TurnLabels = { labels: string[]; figures: LabelledFigure[] };

const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
const refs = { type: "array", items: { $ref: "#/$defs/ref" } };
const operands = {
  type: "array",
  items: {
    type: "object",
    properties: { add: refs, subtract: refs, over: nullable(refs) },
    required: ["add", "subtract", "over"],
    additionalProperties: false,
  },
};
export const LABELS_SCHEMA = {
  type: "object",
  $defs: {
    ref: {
      type: "object",
      properties: {
        company: { type: "string", enum: TICKERS },
        metric: { type: "string", enum: METRICS },
        fiscal_year: nullable({ type: "integer" }),
        fiscal_period: nullable({ type: "string", enum: FISCAL_PERIODS }),
        segment: nullable({ type: "string", enum: SEGMENTS }),
        date: nullable({ type: "string" }),
      },
      required: ["company", "metric", "fiscal_year", "fiscal_period", "segment", "date"],
      additionalProperties: false,
    },
  },
  properties: {
    labels: { type: "array", items: { type: "string" } },
    figures: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          company: nullable({ type: "string", enum: TICKERS }),
          metric: { type: "string" },
          period: { type: "string" },
          basis: { type: "string", enum: ["reported", "derived"] },
          source: nullable({ $ref: "#/$defs/ref" }),
          derivation: nullable({ type: "string", enum: DERIVATIONS }),
          operands,
          sign: nullable({ type: "string", enum: ["+", "-"] }),
          scale: nullable({ type: "string", enum: ["thousands", "millions", "billions"] }),
          also: {
            type: "array",
            items: {
              type: "object",
              properties: { period: { type: "string" }, source: nullable({ $ref: "#/$defs/ref" }), operands },
              required: ["period", "source", "operands"],
              additionalProperties: false,
            },
          },
        },
        required: ["id", "company", "metric", "period", "basis", "source", "derivation", "operands", "sign", "scale", "also"],
        additionalProperties: false,
      },
    },
  },
  required: ["labels", "figures"],
  additionalProperties: false,
} as const;

// --- the data, by pointer ------------------------------------------------------------

const companyOf = (ticker: string): GoldenCompany | undefined => GOLDEN_COMPANIES.find((company) => company.ticker === ticker);
const BARS = new Map(GOLDEN_COMPANIES.map((company) => [company.ticker, new Map(goldenDailyBars(company).map((bar) => [bar.ts.slice(0, 10), bar]))]));

// The value a pointer names, or undefined when nothing on file is there. Every golden
// value is an amount: dollars, a price or a volume.
export const valueOf: ValueOf<GoldenRef> = (ref) => {
  const value = amountOf(ref);
  return value === undefined ? undefined : { kind: "amount", value };
};

function amountOf(ref: GoldenRef): number | undefined {
  const company = companyOf(ref.company);
  if (!company) return undefined;
  switch (ref.metric) {
    case "revenue":
    case "gross_profit":
    case "operating_income":
    case "net_income":
      return GOLDEN_ISSUER_FACTS.find((fact) => fact.issuer_id === company.issuer_id && fact.metric_key === ref.metric && fact.fiscal_year === ref.fiscal_year && fact.fiscal_period === ref.fiscal_period)?.value_usd;
    case "segment_revenue": {
      const segments = company.segments;
      if (!segments || segments.fiscal_year !== ref.fiscal_year || segments.fiscal_period !== ref.fiscal_period) return undefined;
      const found = segments.revenue.find(([name]) => name === ref.segment);
      return found && found[1] * 1e6;
    }
    case "quote_price":
      return company.quote.price;
    case "quote_prev_close":
      return company.quote.prev_close;
    case "filed_claim":
      return CLAIM_AMOUNTS.length === 1 ? CLAIM_AMOUNTS[0] : undefined;
    default: {
      const bar = ref.date === null ? undefined : BARS.get(company.ticker)!.get(ref.date);
      return bar?.[ref.metric.slice("bar_".length) as "open" | "high" | "low" | "close" | "volume"];
    }
  }
}

// The amounts the filed claim states, read with the same enumerator as answers. It states
// one ($800 million), so a pointer at the claim reads that amount.
const CLAIM_AMOUNTS = enumerateNumerals(AMD_Q2_2025_RELEASE.text).filter((n) => n.unit === "amount" && n.scaled).map((n) => n.value);

// --- what figures are checked against ------------------------------------------------

// source is absent from a file saved before a web run could be checked: it is golden.
export type CheckedAgainst = { source?: "golden" | "sec-companyfacts"; datasetRevision: string; asOf: string };
// The values a pointer reads, what the labeller is told is on file (pointers and periods,
// never values), and what <run>.figures.json records it was checked against.
export type Dataset = { valueOf: ValueOf<GoldenRef>; onFile: () => string; checkedAgainst: () => CheckedAgainst };

export const GOLDEN: Dataset = {
  valueOf,
  onFile: () => {
    const companies = GOLDEN_COMPANIES.map((company) => {
      const periods = (kind: string) => GOLDEN_ISSUER_FACTS
        .filter((fact) => fact.issuer_id === company.issuer_id && fact.period_kind === kind && fact.metric_key === "revenue")
        .map((fact) => `${fact.fiscal_period === "FY" ? "" : `${fact.fiscal_period} `}FY${fact.fiscal_year} (${fact.period_start} to ${fact.period_end})`);
      const bars = [...BARS.get(company.ticker)!.keys()];
      return [
        `- ${company.ticker} (${company.legal_name}): revenue, gross_profit, operating_income and net_income for the fiscal quarters ${periods("fiscal_q").join(", ")}, and the fiscal years ${periods("fiscal_y").join(", ")}.`,
        ...(company.segments ? [`  segment_revenue for ${company.segments.fiscal_period} FY${company.segments.fiscal_year}, segments: ${company.segments.revenue.map(([name]) => name).join(", ")}.`] : []),
        `  quote_price and quote_prev_close as of ${GOLDEN_AS_OF.slice(0, 10)}; bar_open, bar_high, bar_low, bar_close and bar_volume for each weekday session from ${bars[0]} to ${bars.at(-1)} (date is the session date).`,
      ].join("\n");
    });
    return `On file, as of ${GOLDEN_AS_OF.slice(0, 10)} (fiscal_period is Q1 to Q4, or FY for a fiscal year):\n${companies.join("\n")}\n- filed_claim: AMD's explanation of its Q2 FY2025, quoted from its earnings release: "${AMD_Q2_2025_RELEASE.text}"`;
  },
  checkedAgainst: () => ({ source: "golden", datasetRevision: datasetRevision(ROOT), asOf: GOLDEN_AS_OF }),
};

const FILED_METRICS: ReadonlyArray<GoldenRef["metric"]> = ["revenue", "gross_profit", "operating_income", "net_income"];
const conceptsOf = (metric: string) => Object.keys(US_GAAP_TO_METRIC_KEY).filter((concept) => US_GAAP_TO_METRIC_KEY[concept] === metric);

// A fiscal period's value as fundamentals' SEC ingestion selects it: the filing's own
// period, inside its fiscal year's dates, a fourth quarter as the year less its first three,
// and the first concept with a value in US_GAAP_TO_METRIC_KEY's order.
function filed(facts: SecCompanyFacts, metric: string, fiscal_year: number, fiscal_period: (typeof FISCAL_PERIODS)[number]) {
  const fiscal_window = secFiscalYearWindow(facts, fiscal_year);
  for (const concept of conceptsOf(metric)) {
    const values = facts.facts["us-gaap"]?.[concept]?.units.USD;
    const value = values && selectSecConceptValue(values, { fiscal_year, fiscal_period, fiscal_window }, "USD");
    if (value) return value;
  }
  return undefined;
}

// What the golden companies filed with the SEC, from their companyfacts files
// (CIK##########.json, as EDGAR's bulk companyfacts.zip holds them), for a web run, which
// had no golden data. Only the income statement is read; a quote, bar, segment or the
// filed claim isn't in companyfacts, so a figure pointing at one is not checkable.
export function companyFactsDataset(dir: string): Dataset {
  const files = GOLDEN_COMPANIES.map((company) => {
    const path = join(dir, `CIK${company.cik.padStart(10, "0")}.json`);
    if (!existsSync(path)) throw new Refusal(`${dir} has no CIK${company.cik.padStart(10, "0")}.json for ${company.ticker}`);
    const text = readFileSync(path, "utf8");
    let facts: unknown;
    try {
      facts = JSON.parse(text);
      assertCompanyFacts(facts, path);
    } catch (error) {
      throw new Refusal(`${path} isn't SEC companyfacts: ${(error as Error).message}`);
    }
    if (facts.cik !== Number(company.cik)) throw new Refusal(`${path} holds CIK ${facts.cik}, not ${company.ticker}'s ${company.cik}`);
    return { company, text, facts };
  });
  const byTicker = new Map(files.map(({ company, facts }) => [company.ticker, facts]));
  const asOf = files.flatMap(({ facts }) => FILED_METRICS.flatMap(conceptsOf).flatMap((concept) => (facts.facts["us-gaap"]?.[concept]?.units.USD ?? []).map((value) => value.filed)))
    .reduce((latest, date) => (date > latest ? date : latest), "");
  const checkedAgainst: CheckedAgainst = {
    source: "sec-companyfacts",
    datasetRevision: createHash("sha256").update(files.map(({ text }) => text).join("\0")).digest("hex"),
    asOf,
  };
  return {
    valueOf: (ref) => {
      const facts = byTicker.get(ref.company);
      if (!facts || !FILED_METRICS.includes(ref.metric) || ref.fiscal_year === null || ref.fiscal_period === null) return undefined;
      const value = filed(facts, ref.metric, ref.fiscal_year, ref.fiscal_period);
      return value && { kind: "amount", value: value.val };
    },
    onFile: () => {
      const companies = files.map(({ company, facts }) => {
        const years = [...new Set(conceptsOf("revenue").flatMap((concept) => (facts.facts["us-gaap"]?.[concept]?.units.USD ?? []).map((value) => value.fy)))].sort((a, b) => a - b);
        const periods = years.flatMap((fy) => FISCAL_PERIODS.flatMap((fp) => {
          const value = filed(facts, "revenue", fy, fp);
          return value ? [{ fp, label: `${fp === "FY" ? "" : `${fp} `}FY${fy} (${value.start} to ${value.end})`, end: value.end }] : [];
        })).sort((a, b) => a.end.localeCompare(b.end));
        const list = (annual: boolean) => periods.filter(({ fp }) => (fp === "FY") === annual).map(({ label }) => label).join(", ");
        return `- ${company.ticker} (${company.legal_name}): revenue, gross_profit, operating_income and net_income for the fiscal quarters ${list(false)}, and the fiscal years ${list(true)}.`;
      });
      return `On file: what each company filed with the SEC, through ${asOf} (fiscal_period is Q1 to Q4, or FY for a fiscal year). No quote, daily bar, segment revenue or filed_claim is on file.\n${companies.join("\n")}`;
    },
    checkedAgainst: () => checkedAgainst,
  };
}

// --- verdicts ------------------------------------------------------------------------

export type Checked = { verdict: Verdict["kind"]; expected?: number; reason?: string };

// The filed charge states no sign. An operand adds or subtracts it (operating income before
// the charge), and a share divides it. A difference with the charge alone as an operand
// never adds it back: it would expect $934M for the right $666M (#805).
const chargeAlone = ({ add, subtract }: Operand<GoldenRef>) => add.length + subtract.length === 1 && [...add, ...subtract][0]!.metric === "filed_claim";

// The labeller's figure for one period as the figure check reads it, or why it names
// nothing to check. With no source or operands it points at nothing on file.
function asLabel(figure: LabelledFigure): FigureLabel<GoldenRef> | string {
  const { sign, scale } = figure;
  const offFile = { basis: "off_file", what: `${figure.metric} (${figure.period})` } as const;
  if (figure.basis === "derived") {
    if (figure.derivation === null) return "derived, but no derivation given";
    if (figure.operands.length === 0) return offFile;
    if (figure.derivation === "difference" && figure.operands.some(chargeAlone)) return "a difference from the filed charge alone";
    return { basis: "derived", derivation: figure.derivation, operands: figure.operands, sign, scale };
  }
  if (figure.source === null) return figure.operands.length > 0 ? "reported, but no source given" : offFile;
  return { basis: "reported", source: figure.source, sign, scale };
}

type Judged<V extends Verdict = Verdict> = { period: string; label: FigureLabel<GoldenRef> | null; verdict: V };
const isWrong = (judged: Judged): judged is Judged<Extract<Verdict, { kind: "wrong" }>> => judged.verdict.kind === "wrong";

// One numeral's verdict against the data, as <run>.figures.json saves it: a near or wrong
// figure's expected value in the numeral's own unit (a percent as 74.4, not 0.744). A
// figure claimed for several periods passes only when every one does. A period that
// disagrees makes it wrong, and the reason names each such period with its value as the
// figure would write it; a period that can't be checked leaves it not checkable, never
// passed on the others.
export function verdictFor(numeral: Numeral, figure: LabelledFigure | undefined, values: ValueOf<GoldenRef> = valueOf): Checked {
  if (!figure) return { verdict: "not_checkable", reason: "the labeller skipped it" };
  const seen = new Set<string>();
  const claims = [figure, ...(figure.also ?? []).map((claim) => ({ ...figure, ...claim }))].filter((claim) => {
    const key = JSON.stringify([claim.period, claim.source, claim.operands]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const periods: Judged[] = claims.map((claim) => {
    const label = asLabel(claim);
    return typeof label === "string"
      ? { period: claim.period, label: null, verdict: { kind: "not_checkable", reason: label } }
      : { period: claim.period, label, verdict: judge(numeral, label, values) };
  });
  const several = periods.length > 1;
  const wrong = periods.filter(isWrong);
  const first = (kind: Verdict["kind"]) => periods.find(({ verdict }) => verdict.kind === kind);
  const { period, verdict }: Judged = wrong.at(0) ?? first("not_checkable") ?? first("near") ?? periods[0]!;
  switch (verdict.kind) {
    case "wrong": {
      const each = wrong.map((judged) => `${judged.period} (${atPrecisionOf(numeral, judged.verdict.expected, judged.label)})`);
      return { verdict: "wrong", expected: writtenLike(numeral, verdict.expected), ...(several ? { reason: `wrong for ${wrong.length} of ${periods.length} periods: ${each.join(", ")}` } : {}) };
    }
    case "near":
      return { verdict: "near", expected: writtenLike(numeral, verdict.expected) };
    case "not_checkable":
      return { verdict: "not_checkable", reason: several ? `${period}: ${verdict.reason}` : verdict.reason };
    default:
      return { verdict: verdict.kind };
  }
}

// --- check -------------------------------------------------------------------------

export type TurnInput = { questionId: string; turn: number; messages: string[]; text: string; numerals: Numeral[] };
export type LabelResult = { ok: true; labels: TurnLabels; usage?: Usage; stopReason?: string | null } | { ok: false; error: string };
export type Labeller = (input: TurnInput) => Promise<LabelResult>;
export type CheckedNumeral = Pick<Numeral, "id" | "text" | "start" | "end"> & { label: "label" | LabelledFigure | null; verdict: Verdict["kind"] | null; expected?: number; reason?: string };
export type CheckedTurn = { question: string; turn: number; message: string; text: string; labeller: { error?: string; usage?: Usage; stopReason?: string | null }; numerals: CheckedNumeral[] };
export type Tally = Record<Verdict["kind"], number> & { figures: number };
// The factual gate's fields (research-quality-eval.ts factualGate) are absent from a file saved before it.
export type FiguresFile = { run: string; checkedAgainst: CheckedAgainst; labeller: typeof LABELLER; totals: Tally; turns: CheckedTurn[] } & Partial<FactualGate>;

// A label wins over a figure for an id listed as both; an id listed as neither is a
// figure the labeller skipped, so it counts as not checkable, never dropped.
export function checkTurn(input: TurnInput, result: LabelResult, message: string, values: ValueOf<GoldenRef> = valueOf): CheckedTurn {
  const labels = new Set(result.ok ? result.labels.labels : []);
  const figures = new Map<string, LabelledFigure>();
  for (const figure of result.ok ? result.labels.figures : []) if (!figures.has(figure.id)) figures.set(figure.id, figure);
  return {
    question: input.questionId,
    turn: input.turn,
    message,
    text: input.text,
    labeller: result.ok ? { usage: result.usage, stopReason: result.stopReason } : { error: result.error },
    numerals: input.numerals.map((numeral) => {
      const span = { id: numeral.id, text: numeral.text, start: numeral.start, end: numeral.end };
      if (labels.has(numeral.id)) return { ...span, label: "label", verdict: null };
      const figure = figures.get(numeral.id);
      return { ...span, label: figure ?? null, ...verdictFor(numeral, figure, values) };
    }),
  };
}

export function tally(turns: ReadonlyArray<CheckedTurn>): Tally {
  const totals: Tally = { figures: 0, matched: 0, derived_ok: 0, near: 0, wrong: 0, not_checkable: 0 };
  for (const numeral of turns.flatMap((turn) => turn.numerals)) {
    if (numeral.verdict === null) continue;
    totals.figures += 1;
    totals[numeral.verdict] += 1;
  }
  return totals;
}

// The sentence a span sits in: from the last sentence end or line break before it to the next.
export function sentenceAt(text: string, start: number, end: number): string {
  const before = Math.max(text.lastIndexOf("\n", start - 1), ...[...text.slice(0, start).matchAll(/[.!?](?=\s)/gu)].map((m) => m.index!)) + 1;
  const after = text.slice(end).search(/[.!?](?=\s|$)|\n/u);
  return text.slice(before, after === -1 ? text.length : end + after + 1).trim();
}

// ponytail: four turns labelled at once; raise it if the account's rate limit allows.
async function inPool<T, R>(items: ReadonlyArray<T>, size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i]!);
    }
  }));
  return out;
}

// Every completed turn of a run, rendered as the report shows it, its numerals labelled
// and judged. A turn that didn't complete has no answer to check.
export async function checkRun(record: RunRecord, label: Labeller, dataset: Dataset = GOLDEN): Promise<FiguresFile> {
  const inputs = record.questions.flatMap(({ question, turns }) => turns.flatMap((turn, i) => {
    if (turn.outcome !== "completed") return [];
    const text = turn.blocks.map((block) => renderBlock(block)).join("\n\n");
    return [{ input: { questionId: question.id, turn: i + 1, messages: question.turns.slice(0, i + 1).map((t) => t.message), text, numerals: enumerateNumerals(text) }, message: turn.message }];
  }));
  const turns = await inPool(inputs, 4, async ({ input, message }) => checkTurn(input, await label(input), message, dataset.valueOf));
  const totals = tally(turns);
  return { run: record.run, checkedAgainst: dataset.checkedAgainst(), labeller: LABELLER, totals, ...factualGate({ totals, turns }), turns };
}

export function summaryLines(file: FiguresFile): string[] {
  const { figures, matched, derived_ok, near, wrong, not_checkable } = file.totals;
  return [
    `${file.run}: factual_gate ${gateText(factualGate(file))}; figures ${figures}, matched ${matched}, derived_ok ${derived_ok}, near ${near}, wrong ${wrong}, not_checkable ${not_checkable}`,
    ...file.turns.flatMap((turn) => turn.numerals.filter((n) => n.verdict === "wrong").map((n) =>
      `  wrong ${turn.question} turn ${turn.turn}: ${n.text} (data: ${n.expected === undefined ? "?" : Number(n.expected.toPrecision(6))}${n.reason ? `, ${n.reason}` : ""}): ${sentenceAt(turn.text, n.start, n.end)}`)),
  ];
}

// A figure saved before an operand could sum (#800) had one value and an optional one over
// it; a figure saved since is returned as it is.
type SavedOperand = Operand<GoldenRef> | { value: GoldenRef; over: GoldenRef | null };
const withSums = (figure: LabelledFigure): LabelledFigure => ({
  ...figure,
  operands: (figure.operands as SavedOperand[]).map((operand) =>
    "add" in operand ? operand : { add: [operand.value], subtract: [], over: operand.over === null ? null : [operand.over] }),
});

// Judges a checked run again from its saved labels, so a change to the verdict code is
// measured on the same labels without paying for new ones. Refuses a turn whose numerals
// the enumerator no longer finds where they were, since its ids would point elsewhere, and
// data of another kind than the file was checked against.
export function rejudge(file: FiguresFile, dataset: Dataset = GOLDEN): FiguresFile {
  const checkedAgainst = dataset.checkedAgainst();
  const [was, now] = [file.checkedAgainst.source ?? "golden", checkedAgainst.source];
  if (was !== now) throw new Refusal(`${file.run} was checked against ${was}, not ${now}; ${was === "golden" ? "drop --companyfacts" : "pass --companyfacts <dir>"} to rejudge it`);
  const turns = file.turns.map((turn) => {
    const numerals = enumerateNumerals(turn.text);
    const moved = numerals.length !== turn.numerals.length
      || numerals.some((n, i) => n.end <= turn.numerals[i]!.start || n.start >= turn.numerals[i]!.end);
    if (moved) throw new Refusal(`${file.run} ${turn.question} turn ${turn.turn}: the enumerator now finds other numerals; run check again`);
    const result: LabelResult = turn.labeller.error !== undefined ? { ok: false, error: turn.labeller.error } : {
      ok: true,
      labels: {
        labels: turn.numerals.filter((n) => n.label === "label").map((n) => n.id),
        figures: turn.numerals.flatMap((n) => (n.label !== null && n.label !== "label" ? [withSums(n.label)] : [])),
      },
      usage: turn.labeller.usage,
      stopReason: turn.labeller.stopReason,
    };
    return checkTurn({ questionId: turn.question, turn: turn.turn, messages: [], text: turn.text, numerals }, result, turn.message, dataset.valueOf);
  });
  const totals = tally(turns);
  return { ...file, checkedAgainst, totals, ...factualGate({ totals, turns }), turns };
}

// --- the labeller ----------------------------------------------------------------------

export const LABELLER = { model: "anthropic/claude-opus-5-5", effort: "medium", max_tokens: 32_000 } as const;

// What is on file, by pointer, with no values: a labeller that saw them could point a
// figure at the value it matches instead of at what its sentence says.
export function labellerSystemPrompt(dataset: Dataset = GOLDEN): string {
  return [
    "You label every marked number in an equity research answer, so code can check each one against the data on file. Each number is marked ⟦id:text⟧. Put every id in exactly one place: labels or figures.",
    "A label names or counts rather than measures: a year, a fiscal year, a quarter number, a date or time, a count (eight quarters, three companies), a rank or list number, or part of a name (MI308, Form 8-K, Exhibit 99.1).",
    [
      "A figure states an amount, price, volume, percentage, margin, growth rate, change or multiple. For each figure give:",
      "- company, metric and period in a few words, as the sentence gives them;",
      "- basis \"reported\" when it states one value on file, with source pointing at that value;",
      "- basis \"derived\" when it is computed (a margin, growth rate, share or multiple always is) from values on file, with derivation and its two operands in this order: margin [profit, revenue]; share_of_total [part, total]; growth [earlier, later]; difference [first, the value subtracted from it], so a change from A to B is [B, A]; ratio [numerator, denominator]. A sum has any number of operands, see below. An operand is a sum: the values in add, less the values in subtract, and, when the figure compares two margins or ratios, over the sum of the values in over (else over null). One value on file is add [that value], subtract [], over null. A total over several periods (trailing four quarters, a first half, a fiscal year built from quarters) lists each period in add. An amount adjusted for the filed charge adds or subtracts filed_claim. Operating expenses are add [gross_profit] subtract [operating_income]. A trailing-four-quarter margin is margin with two operands: the four profits in the first operand's add, the four revenues in the second's;",
      "- derivation \"sum\" when the figure is itself a total of several values on file, such as trailing four-quarter revenue or operating income before the charge: one operand whose add lists them all;",
      "- sign is the sign of the marked figure itself, not of the trend around it: \"-\" for a loss, or a change stated as a decline (\"fell 5%\"); \"+\" for a change stated as a gain (\"rose 5%\"); null otherwise. In \"margin fell to 60.5%\", 60.5% is a level, so its sign is null;",
      "- scale when the number has no B, M or K of its own but its table or sentence puts it in thousands, millions or billions;",
      "- also, when the sentence claims the one figure for more than one period (\"54.0% for four straight quarters\", \"$30B in both Q1 and Q2\"): the figure's own period, source and operands hold the first period, and also holds one entry per other period, its source and operands in the same form. A period the sentence claims but doesn't name (\"for several quarters\") is an entry with source null and no operands. A figure for one period has also []. A bound over several periods (\"above 53% in each quarter\") is one floor or ceiling, and a total over them one sum, so neither uses also.",
      "Point at what the sentence says, even where you think it is wrong. A figure about something not on file (another metric, period or company) still goes in figures, with source null and no operands.",
    ].join("\n"),
    dataset.onFile(),
  ].join("\n\n");
}

export function labellerPrompt(input: TurnInput): string {
  return [
    `The portfolio manager's messages so far:\n${input.messages.map((message, i) => `${i + 1}. ${message}`).join("\n")}`,
    `The answer to message ${input.messages.length}, with its numbers marked:\n\n${markNumerals(input.text, input.numerals)}`,
  ].join("\n\n");
}

export function anthropicLabeller(call: CallMessages, dataset: Dataset = GOLDEN): Labeller {
  return async (input) => {
    if (input.numerals.length === 0) return { ok: true, labels: { labels: [], figures: [] } };
    const result = await call({
      model: LABELLER.model.split("/")[1],
      max_tokens: LABELLER.max_tokens,
      output_config: { effort: LABELLER.effort, format: { type: "json_schema", schema: LABELS_SCHEMA } },
      system: labellerSystemPrompt(dataset),
      messages: [{ role: "user", content: labellerPrompt(input) }],
    });
    if (!result.ok) return { ok: false, error: `${result.outcome}: ${result.error}` };
    try {
      return { ok: true, labels: JSON.parse(result.text) as TurnLabels, usage: result.usage, stopReason: result.stopReason };
    } catch {
      return { ok: false, error: `unreadable labels (stop reason ${result.stopReason})` };
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await runCli(async () => {
    const { positionals: [command, ...files], values } = parseArgs({ allowPositionals: true, options: { companyfacts: { type: "string" } } });
    if (!(command === "check" || command === "rejudge") || files.length === 0) {
      console.error("usage: research-quality-figures.ts check <run.json>... | rejudge <figures.json>...  [--companyfacts <dir of CIK##########.json>]");
      process.exitCode = 2;
      return;
    }
    const dataset = values.companyfacts === undefined ? GOLDEN : companyFactsDataset(values.companyfacts);
    if (command === "rejudge") {
      for (const path of files) {
        const saved = JSON.parse(readFileSync(path, "utf8")) as FiguresFile;
        if (typeof saved?.run !== "string" || !Array.isArray(saved.turns)) throw new Refusal(`${path} isn't a <run>.figures.json`);
        const file = rejudge(saved, dataset);
        if (saved.checkedAgainst.datasetRevision !== file.checkedAgainst.datasetRevision) {
          console.log(`note: ${saved.run} was checked against ${saved.checkedAgainst.datasetRevision.slice(0, 12)}; rejudged against ${file.checkedAgainst.datasetRevision.slice(0, 12)}`);
        }
        writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`);
        console.log([...summaryLines(file), `  ${path}`].join("\n"));
      }
      return;
    }
    const apiKey = process.env.LLM_ANTHROPIC_API_KEY?.trim();
    if (!apiKey) throw new Refusal("set LLM_ANTHROPIC_API_KEY (the app's anthropic channel key) to label figures");
    const label = anthropicLabeller((body) => callMessages(body, { apiKey }), dataset);
    for (const path of files) {
      if (!path.endsWith(".run.json")) throw new Refusal(`${path} isn't a <run>.run.json`);
      const record = readRun(path);
      if ((record as { arm?: string }).arm === "web" && dataset === GOLDEN) console.log(`note: ${record.run} is a web run, which had no golden data; pass --companyfacts <dir> to check it against SEC filings`);
      const file = await checkRun(record, label, dataset);
      if (dataset === GOLDEN && record.provenance.datasetRevision !== file.checkedAgainst.datasetRevision) {
        console.log(`note: ${record.run} ran on dataset ${record.provenance.datasetRevision.slice(0, 12)}; its figures are checked against this checkout's ${file.checkedAgainst.datasetRevision.slice(0, 12)}`);
      }
      const out = path.replace(/\.run\.json$/u, ".figures.json");
      writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
      console.log([...summaryLines(file), `  ${out}`].join("\n"));
    }
  });
}
