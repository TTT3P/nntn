import {
  KitchenSotGatewayError,
  type SaveDraftIntent,
} from "../domain/sot/KitchenSotGateway.ts";
import type { SotReadResponse, SotSaveResponse } from "../domain/sot/kitchenSotTransport.ts";
import { V4_ENDPOINT, V5_ENDPOINT } from "../domain/sot/kitchenSotTransport.ts";
import { V6_ENDPOINT } from "../domain/cookbookV6/cookbookV6Transport.ts";
import { INGREDIENT_MASTER_ENDPOINT } from "../data/ingredients/IngredientMasterClient.ts";
import { RECIPE_REVISION_ENDPOINT } from "../data/revisions/HttpRecipeRevisionStore.ts";
import {
  KITCHEN_REFRESH_COOKIE_NAME,
  KitchenDeviceAccessError,
  serializeKitchenRefreshCookie,
  type KitchenDeviceSession,
} from "./access.ts";
import {
  ManagedCurrentGatewayError,
  type ManagedCurrentGateway,
} from "./ManagedCurrentGateway.ts";

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const KITCHEN_SESSION_ENDPOINT = "/api/cookbook-session";

export interface OwnerCookbookGateway {
  readSource(): Promise<SotReadResponse>;
  readCurrentDraft(): Promise<SotReadResponse>;
  saveDraft(intent: SaveDraftIntent): Promise<SotSaveResponse>;
}

export interface VerifiedOwnerIdentity {
  email: string;
}

export interface OwnerCookbookHandlerOptions {
  gateway: OwnerCookbookGateway;
  expectedOwnerEmail: string;
  verifyIdentity(request: Request): Promise<VerifiedOwnerIdentity | null>;
}

export type WebHandler = (request: Request) => Promise<Response>;

export type ManagedCurrentOwnerGateway = Pick<
  ManagedCurrentGateway,
  | "readCookbook"
  | "saveCookbook"
  | "readIngredientMaster"
  | "readRecipeRevisions"
  | "saveRecipeRevisions"
>;

export function createOwnerCookbookHandler(options: OwnerCookbookHandlerOptions): WebHandler {
  const expectedOwnerEmail = normalizeEmail(options.expectedOwnerEmail);
  if (expectedOwnerEmail.length === 0) throw new Error("OWNER_EMAIL_REQUIRED");

  return async (request) => {
    const path = new URL(request.url).pathname;
    if (path !== V4_ENDPOINT && path !== V5_ENDPOINT) return json(404, { code: "NOT_FOUND" });
    if (path === V4_ENDPOINT && request.method !== "GET") {
      return json(405, { code: "METHOD_NOT_ALLOWED" });
    }
    if (path === V5_ENDPOINT && request.method !== "GET" && request.method !== "PUT") {
      return json(405, { code: "METHOD_NOT_ALLOWED" });
    }

    let identity: VerifiedOwnerIdentity | null;
    try {
      identity = await options.verifyIdentity(request);
    } catch {
      return json(401, { code: "UNAUTHENTICATED" });
    }
    if (identity === null) return json(401, { code: "UNAUTHENTICATED" });
    if (normalizeEmail(identity.email) !== expectedOwnerEmail) {
      return json(403, { code: "FORBIDDEN" });
    }

    try {
      if (path === V4_ENDPOINT) return json(200, await options.gateway.readSource());
      if (request.method === "GET") return json(200, await options.gateway.readCurrentDraft());
      const body = await parseSaveRequest(request);
      return json(200, await options.gateway.saveDraft({
        ifMatchSha256: parseIfMatch(request.headers.get("If-Match")),
        bodyBaseSha256: body.baseSha256,
        document: body.document,
      }));
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return json(413, { code: "PAYLOAD_TOO_LARGE" });
      }
      if (error instanceof KitchenSotGatewayError) {
        return json(statusForGatewayError(error), { code: error.code });
      }
      return json(422, { code: "INVALID_DRAFT" });
    }
  };
}

export function createManagedCurrentOwnerHandler(options: {
  gateway: ManagedCurrentOwnerGateway;
  expectedOwnerEmail: string;
  verifyIdentity(request: Request): Promise<VerifiedOwnerIdentity | null>;
}): WebHandler {
  const expectedOwnerEmail = normalizeEmail(options.expectedOwnerEmail);
  if (expectedOwnerEmail.length === 0) throw new Error("OWNER_EMAIL_REQUIRED");

  return async (request) => {
    const path = new URL(request.url).pathname;
    const recognized = path === V6_ENDPOINT ||
      path === INGREDIENT_MASTER_ENDPOINT ||
      path === RECIPE_REVISION_ENDPOINT;
    if (!recognized) return json(404, { code: "NOT_FOUND" });
    const methodAllowed = path === INGREDIENT_MASTER_ENDPOINT
      ? request.method === "GET"
      : request.method === "GET" || request.method === "PUT";
    if (!methodAllowed) return json(405, { code: "METHOD_NOT_ALLOWED" });

    const identityResponse = await verifyOwnerIdentity(
      request,
      expectedOwnerEmail,
      options.verifyIdentity,
    );
    if (identityResponse !== null) return identityResponse;

    try {
      if (path === V6_ENDPOINT && request.method === "PUT") {
        const body = await parseCurrentCookbookSaveRequest(request);
        return json(200, await options.gateway.saveCookbook({
          ifMatchRevision: parseIfMatch(request.headers.get("If-Match")),
          bodyBaseRevision: body.baseRevision,
          document: body.document,
        }));
      }
      if (path === V6_ENDPOINT) return json(200, await options.gateway.readCookbook());
      if (path === INGREDIENT_MASTER_ENDPOINT) {
        return json(200, await options.gateway.readIngredientMaster());
      }
      if (request.method === "PUT") {
        const body = await parseRevisionSaveRequest(request);
        return json(200, await options.gateway.saveRecipeRevisions({
          ifMatchRevision: parseNullableIfMatch(request.headers.get("If-Match")),
          bodyExpectedRevision: body.expectedRevision,
          ledger: body.ledger,
        }));
      }
      return json(200, await options.gateway.readRecipeRevisions());
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return json(413, { code: "PAYLOAD_TOO_LARGE" });
      }
      if (error instanceof ManagedCurrentGatewayError) {
        return json(statusForManagedCurrentError(error), { code: error.code });
      }
      return json(422, { code: "INVALID_DRAFT" });
    }
  };
}

export interface KitchenAccessHandlerOptions {
  allowedOrigin: string;
  renew(refreshToken: string, nowMs: number): Promise<KitchenDeviceSession>;
  now?: () => number;
}

export function createKitchenAccessHandler(options: KitchenAccessHandlerOptions): WebHandler {
  const allowedOrigin = requireOrigin(options.allowedOrigin);
  const now = options.now ?? Date.now;

  return async (request) => {
    const path = new URL(request.url).pathname;
    if (path !== KITCHEN_SESSION_ENDPOINT) return json(404, { code: "NOT_FOUND" });

    const origin = request.headers.get("Origin");
    if (origin !== allowedOrigin) return json(403, { code: "FORBIDDEN" });
    if (request.method === "OPTIONS") return preflight(allowedOrigin);
    if (request.method !== "POST") return corsJson(405, { code: "METHOD_NOT_ALLOWED" }, allowedOrigin);

    const refreshToken = readCookie(request.headers.get("Cookie"), KITCHEN_REFRESH_COOKIE_NAME);
    if (refreshToken === null) return corsJson(401, { code: "UNAUTHENTICATED" }, allowedOrigin);

    try {
      const nowMs = now();
      const session = await options.renew(refreshToken, nowMs);
      const response = corsJson(200, {
        accessExpiresAtMs: session.accessExpiresAtMs,
        refreshExpiresAtMs: session.refreshExpiresAtMs,
        capabilities: session.capabilities,
      }, allowedOrigin);
      response.headers.set(
        "Set-Cookie",
        serializeKitchenRefreshCookie(session.refreshToken, session.refreshExpiresAtMs, nowMs),
      );
      return response;
    } catch (error) {
      if (error instanceof KitchenDeviceAccessError) {
        return corsJson(401, { code: error.code }, allowedOrigin);
      }
      return corsJson(503, { code: "ACCESS_SERVICE_UNAVAILABLE" }, allowedOrigin);
    }
  };
}

class PayloadTooLargeError extends Error {}

async function parseSaveRequest(request: Request): Promise<{
  baseSha256: string | null;
  document: unknown;
}> {
  const contentLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY_BYTES) throw new PayloadTooLargeError();
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new KitchenSotGatewayError("INVALID_DRAFT");
  }
  const body = value as Record<string, unknown>;
  return {
    baseSha256: typeof body.base_sha256 === "string" && body.base_sha256.length > 0
      ? body.base_sha256
      : null,
    document: body.document,
  };
}

async function parseCurrentCookbookSaveRequest(request: Request): Promise<{
  baseRevision: string | null | undefined;
  document: unknown;
}> {
  const body = await parseBoundedJsonObject(request);
  return {
    baseRevision: body.base_sha256 === undefined
      ? undefined
      : typeof body.base_sha256 === "string" ? body.base_sha256 : null,
    document: body.document,
  };
}

async function parseRevisionSaveRequest(request: Request): Promise<{
  expectedRevision: string | null | undefined;
  ledger: unknown;
}> {
  const body = await parseBoundedJsonObject(request);
  const expected = body.expected_revision;
  return {
    expectedRevision: expected === undefined
      ? undefined
      : expected === null ? null : typeof expected === "string" ? expected : undefined,
    ledger: body.ledger,
  };
}

async function parseBoundedJsonObject(request: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY_BYTES) throw new PayloadTooLargeError();
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("INVALID_REQUEST_BODY");
  }
  return value as Record<string, unknown>;
}

function parseIfMatch(header: string | null): string | null {
  if (header === null) return null;
  const match = /^"([a-fA-F0-9]{64})"$/u.exec(header);
  return match?.[1]?.toLowerCase() ?? header;
}

function parseNullableIfMatch(header: string | null): string | null | undefined {
  if (header === null) return undefined;
  if (header === '"null"') return null;
  const match = /^"([a-fA-F0-9]{64})"$/u.exec(header);
  return match?.[1]?.toLowerCase() ?? undefined;
}

function statusForGatewayError(error: KitchenSotGatewayError): number {
  switch (error.code) {
    case "DRAFT_NOT_FOUND": return 404;
    case "SOURCE_CHECKSUM_MISMATCH":
    case "STALE_DRAFT": return 409;
    case "INVALID_DRAFT": return 422;
    case "PRECONDITION_REQUIRED": return 428;
    case "WRITE_FAILED": return 500;
  }
}

function statusForManagedCurrentError(error: ManagedCurrentGatewayError): number {
  switch (error.code) {
    case "COOKBOOK_NOT_FOUND":
    case "INGREDIENT_MASTER_NOT_FOUND": return 404;
    case "STALE_DRAFT":
    case "STALE_RECIPE_REVISION_LEDGER": return 409;
    case "INVALID_COOKBOOK_DOCUMENT":
    case "INVALID_INGREDIENT_MASTER":
    case "INVALID_RECIPE_REVISION_LEDGER":
    case "INVALID_RECIPE_REVISION_LEDGER_TRANSITION": return 422;
    case "PRECONDITION_REQUIRED": return 428;
    case "WRITE_FAILED": return 500;
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function corsJson(status: number, body: unknown, allowedOrigin: string): Response {
  const response = json(status, body);
  addCorsHeaders(response.headers, allowedOrigin);
  return response;
}

function preflight(allowedOrigin: string): Response {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  });
  addCorsHeaders(headers, allowedOrigin);
  return new Response(null, { status: 204, headers });
}

function addCorsHeaders(headers: Headers, allowedOrigin: string): void {
  headers.set("Access-Control-Allow-Origin", allowedOrigin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Vary", "Origin");
}

function readCookie(header: string | null, name: string): string | null {
  if (header === null) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      const value = decodeURIComponent(part.slice(separator + 1).trim());
      return value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }
  return null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function verifyOwnerIdentity(
  request: Request,
  expectedOwnerEmail: string,
  verifyIdentity: (request: Request) => Promise<VerifiedOwnerIdentity | null>,
): Promise<Response | null> {
  let identity: VerifiedOwnerIdentity | null;
  try {
    identity = await verifyIdentity(request);
  } catch {
    return json(401, { code: "UNAUTHENTICATED" });
  }
  if (identity === null) return json(401, { code: "UNAUTHENTICATED" });
  if (normalizeEmail(identity.email) !== expectedOwnerEmail) {
    return json(403, { code: "FORBIDDEN" });
  }
  return null;
}

function requireOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== value || url.pathname !== "/") {
    throw new Error("KITCHEN_ORIGIN_INVALID");
  }
  return url.origin;
}
