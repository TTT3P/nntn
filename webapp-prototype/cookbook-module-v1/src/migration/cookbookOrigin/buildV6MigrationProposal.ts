import {
  applyCookbookV6Edits,
  type CookbookV6Edit,
} from "../../domain/cookbookV6/editCookbookV6.ts";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";

export type V6MigrationSourceKind =
  | "origin_quantity"
  | "origin_method"
  | "origin_yield"
  | "origin_component"
  | "web_freeform_method"
  | "legacy_derived_quantity"
  | "owner_policy";

export interface V6MigrationRequest {
  readonly proposalId: string;
  readonly decisionId: string | null;
  readonly approvalState: "approved" | "pending" | "conflict" | "rejected";
  readonly evidenceIds: readonly string[];
  readonly sourceKind: V6MigrationSourceKind;
  readonly stageDecisionId: string | null;
  readonly edit: CookbookV6Edit | null;
  readonly unresolvedReason: string | null;
}

export interface V6MigrationProposal {
  readonly schemaVersion: "cookbook-origin-v6-dry-run-v1";
  readonly beforeSha256: string;
  readonly afterSha256: string;
  readonly proposedDocument: CookbookV6Document;
  readonly appliedChanges: readonly V6MigrationRequest[];
  readonly unresolved: readonly V6MigrationRequest[];
}

function documentBytes(document: CookbookV6Document): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`);
}

async function sha256(document: CookbookV6Document): Promise<string> {
  const bytes = documentBytes(document);
  const input = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function assertUnique(values: readonly string[]): void {
  if (new Set(values).size !== values.length) throw new Error("DUPLICATE_MIGRATION_PROPOSAL_ID");
}

function validateApprovedRequest(request: V6MigrationRequest): asserts request is V6MigrationRequest & {
  readonly decisionId: string;
  readonly edit: CookbookV6Edit;
} {
  if (request.decisionId === null || request.edit === null) {
    throw new Error("APPROVED_CHANGE_REQUIRES_DECISION");
  }
  if (request.evidenceIds.length === 0 || request.evidenceIds.some((id) => id.trim().length === 0)) {
    throw new Error("APPROVED_CHANGE_REQUIRES_EVIDENCE");
  }
  if (request.sourceKind === "web_freeform_method" && request.stageDecisionId === null) {
    throw new Error("WEB_METHOD_REQUIRES_STAGE_DECISION");
  }
}

export async function buildV6MigrationProposal({
  document,
  requests,
}: {
  readonly document: CookbookV6Document;
  readonly requests: readonly V6MigrationRequest[];
}): Promise<V6MigrationProposal> {
  assertUnique(requests.map(({ proposalId }) => proposalId));
  const beforeSha256 = await sha256(document);
  const appliedChanges: V6MigrationRequest[] = [];
  const unresolved: V6MigrationRequest[] = [];
  const edits: CookbookV6Edit[] = [];

  for (const request of requests) {
    if (request.approvalState !== "approved") {
      unresolved.push(structuredClone(request));
      continue;
    }
    validateApprovedRequest(request);
    edits.push(structuredClone(request.edit));
    appliedChanges.push(structuredClone(request));
  }

  const proposedDocument = applyCookbookV6Edits(document, edits);
  return {
    schemaVersion: "cookbook-origin-v6-dry-run-v1",
    beforeSha256,
    afterSha256: await sha256(proposedDocument),
    proposedDocument,
    appliedChanges,
    unresolved,
  };
}
