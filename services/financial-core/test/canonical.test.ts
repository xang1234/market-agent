import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { CanonicalJsonError, HASH_DOMAINS, canonicalJson, hashCanonical } from "../src/canonical.ts";

test("canonical JSON sorts keys, keeps array order, and uses explicit nulls", () => {
  assert.equal(canonicalJson({ b: 1, a: [3, 1, 2], c: null, d: { z: "x", y: true } }), '{"a":[3,1,2],"b":1,"c":null,"d":{"y":true,"z":"x"}}');
  assert.equal(canonicalJson(-0), "0");
  assert.throws(() => canonicalJson({ a: undefined }), CanonicalJsonError);
  assert.throws(() => canonicalJson([1, undefined]), CanonicalJsonError);
  // eslint-disable-next-line no-sparse-arrays
  assert.throws(() => canonicalJson([1, , 3]), CanonicalJsonError);
});

test("canonical JSON rejects non-finite, fractional, unsafe, and non-plain values", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, 0.1, 9007199254740993, 10n, new Date(0), new Map(), () => 1, Symbol("x")]) {
    assert.throws(() => canonicalJson({ value }), CanonicalJsonError, String(value));
  }
});

test("canonical JSON bounds nesting depth", () => {
  let nested: unknown = "leaf";
  for (let depth = 0; depth < 100; depth += 1) nested = [nested];
  assert.throws(() => canonicalJson(nested), /maximum nesting depth/);
});

test("hashes are domain separated SHA-256 over canonical JSON", () => {
  const value = { b: "2", a: "1" };
  const expected = createHash("sha256").update(`${HASH_DOMAINS.derivation}\u0000{"a":"1","b":"2"}`).digest("hex");
  assert.equal(hashCanonical("derivation", value), expected);
  assert.notEqual(hashCanonical("derivation", value), hashCanonical("scenario_price_comparison", value));
});
