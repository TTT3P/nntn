import { cleanup, render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import type { CookbookV6IngredientLine } from "../../domain/cookbookV6/types";
import { projectRecipeLineCostIdentity } from "../../domain/ingredients/foodCostIdentityProjection";
import type { MediaIndex, WorkstationPage } from "../../domain/print/printPlanner";
import { makeIngredientLine, makeProjectedWorkDocument } from "../../test/builders";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { WorkstationCard } from "./WorkstationCard";

describe("WorkstationCard", () => {
  test("shows a resolved component name and public code beneath the unchanged ingredient facts", () => {
    const page: WorkstationPage = {
      kind: "station",
      document: makeProjectedWorkDocument({
        ingredients: [makeIngredientLine({
          lineKey: "menu:rice",
          itemName: "ข้าวญี่ปุ่นหุงสุก",
          componentRecipeId: "RCP-RICE",
          sourceText: "180 กรัม",
          servingNote: "ตักข้าวหุงสุก 180 กรัม",
        })],
        stage: "service",
      }),
      blocks: [],
      partNumber: 1,
      totalParts: 1,
    };
    const media: MediaIndex = {
      assetsById: new Map(),
      linksByStepId: new Map(),
    };

    render(
      <WorkstationCard
        page={page}
        media={media}
        previewMode="draft"
        readiness="ready"
        missingFields={[]}
        componentLabelFor={(componentRecipeId) => (
          componentRecipeId === "RCP-RICE" ? "ข้าวญี่ปุ่นหุงสุก · RCP-RICE" : null
        )}
      />,
    );

    const row = screen.getByRole("row", { name: /ข้าวญี่ปุ่นหุงสุก/u });
    expect(within(row).getByText("ข้าวญี่ปุ่นหุงสุก · RCP-RICE")).toBeVisible();
    expect(within(row).getByText("180 กรัม")).toBeVisible();
    expect(within(row).getByText("ตักข้าวหุงสุก 180 กรัม")).toBeVisible();
  });

  test("keeps package and price changes out of the kitchen card", () => {
    const page: WorkstationPage = {
      kind: "station",
      document: makeProjectedWorkDocument({
        ingredients: [makeIngredientLine({
          itemName: "ซอสหอยนางรม แม่ครัว",
          ingredientId: null,
          sourceText: "10 กรัม",
        })],
      }),
      blocks: [],
      partNumber: 1,
      totalParts: 1,
    };
    const media: MediaIndex = { assetsById: new Map(), linksByStepId: new Map() };
    const master = makeIngredientMasterSnapshot();
    const line: CookbookV6IngredientLine = {
      lineId: "line-oyster",
      name: "ซอสหอยนางรม แม่ครัว",
      kind: "ingredient",
      amountText: "1",
      unitText: "bottle",
      sourceDisplayText: "1 ขวด",
      ingredientId: null,
      ingredientSpecificationId: "spec-oyster-sauce-standard",
      componentRecipeId: null,
      servingNote: "",
      costBasisText: "",
      decisionStatus: "confirmed",
      selectedSource: null,
      active: true,
    };
    const costBefore = projectRecipeLineCostIdentity(
      line,
      master,
      "2026-08-12T00:00:00.000Z",
    );
    expect(costBefore).toMatchObject({
      state: "ready",
      observationId: "cost-oyster-sauce-2026-08",
    });
    const beforeRecipe = structuredClone(page.document);
    const before = render(
      <WorkstationCard
        page={page}
        media={media}
        previewMode="approved"
        readiness="ready"
        missingFields={[]}
      />,
    ).container.innerHTML;
    cleanup();

    const changedMaster = structuredClone(master);
    changedMaster.mappings.push({
      mappingId: "mapping-stock-oyster-sauce-second-package",
      specificationId: "spec-oyster-sauce-standard",
      stockItemId: "stock-item-opaque-002",
      approvalState: "approved",
    });
    changedMaster.costObservations.push({
      ...changedMaster.costObservations[0]!,
      observationId: "cost-oyster-sauce-2026-08-later",
      stockItemId: "stock-item-opaque-002",
      price: 70,
      effectiveAt: "2026-08-12T00:00:00.000Z",
      recordedAt: "2026-08-12T00:00:00.000Z",
    });
    const after = render(
      <WorkstationCard
        page={page}
        media={media}
        previewMode="approved"
        readiness="ready"
        missingFields={[]}
      />,
    ).container.innerHTML;

    expect(page.document).toEqual(beforeRecipe);
    expect(after).toBe(before);
    expect(projectRecipeLineCostIdentity(
      line,
      changedMaster,
      "2026-08-12T00:00:00.000Z",
    )).toMatchObject({
      state: "ready",
      specificationId: "spec-oyster-sauce-standard",
      observationId: "cost-oyster-sauce-2026-08-later",
    });
    expect(after).toContain("ซอสหอยนางรม แม่ครัว");
    expect(after).not.toMatch(
      /supplier|sku|pack|ราคา|65 บาท|70 บาท|แกลลอน|cost basis|known cost subtotal|ยอดต้นทุนที่รู้|stale_cost_observation|missing_conversion|gross margin/iu,
    );
  });
});
