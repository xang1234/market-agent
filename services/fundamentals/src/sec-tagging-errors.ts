// Values a filer tags wrong, read as the same filing's own figures prove them (#932). Reads them as filed for now.
import type { SecCompanyFacts } from "./sec-edgar.ts";

export function correctSecTaggingErrors(facts: SecCompanyFacts): SecCompanyFacts {
  return facts;
}
