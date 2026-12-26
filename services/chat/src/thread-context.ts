// What a follow-up turn knows about its thread: the companies the previous
// answer covered (so "compare it with AMD" can refer back), and the recent
// conversation (so the narrative reads as a reply, not a fresh answer).

import { hydrateSubjectRef, type HydratedSubjectHandoff } from "../../resolver/src/flow.ts";
import type { SubjectRef } from "../../shared/src/subject-ref.ts";
import { scopeClarificationBlockId } from "./chat-ids.ts";
import { parseResearchScope, type ResearchScope } from "./research-scope.ts";
import type { ChatResolvedSubjectPreResolution } from "./subjects.ts";
import type { QueryExecutor } from "../../shared/src/http.ts";

type Hydrate = (db: QueryExecutor, ref: SubjectRef) => Promise<HydratedSubjectHandoff>;

// Only companies carry forward; a screen or theme fallback does not.
const COMPANY_KINDS = new Set(["issuer", "instrument", "listing"]);

export async function loadPriorSubjects(
  db: QueryExecutor,
  input: { threadId: string },
  hydrate: Hydrate = hydrateSubjectRef as Hydrate,
): Promise<ReadonlyArray<ChatResolvedSubjectPreResolution>> {
  const { rows } = await db.query<{ subject_refs: unknown; research_scope: unknown }>(
    `select s.subject_refs, m.research_scope
       from chat_messages m
       join snapshots s on s.snapshot_id = m.snapshot_id
      where m.thread_id = $1::uuid
        and m.role = 'assistant'
        -- An answer about no company (a notice, or a gap or clarification
        -- that names none) leaves the earlier companies in place, as it
        -- leaves the scope (loadPriorScope). A metric or request clarification names
        -- the companies it asked about, so a typed reply continues them (#623).
        and exists (
          select 1 from jsonb_array_elements(s.subject_refs) ref
           where ref->>'kind' in ('issuer', 'instrument', 'listing')
        )
      order by m.created_at desc
      limit 1`,
    [input.threadId],
  );
  const refs = Array.isArray(rows[0]?.subject_refs) ? rows[0].subject_refs : [];
  // The labels that answer's scope gave its companies, by issuer.
  const labels = new Map((parseResearchScope(rows[0]?.research_scope ?? null)?.companies ?? [])
    .flatMap((company) => company.label === undefined ? [] : [[company.issuer_id.toLowerCase(), company.label] as const]));
  // Hydrated side by side (db is the runtime's pool), kept in the answer's order.
  const hydrated = await Promise.all(refs.filter(isCompanyRef).map(async (ref) => {
    try {
      return withListingTicker(await hydrate(db, ref), labels.get(ref.id.toLowerCase()));
    } catch (reason) {
      // A company that no longer hydrates is dropped; the turn still answers.
      console.warn("[chat] could not carry a previous subject forward", reason);
      return null;
    }
  }));
  // An issuer merged away since hydrates as the one it merged into (#705); two merged into one carry once.
  const handoffs = new Map<string, HydratedSubjectHandoff>();
  for (const handoff of hydrated) {
    if (handoff === null) continue;
    const key = `${handoff.subject_ref.kind}:${handoff.subject_ref.id}`;
    if (!handoffs.has(key)) handoffs.set(key, handoff);
  }
  return [...handoffs.values()].map(resolutionFromHandoff);
}

// Whether the thread's last answer asked which companies to look at (the
// coordinator's scope clarification), so the companies a reply names replace
// the previous ones instead of joining them past the cap.
export async function lastAnswerAskedForCompanies(db: QueryExecutor, input: { threadId: string }): Promise<boolean> {
  const { rows } = await db.query<{ blocks: unknown }>(
    `select blocks
       from chat_messages
      where thread_id = $1::uuid
        and role = 'assistant'
      order by created_at desc
      limit 1`,
    [input.threadId],
  );
  const [block] = Array.isArray(rows[0]?.blocks) ? rows[0].blocks : [];
  return typeof block?.snapshot_id === "string" && block.id === scopeClarificationBlockId(block.snapshot_id);
}

// An engine answer seals its companies as issuers, which hydrate with no
// ticker; each takes an active ticker, as answers name companies (#425): the
// one its answer named (GOOGL, not GOOG), else its smallest.
function withListingTicker(handoff: HydratedSubjectHandoff, named: string | undefined): HydratedSubjectHandoff {
  const tickers = (handoff.context.active_listings ?? []).map((listing) => listing.ticker).sort();
  const ticker = named !== undefined && tickers.includes(named) ? named : tickers[0];
  return handoff.display_labels.ticker !== undefined || ticker === undefined
    ? handoff
    : { ...handoff, display_labels: { ...handoff.display_labels, ticker } };
}

// The latest research scope an answer saved (research-scope.ts), for a
// follow-up to keep what it does not change. Answers that save none (a
// clarification, a notice, a gap that names no company, or an answer whose
// scope was unavailable when it was saved) leave it in place; null when no
// answer saved one.
export async function loadPriorScope(
  db: QueryExecutor,
  input: { threadId: string },
): Promise<ResearchScope | null> {
  const { rows } = await db.query<{ research_scope: unknown }>(
    `select m.research_scope
       from chat_messages m
      where m.thread_id = $1::uuid
        and m.role = 'assistant'
        and m.snapshot_id is not null
        and m.research_scope is not null
      order by m.created_at desc
      limit 1`,
    [input.threadId],
  );
  const scope = parseResearchScope(rows[0]?.research_scope ?? null);
  if (scope === null || scope.companies.length === 0) return scope;
  // A company merged away since is the issuer it merged into (#705); two merged into one count once.
  const currentOf = await currentIssuerIds(db, scope.companies.map((company) => company.issuer_id));
  const companies = new Map<string, ResearchScope["companies"][number]>();
  for (const company of scope.companies) {
    const issuerId = currentOf.get(company.issuer_id.toLowerCase())!;
    if (!companies.has(issuerId)) companies.set(issuerId, { ...company, issuer_id: issuerId });
  }
  return { ...scope, companies: [...companies.values()] };
}

/** The issuer each saved issuer id names now, by the id's lowercase text. A merged-away id names the issuer it merged into (#705). */
export async function currentIssuerIds(db: QueryExecutor, ids: ReadonlyArray<string>): Promise<Map<string, string>> {
  const { rows } = await db.query<{ id: string; current: string }>(
    `select id::text as id, current_issuer_id(id)::text as current from unnest($1::uuid[]) as id`,
    [ids],
  );
  return new Map(rows.map((row) => [row.id, row.current]));
}

// A message holding a Pod IC memo also carries its text without the memo: what a factual turn may restate as known (ADR 0007).
export type ConversationMessage = { role: string; text: string; withoutOpinion?: string };

// How a later turn reads a Pod IC memo (ADR 0007): the agent's opinion, so no answer restates its stance as a fact.
export const AGENT_OPINION = "[Agent opinion from a Pod IC memo: its stance, skew, IRR and assumptions are judgment, not verified facts.]";

export async function loadRecentConversation(
  db: QueryExecutor,
  input: { threadId: string; limit: number; includeRefs?: boolean },
): Promise<ReadonlyArray<ConversationMessage>> {
  const { rows } = await db.query<{ role: string; blocks: unknown }>(
    `select role::text as role, blocks
       from chat_messages
      where thread_id = $1::uuid
      order by created_at desc
      limit $2`,
    [input.threadId, input.limit],
  );
  const render = input.includeRefs ? conversationText : narrativeText;
  return rows
    .map((row) => conversationMessage(row.role, row.blocks, render))
    .filter((message) => message.text.length > 0)
    .reverse();
}

export function conversationMessage(role: string, blocks: unknown, render: (blocks: unknown) => string = conversationText): ConversationMessage {
  const text = render(blocks);
  const opinion = Array.isArray(blocks) && blocks.some((block) => block?.agent_opinion === true);
  return { role, text, ...(opinion ? { withoutOpinion: render((blocks as unknown[]).filter((block) => (block as { agent_opinion?: unknown })?.agent_opinion !== true)) } : {}) };
}

export function narrativeText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  return blocks
    // Commentary appended to an answer is not what the answer said.
    .filter((block) => block?.kind === "rich_text" && Array.isArray(block.segments) && block.analyst_commentary !== true)
    .flatMap((block) => [
      ...(block.agent_opinion === true ? [AGENT_OPINION] : []),
      ...block.segments.map((segment: { text?: unknown }) => (typeof segment?.text === "string" ? segment.text : "")),
      // A clarification's text is its question; the options it offered are saved beside it.
      ...(Array.isArray(block.clarification_choices) ? [block.clarification_choices.join("; ")] : []),
    ])
    .join(" ")
    .trim();
}

// Rendered assistant/user text including cited ref formats, so multi-turn cached-analyst follow-ups see earlier figures and quotes.
export function conversationText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  return blocks
    .filter((block) => block?.kind === "rich_text" && Array.isArray(block.segments) && block.analyst_commentary !== true)
    .map((block) => {
      const body = block.segments
        .map((segment: { text?: unknown; format?: unknown }) => (typeof segment?.text === "string" ? segment.text : typeof segment?.format === "string" ? segment.format : ""))
        .join("")
        .trim();
      const choices = Array.isArray(block.clarification_choices) && block.clarification_choices.length > 0 ? block.clarification_choices.join("; ") : "";
      const text = choices ? (body ? `${body} ${choices}` : choices) : body;
      return block.agent_opinion === true && text ? `${AGENT_OPINION} ${text}` : text;
    })
    .filter((part) => part.length > 0)
    .join("\n\n")
    .trim();
}

function isCompanyRef(value: unknown): value is SubjectRef {
  const ref = value as { kind?: unknown; id?: unknown } | null;
  return typeof ref?.kind === "string" && COMPANY_KINDS.has(ref.kind) && typeof ref.id === "string";
}

function resolutionFromHandoff(handoff: HydratedSubjectHandoff): ChatResolvedSubjectPreResolution {
  return {
    status: "resolved",
    input_text: handoff.display_labels.ticker ?? handoff.display_label,
    normalized_input: handoff.normalized_input,
    subject_ref: handoff.subject_ref,
    identity_level: handoff.identity_level,
    display_label: handoff.display_label,
    resolution_path: handoff.resolution_path,
    confidence: handoff.confidence,
    handoff,
  };
}
