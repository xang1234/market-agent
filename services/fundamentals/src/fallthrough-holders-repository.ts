import { FundamentalsDataUnavailableError } from "./availability.ts";
import type { HoldersEnvelope } from "./holders.ts";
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

      // A short 13F list (only the filers SEC has on file) gives way to the fallback's whole
      // envelope: one source's rows never sit under another's source_id and as_of.
      let fallbackEnvelope: HoldersEnvelope | null;
      try {
        fallbackEnvelope = await fallback.find(issuer_id, kind);
      } catch (error) {
        if (error instanceof FundamentalsDataUnavailableError) return primaryEnvelope;
        throw error;
      }
      return fallbackEnvelope !== null && fallbackEnvelope.holders.length > 0 ? fallbackEnvelope : primaryEnvelope;
    },
  };
}
