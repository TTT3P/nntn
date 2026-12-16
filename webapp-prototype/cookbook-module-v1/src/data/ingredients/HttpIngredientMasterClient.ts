import { parseIngredientMaster } from "../../domain/ingredients/parseIngredientMaster.ts";
import {
  INGREDIENT_MASTER_ENDPOINT,
  type IngredientMasterClient,
  type LoadedIngredientMaster,
} from "./IngredientMasterClient.ts";

type IngredientMasterFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export class IngredientMasterHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`Ingredient Master request failed (${code})`);
    this.name = "IngredientMasterHttpError";
    this.status = status;
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorCode(value: unknown): string {
  return isRecord(value) &&
    typeof value.code === "string" &&
    /^[A-Z][A-Z0-9_]{0,63}$/u.test(value.code)
    ? value.code
    : "HTTP_ERROR";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text()) as unknown;
  } catch {
    throw new IngredientMasterHttpError(response.status, "INVALID_RESPONSE");
  }
}

function parseLoadedIngredientMaster(value: unknown): LoadedIngredientMaster {
  if (!isRecord(value) || typeof value.revision !== "string" ||
    !/^[a-f0-9]{64}$/iu.test(value.revision)) {
    throw new IngredientMasterHttpError(200, "INVALID_RESPONSE");
  }
  try {
    return {
      snapshot: parseIngredientMaster(value.snapshot),
      revision: value.revision.toLowerCase(),
    };
  } catch (error) {
    if (error instanceof IngredientMasterHttpError) throw error;
    throw new IngredientMasterHttpError(200, "INVALID_RESPONSE");
  }
}

export class HttpIngredientMasterClient implements IngredientMasterClient {
  private readonly fetcher: IngredientMasterFetcher;

  constructor(fetcher: IngredientMasterFetcher = (input, init) => fetch(input, init)) {
    this.fetcher = fetcher;
  }

  async load(): Promise<LoadedIngredientMaster> {
    let response: Response;
    try {
      response = await this.fetcher(INGREDIENT_MASTER_ENDPOINT, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
    } catch {
      throw new IngredientMasterHttpError(0, "NETWORK_ERROR");
    }
    const value = await readJson(response);
    if (!response.ok) {
      throw new IngredientMasterHttpError(response.status, errorCode(value));
    }
    return parseLoadedIngredientMaster(value);
  }
}
