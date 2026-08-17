import { describe, expect, test } from "vitest";
import type { CookbookV6Document, CookbookV6IngredientLine } from "./types";
import { applyCookbookV6Edits } from "./editCookbookV6";

function makeDocument(): CookbookV6Document {
  return {
    schemaVersion: "6.0.0",
    generatedAt: "2026-08-10T00:00:00.000Z",
    derivedFrom: {
      v5Path: "Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json",
      v5Sha256: "9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7",
      catalogSha256: "9aa666169fc04774ba735894553d0a8f984f566f2004cbb2a315240cf0a00d66",
    },
    recipes: [
      {
        recipeId: "RCP-026",
        code: "RCP-026",
        name: "ไข่ข้น",
        kind: "prepared_recipe",
        category: "ไข่",
        active: true,
        reviewState: "confirmed_by_owner",
        sourceLocators: [],
        yieldText: "",
        operationalNotes: [],
        methodDecisionNote: "",
        ingredients: [makeLine("egg", "ไข่ไก่", "2", "ฟอง")],
        methodSteps: [{ stepId: "mix", stage: "cook", instruction: "ตีไข่", order: 1 }],
        blockers: [],
        workDocuments: {
          cook: { stage: "cook", scalable: false, ingredientLineIds: ["egg"], stepIds: ["mix"] },
        },
        parentRecipeIds: [],
        lineage: { source: "v5", sourceRecipeId: 18 },
      },
      {
        recipeId: "RCP-002",
        code: "RCP-002",
        name: "น้ำซุปก๋วยเตี๋ยว V3",
        kind: "prepared_recipe",
        category: "",
        active: true,
        reviewState: "waiting_for_kitchen",
        sourceLocators: [],
        yieldText: "",
        operationalNotes: [],
        methodDecisionNote: "",
        ingredients: [],
        methodSteps: [],
        blockers: [],
        workDocuments: {},
        parentRecipeIds: [],
        lineage: { source: "v5", sourceRecipeId: 2 },
      },
    ],
  };
}

function makeLine(lineId: string, name: string, amountText = "", unitText = ""): CookbookV6IngredientLine {
  return {
    lineId,
    name,
    kind: "ingredient",
    amountText,
    unitText,
    sourceDisplayText: unitText === "" ? amountText : `${amountText} ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: null,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "confirmed_by_owner",
    selectedSource: "owner_confirmation",
    active: true,
  };
}

describe("applyCookbookV6Edits", () => {
  test("sets the first primary work sheet and assigns every active line and method", () => {
    const original = makeDocument();
    const recipe = original.recipes[0]!;
    recipe.workDocuments = {};
    recipe.ingredients.push({ ...makeLine("inactive", "วัตถุดิบปิด"), active: false });

    const edited = applyCookbookV6Edits(original, [{
      type: "recipe-primary-work-stage-update",
      recipeId: "RCP-026",
      stage: "prep",
    }]);

    expect(edited.recipes[0]?.primaryWorkStage).toBe("prep");
    expect(edited.recipes[0]?.methodSteps[0]?.stage).toBe("prep");
    expect(edited.recipes[0]?.workDocuments).toEqual({
      prep: { stage: "prep", scalable: false, ingredientLineIds: ["egg"], stepIds: ["mix"] },
    });
  });

  test("records a primary work sheet on a mixed legacy recipe without changing existing routing", () => {
    const original = makeDocument();
    const recipe = original.recipes[0]!;
    recipe.workDocuments.prep = {
      stage: "prep",
      scalable: true,
      ingredientLineIds: ["egg"],
      stepIds: [],
    };
    const routingBefore = structuredClone(recipe.workDocuments);
    const methodsBefore = structuredClone(recipe.methodSteps);

    const edited = applyCookbookV6Edits(original, [{
      type: "recipe-primary-work-stage-update",
      recipeId: "RCP-026",
      stage: "cook",
    }]);

    expect(edited.recipes[0]?.primaryWorkStage).toBe("cook");
    expect(edited.recipes[0]?.workDocuments).toEqual(routingBefore);
    expect(edited.recipes[0]?.methodSteps).toEqual(methodsBefore);
  });

  test("moves only exact inherited routing when the explicit primary work sheet changes", () => {
    const original = makeDocument();
    const recipe = original.recipes[0]!;
    recipe.primaryWorkStage = "prep";
    recipe.ingredients.push(makeLine("salt", "เกลือ"), makeLine("note", "ของจัดเสิร์ฟ"));
    recipe.methodSteps.push(
      { stepId: "prep-only", stage: "prep", instruction: "เตรียมไว้", order: 2 },
      { stepId: "service-only", stage: "service", instruction: "จัดจาน", order: 3 },
    );
    recipe.workDocuments = {
      prep: { stage: "prep", scalable: true, ingredientLineIds: ["egg", "salt"], stepIds: ["prep-only"] },
      service: { stage: "service", scalable: false, ingredientLineIds: ["salt", "note"], stepIds: ["service-only"] },
    };

    const edited = applyCookbookV6Edits(original, [{
      type: "recipe-primary-work-stage-update",
      recipeId: "RCP-026",
      stage: "cook",
    }]);

    const result = edited.recipes[0]!;
    expect(result.primaryWorkStage).toBe("cook");
    expect(result.workDocuments.prep?.ingredientLineIds).toEqual(["salt"]);
    expect(result.workDocuments.cook?.ingredientLineIds).toEqual(["egg"]);
    expect(result.workDocuments.service?.ingredientLineIds).toEqual(["salt", "note"]);
    expect(result.methodSteps.find(({ stepId }) => stepId === "prep-only")?.stage).toBe("cook");
    expect(result.methodSteps.find(({ stepId }) => stepId === "service-only")?.stage).toBe("service");
    expect(result.workDocuments.cook?.stepIds).toEqual(["prep-only"]);
    expect(result.workDocuments.service?.stepIds).toEqual(["service-only"]);
  });

  test("does not change a component recipe when its parent menu changes primary work sheet", () => {
    const original = makeDocument();
    const parent = original.recipes[0]!;
    const component = original.recipes[1]!;
    parent.ingredients.push({
      ...makeLine("broth", "น้ำซุป"),
      kind: "prepared_recipe",
      ingredientId: null,
      componentRecipeId: component.recipeId,
    });
    const componentBefore = structuredClone(component);

    const edited = applyCookbookV6Edits(original, [{
      type: "recipe-primary-work-stage-update",
      recipeId: parent.recipeId,
      stage: "service",
    }]);

    expect(edited.recipes[1]).toEqual(componentBefore);
  });

  test("moves one ingredient across work stages without changing recipe content or another recipe", () => {
    const original = makeDocument();
    const edited = applyCookbookV6Edits(original, [{
      type: "ingredient-work-stages-update",
      recipeId: "RCP-026",
      lineId: "egg",
      stages: ["prep", "service", "prep"],
    }]);

    expect(edited.recipes[0]?.workDocuments.cook?.ingredientLineIds).toEqual([]);
    expect(edited.recipes[0]?.workDocuments.cook?.stepIds).toEqual(["mix"]);
    expect(edited.recipes[0]?.workDocuments.prep?.ingredientLineIds).toEqual(["egg"]);
    expect(edited.recipes[0]?.workDocuments.service?.ingredientLineIds).toEqual(["egg"]);
    expect(edited.recipes[0]?.ingredients[0]).toEqual(original.recipes[0]?.ingredients[0]);
    expect(edited.recipes[1]).toEqual(original.recipes[1]);
  });

  test("removes one ingredient from every work stage", () => {
    const original = makeDocument();
    const recipe = original.recipes[0];
    if (recipe === undefined) throw new Error("MISSING_TEST_RECIPE");
    recipe.workDocuments.prep = {
      stage: "prep",
      scalable: true,
      ingredientLineIds: ["egg"],
      stepIds: [],
    };
    recipe.workDocuments.service = {
      stage: "service",
      scalable: false,
      ingredientLineIds: ["egg"],
      stepIds: [],
    };

    const edited = applyCookbookV6Edits(original, [{
      type: "ingredient-work-stages-update",
      recipeId: "RCP-026",
      lineId: "egg",
      stages: [],
    }]);

    expect(edited.recipes[0]?.workDocuments.cook?.ingredientLineIds).toEqual([]);
    expect(edited.recipes[0]?.workDocuments.prep).toEqual({
      stage: "prep",
      scalable: true,
      ingredientLineIds: [],
      stepIds: [],
    });
    expect(edited.recipes[0]?.workDocuments.service?.ingredientLineIds).toEqual([]);
  });

  test("rejects a work-stage update for an unknown ingredient line", () => {
    expect(() => applyCookbookV6Edits(makeDocument(), [{
      type: "ingredient-work-stages-update",
      recipeId: "RCP-026",
      lineId: "missing",
      stages: ["prep"],
    }])).toThrow("UNKNOWN_INGREDIENT_LINE");
  });

  test("adds, renames, updates, reorders and removes ingredients without changing another recipe", () => {
    const document = makeDocument();
    const otherRecipeBefore = structuredClone(document.recipes[1]);
    const newLine = makeLine("oil", "น้ำมัน", "1", "ช้อนโต๊ะ");

    const edited = applyCookbookV6Edits(document, [
      { type: "ingredient-add", recipeId: "RCP-026", afterLineId: "egg", line: newLine },
      { type: "ingredient-rename", recipeId: "RCP-026", lineId: "oil", name: "น้ำมันรำข้าว" },
      { type: "ingredient-update", recipeId: "RCP-026", lineId: "oil", patch: { amountText: "2", unitText: "ช้อนชา" } },
      { type: "ingredient-move", recipeId: "RCP-026", lineId: "oil", toIndex: 0 },
      { type: "ingredient-remove", recipeId: "RCP-026", lineId: "egg" },
    ]);

    expect(edited.recipes[0]?.ingredients).toEqual([
      expect.objectContaining({ lineId: "oil", name: "น้ำมันรำข้าว", amountText: "2", unitText: "ช้อนชา", sourceDisplayText: "2 ช้อนชา" }),
    ]);
    expect(edited.recipes[0]?.workDocuments.cook?.ingredientLineIds).toEqual(["oil"]);
    expect(edited.recipes[1]).toEqual(otherRecipeBefore);
    expect(document).toEqual(makeDocument());
  });

  test("adds, updates, reorders and removes method steps", () => {
    const edited = applyCookbookV6Edits(makeDocument(), [
      { type: "method-add", recipeId: "RCP-026", step: { stepId: "season", stage: "cook", instruction: "ปรุงรส", order: 2 } },
      { type: "method-update", recipeId: "RCP-026", stepId: "season", patch: { instruction: "ปรุงรสให้เข้ากัน" } },
      { type: "method-move", recipeId: "RCP-026", stepId: "season", toIndex: 0 },
      { type: "method-remove", recipeId: "RCP-026", stepId: "mix" },
    ]);

    expect(edited.recipes[0]?.methodSteps).toEqual([
      { stepId: "season", stage: "cook", instruction: "ปรุงรสให้เข้ากัน", order: 1 },
    ]);
    expect(edited.recipes[0]?.workDocuments.cook?.stepIds).toEqual(["season"]);
  });

  test("updates recipe fields and rejects unknown targets or duplicate identities", () => {
    const edited = applyCookbookV6Edits(makeDocument(), [
      { type: "recipe-update", recipeId: "RCP-026", patch: { code: "RCP-026-NEW", name: "ไข่ข้นกระทะ", kind: "sub_recipe", active: false, yieldText: "1 ที่" } },
    ]);
    expect(edited.recipes[0]).toMatchObject({ code: "RCP-026-NEW", name: "ไข่ข้นกระทะ", kind: "sub_recipe", active: false, yieldText: "1 ที่" });

    expect(() => applyCookbookV6Edits(makeDocument(), [
      { type: "ingredient-remove", recipeId: "missing", lineId: "egg" },
    ])).toThrow("UNKNOWN_RECIPE");
    expect(() => applyCookbookV6Edits(makeDocument(), [
      { type: "ingredient-add", recipeId: "RCP-026", afterLineId: null, line: makeLine("egg", "ไข่เพิ่ม") },
    ])).toThrow("DUPLICATE_INGREDIENT_LINE");
  });

  test("resolves one exact blocker while preserving the original evidence message", () => {
    const original = makeDocument();
    original.recipes[0]!.blockers = [{
      code: "missing_method",
      message: "ยังไม่มีวิธีทำไข่ข้นที่เจ้าของหรือครัวยืนยัน",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    }];

    const edited = applyCookbookV6Edits(original, [{
      type: "blocker-resolve",
      recipeId: "RCP-026",
      blockerCode: "missing_method",
      resolvedNote: "เจ้าของยืนยันวิธีทำไข่ข้นครบแล้ว",
      resolvedAt: "2026-08-17T00:00:00.000Z",
      resolutionKind: "evidence_supplied" as const,
    }]);

    expect(edited.recipes[0]?.blockers).toEqual([{
      code: "missing_method",
      message: "ยังไม่มีวิธีทำไข่ข้นที่เจ้าของหรือครัวยืนยัน",
      resolved: true,
      resolvedNote: "เจ้าของยืนยันวิธีทำไข่ข้นครบแล้ว",
      resolvedAt: "2026-08-17T00:00:00.000Z",
      resolutionKind: "evidence_supplied",
    }]);
    expect(original.recipes[0]?.blockers[0]?.resolved).toBe(false);
  });

  test("rejects unknown, duplicate, or already-resolved blocker targets", () => {
    const original = makeDocument();
    original.recipes[0]!.blockers = [{
      code: "missing_method",
      message: "วิธีแรก",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    }, {
      code: "missing_method",
      message: "วิธีที่สอง",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    }];
    const resolution = {
      type: "blocker-resolve" as const,
      recipeId: "RCP-026",
      blockerCode: "missing_method",
      resolvedNote: "ยืนยันแล้ว",
      resolvedAt: "2026-08-17T00:00:00.000Z",
      resolutionKind: "evidence_supplied" as const,
    };

    expect(() => applyCookbookV6Edits(original, [resolution])).toThrow("AMBIGUOUS_BLOCKER_CODE");
    original.recipes[0]!.blockers.splice(1, 1);
    original.recipes[0]!.blockers[0]!.resolved = true;
    expect(() => applyCookbookV6Edits(original, [resolution])).toThrow("BLOCKER_ALREADY_RESOLVED");
    expect(() => applyCookbookV6Edits(makeDocument(), [resolution])).toThrow("UNKNOWN_BLOCKER_CODE");

    original.recipes[0]!.blockers[0]!.resolved = false;
    expect(() => applyCookbookV6Edits(original, [{ ...resolution, resolvedNote: " " }]))
      .toThrow("BLOCKER_RESOLUTION_NOTE_REQUIRED");
    expect(() => applyCookbookV6Edits(original, [{ ...resolution, resolvedAt: "17/08/2026" }]))
      .toThrow("BLOCKER_RESOLUTION_TIME_INVALID");
  });

  test("requires method evidence unless the missing method is explicitly not applicable", () => {
    const original = makeDocument();
    original.recipes[0]!.methodSteps = [];
    original.recipes[0]!.workDocuments.cook!.stepIds = [];
    original.recipes[0]!.blockers = [{
      code: "missing_method",
      message: "ยังไม่มีวิธีทำ",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    }];
    const resolution = {
      type: "blocker-resolve" as const,
      recipeId: "RCP-026",
      blockerCode: "missing_method",
      resolvedNote: "เจ้าของยืนยันสถานะแล้ว",
      resolvedAt: "2026-08-17T00:00:00.000Z",
      resolutionKind: "evidence_supplied" as const,
    };

    expect(() => applyCookbookV6Edits(original, [resolution])).toThrow("BLOCKER_METHOD_EVIDENCE_REQUIRED");
    expect(applyCookbookV6Edits(original, [{ ...resolution, resolutionKind: "not_applicable" }])
      .recipes[0]?.blockers[0]?.resolutionKind).toBe("not_applicable");
  });

  test("narrows an unresolved blocker message without changing its status", () => {
    const original = makeDocument();
    original.recipes[0]!.blockers = [{
      code: "missing_source",
      message: "ยังขาดข้อมูลหลายรายการ",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    }];

    const edited = applyCookbookV6Edits(original, [{
      type: "blocker-message-update",
      recipeId: "RCP-026",
      blockerCode: "missing_source",
      message: "ยังขาดเฉพาะน้ำหนักผลผลิต",
    }]);

    expect(edited.recipes[0]?.blockers[0]).toEqual({
      code: "missing_source",
      message: "ยังขาดเฉพาะน้ำหนักผลผลิต",
      resolved: false,
      resolvedNote: "",
      resolvedAt: "",
    });
    expect(original.recipes[0]?.blockers[0]?.message).toBe("ยังขาดข้อมูลหลายรายการ");
    expect(() => applyCookbookV6Edits(original, [{
      type: "blocker-message-update", recipeId: "RCP-026", blockerCode: "missing_source", message: " ",
    }])).toThrow("BLOCKER_MESSAGE_REQUIRED");
  });

  test("selects one ingredient specification and snapshots its kitchen label", () => {
    const original = makeDocument();
    original.recipes[0]!.ingredients[0]!.ingredientId = 999;

    const edited = applyCookbookV6Edits(original, [{
      type: "ingredient-specification-select",
      recipeId: "RCP-026",
      lineId: "egg",
      specificationId: "spec-egg-size-2",
      displayLabel: "ไข่ไก่ เบอร์ 2",
    }]);

    expect(edited.recipes[0]!.ingredients[0]).toMatchObject({
      kind: "ingredient",
      name: "ไข่ไก่ เบอร์ 2",
      ingredientId: null,
      ingredientSpecificationId: "spec-egg-size-2",
      componentRecipeId: null,
    });
    expect(original.recipes[0]!.ingredients[0]).toMatchObject({
      name: "ไข่ไก่",
      ingredientId: 999,
      ingredientSpecificationId: null,
    });
  });

  test("rejects ingredient specification selection on a component line", () => {
    const componentDocument = makeDocument();
    componentDocument.recipes[0]!.ingredients[0] = {
      ...makeLine("egg", "น้ำซุป", "100", "ml"),
      kind: "prepared_recipe",
      componentRecipeId: "RCP-002",
    };

    expect(() => applyCookbookV6Edits(componentDocument, [{
      type: "ingredient-specification-select",
      recipeId: "RCP-026",
      lineId: "egg",
      specificationId: "spec-broth",
      displayLabel: "น้ำซุปเนื้อ",
    }])).toThrow("INVALID_INGREDIENT_IDENTITY_STATE");
  });

  test("clears the opposite identity when changing line kind without inventing a specification", () => {
    const directDocument = makeDocument();
    directDocument.recipes[0]!.ingredients[0]!.ingredientSpecificationId = "spec-egg-size-2";
    const component = applyCookbookV6Edits(directDocument, [{
      type: "ingredient-update",
      recipeId: "RCP-026",
      lineId: "egg",
      patch: { kind: "prepared_recipe", componentRecipeId: "RCP-002" },
    }]);
    expect(component.recipes[0]!.ingredients[0]).toMatchObject({
      kind: "prepared_recipe",
      ingredientSpecificationId: null,
      componentRecipeId: "RCP-002",
    });

    const direct = applyCookbookV6Edits(component, [{
      type: "ingredient-update",
      recipeId: "RCP-026",
      lineId: "egg",
      patch: { kind: "ingredient" },
    }]);
    expect(direct.recipes[0]!.ingredients[0]).toMatchObject({
      kind: "ingredient",
      ingredientSpecificationId: null,
      componentRecipeId: null,
    });
  });

  test("rejects adding a direct ingredient line that references a component recipe", () => {
    expect(() => applyCookbookV6Edits(makeDocument(), [{
      type: "ingredient-add",
      recipeId: "RCP-026",
      afterLineId: null,
      line: {
        ...makeLine("invalid-direct", "น้ำซุป"),
        componentRecipeId: "RCP-002",
      },
    }])).toThrow("INVALID_COOKBOOK_DOCUMENT");
  });

  test("rejects adding a prepared recipe line that selects an ingredient specification", () => {
    expect(() => applyCookbookV6Edits(makeDocument(), [{
      type: "ingredient-add",
      recipeId: "RCP-026",
      afterLineId: null,
      line: {
        ...makeLine("invalid-component", "น้ำซุป"),
        kind: "prepared_recipe",
        ingredientSpecificationId: "spec-broth",
        componentRecipeId: "RCP-002",
      },
    }])).toThrow("INVALID_COOKBOOK_DOCUMENT");
  });
});
