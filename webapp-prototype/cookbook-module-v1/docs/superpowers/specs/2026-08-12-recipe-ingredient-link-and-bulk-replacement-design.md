# Recipe Ingredient Link and Bulk Replacement Design

**Date:** 2026-08-12

**Status:** Local implementation complete through the isolated revision boundary; browser acceptance NOT-GO after Chrome exited `SIGABRT` before the sequential harness opened a page

**Owner decision:** Selecting one ingredient from Ingredient Master is the recipe's kitchen identity and its Food Cost link. Do not add a three-way substitution policy to every recipe line.

## 1. Outcome

Recipe editing stays simple:

```text
type/search ingredient
-> select one approved Ingredient Specification
-> enter kitchen quantity and unit
-> save recipe
```

The selected item supplies the kitchen-facing name and the stable identity used to find approved Purchase Pack and Cost Observation evidence. The user does not perform a second “connect for cost” action.

Changing supplier, purchase price or package size happens below the selected ingredient and does not rewrite recipes. Changing the culinary brand or specification uses one central impact-review action that identifies affected recipes and creates revisions only for the approved selection.

## 2. Why this replaces the first mock

The first mock asked every line to choose between exact, approved-set and generic substitution policies. That exceeds the current problem:

- kitchen staff already know the products used by the restaurant;
- TINE needs stable ingredient identity so Food Cost can find the correct evidence;
- purchase packages and suppliers change more often than recipes;
- automatic alternatives create a risk of silently changing taste;
- most recipe lines do not need a substitution workflow.

The approved simplification is one ingredient picker plus a separate central change tool. It adopts the useful ERP separation between planned material identity and purchasing/actual-use records without importing industrial MRP probability, alternate-BoM or PLM machinery.

Research basis: [`2026-08-12-ingredient-specification-substitution-and-print-policy.md`](../../research/2026-08-12-ingredient-specification-substitution-and-print-policy.md).

Implementation checkpoint: Tasks 0–9 of [`2026-08-12-recipe-ingredient-specification-selection.md`](../plans/2026-08-12-recipe-ingredient-specification-selection.md) implement the approved picker, V6 identity, approval gate, Food Cost identity projection, replacement impact review and atomic local revision-ledger adapter. The official ERP pattern cross-check is recorded in [`2026-08-12-erp-patterns-for-replacement-tasks-7-9.md`](../../research/2026-08-12-erp-patterns-for-replacement-tasks-7-9.md). This is local isolated evidence only: it publishes no real Ingredient Master, migrates no real recipe, and creates no production adapter or deployment.

## 3. Domain decision

### 3.1 Cookbook Ingredient

`Cookbook Ingredient` is the family used for organization and discovery, for example oyster sauce, water, egg or sugar. It is not selected by a recipe line when a more precise approved item exists.

### 3.2 Ingredient Specification

Every active direct recipe line selects exactly one active, approved `Ingredient Specification`.

An Ingredient Specification may be:

- generic when brand is not part of the culinary requirement, such as `น้ำเปล่า`;
- form/grade-specific, such as `น้ำตาลทรายไม่ขัดสี` or `ไข่ไก่ เบอร์ 2`;
- brand-specific when the restaurant confirms that brand affects the result, such as `ซอสหอยนางรม แม่ครัว`.

This selection is not a supplier SKU. It is the culinary identity used by both the recipe and Food Cost.

### 3.3 Recipe line

The line owns:

- stable line identity;
- `ingredientSpecificationId` for a direct ingredient, or `componentRecipeId` for a reusable preparation;
- kitchen display label snapshot for approved revision history;
- quantity and kitchen unit;
- preparation/form note when required;
- sequence and active/removed state.

It does not own:

- supplier;
- supplier SKU;
- purchase package;
- current price;
- preferred supplier;
- a per-line substitution policy;
- a second Costing Specification selection.

### 3.4 Purchasing and cost evidence

The selected Ingredient Specification connects to the existing CP3 boundary:

```text
Recipe line
-> Ingredient Specification
-> approved Ingredient Mapping
-> Stock Item / Purchase Pack
-> dated Cost Observation
-> Cost Snapshot
-> Food Cost Projection
```

This design does not require a new production table named `purchase_offering`. The existing `Ingredient Mapping + Purchase Pack + Cost Observation` contract may implement the relationship as long as it preserves multiple supplier/package observations below one culinary specification.

## 4. Recipe Editor interaction

### 4.1 Add or replace a direct ingredient

One combined field is labelled `วัตถุดิบ`.

1. The user types a kitchen-recognizable name.
2. Results come from active approved Ingredient Specifications.
3. Each result shows enough secondary context to distinguish similar items: brand/form and stable code. Package, supplier and price may appear as secondary picker evidence but are never the selected identity.
4. Selecting the result sets `ingredientSpecificationId` and the kitchen-facing label together.
5. The user enters the kitchen quantity and unit.

There is no follow-up question asking how substitutable the item is and no separate “link for Food Cost” button.

### 4.2 Missing item

If no result is correct, the picker offers `เพิ่มในทะเบียนวัตถุดิบ`.

- The new Ingredient Specification is created through Ingredient Master.
- Required culinary identity fields are completed there.
- The flow returns to the recipe with the new item selected.
- Supplier package and price evidence may be completed later.
- The recipe may remain a draft if the item is not yet approved.

### 4.3 Draft and approval

- A recipe may save as draft while a line is unlinked or its new specification is pending.
- An approved Recipe Revision requires every active direct line to select one active approved Ingredient Specification.
- Missing cost evidence does not prevent saving the culinary recipe, but Food Cost shows an explicit incomplete state.
- No name similarity, cheapest price or stock availability may select an ingredient automatically.

## 5. Change behavior

### 5.1 Changes that do not revise recipes

The following stay below Ingredient Specification:

- supplier change for the same approved product;
- supplier SKU change for the same approved product;
- purchase price change;
- same culinary product in a different package size;
- preferred purchasing source change;
- a new dated Cost Observation.

These changes affect future purchasing or Cost Snapshots. The recipe quantity, method and kitchen print remain unchanged.

### 5.2 Culinary brand or specification change

Changing `ซอสหอยนางรม แม่ครัว` to `ซอสหอยนางรม ตราฉลากทอง` is a culinary change when the products are not the same approved specification.

The change starts in Ingredient Master, not by opening every recipe manually:

1. Select the old and new Ingredient Specifications.
2. Show every active Recipe Revision and Component Recipe using the old specification.
3. Display quantity/unit compatibility and missing conversion evidence.
4. Let TINE select only recipes that were tested and approved for the new item.
5. Create a draft revision for each selected Recipe Master.
6. Preserve the old approved revisions and unaffected recipes.
7. Require normal recipe review before the new revisions become effective.

The first release does not automatically replace an ingredient based on inventory availability.

### 5.3 Duplicate cleanup

If two rows represent the same real culinary specification rather than different brands/forms:

- use reviewed merge/reconciliation;
- transfer mappings and aliases to the retained identity;
- preserve redirect/history;
- show impacted recipes before confirmation;
- do not use the culinary brand-change flow.

## 6. Kitchen and print projection

Kitchen Work and recipe print documents show only execution information:

- recipe name and approved revision;
- selected kitchen-facing Ingredient Specification label;
- quantity and kitchen unit;
- preparation/form note;
- method, yield and existing operational facts.

Example:

```text
ซอสหอยนางรม แม่ครัว    30 กรัม
```

They do not show:

- supplier or supplier SKU;
- Purchase Pack or carton/gallon size;
- price or Food Cost;
- preferred purchasing source;
- alternative-item lists;
- internal mapping status.

Costing and procurement remain separate projections. The existing rule that `cost_basis_text` never appears on kitchen documents remains unchanged.

## 7. Failure and recovery behavior

| Condition | User-facing behavior | Safety behavior |
| --- | --- | --- |
| No matching ingredient exists | Offer `เพิ่มในทะเบียนวัตถุดิบ` | Never create or select from name similarity alone. |
| Specification is inactive | Explain that the item is no longer selectable and link to central replacement | Keep historical approved revisions readable and printable. |
| Price or pack evidence is missing | Recipe remains usable; Food Cost displays `ยังคำนวณไม่ได้` with the missing fact | Never use zero or a guessed package conversion. |
| New brand has incompatible unit/evidence | Flag the affected recipe in impact review | Do not bulk-create an approved revision. |
| Only some recipes are tested with the new brand | Create drafts only for selected recipes | Leave every unchecked recipe untouched. |
| Bulk replacement fails partway | Commit no partial batch | Preserve source revisions and report the failing record. |

## 8. Scope and non-goals

This design includes:

- direct selection of an approved Ingredient Specification in Recipe Editor;
- one stable identity shared by kitchen naming and Food Cost lookup;
- distinction between culinary identity and purchase evidence;
- a central impact-review design for true culinary replacements;
- kitchen-print exclusion rules;
- draft and approval behavior.

This design excludes:

- automatic substitute selection from stock;
- substitute priority or usage probability;
- a three-way policy control on every recipe line;
- procurement, purchase-order or receiving UI;
- supplier scorecards;
- automatic recipe approval;
- Stock V1/V2 mutation;
- production deployment or schema migration.

## 9. Acceptance contract

Implementation is acceptable when all of the following pass:

1. Selecting `ซอสหอยนางรม แม่ครัว` once sets the recipe line's Ingredient Specification and supplies the identity used by Food Cost; no second linking control exists.
2. Generic culinary items such as `น้ำเปล่า` are selectable through the same picker without a separate policy mode.
3. Two different brands remain distinct choices when they are distinct specifications.
4. Multiple suppliers or package sizes can contribute cost evidence to one specification without changing any recipe line.
5. A price, supplier or package update changes no Recipe Revision and no kitchen-print bytes.
6. A brand/specification replacement lists every affected recipe/component and changes only the explicitly selected recipes.
7. The replacement creates draft revisions and preserves prior approved revisions.
8. Missing identity, conversion or cost evidence fails closed; zero and inferred conversion are forbidden.
9. Kitchen Work and print show the selected culinary label, quantity and unit but contain no supplier, pack, price, internal mapping or alternatives.
10. Historical inactive specifications remain readable; new selection is blocked until replacement is approved.
11. The feature does not write Stock V1/V2, Supabase, production data or deployment state.
12. Existing V4 checksum and real V5 artifact remain unchanged by tests.

## 10. Implementation boundary

The implementation plan should separate four testable units:

1. Recipe-line schema/parser/editor support for `ingredientSpecificationId`.
2. Ingredient Specification picker and create-return interaction.
3. pure impact analysis plus transactional draft-revision creation for central replacement.
4. Food Cost and kitchen-print projections proving inclusion/exclusion at their boundaries.

The first vertical slice should prove selection, persistence and print exclusion with isolated fixtures. The central bulk-replacement UI follows after pure impact/revision behavior is executable. No production adapter or real data migration belongs to that slice.
