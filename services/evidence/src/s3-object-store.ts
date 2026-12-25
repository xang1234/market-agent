import { createHash } from "node:crypto";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput,
} from "@aws-sdk/client-s3";

import {
  RAW_BLOB_ID_PREFIX,
  assertRawBlobId,
  rawBlobIdFromBytes,
  type ObjectStore,
  type PutResult,
  type StoredBlob,
} from "./object-store.ts";

export type S3ClientSettings = {
  region?: string;
  endpoint?: string;
  forcePathStyle?: boolean;
  credentials?: { accessKeyId: string; secretAccessKey: string };
  // Bounds each S3 call, so a stalled read fails instead of hanging its caller.
  timeouts?: { connectionMs: number; requestMs: number };
};

// Other services build their client here, from evidence's own SDK install: the
// store sends evidence's command classes, so a client from a second install (a
// different SDK version) would mix versions.
export function createS3Client(settings: S3ClientSettings): S3Client {
  return new S3Client({
    region: settings.region,
    ...(settings.endpoint ? { endpoint: settings.endpoint } : {}),
    ...(settings.forcePathStyle ? { forcePathStyle: true } : {}),
    ...(settings.credentials ? { credentials: settings.credentials } : {}),
    ...(settings.timeouts
      ? { requestHandler: { connectionTimeout: settings.timeouts.connectionMs, requestTimeout: settings.timeouts.requestMs } }
      : {}),
  });
}

// An object larger than the caller's maxBytes: it was not read into memory, or was dropped once read.
export class ObjectTooLargeError extends Error {
  override readonly name = "ObjectTooLargeError";
  readonly size: number;
  readonly maxBytes: number;
  constructor(key: string, size: number, maxBytes: number) {
    super(`S3ObjectStore.get: object ${key} is ${size} bytes, over the ${maxBytes}-byte limit`);
    this.size = size;
    this.maxBytes = maxBytes;
  }
}

export type S3ObjectStoreConfig = {
  client: S3Client;
  bucket: string;
  keyPrefix?: string;
};

export class S3ObjectStore implements ObjectStore {
  readonly #client: S3Client;
  readonly #bucket: string;
  readonly #keyPrefix: string;

  constructor(config: S3ObjectStoreConfig) {
    if (config.client == null) {
      throw new Error("S3ObjectStore: client is required");
    }
    if (typeof config.bucket !== "string" || config.bucket.trim().length === 0) {
      throw new Error("S3ObjectStore: bucket must be a non-empty string");
    }
    if (config.keyPrefix !== undefined && typeof config.keyPrefix !== "string") {
      throw new Error("S3ObjectStore: keyPrefix must be a string when provided");
    }
    this.#client = config.client;
    this.#bucket = config.bucket;
    this.#keyPrefix = (config.keyPrefix ?? "").replace(/^\/+|\/+$/g, "");
  }

  async put(bytes: Uint8Array): Promise<PutResult> {
    if (!(bytes instanceof Uint8Array)) {
      throw new Error("put: bytes must be a Uint8Array");
    }
    const raw_blob_id = rawBlobIdFromBytes(bytes);
    const key = this.#keyFor(raw_blob_id);

    if (await this.#headExists(key)) {
      return Object.freeze({
        status: "already_present" as const,
        blob: Object.freeze({ raw_blob_id, size: bytes.byteLength }),
      });
    }

    const checksumBase64 = createHash("sha256").update(bytes).digest("base64");
    await this.#client.send(
      new PutObjectCommand({
        Bucket: this.#bucket,
        Key: key,
        Body: bytes,
        ContentLength: bytes.byteLength,
        ChecksumSHA256: checksumBase64,
      }),
    );

    return Object.freeze({
      status: "created" as const,
      blob: Object.freeze({ raw_blob_id, size: bytes.byteLength }),
    });
  }

  // maxBytes refuses a larger object with ObjectTooLargeError, by its ContentLength before its body is read.
  async get(rawBlobId: string, options?: { maxBytes?: number }): Promise<StoredBlob | null> {
    assertRawBlobId(rawBlobId);
    const key = this.#keyFor(rawBlobId);

    let response: GetObjectCommandOutput;
    try {
      response = await this.#client.send(
        new GetObjectCommand({ Bucket: this.#bucket, Key: key }),
      );
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }

    if (response.Body === undefined) {
      throw new Error(`S3ObjectStore.get: object ${key} returned no body`);
    }
    const maxBytes = options?.maxBytes;
    if (maxBytes !== undefined && response.ContentLength !== undefined && response.ContentLength > maxBytes) {
      // Release the unread stream's connection.
      (response.Body as { destroy?: () => void }).destroy?.();
      throw new ObjectTooLargeError(key, response.ContentLength, maxBytes);
    }
    const body = await response.Body.transformToByteArray();
    const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
    if (maxBytes !== undefined && bytes.byteLength > maxBytes) throw new ObjectTooLargeError(key, bytes.byteLength, maxBytes);
    // Re-verify the content-address invariant on read. A corrupted or
    // tampered S3 object would otherwise propagate as if it were the
    // requested blob, silently breaking downstream evidence integrity.
    const observedRawBlobId = rawBlobIdFromBytes(bytes);
    if (observedRawBlobId !== rawBlobId) {
      throw new Error(
        `S3ObjectStore.get: object ${key} failed SHA-256 verification (expected ${rawBlobId}, observed ${observedRawBlobId})`,
      );
    }
    return Object.freeze({
      raw_blob_id: rawBlobId,
      size: bytes.byteLength,
      bytes,
    });
  }

  async has(rawBlobId: string): Promise<boolean> {
    assertRawBlobId(rawBlobId);
    return this.#headExists(this.#keyFor(rawBlobId));
  }

  async delete(rawBlobId: string): Promise<boolean> {
    assertRawBlobId(rawBlobId);
    const key = this.#keyFor(rawBlobId);
    if (!(await this.#headExists(key))) {
      return false;
    }
    await this.#client.send(
      new DeleteObjectCommand({ Bucket: this.#bucket, Key: key }),
    );
    return true;
  }

  async #headExists(key: string): Promise<boolean> {
    try {
      await this.#client.send(
        new HeadObjectCommand({ Bucket: this.#bucket, Key: key }),
      );
      return true;
    } catch (error) {
      if (isNotFoundError(error)) return false;
      throw error;
    }
  }

  #keyFor(rawBlobId: string): string {
    const hex = rawBlobId.slice(RAW_BLOB_ID_PREFIX.length);
    const namespaced = `sha256/${hex}`;
    return this.#keyPrefix.length > 0 ? `${this.#keyPrefix}/${namespaced}` : namespaced;
  }
}

function isNotFoundError(error: unknown): boolean {
  if (error === null || typeof error !== "object") return false;
  const candidate = error as {
    name?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  if (candidate.name === "NotFound" || candidate.name === "NoSuchKey") return true;
  if (candidate.Code === "NotFound" || candidate.Code === "NoSuchKey") return true;
  // Fallback ONLY when no error name is available. Some S3-compatible gateways
  // (notably Cloudflare R2 in some configs) return HTTP 404 for AccessDenied at
  // the object level — if we trusted httpStatusCode alone we'd silently mask
  // those as "object missing." Trust a present name first; use status only when
  // the SDK left us nothing else to go on.
  if (
    typeof candidate.name !== "string" &&
    typeof candidate.Code !== "string" &&
    typeof candidate.$metadata === "object" &&
    candidate.$metadata !== null &&
    candidate.$metadata.httpStatusCode === 404
  ) {
    return true;
  }
  return false;
}
