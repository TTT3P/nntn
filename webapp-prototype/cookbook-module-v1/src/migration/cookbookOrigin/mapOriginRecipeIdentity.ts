import type { RecipeCatalogEntry } from "../../domain/catalog/recipeCatalog.ts";
import type { OriginArtifact, OriginArtifactExtraction } from "./types.ts";

export type OriginCoverageState = "found" | "partial" | "ambiguous" | "conflict" | "not_found";

export interface OriginIdentityEvidence {
  sourceId: string;
  sourceLocator: string;
  authorityRank: number;
  matchType: "explicit_code";
}

export interface OriginIdentitySuggestion {
  sourceId: string;
  suggestionType:
    | "filename_name_match"
    | "filename_without_code"
    | "multi_recipe_document"
    | "scan_variant_requires_review";
  candidateRecipeCodes: string[];
  note: string;
}

export interface OriginCoverageEntry {
  recipeCode: string;
  recipeName: string;
  state: OriginCoverageState;
  evidence: OriginIdentityEvidence[];
  suggestions: OriginIdentitySuggestion[];
}

export interface V6RecipeIdentity {
  recipeId: string;
  code: string | null;
  name: string;
}

export interface OriginCoverageReport {
  catalogEntries: OriginCoverageEntry[];
  v6OnlyEntries: V6RecipeIdentity[];
  counts: Record<OriginCoverageState, number>;
  unassignedSuggestions: OriginIdentitySuggestion[];
}

const ELIGIBLE_SOURCE_CLASSES = new Set<OriginArtifact["sourceClass"]>([
  "owner_docx",
  "kitchen_scan",
  "handwriting_transcript",
  "compiled_reference",
]);

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function containsExplicitCode(text: string, code: string): boolean {
  return new RegExp(`(?:^|[^0-9A-Z-])${escapeRegExp(code)}(?![0-9A-Z-])`, "u").test(text);
}

function fileStem(relativePath: string): string {
  const fileName = relativePath.split("/").at(-1) ?? relativePath;
  return fileName.replace(/\.[^.]+$/u, "");
}

function suggestionKey(suggestion: OriginIdentitySuggestion): string {
  return `${suggestion.sourceId}\0${suggestion.suggestionType}\0${suggestion.candidateRecipeCodes.join(",")}`;
}

function uniqueSuggestions(suggestions: OriginIdentitySuggestion[]): OriginIdentitySuggestion[] {
  return [...new Map(suggestions.map((suggestion) => [suggestionKey(suggestion), suggestion])).values()]
    .toSorted((left, right) =>
      compareText(left.sourceId, right.sourceId) || compareText(left.suggestionType, right.suggestionType));
}

export function mapOriginRecipeIdentity({
  catalog,
  v6Recipes,
  artifacts,
  extractions,
}: {
  catalog: readonly RecipeCatalogEntry[];
  v6Recipes: readonly V6RecipeIdentity[];
  artifacts: readonly OriginArtifact[];
  extractions: readonly OriginArtifactExtraction[];
}): OriginCoverageReport {
  const catalogCodes = catalog.map(({ code }) => code);
  if (new Set(catalogCodes).size !== catalogCodes.length ||
    new Set(artifacts.map(({ sourceId }) => sourceId)).size !== artifacts.length ||
    new Set(v6Recipes.map(({ recipeId }) => recipeId)).size !== v6Recipes.length) {
    throw new Error("INVALID_ORIGIN_COVERAGE_INPUT");
  }

  const catalogCodeSet = new Set(catalogCodes);
  const extractionBySourceId = new Map(extractions.map((extraction) => [extraction.sourceId, extraction]));
  if (extractions.some(({ sourceId }) => !artifacts.some((artifact) => artifact.sourceId === sourceId)) ||
    extractionBySourceId.size !== extractions.length) throw new Error("INVALID_ORIGIN_COVERAGE_INPUT");

  const eligibleArtifacts = artifacts.filter(({ sourceClass }) => ELIGIBLE_SOURCE_CLASSES.has(sourceClass));
  const unassignedSuggestions: OriginIdentitySuggestion[] = [];

  for (const artifact of eligibleArtifacts) {
    const extraction = extractionBySourceId.get(artifact.sourceId);
    const searchable = [
      { sourceLocator: "artifact:path", rawText: artifact.relativePath },
      ...(extraction?.status === "extracted" ? extraction.blocks : []),
    ];
    const codes = catalogCodes.filter((code) =>
      searchable.some(({ rawText }) => containsExplicitCode(rawText, code)));
    const stem = fileStem(artifact.relativePath);

    if (codes.length > 1) {
      unassignedSuggestions.push({
        sourceId: artifact.sourceId,
        suggestionType: "multi_recipe_document",
        candidateRecipeCodes: codes,
        note: "Document contains more than one explicit recipe code; review record boundaries.",
      });
    }
    if (artifact.sourceClass === "kitchen_scan" && /[()]/u.test(stem)) {
      unassignedSuggestions.push({
        sourceId: artifact.sourceId,
        suggestionType: "scan_variant_requires_review",
        candidateRecipeCodes: codes,
        note: "Scan filename indicates variants; review each variant separately.",
      });
    }
    const filenameCandidates = catalog
      .filter(({ name }) => stem.includes(name))
      .map(({ code }) => code);
    if (codes.length === 0 && filenameCandidates.length === 0 &&
      (artifact.sourceClass === "owner_docx" || artifact.sourceClass === "kitchen_scan")) {
      unassignedSuggestions.push({
        sourceId: artifact.sourceId,
        suggestionType: "filename_without_code",
        candidateRecipeCodes: [],
        note: `No explicit catalog code in filename: ${stem}`,
      });
    }
  }

  const catalogEntries = catalog.map(({ code, name }): OriginCoverageEntry => {
    const evidence: OriginIdentityEvidence[] = [];
    const suggestions: OriginIdentitySuggestion[] = [];
    for (const artifact of eligibleArtifacts) {
      if (containsExplicitCode(artifact.relativePath, code)) {
        evidence.push({
          sourceId: artifact.sourceId,
          sourceLocator: "artifact:path",
          authorityRank: artifact.authorityRank,
          matchType: "explicit_code",
        });
      }
      const extraction = extractionBySourceId.get(artifact.sourceId);
      if (extraction?.status === "extracted") {
        for (const block of extraction.blocks) {
          if (containsExplicitCode(block.rawText, code)) {
            evidence.push({
              sourceId: artifact.sourceId,
              sourceLocator: block.sourceLocator,
              authorityRank: artifact.authorityRank,
              matchType: "explicit_code",
            });
          }
        }
      }
      if (!containsExplicitCode(artifact.relativePath, code) && fileStem(artifact.relativePath).includes(name)) {
        suggestions.push({
          sourceId: artifact.sourceId,
          suggestionType: "filename_name_match",
          candidateRecipeCodes: [code],
          note: "Filename matches recipe name but identity still requires owner review.",
        });
      }
    }

    const uniqueEvidence = [...new Map(evidence.map((item) =>
      [`${item.sourceId}\0${item.sourceLocator}`, item])).values()]
      .toSorted((left, right) =>
        left.authorityRank - right.authorityRank ||
        compareText(left.sourceId, right.sourceId) ||
        compareText(left.sourceLocator, right.sourceLocator));
    const uniqueNameSuggestions = uniqueSuggestions(suggestions);
    const state: OriginCoverageState = uniqueEvidence.length > 0
      ? "found"
      : uniqueNameSuggestions.length === 1
        ? "partial"
        : uniqueNameSuggestions.length > 1
          ? "ambiguous"
          : "not_found";
    return {
      recipeCode: code,
      recipeName: name,
      state,
      evidence: uniqueEvidence,
      suggestions: uniqueNameSuggestions,
    };
  });

  const counts: Record<OriginCoverageState, number> = {
    found: 0,
    partial: 0,
    ambiguous: 0,
    conflict: 0,
    not_found: 0,
  };
  for (const { state } of catalogEntries) counts[state] += 1;

  return {
    catalogEntries,
    v6OnlyEntries: v6Recipes
      .filter(({ code }) => code === null || !catalogCodeSet.has(code))
      .map((entry) => ({ ...entry })),
    counts,
    unassignedSuggestions: uniqueSuggestions(unassignedSuggestions),
  };
}
