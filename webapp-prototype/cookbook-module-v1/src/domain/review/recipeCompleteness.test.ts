import { describe, expect, test } from "vitest";
import { makeIngredientLine, makeRecipe } from "../../test/builders";
import { evaluateRecipeCompleteness } from "./recipeCompleteness";

describe("evaluateRecipeCompleteness", () => {
  test("reports a complete recipe when kitchen content is present", () => {
    const result = evaluateRecipeCompleteness(makeRecipe({
      lines: [makeIngredientLine({ sourceText: "1 ช้อนโต๊ะ" })],
      methodText: "ผัดให้เข้ากัน",
      yieldText: "1 เสิร์ฟ",
    }));

    expect(result).toEqual({ complete: true, missingFields: [] });
  });

  test("names the kitchen fields that still need fill-back", () => {
    const result = evaluateRecipeCompleteness(makeRecipe({
      lines: [],
      methodText: null,
      yieldText: null,
    }));

    expect(result.complete).toBe(false);
    expect(result.missingFields).toEqual([
      { code: "ingredients", label: "รายการวัตถุดิบ" },
      { code: "method", label: "วิธีทำ" },
      { code: "yield", label: "ผลผลิต" },
    ]);
  });

  test("separates missing quantities and component links from the ingredient list", () => {
    const result = evaluateRecipeCompleteness(makeRecipe({
      lines: [makeIngredientLine({
        itemKind: "prepared_recipe",
        componentRecipeId: null,
        sourceText: null,
        sourceValue: null,
        sourceUnit: null,
      })],
      methodText: "ผสม",
      yieldText: "1 batch",
    }));

    expect(result.missingFields).toEqual([
      { code: "ingredient_quantity", label: "ปริมาณวัตถุดิบ" },
      { code: "component_recipe", label: "สูตรประกอบ" },
    ]);
  });

  test("accepts method tables as method evidence and exposes unresolved review work", () => {
    const result = evaluateRecipeCompleteness(makeRecipe({
      lines: [makeIngredientLine({ sourceText: "1 ช้อนชา" })],
      methodText: null,
      methodTables: [{
        tableId: "doneness",
        title: "ระดับความสุก",
        stage: "cook",
        afterStepId: null,
        columns: ["ระดับ", "อุณหภูมิ"],
        rows: [{ rowId: "rare", cells: ["Rare", "48-50°C"] }],
        notes: [],
      }],
      yieldText: "1 เสิร์ฟ",
      reviewState: "blocked",
      blockers: ["รอครัวยืนยัน"],
    }));

    expect(result.missingFields).toEqual([
      { code: "review", label: "ข้อมูลที่ต้องยืนยัน" },
    ]);
  });
});
