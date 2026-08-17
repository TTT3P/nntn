import { sha256Hex } from "../domain/sot/kitchenSotSerialization.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
} from "./VercelBlobCurrentDocumentStore.ts";

export const KITCHEN_ACCESS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const KITCHEN_RENEW_BEFORE_MS = 24 * 60 * 60 * 1000;
export const KITCHEN_REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const KITCHEN_REFRESH_COOKIE_NAME = "__Host-cookbook-kitchen-refresh";

const KITCHEN_BLOB_PATHNAMES = [
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
] as const;
const DEVICE_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/u;

export type KitchenDeviceAccessErrorCode =
  | "INVALID_DEVICE_ID"
  | "INVALID_REFRESH_CAPABILITY";

export class KitchenDeviceAccessError extends Error {
  readonly code: KitchenDeviceAccessErrorCode;

  constructor(code: KitchenDeviceAccessErrorCode) {
    super(code);
    this.name = "KitchenDeviceAccessError";
    this.code = code;
  }
}

export interface KitchenRefreshRecord {
  deviceId: string;
  generation: number;
  tokenSha256: string;
  expiresAtMs: number;
  revokedAtMs: number | null;
}

export interface KitchenRefreshSessionStore {
  create(record: KitchenRefreshRecord): Promise<void>;
  rotate(command: {
    deviceId: string;
    expectedGeneration: number;
    presentedTokenSha256: string;
    nextTokenSha256: string;
    nowMs: number;
  }): Promise<KitchenRefreshRecord | null>;
  revoke(deviceId: string, nowMs: number): Promise<void>;
}

export interface KitchenReadCapabilityIssuer {
  issueGet(pathname: string, expiresAtMs: number): Promise<string>;
}

export interface KitchenReadCapability {
  pathname: typeof KITCHEN_BLOB_PATHNAMES[number];
  url: string;
}

export interface KitchenDeviceSession {
  accessExpiresAtMs: number;
  refreshExpiresAtMs: number;
  refreshToken: string;
  capabilities: KitchenReadCapability[];
}

export interface KitchenDeviceAccessServiceOptions {
  refreshStore: KitchenRefreshSessionStore;
  capabilityIssuer: KitchenReadCapabilityIssuer;
  tokenSource?: () => string;
}

export class KitchenDeviceAccessService {
  private readonly refreshStore: KitchenRefreshSessionStore;
  private readonly capabilityIssuer: KitchenReadCapabilityIssuer;
  private readonly tokenSource: () => string;

  constructor(options: KitchenDeviceAccessServiceOptions) {
    this.refreshStore = options.refreshStore;
    this.capabilityIssuer = options.capabilityIssuer;
    this.tokenSource = options.tokenSource ?? secureToken;
  }

  async provision(deviceId: string, nowMs = Date.now()): Promise<KitchenDeviceSession> {
    requireDeviceId(deviceId);
    const secret = this.tokenSource();
    const generation = 1;
    const refreshExpiresAtMs = nowMs + KITCHEN_REFRESH_TTL_MS;
    await this.refreshStore.create({
      deviceId,
      generation,
      tokenSha256: await sha256Hex(new TextEncoder().encode(secret)),
      expiresAtMs: refreshExpiresAtMs,
      revokedAtMs: null,
    });
    return this.issueSession(deviceId, generation, secret, refreshExpiresAtMs, nowMs);
  }

  async renew(refreshToken: string, nowMs = Date.now()): Promise<KitchenDeviceSession> {
    const parsed = parseRefreshToken(refreshToken);
    const nextSecret = this.tokenSource();
    const rotated = await this.refreshStore.rotate({
      deviceId: parsed.deviceId,
      expectedGeneration: parsed.generation,
      presentedTokenSha256: await sha256Hex(new TextEncoder().encode(parsed.secret)),
      nextTokenSha256: await sha256Hex(new TextEncoder().encode(nextSecret)),
      nowMs,
    });
    if (rotated === null) throw new KitchenDeviceAccessError("INVALID_REFRESH_CAPABILITY");
    return this.issueSession(
      rotated.deviceId,
      rotated.generation,
      nextSecret,
      rotated.expiresAtMs,
      nowMs,
    );
  }

  async revoke(deviceId: string, nowMs = Date.now()): Promise<void> {
    requireDeviceId(deviceId);
    await this.refreshStore.revoke(deviceId, nowMs);
  }

  private async issueSession(
    deviceId: string,
    generation: number,
    secret: string,
    refreshExpiresAtMs: number,
    nowMs: number,
  ): Promise<KitchenDeviceSession> {
    const accessExpiresAtMs = Math.min(nowMs + KITCHEN_ACCESS_TTL_MS, refreshExpiresAtMs);
    if (accessExpiresAtMs <= nowMs) {
      throw new KitchenDeviceAccessError("INVALID_REFRESH_CAPABILITY");
    }
    return {
      accessExpiresAtMs,
      refreshExpiresAtMs,
      refreshToken: serializeRefreshToken(deviceId, generation, secret),
      capabilities: await Promise.all(KITCHEN_BLOB_PATHNAMES.map(async (pathname) => ({
        pathname,
        url: await this.capabilityIssuer.issueGet(pathname, accessExpiresAtMs),
      }))),
    };
  }
}

export function shouldRenewKitchenAccess(accessExpiresAtMs: number, nowMs = Date.now()): boolean {
  return accessExpiresAtMs - nowMs <= KITCHEN_RENEW_BEFORE_MS;
}

export function serializeKitchenRefreshCookie(
  refreshToken: string,
  refreshExpiresAtMs: number,
  nowMs = Date.now(),
): string {
  const maxAgeSeconds = Math.max(0, Math.floor((refreshExpiresAtMs - nowMs) / 1000));
  return [
    `${KITCHEN_REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`,
  ].join("; ");
}

function serializeRefreshToken(deviceId: string, generation: number, secret: string): string {
  return `v1.${deviceId}.${generation}.${secret}`;
}

function parseRefreshToken(refreshToken: string): {
  deviceId: string;
  generation: number;
  secret: string;
} {
  const match = /^v1\.([a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)\.([1-9][0-9]*)\.([^\s.]+)$/u.exec(
    refreshToken,
  );
  if (match === null) throw new KitchenDeviceAccessError("INVALID_REFRESH_CAPABILITY");
  const deviceId = match[1]!;
  const generation = Number(match[2]);
  if (!Number.isSafeInteger(generation)) {
    throw new KitchenDeviceAccessError("INVALID_REFRESH_CAPABILITY");
  }
  return { deviceId, generation, secret: match[3]! };
}

function requireDeviceId(deviceId: string): void {
  if (!DEVICE_ID_PATTERN.test(deviceId)) {
    throw new KitchenDeviceAccessError("INVALID_DEVICE_ID");
  }
}

function secureToken(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
