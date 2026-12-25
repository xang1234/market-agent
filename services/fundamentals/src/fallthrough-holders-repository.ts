import { FundamentalsDataUnavailableError } from "./availability.ts";
import {
  freezeInstitutionalHoldersEnvelope,
  type HoldersEnvelope,
  type InstitutionalHolder,
  type InstitutionalHoldersEnvelope,
} from "./holders.ts";
import type { HoldersRepository } from "./holders-repository.ts";
import { SEC_INSTITUTIONAL_HOLDERS_LIMIT } from "./sec-holders-repository.ts";

export function createFallthroughHoldersRepository(
  primary: HoldersRepository,
  fallback: HoldersRepository,
): HoldersRepository {
  return {
    async find(issuer_id, kind) {
      const primaryEnvelope = await primary.find(issuer_id, kind);
      if (primaryEnvelope === null) return fallback.find(issuer_id, kind);
      if (
        kind !== "institutional" ||
        primaryEnvelope.kind !== "institutional" ||
        primaryEnvelope.holders.length >= SEC_INSTITUTIONAL_HOLDERS_LIMIT
      ) {
        return primaryEnvelope;
      }

      let fallbackEnvelope: HoldersEnvelope | null;
      try {
        fallbackEnvelope = await fallback.find(issuer_id, kind);
      } catch (error) {
        if (error instanceof FundamentalsDataUnavailableError) return primaryEnvelope;
        throw error;
      }
      if (
        fallbackEnvelope === null ||
        fallbackEnvelope.kind !== "institutional" ||
        fallbackEnvelope.currency !== primaryEnvelope.currency ||
        fallbackEnvelope.holders.length === 0
      ) {
        return primaryEnvelope;
      }
      return mergeInstitutionalHolders(primaryEnvelope, fallbackEnvelope);
    },
  };
}

function mergeInstitutionalHolders(
  primary: InstitutionalHoldersEnvelope,
  fallback: InstitutionalHoldersEnvelope,
): InstitutionalHoldersEnvelope {
  const seen = new Set<string>();
  const merged: InstitutionalHolder[] = [];
  for (const holder of primary.holders) {
    seen.add(normalizeInstitutionalHolderName(holder.holder_name));
    merged.push(holder);
  }
  for (const holder of fallback.holders) {
    const normalized = normalizeInstitutionalHolderName(holder.holder_name);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push(holder);
  }
  if (merged.length === primary.holders.length) return primary;
  return freezeInstitutionalHoldersEnvelope({
    subject: primary.subject,
    currency: primary.currency,
    holders: merged,
    as_of: primary.as_of,
    source_id: primary.source_id,
  });
}

const TRAILING_LEGAL_TOKEN = /\s+(?:the|inc|incorporated|corp|corporation|co|company|ltd|limited|llc|lp|plc)$/u;

function normalizeInstitutionalHolderName(name: string): string {
  const collapsed = name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/\b([a-z]) (?=[a-z]\b)/gu, "$1")
    .replace(/^the\s+/u, "");
  let stripped = collapsed;
  while (TRAILING_LEGAL_TOKEN.test(stripped)) {
    stripped = stripped.replace(TRAILING_LEGAL_TOKEN, "").trim();
  }
  return stripped.length > 0 ? stripped : collapsed;
}
