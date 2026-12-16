import type { RecipeIdentity, WorkStage } from "../../domain/cookbook/types.ts";
import type { PrintTemplate } from "../../domain/print/printPlanner.ts";
import { decodeRecipeIdentity, encodeRecipeIdentity } from "../recipe/recipeRoute.ts";
import { STANDARD_PRINT_COLLECTIONS, type PrintCollectionKey } from "./printCollections.ts";
import type { PrintSetMode } from "./printSetProjection.ts";

export type PrintPreviewMode = "draft" | "approved";
export type PrintOutputIntent = "master" | "station" | "booklet";

export interface PrintUrlState {
  selectedRecipeIds: RecipeIdentity[];
  printSetMode: PrintSetMode;
  outputIntent: PrintOutputIntent;
  stage: WorkStage | "all";
  template: PrintTemplate;
  multiplierText: string;
  previewMode: PrintPreviewMode;
}

const COLLECTION_KEYS = new Set<PrintCollectionKey>(STANDARD_PRINT_COLLECTIONS.map(({ key }) => key));

function parseRecipes(params: URLSearchParams, fallbackRecipeIds: RecipeIdentity[]): RecipeIdentity[] {
  if (!params.has("recipe") && params.get("selection") !== "none") return fallbackRecipeIds;
  return params.getAll("recipe").flatMap((value) => {
    const identity = decodeRecipeIdentity(value);
    return identity === null ? [] : [identity];
  });
}

function parsePrintSetMode(params: URLSearchParams): PrintSetMode {
  if (params.get("set") === "daily") return { kind: "daily" };
  if (params.get("set") === "collection") {
    const collectionKey = params.get("collection") as PrintCollectionKey | null;
    if (collectionKey !== null && COLLECTION_KEYS.has(collectionKey)) return { kind: "collection", collectionKey };
  }
  return { kind: "manual", dependencyPolicy: params.get("dependencies") === "reference" ? "reference" : "include" };
}

export function parsePrintUrlState(params: URLSearchParams, fallbackRecipeIds: RecipeIdentity[]): PrintUrlState {
  const output = params.get("output");
  const stage = params.get("stage");
  const template = params.get("template");
  const multiplier = params.get("multiplier");
  return {
    selectedRecipeIds: parseRecipes(params, fallbackRecipeIds),
    printSetMode: parsePrintSetMode(params),
    outputIntent: output === "master" || output === "booklet" ? output : "station",
    stage: stage === "prep" || stage === "cook" || stage === "service" ? stage : "all",
    template: template === "station" || template === "two-up" ? template : "auto",
    multiplierText: multiplier !== null && (multiplier === "" || /^\d+(?:\.\d*)?$/u.test(multiplier)) ? multiplier : "1",
    previewMode: params.get("status") === "approved" ? "approved" : "draft",
  };
}

export function serializePrintUrlState(state: PrintUrlState): URLSearchParams {
  const params = new URLSearchParams();
  for (const recipeId of state.selectedRecipeIds) params.append("recipe", encodeRecipeIdentity(recipeId));
  if (state.selectedRecipeIds.length === 0) params.set("selection", "none");
  if (state.printSetMode.kind === "collection") {
    params.set("set", "collection");
    params.set("collection", state.printSetMode.collectionKey);
  } else if (state.printSetMode.kind === "daily") {
    params.set("set", "daily");
  }
  if (state.outputIntent !== "station") params.set("output", state.outputIntent);
  if (state.stage !== "all") params.set("stage", state.stage);
  if (state.template !== "auto") params.set("template", state.template);
  if (state.multiplierText !== "1") params.set("multiplier", state.multiplierText);
  if (state.previewMode !== "draft") params.set("status", state.previewMode);
  if (state.printSetMode.kind === "manual" && state.printSetMode.dependencyPolicy !== "include") {
    params.set("dependencies", state.printSetMode.dependencyPolicy);
  }
  return params;
}
