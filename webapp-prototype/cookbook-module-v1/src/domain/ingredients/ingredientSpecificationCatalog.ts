import type { IngredientMasterSnapshot } from "./types.ts";

export interface SelectableIngredientSpecification {
  specificationId: string;
  ingredientId: string;
  label: string;
  ingredientName: string;
  attributes: Readonly<Record<string, string>>;
  status: "active";
  approvalState: "approved";
}

export function listSelectableSpecifications(
  snapshot: IngredientMasterSnapshot,
  query: string,
): SelectableIngredientSpecification[] {
  const needle = query.trim().toLocaleLowerCase("th");
  const ingredients = new Map(snapshot.ingredients.map((entry) => [entry.ingredientId, entry]));
  return snapshot.specifications.flatMap((specification) => {
    const ingredient = ingredients.get(specification.ingredientId);
    if (
      ingredient?.status !== "active" ||
      specification.status !== "active" ||
      specification.approvalState !== "approved"
    ) return [];
    const searchable = `${specification.label} ${ingredient.primaryName}`.toLocaleLowerCase("th");
    return needle !== "" && !searchable.includes(needle) ? [] : [{
      specificationId: specification.specificationId,
      ingredientId: ingredient.ingredientId,
      label: specification.label,
      ingredientName: ingredient.primaryName,
      attributes: structuredClone(specification.attributes),
      status: "active" as const,
      approvalState: "approved" as const,
    }];
  }).sort((left, right) => left.label.localeCompare(right.label, "th"));
}

export function findSelectableSpecification(
  snapshot: IngredientMasterSnapshot,
  specificationId: string,
): SelectableIngredientSpecification | null {
  return listSelectableSpecifications(snapshot, "").find((entry) =>
    entry.specificationId === specificationId) ?? null;
}
