import type {
  KitchenRefreshRecord,
  KitchenRefreshSessionStore,
} from "./access.ts";
import type {
  PrivateBlobClient,
  PrivateBlobObject,
} from "./VercelBlobKitchenSotDocumentStore.ts";

export const KITCHEN_REFRESH_BLOB_PATHNAME = "cookbook/access/kitchen-notebook.json";

interface StoredRefreshRecord {
  record: KitchenRefreshRecord;
  etag: string;
}

export class BlobKitchenRefreshSessionStore implements KitchenRefreshSessionStore {
  private readonly client: PrivateBlobClient;

  constructor(client: PrivateBlobClient) {
    this.client = client;
  }

  async create(record: KitchenRefreshRecord): Promise<void> {
    requireRecord(record);
    await this.client.put(
      KITCHEN_REFRESH_BLOB_PATHNAME,
      encodeRecord(record),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
      },
    );
  }

  async rotate(command: {
    deviceId: string;
    expectedGeneration: number;
    presentedTokenSha256: string;
    nextTokenSha256: string;
    nowMs: number;
  }): Promise<KitchenRefreshRecord | null> {
    const stored = await this.readRecord();
    if (stored === null) return null;
    const current = stored.record;
    if (
      current.deviceId !== command.deviceId ||
      current.generation !== command.expectedGeneration ||
      !constantTimeEqual(current.tokenSha256, command.presentedTokenSha256) ||
      current.revokedAtMs !== null ||
      current.expiresAtMs <= command.nowMs
    ) return null;

    const next: KitchenRefreshRecord = {
      ...current,
      generation: current.generation + 1,
      tokenSha256: command.nextTokenSha256,
    };
    requireRecord(next);
    try {
      await this.client.put(
        KITCHEN_REFRESH_BLOB_PATHNAME,
        encodeRecord(next),
        {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          ifMatch: stored.etag,
        },
      );
    } catch (error) {
      if (this.client.isConflict(error)) return null;
      throw error;
    }
    return { ...next };
  }

  async revoke(deviceId: string, nowMs: number): Promise<void> {
    const stored = await this.readRecord();
    if (stored === null || stored.record.deviceId !== deviceId) return;
    const revoked: KitchenRefreshRecord = {
      ...stored.record,
      revokedAtMs: nowMs,
    };
    try {
      await this.client.put(
        KITCHEN_REFRESH_BLOB_PATHNAME,
        encodeRecord(revoked),
        {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          ifMatch: stored.etag,
        },
      );
    } catch (error) {
      if (this.client.isConflict(error)) {
        throw new Error("REFRESH_REVOKE_CONFLICT", { cause: error });
      }
      throw error;
    }
  }

  private async readRecord(): Promise<StoredRefreshRecord | null> {
    const object = await this.client.get(
      KITCHEN_REFRESH_BLOB_PATHNAME,
      { access: "private", useCache: false },
    );
    if (object === null) return null;
    return { record: decodeRecord(object), etag: object.etag };
  }
}

function encodeRecord(record: KitchenRefreshRecord): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({
    deviceId: record.deviceId,
    generation: record.generation,
    tokenSha256: record.tokenSha256,
    expiresAtMs: record.expiresAtMs,
    revokedAtMs: record.revokedAtMs,
  }));
}

function decodeRecord(object: PrivateBlobObject): KitchenRefreshRecord {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(object.bytes)) as unknown;
  } catch {
    throw new Error("INVALID_REFRESH_RECORD");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("INVALID_REFRESH_RECORD");
  }
  const record = value as Record<string, unknown>;
  const parsed: KitchenRefreshRecord = {
    deviceId: requireString(record.deviceId),
    generation: requireInteger(record.generation),
    tokenSha256: requireSha256(record.tokenSha256),
    expiresAtMs: requireInteger(record.expiresAtMs),
    revokedAtMs: record.revokedAtMs === null ? null : requireInteger(record.revokedAtMs),
  };
  requireRecord(parsed);
  return parsed;
}

function requireRecord(record: KitchenRefreshRecord): void {
  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/u.test(record.deviceId) ||
    !Number.isSafeInteger(record.generation) ||
    record.generation < 1 ||
    !/^[a-f0-9]{64}$/u.test(record.tokenSha256) ||
    !Number.isSafeInteger(record.expiresAtMs) ||
    record.expiresAtMs < 0 ||
    (record.revokedAtMs !== null && (!Number.isSafeInteger(record.revokedAtMs) || record.revokedAtMs < 0))
  ) throw new Error("INVALID_REFRESH_RECORD");
}

function requireString(value: unknown): string {
  if (typeof value !== "string") throw new Error("INVALID_REFRESH_RECORD");
  return value;
}

function requireInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error("INVALID_REFRESH_RECORD");
  }
  return value;
}

function requireSha256(value: unknown): string {
  const text = requireString(value);
  if (!/^[a-f0-9]{64}$/u.test(text)) throw new Error("INVALID_REFRESH_RECORD");
  return text;
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}
