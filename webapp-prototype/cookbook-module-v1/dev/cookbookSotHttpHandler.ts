import type { IncomingMessage, ServerResponse } from "node:http";
import { KitchenSotGateway, KitchenSotGatewayError } from "../src/domain/sot/KitchenSotGateway.ts";
import { V4_ENDPOINT, V5_ENDPOINT } from "../src/domain/sot/kitchenSotTransport.ts";

const MAX_BODY_BYTES = 5 * 1024 * 1024;

export interface KitchenSotHttpHandler {
  handle(request: IncomingMessage, response: ServerResponse): Promise<boolean>;
}

export function createKitchenSotHttpHandler(gateway: KitchenSotGateway): KitchenSotHttpHandler {
  return {
    async handle(request, response) {
      const path = request.url?.split("?", 1)[0];
      if (path !== V4_ENDPOINT && path !== V5_ENDPOINT) return false;
      if (path === V4_ENDPOINT && request.method !== "GET") {
        sendJson(response, 405, { code: "METHOD_NOT_ALLOWED" });
        return true;
      }
      if (path === V5_ENDPOINT && request.method !== "GET" && request.method !== "PUT") {
        sendJson(response, 405, { code: "METHOD_NOT_ALLOWED" });
        return true;
      }
      try {
        if (path === V4_ENDPOINT) {
          sendJson(response, 200, await gateway.readSource());
          return true;
        }
        if (request.method === "GET") {
          sendJson(response, 200, await gateway.readCurrentDraft());
          return true;
        }
        const body = parseSaveBody(await readBoundedBody(request));
        const ifMatchSha256 = parseIfMatch(request.headers["if-match"]);
        sendJson(response, 200, await gateway.saveDraft({
          ifMatchSha256,
          bodyBaseSha256: body.baseSha256,
          document: body.document,
        }));
      } catch (error) {
        if (error instanceof PayloadTooLargeError) {
          sendJson(response, 413, { code: "PAYLOAD_TOO_LARGE" });
        } else if (error instanceof KitchenSotGatewayError) {
          sendJson(response, statusForGatewayError(error), { code: error.code });
        } else {
          sendJson(response, 422, { code: "INVALID_DRAFT" });
        }
      }
      return true;
    },
  };
}

class PayloadTooLargeError extends Error {}

async function readBoundedBody(request: IncomingMessage): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let byteCount = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    byteCount += bytes.byteLength;
    if (byteCount > MAX_BODY_BYTES) throw new PayloadTooLargeError();
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

function parseSaveBody(bytes: Uint8Array): { baseSha256: string | null; document: unknown } {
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

function parseIfMatch(header: string | string[] | undefined): string | null {
  if (header === undefined) return null;
  const value = Array.isArray(header) ? header.join(",") : header;
  const match = /^"([a-fA-F0-9]{64})"$/u.exec(value);
  return match?.[1]?.toLowerCase() ?? value;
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

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(body));
}
