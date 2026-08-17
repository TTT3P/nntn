import type { CookbookV6Recipe, CookbookV6Stage } from "./types.ts";

const STAGES: CookbookV6Stage[] = ["prep", "cook", "service"];

export function inferPrimaryWorkStage(recipe: CookbookV6Recipe): CookbookV6Stage | null {
  if (recipe.primaryWorkStage !== undefined) return recipe.primaryWorkStage;
  const present = STAGES.filter((stage) => recipe.workDocuments[stage] !== undefined);
  return present.length === 1 ? present[0]! : null;
}

export function ingredientWorkStages(
  recipe: CookbookV6Recipe,
  lineId: string,
): CookbookV6Stage[] {
  return STAGES.filter((stage) => recipe.workDocuments[stage]?.ingredientLineIds.includes(lineId) ?? false);
}

export function isInheritedIngredientRouting(
  recipe: CookbookV6Recipe,
  lineId: string,
  primaryWorkStage: CookbookV6Stage,
): boolean {
  const stages = ingredientWorkStages(recipe, lineId);
  return stages.length === 1 && stages[0] === primaryWorkStage;
}

export function ingredientStagesAfterPrimaryChange(
  currentStages: readonly CookbookV6Stage[],
  previousPrimary: CookbookV6Stage | null,
  nextPrimary: CookbookV6Stage,
  hadWorkDocuments: boolean,
): CookbookV6Stage[] {
  if (previousPrimary === null) return hadWorkDocuments ? [...currentStages] : [nextPrimary];
  return currentStages.length === 1 && currentStages[0] === previousPrimary
    ? [nextPrimary]
    : [...currentStages];
}

export function methodStageAfterPrimaryChange(
  currentStage: CookbookV6Stage,
  previousPrimary: CookbookV6Stage | null,
  nextPrimary: CookbookV6Stage,
  hadWorkDocuments: boolean,
): CookbookV6Stage {
  if (previousPrimary === null) return hadWorkDocuments ? currentStage : nextPrimary;
  return currentStage === previousPrimary ? nextPrimary : currentStage;
}
