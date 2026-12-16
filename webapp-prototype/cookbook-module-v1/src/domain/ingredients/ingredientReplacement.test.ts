import { describe, expect, test } from "vitest";
import type { CookbookV6Document, CookbookV6IngredientLine } from "../cookbookV6/types.ts";
import type { IngredientMasterSnapshot } from "./types.ts";
import { makeCookbookV6Document, makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import { materializeCurrentRevisionLedger } from "./recipeRevisionLedger.ts";
import {
  analyzeIngredientReplacement,
  createReplacementDrafts,
  materializeHistoricalReplacementRevisionLedger,
} from "./ingredientReplacement.ts";

const OLD_SPEC = "spec-oyster-sauce-standard";
const NEW_SPEC = "spec-oyster-gold-label";

function directLine(lineId: string, amountText: string, unitText = "g"): CookbookV6IngredientLine {
  return {
    lineId,
    name: "Standard bottle",
    kind: "ingredient",
    amountText,
    unitText,
    sourceDisplayText: `${amountText} ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: OLD_SPEC,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

function replacementFixture(): { document: CookbookV6Document; master: IngredientMasterSnapshot } {
  const document = structuredClone(makeCookbookV6Document()) as CookbookV6Document;
  const first = document.recipes[0]!;
  first.recipeId = "RCP-101";
  first.name = "ข้าวหน้าเนื้อ";
  first.reviewState = "confirmed_by_owner";
  first.ingredients = [directLine("sauce", "30"), directLine("sauce-extra", "5")];
  first.parentRecipeIds = [];
  const second = structuredClone(first);
  second.recipeId = "SRCP-014";
  second.name = "ซอสผัด";
  second.kind = "sub_recipe";
  second.ingredients = [directLine("sauce", "10", "ml")];
  const ignored = structuredClone(first);
  ignored.recipeId = "RCP-999";
  ignored.name = "สูตรพักตรวจ";
  ignored.reviewState = "waiting_for_kitchen";
  document.recipes = [second, ignored, first];

  const master = makeIngredientMasterSnapshot();
  master.specifications[0]!.label = "ซอสหอยนางรม แม่ครัว";
  master.unitConversions[0]!.toUnit = "g";
  master.specifications.push({
    specificationId: NEW_SPEC,
    ingredientId: "ing-oyster-sauce",
    label: "ซอสหอยนางรม ตราฉลากทอง",
    attributes: { brand: "Gold Label" },
    status: "active",
    approvalState: "approved",
  });
  master.unitConversions.push({
    conversionId: "conversion-new-bottle-gram",
    specificationId: NEW_SPEC,
    fromUnit: "bottle",
    toUnit: "g",
    factor: 700,
    sourceReference: "owner-measurement",
    approvalState: "approved",
  });
  return { document, master };
}

describe("ingredient replacement", () => {
  test("lists approved active direct uses deterministically and reports conversion evidence without label inference", () => {
    const { document, master } = replacementFixture();
    const beforeDocument = JSON.stringify(document);
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);

    expect(impact.lines).toEqual([
      expect.objectContaining({
        recipeId: "RCP-101",
        recipeName: "ข้าวหน้าเนื้อ",
        lineId: "sauce",
        amountText: "30",
        unitText: "g",
        compatibility: "same-unit",
      }),
      expect.objectContaining({
        recipeId: "RCP-101",
        recipeName: "ข้าวหน้าเนื้อ",
        lineId: "sauce-extra",
        compatibility: "same-unit",
      }),
      expect.objectContaining({
        recipeId: "SRCP-014",
        recipeName: "ซอสผัด",
        lineId: "sauce",
        unitText: "ml",
        compatibility: "missing-conversion-evidence",
      }),
    ]);
    expect(JSON.stringify(document)).toBe(beforeDocument);
  });

  test("keeps an inactive approved old specification historically readable but rejects inactive or pending new specifications", () => {
    const { document, master } = replacementFixture();
    master.specifications.find(({ specificationId }) => specificationId === OLD_SPEC)!.status = "inactive";
    expect(analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC).lines).toHaveLength(3);

    const newSpecification = master.specifications.find(({ specificationId }) => specificationId === NEW_SPEC)!;
    newSpecification.status = "inactive";
    expect(() => analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC))
      .toThrow("NEW_INGREDIENT_SPECIFICATION_NOT_SELECTABLE");
    newSpecification.status = "active";
    newSpecification.approvalState = "pending";
    expect(() => analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC))
      .toThrow("NEW_INGREDIENT_SPECIFICATION_NOT_SELECTABLE");
  });

  test("grandfathers only the exact historical old-spec lines and fails unrelated inactive-ingredient siblings closed", () => {
    const { document, master } = replacementFixture();
    const recipe = document.recipes.find(({ recipeId }) => recipeId === "RCP-101")!;
    const oldSpecification = master.specifications.find(({ specificationId }) =>
      specificationId === OLD_SPEC)!;
    master.ingredients.push({
      ingredientId: "ing-oyster-replacement",
      primaryName: "ซอสหอยนางรมทดแทน",
      category: "seasoning",
      status: "active",
      costingState: "requires_specification",
    });
    master.specifications.find(({ specificationId }) => specificationId === NEW_SPEC)!.ingredientId =
      "ing-oyster-replacement";
    oldSpecification.status = "inactive";
    master.ingredients.find(({ ingredientId }) => ingredientId === oldSpecification.ingredientId)!.status = "inactive";
    master.specifications.push({
      specificationId: "spec-oyster-unrelated-sibling",
      ingredientId: oldSpecification.ingredientId,
      label: "ซอสหอยนางรมคนละสเปก",
      attributes: {},
      status: "active",
      approvalState: "approved",
    });
    recipe.ingredients.push({
      ...directLine("unrelated-sibling", "1"),
      ingredientSpecificationId: "spec-oyster-unrelated-sibling",
      name: "ซอสหอยนางรมคนละสเปก",
    });

    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);
    const baseline = materializeHistoricalReplacementRevisionLedger(
      document,
      master,
      OLD_SPEC,
      "c".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );

    expect(impact.lines.filter(({ recipeId }) => recipeId === "RCP-101")).toEqual([]);
    expect(baseline.records.find(({ recipeId }) => recipeId === "RCP-101")?.status).toBe("draft");
  });

  test("distinguishes new conversion evidence from a matching old/new conversion pair", () => {
    const { document, master } = replacementFixture();
    master.unitConversions.push({
      conversionId: "conversion-new-jar-milliliter",
      specificationId: NEW_SPEC,
      fromUnit: "jar",
      toUnit: "ml",
      factor: 800,
      sourceReference: "measured-jar",
      approvalState: "approved",
    });

    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);
    expect(impact.lines.find(({ recipeId }) => recipeId === "SRCP-014")?.compatibility)
      .toBe("conversion-evidence-present");
  });

  test("requires the full approved conversion tuple including factor for same-unit", () => {
    const { document, master } = replacementFixture();
    master.unitConversions.find(({ specificationId }) => specificationId === NEW_SPEC)!.factor = 650;

    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);
    expect(impact.lines.find(({ recipeId, lineId }) =>
      recipeId === "RCP-101" && lineId === "sauce")?.compatibility)
      .toBe("conversion-evidence-present");
  });

  test("creates one selected draft replacing every affected line and preserves approved sources and V6 bytes", () => {
    const { document, master } = replacementFixture();
    const cookbookBefore = JSON.stringify(document);
    const ledger = materializeCurrentRevisionLedger(
      document,
      master,
      "c".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const approvedBefore = structuredClone(ledger.records);
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);

    const drafts = createReplacementDrafts(
      ledger,
      impact,
      ["RCP-101"],
      "2026-08-12T12:15:00.000Z",
    );

    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      revisionId: "rev-RCP-101-2",
      recipeId: "RCP-101",
      revisionNumber: 2,
      status: "draft",
      reason: "ingredient-specification-replacement",
      parentRevisionId: `current:${"c".repeat(64)}:RCP-101`,
    });
    expect(drafts[0]!.snapshot.ingredients).toEqual([
      expect.objectContaining({
        lineId: "sauce",
        ingredientSpecificationId: NEW_SPEC,
        name: "ซอสหอยนางรม ตราฉลากทอง",
      }),
      expect.objectContaining({
        lineId: "sauce-extra",
        ingredientSpecificationId: NEW_SPEC,
        name: "ซอสหอยนางรม ตราฉลากทอง",
      }),
    ]);
    expect(ledger.records).toEqual(approvedBefore);
    expect(JSON.stringify(document)).toBe(cookbookBefore);
  });

  test("requires every selected recipe to be impacted and to have an approved source revision", () => {
    const { document, master } = replacementFixture();
    const ledger = materializeCurrentRevisionLedger(
      document,
      master,
      "b".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);

    expect(() => createReplacementDrafts(
      ledger,
      impact,
      ["RCP-NOT-IMPACTED"],
      "2026-08-12T12:15:00.000Z",
    )).toThrow("INVALID_REPLACEMENT_SELECTION");

    const source = ledger.records.find(({ recipeId }) => recipeId === "RCP-101")!;
    source.status = "draft";
    expect(() => createReplacementDrafts(
      ledger,
      impact,
      ["RCP-101"],
      "2026-08-12T12:15:00.000Z",
    )).toThrow("APPROVED_RECIPE_REVISION_REQUIRED");
  });

  test("rejects a partial impact set when the approved source has another active old-spec line", () => {
    const { document, master } = replacementFixture();
    const ledger = materializeCurrentRevisionLedger(
      document,
      master,
      "b".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);
    impact.lines = impact.lines.filter(({ recipeId, lineId }) =>
      recipeId !== "RCP-101" || lineId !== "sauce-extra");

    expect(() => createReplacementDrafts(
      ledger,
      impact,
      ["RCP-101"],
      "2026-08-12T12:15:00.000Z",
    )).toThrow("REPLACEMENT_IMPACT_MISMATCH");
  });

  test("rejects an impact line that is not an active direct old-spec line in the approved source", () => {
    const { document, master } = replacementFixture();
    const ledger = materializeCurrentRevisionLedger(
      document,
      master,
      "b".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);
    const first = impact.lines.find(({ recipeId }) => recipeId === "RCP-101")!;
    impact.lines.push({ ...first, lineId: "not-in-source" });

    expect(() => createReplacementDrafts(
      ledger,
      impact,
      ["RCP-101"],
      "2026-08-12T12:15:00.000Z",
    )).toThrow("REPLACEMENT_IMPACT_MISMATCH");
  });

  test("orders selected drafts canonically independent of caller selection order", () => {
    const { document, master } = replacementFixture();
    const ledger = materializeCurrentRevisionLedger(
      document,
      master,
      "b".repeat(64),
      "2026-08-12T12:00:00.000Z",
    );
    const impact = analyzeIngredientReplacement(document, master, OLD_SPEC, NEW_SPEC);

    const forward = createReplacementDrafts(
      ledger,
      impact,
      ["RCP-101", "SRCP-014"],
      "2026-08-12T12:15:00.000Z",
    );
    const reverse = createReplacementDrafts(
      ledger,
      impact,
      ["SRCP-014", "RCP-101"],
      "2026-08-12T12:15:00.000Z",
    );

    expect(reverse).toEqual(forward);
    expect(forward.map(({ recipeId }) => recipeId)).toEqual(["RCP-101", "SRCP-014"]);
  });
});
