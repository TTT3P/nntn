import {
  parseRecipeRevisionLedger,
  type RecipeRevisionLedger,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { RecipeRevisionStore } from "./RecipeRevisionStore.ts";

export const RECIPE_REVISION_ENDPOINT = "/__cookbook/recipe-revisions";

type RevisionFetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export class RecipeRevisionHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`Recipe revision request failed (${code})`);
    this.name = "RecipeRevisionHttpError";
    this.status = status;
    this.code = code;
  }
}

export function isStaleRecipeRevisionError(error: unknown): boolean {
  return (
    error instanceof RecipeRevisionHttpError && (
      error.status === 409 || error.code === "STALE_RECIPE_REVISION_LEDGER"
    )
  ) || (
    error instanceof Error && error.message === "STALE_RECIPE_REVISION_LEDGER"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorCode(value: unknown): string {
  return isRecord(value) && typeof value.code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/u.test(value.code)
    ? value.code
    : "HTTP_ERROR";
}

async function json(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text()) as unknown;
  } catch {
    throw new RecipeRevisionHttpError(response.status, "INVALID_RESPONSE");
  }
}

function revision(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/iu.test(value)) {
    throw new RecipeRevisionHttpError(200, "INVALID_RESPONSE");
  }
  return value.toLowerCase();
}

async function request(fetcher: RevisionFetcher, init: RequestInit): Promise<Response> {
  try {
    return await fetcher(RECIPE_REVISION_ENDPOINT, init);
  } catch {
    throw new RecipeRevisionHttpError(0, "NETWORK_ERROR");
  }
}

export class HttpRecipeRevisionStore implements RecipeRevisionStore {
  private readonly fetcher: RevisionFetcher;

  constructor(fetcher: RevisionFetcher = fetch) {
    this.fetcher = fetcher;
  }

  async read(): Promise<{ ledger: RecipeRevisionLedger; revision: string } | null> {
    const response = await request(this.fetcher, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const value = await json(response);
    if (!response.ok) throw new RecipeRevisionHttpError(response.status, errorCode(value));
    if (!isRecord(value)) throw new RecipeRevisionHttpError(200, "INVALID_RESPONSE");
    let ledger: RecipeRevisionLedger;
    try {
      ledger = parseRecipeRevisionLedger(value.ledger);
    } catch {
      throw new RecipeRevisionHttpError(200, "INVALID_RESPONSE");
    }
    if (value.revision === null) {
      if (ledger.records.length !== 0) throw new RecipeRevisionHttpError(200, "INVALID_RESPONSE");
      return null;
    }
    return { ledger, revision: revision(value.revision) };
  }

  async compareAndSwap(input: {
    expectedRevision: string | null;
    nextLedger: RecipeRevisionLedger;
  }): Promise<{ revision: string }> {
    let ledger: RecipeRevisionLedger;
    try {
      ledger = parseRecipeRevisionLedger(input.nextLedger);
    } catch {
      throw new RecipeRevisionHttpError(0, "INVALID_RECIPE_REVISION_LEDGER");
    }
    if (input.expectedRevision !== null && !/^[a-f0-9]{64}$/iu.test(input.expectedRevision)) {
      throw new RecipeRevisionHttpError(0, "INVALID_REVISION");
    }
    const expected = input.expectedRevision?.toLowerCase() ?? null;
    const response = await request(this.fetcher, {
      method: "PUT",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "If-Match": expected === null ? '"null"' : `"${expected}"`,
      },
      body: JSON.stringify({ expected_revision: expected, ledger }),
    });
    const value = await json(response);
    if (!response.ok) throw new RecipeRevisionHttpError(response.status, errorCode(value));
    if (!isRecord(value)) throw new RecipeRevisionHttpError(200, "INVALID_RESPONSE");
    return { revision: revision(value.revision) };
  }
}
