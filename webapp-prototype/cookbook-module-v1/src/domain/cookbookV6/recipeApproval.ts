import { findSelectableSpecification } from "../ingredients/ingredientSpecificationCatalog.ts";
import type { IngredientMasterSnapshot } from "../ingredients/types.ts";
import type { CookbookV6Recipe } from "./types.ts";

export type RecipeApprovalIssueCode =
  | "MISSING_INGREDIENT_SPECIFICATION"
  | "UNKNOWN_INGREDIENT_SPECIFICATION"
  | "UNAPPROVED_INGREDIENT_SPECIFICATION"
  | "INACTIVE_INGREDIENT_SPECIFICATION"
  | "INVALID_INGREDIENT_IDENTITY_STATE";

export interface RecipeApprovalIssue {
  code: RecipeApprovalIssueCode;
  recipeId: string;
  lineId: string;
}

export interface RecipeApprovalResult {
  approvable: boolean;
  issues: RecipeApprovalIssue[];
}

function issue(
  recipe: CookbookV6Recipe,
  lineId: string,
  code: RecipeApprovalIssueCode,
): RecipeApprovalIssue {
  return { code, recipeId: recipe.recipeId, lineId };
}

function sortIssues(left: RecipeApprovalIssue, right: RecipeApprovalIssue): number {
  return left.recipeId.localeCompare(right.recipeId) ||
    left.lineId.localeCompare(right.lineId) ||
    left.code.localeCompare(right.code);
}

export function evaluateRecipeApproval(
  recipe: CookbookV6Recipe,
  ingredientMaster: IngredientMasterSnapshot,
): RecipeApprovalResult {
  const issues: RecipeApprovalIssue[] = [];
  const ingredients = new Map(ingredientMaster.ingredients.map((entry) => [entry.ingredientId, entry]));
  const specifications = new Map(ingredientMaster.specifications.map((entry) => [entry.specificationId, entry]));

  for (const line of recipe.ingredients) {
    if (!line.active) continue;

    if (
      (line.kind === "ingredient" && line.componentRecipeId !== null) ||
      (line.kind === "prepared_recipe" && (
        line.componentRecipeId === null || line.ingredientSpecificationId !== null
      ))
    ) {
      issues.push(issue(recipe, line.lineId, "INVALID_INGREDIENT_IDENTITY_STATE"));
      continue;
    }
    if (line.kind === "prepared_recipe") continue;

    const specificationId = line.ingredientSpecificationId;
    if (specificationId === null) {
      issues.push(issue(recipe, line.lineId, "MISSING_INGREDIENT_SPECIFICATION"));
      continue;
    }
    const specification = specifications.get(specificationId);
    if (specification === undefined) {
      issues.push(issue(recipe, line.lineId, "UNKNOWN_INGREDIENT_SPECIFICATION"));
      continue;
    }
    const ingredient = ingredients.get(specification.ingredientId);
    if (specification.status !== "active" || ingredient?.status === "inactive") {
      issues.push(issue(recipe, line.lineId, "INACTIVE_INGREDIENT_SPECIFICATION"));
      continue;
    }
    if (specification.approvalState !== "approved") {
      issues.push(issue(recipe, line.lineId, "UNAPPROVED_INGREDIENT_SPECIFICATION"));
      continue;
    }
    if (ingredient === undefined || findSelectableSpecification(ingredientMaster, specificationId) === null) {
      issues.push(issue(recipe, line.lineId, "UNKNOWN_INGREDIENT_SPECIFICATION"));
    }
  }

  issues.sort(sortIssues);
  return { approvable: issues.length === 0, issues };
}
