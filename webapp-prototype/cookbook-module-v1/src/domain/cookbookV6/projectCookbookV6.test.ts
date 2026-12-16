import { describe, expect, test } from "vitest";
import catalogJson from "../../data/catalog/recipe-catalog-85.json";
import crosswalkJson from "../../data/catalog/v5-recipe-crosswalk.json";
import fixture from "../../data/fixtures/first-set.json";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { withOwnerConfirmedEggRecipe } from "../../test/ownerConfirmedEggRecipe";
import { makeSnapshot } from "../../test/builders";
import { buildRecipeGraph } from "../graph/recipeGraph";
import { parseRecipeCatalog } from "../catalog/recipeCatalog";
import { parseKitchenSotDocument } from "../sot/kitchenSotDocument";
import { migrateV5ToV6 } from "../../migration/cookbookV5/migrateV5ToV6";
import { projectCookbookV6 } from "./projectCookbookV6";

function v6Document() {
  return migrateV5ToV6({
    catalog: parseRecipeCatalog(catalogJson),
    v5: withOwnerConfirmedEggRecipe(parseKitchenSotDocument(fixture)),
    crosswalk: crosswalkJson,
    v5Sha256: "a".repeat(64),
    catalogSha256: "b".repeat(64),
    generatedAt: "2026-08-10T00:00:00.000Z",
  });
}

function dependencyNames(recipeId: string, snapshot: ReturnType<typeof projectCookbookV6>): string[] {
  const graph = buildRecipeGraph(snapshot.snapshot.recipes, [recipeId]);
  const rootId = graph.rootIds[0]!;
  return [...graph.edges.get(rootId)!].map((nodeId) => graph.nodes.get(nodeId)!.displayName);
}

function approvalReadyDocument(ingredientSpecificationId: string | null) {
  const document = v6Document();
  const recipe = document.recipes.find(({ recipeId }) => recipeId === "RCP-026")!;
  recipe.reviewState = "confirmed";
  recipe.blockers = [];
  recipe.ingredients = [{
    ...recipe.ingredients[0]!,
    lineId: "line-1",
    name: "ซอสหอยนางรม",
    kind: "ingredient",
    sourceDisplayText: "10 กรัม",
    ingredientId: null,
    ingredientSpecificationId,
    componentRecipeId: null,
    decisionStatus: "confirmed",
    active: true,
  }];
  recipe.methodSteps = [{
    stepId: "step-1",
    stage: "prep",
    instruction: "ผสมให้เข้ากัน",
    order: 0,
  }];
  recipe.workDocuments = {};
  document.recipes = [recipe];
  return document;
}

describe("projectCookbookV6", () => {
  test("projects all 87 recipes and keeps removed dependencies excluded", () => {
    const projection = projectCookbookV6(v6Document(), makeSnapshot({ media: [], stepMedia: [] }));
    expect(projection.snapshot.recipes).toHaveLength(87);
    expect(dependencyNames("SRCP-014", projection)).not.toContain("ซอสอเนกประสงค์");
    expect(dependencyNames("SRCP-015", projection)).toContain("ซอสอเนกประสงค์");
  });

  test("preserves exact display quantities and marks blank catalog recipes as draft", () => {
    const projection = projectCookbookV6(v6Document(), makeSnapshot({ media: [], stepMedia: [] }));
    const egg = projection.snapshot.recipes.find(({ recipeId }) => recipeId === "RCP-026")!;
    expect(egg.lines.map(({ sourceText }) => sourceText)).toEqual(["2 ฟอง", "ครึ่งช้อนชา (2.5g)"]);
    expect(projection.recipeDraftById.get("RCP-026")).toBe(true);

    const blank = projection.snapshot.recipes.find(({ recipeId }) => recipeId === "RCP-011")!;
    expect(blank.lines).toEqual([]);
    expect(projection.recipeDraftById.get("RCP-011")).toBe(true);
  });

  test("preserves current readiness when Ingredient Master is absent", () => {
    const projection = projectCookbookV6(
      approvalReadyDocument(null),
      makeSnapshot({ media: [], stepMedia: [] }),
    );

    expect(projection.recipeDraftById.get("RCP-026")).toBe(false);
    expect(projection.snapshot.recipes[0]!.reviewState).toBe("confirmed");
  });

  test("marks a recipe draft when Ingredient Master rejects its direct-line identity", () => {
    const projection = projectCookbookV6(
      approvalReadyDocument(null),
      makeSnapshot({ media: [], stepMedia: [] }),
      makeIngredientMasterSnapshot(),
    );

    expect(projection.recipeDraftById.get("RCP-026")).toBe(true);
    expect(projection.snapshot.recipes[0]!.reviewState).toBe("blocked");
  });

  test("does not let pending cost evidence change culinary readiness", () => {
    const ingredientMaster = makeIngredientMasterSnapshot();
    ingredientMaster.costObservations[0]!.approvalState = "pending";
    const projection = projectCookbookV6(
      approvalReadyDocument("spec-oyster-sauce-standard"),
      makeSnapshot({ media: [], stepMedia: [] }),
      ingredientMaster,
    );

    expect(projection.recipeDraftById.get("RCP-026")).toBe(false);
    expect(projection.snapshot.recipes[0]!.reviewState).toBe("confirmed");
  });

  test("keeps the recipe label snapshot and costing identity out of the kitchen projection", () => {
    const document = approvalReadyDocument("spec-oyster-sauce-standard");
    document.recipes[0]!.ingredients[0]!.name = "ซอสหอยนางรม แม่ครัว";
    const master = makeIngredientMasterSnapshot();
    master.specifications[0]!.label = "ฉลากใหม่จากระบบจัดซื้อ";

    const projection = projectCookbookV6(
      document,
      makeSnapshot({ media: [], stepMedia: [] }),
      master,
    );
    const kitchenLine = projection.snapshot.recipes[0]!.lines[0]!;

    expect(kitchenLine.itemName).toBe("ซอสหอยนางรม แม่ครัว");
    expect(JSON.stringify(kitchenLine)).not.toContain("ingredientSpecificationId");
    expect(JSON.stringify(kitchenLine)).not.toContain("spec-oyster-sauce-standard");
  });

  test("keeps kitchen recipe bytes stable when package and price evidence changes", () => {
    const document = approvalReadyDocument("spec-oyster-sauce-standard");
    document.recipes[0]!.ingredients[0]!.name = "ซอสหอยนางรม แม่ครัว";
    const master = makeIngredientMasterSnapshot();
    const media = makeSnapshot({ media: [], stepMedia: [] });
    const before = projectCookbookV6(document, media, master);
    const changedMaster = structuredClone(master);
    changedMaster.mappings.push({
      mappingId: "mapping-stock-oyster-sauce-second-package",
      specificationId: "spec-oyster-sauce-standard",
      stockItemId: "stock-item-opaque-002",
      approvalState: "approved",
    });
    changedMaster.costObservations.push({
      ...changedMaster.costObservations[0]!,
      observationId: "cost-oyster-sauce-later",
      stockItemId: "stock-item-opaque-002",
      price: 70,
      effectiveAt: "2026-08-12T00:00:00.000Z",
      recordedAt: "2026-08-12T00:00:00.000Z",
    });

    expect(projectCookbookV6(document, media, changedMaster)).toEqual(before);
  });
});
