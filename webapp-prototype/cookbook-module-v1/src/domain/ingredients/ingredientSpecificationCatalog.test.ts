import { expect, test } from "vitest";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders.ts";
import {
  findSelectableSpecification,
  listSelectableSpecifications,
} from "./ingredientSpecificationCatalog.ts";

function makeCatalogSnapshot() {
  const snapshot = makeIngredientMasterSnapshot();
  snapshot.ingredients = [
    {
      ingredientId: "ing-water",
      primaryName: "น้ำเปล่า",
      category: "liquid",
      status: "active",
      costingState: "not_costed",
    },
    {
      ingredientId: "ing-oyster-sauce",
      primaryName: "ซอสหอยนางรม",
      category: "seasoning",
      status: "active",
      costingState: "requires_specification",
    },
    {
      ingredientId: "ing-inactive",
      primaryName: "วัตถุดิบเลิกใช้",
      category: "seasoning",
      status: "inactive",
      costingState: "not_costed",
    },
  ];
  snapshot.specifications = [
    {
      specificationId: "spec-water-generic",
      ingredientId: "ing-water",
      label: "น้ำเปล่า",
      attributes: { kind: "generic" },
      status: "active",
      approvalState: "approved",
    },
    {
      specificationId: "spec-oyster-mae-krua",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม แม่ครัว",
      attributes: { brand: "แม่ครัว" },
      status: "active",
      approvalState: "approved",
    },
    {
      specificationId: "spec-oyster-gold-label",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม ตราฉลากทอง",
      attributes: { brand: "ตราฉลากทอง" },
      status: "active",
      approvalState: "approved",
    },
    {
      specificationId: "spec-oyster-pending",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม รออนุมัติ",
      attributes: {},
      status: "active",
      approvalState: "pending",
    },
    {
      specificationId: "spec-oyster-rejected",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม ไม่อนุมัติ",
      attributes: {},
      status: "active",
      approvalState: "rejected",
    },
    {
      specificationId: "spec-oyster-inactive",
      ingredientId: "ing-oyster-sauce",
      label: "ซอสหอยนางรม เลิกใช้",
      attributes: {},
      status: "inactive",
      approvalState: "approved",
    },
    {
      specificationId: "spec-inactive-ingredient",
      ingredientId: "ing-inactive",
      label: "วัตถุดิบเลิกใช้",
      attributes: {},
      status: "active",
      approvalState: "approved",
    },
  ];
  snapshot.mappings = [];
  snapshot.unitConversions = [];
  snapshot.usableYields = [];
  snapshot.costObservations = [];
  snapshot.reconciliationDecisions = [];
  snapshot.recipeLineLinks = [];
  return snapshot;
}

test("returns only active approved specifications and keeps generic and brands distinct", () => {
  const snapshot = makeCatalogSnapshot();
  const result = listSelectableSpecifications(snapshot, "ซอสหอย");

  expect(result.map(({ specificationId, label }) => ({ specificationId, label }))).toEqual([
    { specificationId: "spec-oyster-gold-label", label: "ซอสหอยนางรม ตราฉลากทอง" },
    { specificationId: "spec-oyster-mae-krua", label: "ซอสหอยนางรม แม่ครัว" },
  ]);
  expect(listSelectableSpecifications(snapshot, "น้ำเปล่า")[0]?.specificationId)
    .toBe("spec-water-generic");
});

test("does not return pending, rejected or inactive specifications", () => {
  expect(listSelectableSpecifications(makeCatalogSnapshot(), "").every((item) =>
    item.status === "active" && item.approvalState === "approved")).toBe(true);
  expect(listSelectableSpecifications(makeCatalogSnapshot(), "").map((item) => item.specificationId))
    .toEqual(["spec-oyster-gold-label", "spec-oyster-mae-krua", "spec-water-generic"]);
});

test("finds only selectable specifications by stable identity", () => {
  const snapshot = makeCatalogSnapshot();

  expect(findSelectableSpecification(snapshot, "spec-oyster-mae-krua")).toMatchObject({
    specificationId: "spec-oyster-mae-krua",
    ingredientId: "ing-oyster-sauce",
    ingredientName: "ซอสหอยนางรม",
  });
  expect(findSelectableSpecification(snapshot, "spec-oyster-pending")).toBeNull();
  expect(findSelectableSpecification(snapshot, "missing-specification")).toBeNull();
});
