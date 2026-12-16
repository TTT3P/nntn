import type {
  CookbookV6ReadResponse,
  CookbookV6SaveResponse,
} from "../domain/cookbookV6/cookbookV6Transport.ts";
import { parseCookbookV6 } from "../domain/cookbookV6/parseCookbookV6.ts";
import type { CookbookV6Document } from "../domain/cookbookV6/types.ts";
import { serializeIngredientMaster } from "../domain/ingredients/ingredientMigrationReport.ts";
import { parseIngredientMaster } from "../domain/ingredients/parseIngredientMaster.ts";
import {
  parseRecipeRevisionLedger,
  RecipeRevisionLedgerTransitionError,
  serializeRecipeRevisionLedger,
  validateRecipeRevisionLedgerTransition,
  type RecipeRevisionLedger,
} from "../domain/ingredients/recipeRevisionLedger.ts";
import type { IngredientMasterSnapshot } from "../domain/ingredients/types.ts";
import { sha256Hex } from "../domain/sot/kitchenSotSerialization.ts";
import {
  type ManagedCurrentArtifact,
  type ManagedCurrentDocumentStore,
} from "./VercelBlobCurrentDocumentStore.ts";

const V6_PATH = "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json";

export type ManagedCurrentGatewayErrorCode =
  | "COOKBOOK_NOT_FOUND"
  | "INGREDIENT_MASTER_NOT_FOUND"
  | "INVALID_COOKBOOK_DOCUMENT"
  | "INVALID_INGREDIENT_MASTER"
  | "INVALID_RECIPE_REVISION_LEDGER"
  | "INVALID_RECIPE_REVISION_LEDGER_TRANSITION"
  | "PRECONDITION_REQUIRED"
  | "STALE_DRAFT"
  | "STALE_RECIPE_REVISION_LEDGER"
  | "WRITE_FAILED";

export class ManagedCurrentGatewayError extends Error {
  readonly code: ManagedCurrentGatewayErrorCode;

  constructor(code: ManagedCurrentGatewayErrorCode, options?: ErrorOptions) {
    super(code, options);
    this.name = "ManagedCurrentGatewayError";
    this.code = code;
  }
}

export interface ManagedCurrentStores {
  cookbook: ManagedCurrentDocumentStore;
  ingredientMaster: ManagedCurrentDocumentStore;
  recipeRevisions: ManagedCurrentDocumentStore;
}

export interface CookbookLineage {
  v5Path: string;
  v5Sha256: string;
  catalogSha256: string;
}

export class ManagedCurrentGateway {
  private readonly stores: ManagedCurrentStores;
  private readonly expectedLineage: CookbookLineage;

  constructor(options: { stores: ManagedCurrentStores; expectedLineage: CookbookLineage }) {
    this.stores = options.stores;
    this.expectedLineage = { ...options.expectedLineage };
  }

  async readCookbook(): Promise<CookbookV6ReadResponse> {
    const artifact = await readRequired(
      this.stores.cookbook,
      "COOKBOOK_NOT_FOUND",
    );
    const document = parseCanonicalCookbook(artifact, this.expectedLineage);
    return {
      document,
      base_sha256: artifact.revision,
      origin: "v6-draft",
      path: V6_PATH,
    };
  }

  async saveCookbook(intent: {
    ifMatchRevision: string | null | undefined;
    bodyBaseRevision: string | null | undefined;
    document: unknown;
  }): Promise<CookbookV6SaveResponse> {
    const current = await this.readCookbook();
    requirePreconditions(
      intent.ifMatchRevision,
      intent.bodyBaseRevision,
      current.base_sha256,
      "STALE_DRAFT",
    );
    let document: CookbookV6Document;
    try {
      document = parseCookbookV6(intent.document);
      requireLineage(document, this.expectedLineage);
    } catch (error) {
      throw new ManagedCurrentGatewayError("INVALID_COOKBOOK_DOCUMENT", { cause: error });
    }
    const nextBytes = serializeCookbookV6(document);
    const nextRevision = await sha256Hex(nextBytes);
    const result = await compareAndSwap(
      this.stores.cookbook,
      current.base_sha256,
      nextBytes,
      nextRevision,
    );
    if (result.kind === "stale") throw new ManagedCurrentGatewayError("STALE_DRAFT");
    return {
      document,
      sha256: result.stored.revision,
      base_sha256: result.stored.revision,
      generatedAt: document.generatedAt,
      path: V6_PATH,
    };
  }

  async readIngredientMaster(): Promise<{
    snapshot: IngredientMasterSnapshot;
    revision: string;
  }> {
    const artifact = await readRequired(
      this.stores.ingredientMaster,
      "INGREDIENT_MASTER_NOT_FOUND",
    );
    try {
      const snapshot = parseJsonArtifact(artifact, parseIngredientMaster);
      const canonical = new TextEncoder().encode(serializeIngredientMaster(snapshot));
      if (!equalBytes(canonical, artifact.bytes)) throw new Error("NON_CANONICAL_INGREDIENT_MASTER");
      return { snapshot, revision: artifact.revision };
    } catch (error) {
      throw new ManagedCurrentGatewayError("INVALID_INGREDIENT_MASTER", { cause: error });
    }
  }

  async readRecipeRevisions(): Promise<{
    ledger: RecipeRevisionLedger;
    revision: string | null;
  }> {
    const artifact = await readOptional(this.stores.recipeRevisions);
    if (artifact === null) return { ledger: emptyRecipeRevisionLedger(), revision: null };
    try {
      const ledger = parseJsonArtifact(artifact, parseRecipeRevisionLedger);
      const canonical = new TextEncoder().encode(serializeRecipeRevisionLedger(ledger));
      if (!equalBytes(canonical, artifact.bytes)) throw new Error("NON_CANONICAL_REVISION_LEDGER");
      return { ledger, revision: artifact.revision };
    } catch (error) {
      throw new ManagedCurrentGatewayError("INVALID_RECIPE_REVISION_LEDGER", { cause: error });
    }
  }

  async saveRecipeRevisions(intent: {
    ifMatchRevision: string | null | undefined;
    bodyExpectedRevision: string | null | undefined;
    ledger: unknown;
  }): Promise<{ revision: string }> {
    const current = await this.readRecipeRevisions();
    requirePreconditions(
      intent.ifMatchRevision,
      intent.bodyExpectedRevision,
      current.revision,
      "STALE_RECIPE_REVISION_LEDGER",
    );
    let ledger: RecipeRevisionLedger;
    try {
      ledger = validateRecipeRevisionLedgerTransition(
        current.revision === null ? null : current.ledger,
        parseRecipeRevisionLedger(intent.ledger),
      );
    } catch (error) {
      if (error instanceof RecipeRevisionLedgerTransitionError) {
        throw new ManagedCurrentGatewayError(error.code, { cause: error });
      }
      throw new ManagedCurrentGatewayError("INVALID_RECIPE_REVISION_LEDGER", { cause: error });
    }
    const nextBytes = new TextEncoder().encode(serializeRecipeRevisionLedger(ledger));
    const nextRevision = await sha256Hex(nextBytes);
    const result = await compareAndSwap(
      this.stores.recipeRevisions,
      current.revision,
      nextBytes,
      nextRevision,
    );
    if (result.kind === "stale") {
      throw new ManagedCurrentGatewayError("STALE_RECIPE_REVISION_LEDGER");
    }
    return { revision: result.stored.revision };
  }
}

export function serializeCookbookV6(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(parseCookbookV6(value), null, 2)}\n`);
}

async function readRequired(
  store: ManagedCurrentDocumentStore,
  missingCode: "COOKBOOK_NOT_FOUND" | "INGREDIENT_MASTER_NOT_FOUND",
): Promise<ManagedCurrentArtifact> {
  const artifact = await readOptional(store);
  if (artifact === null) throw new ManagedCurrentGatewayError(missingCode);
  return artifact;
}

async function readOptional(
  store: ManagedCurrentDocumentStore,
): Promise<ManagedCurrentArtifact | null> {
  try {
    return await store.read();
  } catch (error) {
    throw mapStoreError(error);
  }
}

async function compareAndSwap(
  store: ManagedCurrentDocumentStore,
  expectedRevision: string | null,
  nextBytes: Uint8Array,
  nextRevision: string,
) {
  try {
    return await store.compareAndSwap({ expectedRevision, nextBytes, nextRevision });
  } catch (error) {
    throw mapStoreError(error);
  }
}

function mapStoreError(error: unknown): ManagedCurrentGatewayError {
  return new ManagedCurrentGatewayError("WRITE_FAILED", { cause: error });
}

function parseCanonicalCookbook(
  artifact: ManagedCurrentArtifact,
  expectedLineage: CookbookLineage,
): CookbookV6Document {
  try {
    const document = parseJsonArtifact(artifact, parseCookbookV6);
    requireLineage(document, expectedLineage);
    if (!equalBytes(serializeCookbookV6(document), artifact.bytes)) {
      throw new Error("NON_CANONICAL_COOKBOOK_DOCUMENT");
    }
    return document;
  } catch (error) {
    throw new ManagedCurrentGatewayError("INVALID_COOKBOOK_DOCUMENT", { cause: error });
  }
}

function parseJsonArtifact<T>(artifact: ManagedCurrentArtifact, parse: (value: unknown) => T): T {
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(artifact.bytes);
  return parse(JSON.parse(decoded) as unknown);
}

function requireLineage(document: CookbookV6Document, expected: CookbookLineage): void {
  if (
    document.derivedFrom.v5Path !== expected.v5Path ||
    document.derivedFrom.v5Sha256 !== expected.v5Sha256 ||
    document.derivedFrom.catalogSha256 !== expected.catalogSha256
  ) throw new Error("INVALID_COOKBOOK_LINEAGE");
}

function requirePreconditions(
  header: string | null | undefined,
  body: string | null | undefined,
  current: string | null,
  staleCode: "STALE_DRAFT" | "STALE_RECIPE_REVISION_LEDGER",
): void {
  if (header === undefined || body === undefined) {
    throw new ManagedCurrentGatewayError("PRECONDITION_REQUIRED");
  }
  if (header !== body || body !== current) throw new ManagedCurrentGatewayError(staleCode);
}

function emptyRecipeRevisionLedger(): RecipeRevisionLedger {
  return { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] };
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}
