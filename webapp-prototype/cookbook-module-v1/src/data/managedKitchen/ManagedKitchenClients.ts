import {
  CookbookDocumentHttpError,
  type CookbookDocumentClient,
  type LoadedCookbookDocument,
} from "../CookbookDocumentClient.ts";
import {
  IngredientMasterHttpError,
} from "../ingredients/HttpIngredientMasterClient.ts";
import type {
  IngredientMasterClient,
  LoadedIngredientMaster,
} from "../ingredients/IngredientMasterClient.ts";
import {
  RecipeRevisionHttpError,
} from "../revisions/HttpRecipeRevisionStore.ts";
import type { RecipeRevisionStore } from "../revisions/RecipeRevisionStore.ts";
import { parseCookbookV6 } from "../../domain/cookbookV6/parseCookbookV6.ts";
import { serializeIngredientMaster } from "../../domain/ingredients/ingredientMigrationReport.ts";
import { parseIngredientMaster } from "../../domain/ingredients/parseIngredientMaster.ts";
import {
  parseRecipeRevisionLedger,
  serializeRecipeRevisionLedger,
  type RecipeRevisionLedger,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
import { sha256Hex } from "../../domain/sot/kitchenSotSerialization.ts";
import { serializeCookbookV6 } from "../../server/ManagedCurrentGateway.ts";
import {
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
  type ManagedCurrentBlobPathname,
} from "../../server/VercelBlobCurrentDocumentStore.ts";
import {
  KITCHEN_ACCESS_TTL_MS,
  KITCHEN_REFRESH_TTL_MS,
  shouldRenewKitchenAccess,
} from "../../server/access.ts";

const KITCHEN_SESSION_ENDPOINT = "/api/cookbook-session";
const V6_PATH = "Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json";
const EXPECTED_PATHNAMES = [
  CURRENT_COOKBOOK_V6_BLOB_PATHNAME,
  CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME,
  CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME,
] as const;

type KitchenFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface ManagedKitchenReader {
  read(pathname: ManagedCurrentBlobPathname): Promise<Response>;
}

interface KitchenCapabilityGrant {
  accessExpiresAtMs: number;
  refreshExpiresAtMs: number;
  urls: ReadonlyMap<ManagedCurrentBlobPathname, string>;
}

export class KitchenCapabilityClient implements ManagedKitchenReader {
  private readonly accessOrigin: string;
  private readonly fetcher: KitchenFetcher;
  private readonly now: () => number;
  private grant: KitchenCapabilityGrant | null = null;
  private renewal: Promise<KitchenCapabilityGrant> | null = null;

  constructor(options: {
    accessOrigin: string;
    fetcher?: KitchenFetcher;
    now?: () => number;
  }) {
    this.accessOrigin = requireAccessOrigin(options.accessOrigin);
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
    this.now = options.now ?? Date.now;
  }

  async read(pathname: ManagedCurrentBlobPathname): Promise<Response> {
    let response = await this.fetchIssued(pathname);
    if (response.status === 401 || response.status === 403) {
      this.grant = null;
      response = await this.fetchIssued(pathname);
    }
    return response;
  }

  private async fetchIssued(pathname: ManagedCurrentBlobPathname): Promise<Response> {
    const grant = await this.currentGrant();
    const url = grant.urls.get(pathname);
    if (url === undefined) throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");
    try {
      return await this.fetcher(url, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      throw new Error("KITCHEN_DOCUMENT_NETWORK_ERROR", { cause: error });
    }
  }

  private async currentGrant(): Promise<KitchenCapabilityGrant> {
    const nowMs = this.now();
    if (this.grant !== null && !shouldRenewKitchenAccess(this.grant.accessExpiresAtMs, nowMs)) {
      return this.grant;
    }
    if (this.renewal === null) {
      this.renewal = this.renew().finally(() => {
        this.renewal = null;
      });
    }
    this.grant = await this.renewal;
    return this.grant;
  }

  private async renew(): Promise<KitchenCapabilityGrant> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.accessOrigin}${KITCHEN_SESSION_ENDPOINT}`, {
        method: "POST",
        cache: "no-store",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      throw new Error("KITCHEN_ACCESS_NETWORK_ERROR", { cause: error });
    }
    if (!response.ok) throw new Error("KITCHEN_ACCESS_DENIED");
    let value: unknown;
    try {
      value = JSON.parse(await response.text()) as unknown;
    } catch (error) {
      throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE", { cause: error });
    }
    return parseGrant(value, this.now());
  }
}

export interface ManagedKitchenClients {
  documentClient: CookbookDocumentClient;
  ingredientMasterClient: IngredientMasterClient;
  recipeRevisionStore: RecipeRevisionStore;
}

export function createManagedKitchenClients(access: ManagedKitchenReader): ManagedKitchenClients {
  return {
    documentClient: new SignedCookbookDocumentClient(access),
    ingredientMasterClient: new SignedIngredientMasterClient(access),
    recipeRevisionStore: new SignedRecipeRevisionStore(access),
  };
}

export function createManagedKitchenClientsFromOrigin(
  accessOrigin: string | undefined,
): ManagedKitchenClients {
  if (accessOrigin === undefined || accessOrigin.length === 0) {
    return unavailableManagedKitchenClients("KITCHEN_ACCESS_ORIGIN_REQUIRED");
  }
  try {
    return createManagedKitchenClients(new KitchenCapabilityClient({ accessOrigin }));
  } catch {
    return unavailableManagedKitchenClients("KITCHEN_ACCESS_ORIGIN_INVALID");
  }
}

class SignedCookbookDocumentClient implements CookbookDocumentClient {
  private readonly access: ManagedKitchenReader;

  constructor(access: ManagedKitchenReader) {
    this.access = access;
  }

  async load(): Promise<LoadedCookbookDocument> {
    const bytes = await requiredBytes(
      await this.access.read(CURRENT_COOKBOOK_V6_BLOB_PATHNAME),
      (status) => new CookbookDocumentHttpError(status, "COOKBOOK_NOT_FOUND"),
    );
    try {
      const document = parseCookbookV6(parseJson(bytes));
      if (!equalBytes(serializeCookbookV6(document), bytes)) throw new Error("NON_CANONICAL");
      return {
        document,
        baseSha256: await sha256Hex(bytes),
        origin: "v6-draft",
        path: V6_PATH,
      };
    } catch (error) {
      if (error instanceof CookbookDocumentHttpError) throw error;
      throw new CookbookDocumentHttpError(200, "INVALID_RESPONSE");
    }
  }

  async save(): Promise<never> {
    throw new CookbookDocumentHttpError(405, "METHOD_NOT_ALLOWED");
  }
}

class SignedIngredientMasterClient implements IngredientMasterClient {
  private readonly access: ManagedKitchenReader;

  constructor(access: ManagedKitchenReader) {
    this.access = access;
  }

  async load(): Promise<LoadedIngredientMaster> {
    const response = await this.access.read(CURRENT_INGREDIENT_MASTER_BLOB_PATHNAME);
    const bytes = await requiredBytes(
      response,
      (status) => new IngredientMasterHttpError(status, "INGREDIENT_MASTER_NOT_FOUND"),
    );
    try {
      const snapshot = parseIngredientMaster(parseJson(bytes));
      const canonical = new TextEncoder().encode(serializeIngredientMaster(snapshot));
      if (!equalBytes(canonical, bytes)) throw new Error("NON_CANONICAL");
      return { snapshot, revision: await sha256Hex(bytes) };
    } catch {
      throw new IngredientMasterHttpError(response.status, "INVALID_RESPONSE");
    }
  }
}

class SignedRecipeRevisionStore implements RecipeRevisionStore {
  private readonly access: ManagedKitchenReader;

  constructor(access: ManagedKitchenReader) {
    this.access = access;
  }

  async read(): Promise<{ ledger: RecipeRevisionLedger; revision: string } | null> {
    const response = await this.access.read(CURRENT_RECIPE_REVISIONS_BLOB_PATHNAME);
    if (response.status === 404) return null;
    const bytes = await requiredBytes(
      response,
      (status) => new RecipeRevisionHttpError(status, "HTTP_ERROR"),
    );
    try {
      const ledger = parseRecipeRevisionLedger(parseJson(bytes));
      const canonical = new TextEncoder().encode(serializeRecipeRevisionLedger(ledger));
      if (!equalBytes(canonical, bytes)) throw new Error("NON_CANONICAL");
      return { ledger, revision: await sha256Hex(bytes) };
    } catch {
      throw new RecipeRevisionHttpError(response.status, "INVALID_RESPONSE");
    }
  }

  async compareAndSwap(): Promise<never> {
    throw new RecipeRevisionHttpError(405, "METHOD_NOT_ALLOWED");
  }
}

function parseGrant(value: unknown, nowMs: number): KitchenCapabilityGrant {
  if (!isRecord(value) || !Number.isSafeInteger(value.accessExpiresAtMs) ||
    !Number.isSafeInteger(value.refreshExpiresAtMs) || !Array.isArray(value.capabilities)) {
    throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");
  }
  const accessExpiresAtMs = value.accessExpiresAtMs as number;
  const refreshExpiresAtMs = value.refreshExpiresAtMs as number;
  if (
    accessExpiresAtMs <= nowMs ||
    accessExpiresAtMs > nowMs + KITCHEN_ACCESS_TTL_MS ||
    refreshExpiresAtMs < accessExpiresAtMs ||
    refreshExpiresAtMs > nowMs + KITCHEN_REFRESH_TTL_MS
  ) throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");

  const urls = new Map<ManagedCurrentBlobPathname, string>();
  for (const capability of value.capabilities) {
    if (!isRecord(capability) || !isManagedPathname(capability.pathname) ||
      typeof capability.url !== "string" || urls.has(capability.pathname)) {
      throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");
    }
    requireCapabilityUrl(capability.url);
    urls.set(capability.pathname, capability.url);
  }
  if (urls.size !== EXPECTED_PATHNAMES.length || EXPECTED_PATHNAMES.some((path) => !urls.has(path))) {
    throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");
  }
  return { accessExpiresAtMs, refreshExpiresAtMs, urls };
}

async function requiredBytes(
  response: Response,
  error: (status: number) => Error,
): Promise<Uint8Array> {
  if (!response.ok) throw error(response.status);
  return new Uint8Array(await response.arrayBuffer());
}

function parseJson(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}

function unavailableManagedKitchenClients(code: string): ManagedKitchenClients {
  const fail = async (): Promise<never> => { throw new Error(code); };
  return {
    documentClient: { load: fail, save: fail },
    ingredientMasterClient: { load: fail },
    recipeRevisionStore: { read: fail, compareAndSwap: fail },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isManagedPathname(value: unknown): value is ManagedCurrentBlobPathname {
  return EXPECTED_PATHNAMES.some((pathname) => pathname === value);
}

function requireAccessOrigin(value: string): string {
  const url = new URL(value);
  const loopbackHttp = url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]");
  if ((url.protocol !== "https:" && !loopbackHttp) || url.origin !== value || url.pathname !== "/") {
    throw new Error("KITCHEN_ACCESS_ORIGIN_INVALID");
  }
  return url.origin;
}

function requireCapabilityUrl(value: string): void {
  const url = new URL(value);
  const loopbackHttp = url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]");
  if (url.protocol !== "https:" && !loopbackHttp) {
    throw new Error("INVALID_KITCHEN_CAPABILITY_RESPONSE");
  }
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && left.every((byte, index) => byte === right[index]);
}
