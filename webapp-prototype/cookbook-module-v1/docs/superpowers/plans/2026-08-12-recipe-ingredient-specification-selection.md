# Recipe Ingredient Specification Selection and Controlled Replacement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a recipe select one approved Ingredient Specification as both its kitchen identity and Food Cost identity, then support owner-reviewed culinary replacements that create draft revisions without rewriting approved recipes.

**Architecture:** Extend the existing Cookbook V6 draft line with one nullable `ingredientSpecificationId`, while Ingredient Master remains the authority for selectable culinary identities, purchasing mappings and dated cost evidence. Deliver the first vertical slice through a read-only Ingredient Master client, picker, V6 persistence, approval gate, Food Cost identity projection and kitchen-print exclusion tests; then add a separate revision ledger plus one compare-and-swap transaction for reviewed bulk replacement. Current V6 remains the current-working projection, while historical and replacement drafts live in an owned revision ledger so the implementation does not duplicate recipes in the existing unique-`recipeId` array.

**Tech Stack:** TypeScript 6, React 19, React Router 7, Vite 8 dev middleware, Vitest 4, Testing Library, Playwright, existing Cookbook V6 and Ingredient Master domain modules, no new dependency

## Global Constraints

- Source of truth: `docs/superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md` and its approved HTML companion.
- One direct recipe line selects exactly one active, approved Ingredient Specification; this is both the kitchen-facing culinary identity and Food Cost lookup identity.
- Do not add a separate “link for cost” action or a per-line exact/approved-set/generic substitution mode.
- A generic culinary requirement is represented by an approved generic Ingredient Specification and uses the same picker.
- `ingredientSpecificationId` is never inferred from a label, brand substring, cheapest price, supplier, package or stock availability.
- Direct ingredients use `ingredientSpecificationId`; Component Recipes continue to use `componentRecipeId`. The two states are mutually exclusive.
- A draft may save with a missing or pending specification. Recipe approval must fail closed until every active direct line selects one active, approved specification.
- Missing price, conversion or yield evidence produces an explicit incomplete Food Cost result; never synthesize zero, 100% yield, density, package conversion or a spoon/piece conversion.
- Supplier, supplier SKU, Purchase Pack, current price, preferred source, internal mapping status and alternative lists must not appear in Kitchen Work or recipe print.
- Preserve the existing invariant that `costBasisText` / `cost_basis_text` never appears in kitchen documents.
- A true culinary specification replacement lists all affected current recipes/components, changes only owner-selected records, creates draft revisions, preserves approved history and commits atomically.
- Do not modify Stock V1/V2, Supabase, auth, production data, deployment, MAW or CROO.
- Do not migrate real V5/V6 data or publish a real Ingredient Master artifact in this plan. Tests use fixtures and isolated temporary vaults only.
- Before and after browser gates, verify V4 `SHA256SUMS.txt`, real V5 SHA and real V6 SHA are unchanged.
- The shared worktree contains unrelated owner changes. Use `/opt/homebrew/bin/git`, stage only the exact files owned by each task, and never clean, reset or restore unrelated paths.
- Follow `docs/DESIGN.md` and the Dev Book interaction principles: plain Thai, one primary action per section, progressive disclosure for secondary evidence, visible empty/error states, keyboard-accessible controls and no system/AI vocabulary in operator copy.
- Execute dependent gates sequentially and stop at the first failure.

---

## Delivery Slices

### Slice A — selection, persistence and projections

Tasks 0–6 produce the first working vertical slice. A recipe line can select a specification once, persist it in isolated V6, fail closed at approval, drive a Food Cost identity projection and print only kitchen information.

### Slice B — controlled replacement and revision history

Tasks 7–9 add a revision ledger, pure impact analysis, one transactional replacement command and the owner-facing impact review. The current approved V6 recipe is never edited by that command.

No task creates a production/cloud adapter. Managed persistence and real-data migration remain separate release work.

## Proposed File Structure

```text
src/
  data/ingredients/
    IngredientMasterClient.ts                 browser-safe read client contract
    HttpIngredientMasterClient.ts             GET-only local prototype adapter
  domain/cookbookV6/
    types.ts                                  nullable ingredientSpecificationId
    parseCookbookV6.ts                        backward-compatible boundary parse
    editCookbookV6.ts                         explicit specification selection edit
    recipeApproval.ts                         culinary approval gate
  domain/ingredients/
    ingredientSpecificationCatalog.ts         selectable-spec query and label lookup
    foodCostIdentityProjection.ts             fail-closed costing identity projection
    ingredientReplacement.ts                  impact analysis and draft creation
    recipeRevisionLedger.ts                   historical/draft revision contract
  data/revisions/
    RecipeRevisionStore.ts                    CAS ledger interface
    InMemoryRecipeRevisionStore.ts            deterministic test adapter
    HttpRecipeRevisionStore.ts                isolated local CAS adapter
    IngredientReplacementTransaction.ts       all-or-nothing two-store command
  features/ingredients/
    IngredientMasterProvider.tsx              catalog load/error boundary
    IngredientSpecificationPicker.tsx         one accessible recipe-line picker
    IngredientCreateUnavailablePage.tsx       safe create-return placeholder
    IngredientReplacementPage.tsx             owner impact review
  features/revisions/
    RecipeRevisionProvider.tsx                loaded ledger/store boundary
  features/recipe/
    RecipeEditor.tsx                          picker integration and create-return link
  features/work/
    WorkStagePage.tsx                         unchanged kitchen projection assertion
  features/print/
    WorkstationCard.tsx                       unchanged kitchen projection assertion
dev/
  cookbookSotPlugin.ts                        GET-only isolated Ingredient Master endpoint
tests/
  cookbook-ingredient-selection.spec.ts       isolated picker/save/reload/print flow
  ingredient-replacement.spec.ts              isolated selected-only draft creation flow
```

The GET-only prototype endpoint reads a canonical Ingredient Master fixture/artifact supplied by the isolated test vault. It has no PUT route. Ingredient creation and real Ingredient Master publication remain owned by the later Ingredient Master UI/persistence plan; this plan only provides a create-return link and a safe “not available yet” state when that route is absent.

---

## Acceptance Coverage

| Design acceptance | Executable evidence |
|---:|---|
| 1–3 one selection, generic and branded choices | Tasks 1, 4, 6 |
| 4 multiple purchase mappings do not change recipe identity | Tasks 1, 5 |
| 5 price/supplier/package update changes no recipe/print bytes | Tasks 5, 6 |
| 6 selected-only replacement impact | Tasks 7–9 |
| 7 draft revisions preserve approved history | Tasks 7–9 |
| 8 fail-closed identity/conversion/cost | Tasks 3, 5, 9 |
| 9 kitchen Work/print exclusion | Tasks 5, 6, 9 |
| 10 inactive historical readability/new-selection block | Tasks 1, 3, 7 |
| 11 no production/Stock writes | Task 0 and Task 9 safety receipts |
| 12 V4/V5 unchanged | Task 0 and Task 9 safety receipts |

---

### Task 0: Lock the Artifact and Network Safety Boundary

**Files:**
- Modify: `scripts/prepare-cookbook-v6-test-vault.mjs`
- Modify: `tests/no-production-network.spec.ts`
- Test: `dev/cookbookSotPlugin.test.ts`
- Reference: `Operations/CookBook/sot/v4-2026-08-05/SHA256SUMS.txt`
- Reference: `Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json`
- Reference: `Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json`

**Interfaces:**
- Consumes: current isolated V6 vault-preparation contract
- Produces: an isolated `ingredient-master.json` fixture path plus before/after safety receipts; no real-vault write path

- [ ] **Step 1: Record immutable before-test receipts**

Run from `webapp-prototype/cookbook-module-v1`:

```bash
shasum -a 256 "$HOME/tt3p/vault/nntn/Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json"
shasum -a 256 "$HOME/tt3p/vault/nntn/Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json"
(cd "$HOME/tt3p/vault/nntn/Operations/CookBook/sot/v4-2026-08-05" && shasum -a 256 -c SHA256SUMS.txt)
```

Expected: V4 reports five `OK` lines. Save the two real-artifact hashes in the execution ledger, not in product code.

- [ ] **Step 2: Write the failing network-boundary assertion**

Extend `tests/no-production-network.spec.ts` so the allowlist includes only the local endpoint and rejects Stock/Supabase traffic:

```ts
expect(requests.filter((url) => url.includes("/__cookbook/ingredient-master"))).toHaveLength(1);
expect(requests.some((url) => /supabase|stock|postgrest/iu.test(url))).toBe(false);
```

- [ ] **Step 3: Run the focused test and confirm RED**

Run:

```bash
npx playwright test tests/no-production-network.spec.ts
```

Expected: FAIL because the Ingredient Master request does not exist yet.

- [ ] **Step 4: Extend only the isolated vault builder**

Add a deterministic canonical fixture copied into `node_modules/.cache/cookbook-v6-e2e-vault/Operations/CookBook/ingredients/ingredient-master.json`. The fixture must contain at least:

```json
{
  "ingredients": [
    { "ingredientId": "ing-water", "primaryName": "น้ำ", "status": "active" },
    { "ingredientId": "ing-oyster-sauce", "primaryName": "ซอสหอยนางรม", "status": "active" }
  ],
  "specifications": [
    { "specificationId": "spec-water-generic", "ingredientId": "ing-water", "label": "น้ำเปล่า", "status": "active", "approvalState": "approved" },
    { "specificationId": "spec-oyster-mae-krua", "ingredientId": "ing-oyster-sauce", "label": "ซอสหอยนางรม แม่ครัว", "status": "active", "approvalState": "approved" },
    { "specificationId": "spec-oyster-gold-label", "ingredientId": "ing-oyster-sauce", "label": "ซอสหอยนางรม ตราฉลากทอง", "status": "active", "approvalState": "approved" }
  ]
}
```

Build it through `serializeIngredientMaster(makeIngredientMasterSnapshot(...))`; do not hand-serialize noncanonical JSON and do not copy it into the real vault.

- [ ] **Step 5: Prove the preparation script is isolated and repeatable**

Run twice:

```bash
npm run test:prepare:v6-local
shasum -a 256 node_modules/.cache/cookbook-v6-e2e-vault/Operations/CookBook/ingredients/ingredient-master.json
npm run test:prepare:v6-local
shasum -a 256 node_modules/.cache/cookbook-v6-e2e-vault/Operations/CookBook/ingredients/ingredient-master.json
```

Expected: both fixture hashes are identical; real V4/V5/V6 receipts remain unchanged.

- [ ] **Step 6: Commit only the safety fixture/gate changes**

```bash
/opt/homebrew/bin/git add scripts/prepare-cookbook-v6-test-vault.mjs tests/no-production-network.spec.ts dev/cookbookSotPlugin.test.ts
/opt/homebrew/bin/git commit -m "test(cookbook): isolate ingredient specification fixtures"
```

---

### Task 1: Expose a Selectable Ingredient Specification Catalog

**Files:**
- Create: `src/domain/ingredients/ingredientSpecificationCatalog.ts`
- Create: `src/domain/ingredients/ingredientSpecificationCatalog.test.ts`
- Create: `src/data/ingredients/IngredientMasterClient.ts`
- Create: `src/data/ingredients/HttpIngredientMasterClient.ts`
- Create: `src/data/ingredients/HttpIngredientMasterClient.test.ts`
- Modify: `dev/cookbookSotPlugin.ts`
- Modify: `dev/cookbookSotPlugin.test.ts`

**Interfaces:**
- Produces: `listSelectableSpecifications(snapshot, query): SelectableIngredientSpecification[]`
- Produces: `findSelectableSpecification(snapshot, specificationId): SelectableIngredientSpecification | null`
- Produces: `IngredientMasterClient.load(): Promise<{ snapshot: IngredientMasterSnapshot; revision: string }>`
- Endpoint: `GET /__cookbook/ingredient-master`; all non-GET methods return `405`

- [ ] **Step 1: Write failing catalog tests**

```ts
test("returns only active approved specifications and keeps generic and brands distinct", () => {
  const result = listSelectableSpecifications(snapshot, "ซอสหอย");
  expect(result.map(({ specificationId, label }) => ({ specificationId, label }))).toEqual([
    { specificationId: "spec-oyster-gold-label", label: "ซอสหอยนางรม ตราฉลากทอง" },
    { specificationId: "spec-oyster-mae-krua", label: "ซอสหอยนางรม แม่ครัว" },
  ]);
  expect(listSelectableSpecifications(snapshot, "น้ำเปล่า")[0]?.specificationId)
    .toBe("spec-water-generic");
});

test("does not return pending, rejected or inactive specifications", () => {
  expect(listSelectableSpecifications(snapshot, "").every((item) =>
    item.status === "active" && item.approvalState === "approved")).toBe(true);
});
```

- [ ] **Step 2: Run the catalog test and confirm RED**

Run:

```bash
npx vitest run src/domain/ingredients/ingredientSpecificationCatalog.test.ts
```

Expected: FAIL because the catalog module is absent.

- [ ] **Step 3: Implement the pure query**

```ts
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
    if (ingredient?.status !== "active" || specification.status !== "active" || specification.approvalState !== "approved") return [];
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
```

- [ ] **Step 4: Write failing HTTP client tests**

Cover valid canonical data, `404 INGREDIENT_MASTER_NOT_FOUND`, malformed JSON, invalid snapshot and network failure. Assert the exact endpoint and `cache: "no-store"`.

- [ ] **Step 5: Implement the browser client and GET-only endpoint**

Use the existing `parseIngredientMaster` boundary. The dev middleware must resolve one exact path below the configured isolated vault and must not create a directory or file:

```ts
export const INGREDIENT_MASTER_ENDPOINT = "/__cookbook/ingredient-master";

export interface IngredientMasterClient {
  load(): Promise<{ snapshot: IngredientMasterSnapshot; revision: string }>;
}
```

Use SHA-256 of canonical bytes as `revision`. Reject symlinks, traversal and any method other than `GET`.

- [ ] **Step 6: Run focused tests**

```bash
npx vitest run src/domain/ingredients/ingredientSpecificationCatalog.test.ts src/data/ingredients/HttpIngredientMasterClient.test.ts dev/cookbookSotPlugin.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
/opt/homebrew/bin/git add src/domain/ingredients/ingredientSpecificationCatalog.ts src/domain/ingredients/ingredientSpecificationCatalog.test.ts src/data/ingredients/IngredientMasterClient.ts src/data/ingredients/HttpIngredientMasterClient.ts src/data/ingredients/HttpIngredientMasterClient.test.ts dev/cookbookSotPlugin.ts dev/cookbookSotPlugin.test.ts
/opt/homebrew/bin/git commit -m "feat(cookbook): expose approved ingredient specifications"
```

---

### Task 2: Persist One Specification Identity on Each Direct V6 Line

**Files:**
- Modify: `src/domain/cookbookV6/types.ts`
- Modify: `src/domain/cookbookV6/parseCookbookV6.ts`
- Modify: `src/domain/cookbookV6/parseCookbookV6.test.ts`
- Modify: `src/domain/cookbookV6/editCookbookV6.ts`
- Modify: `src/domain/cookbookV6/editCookbookV6.test.ts`
- Modify: `src/domain/cookbookV6/migrateV5ToV6.ts`
- Modify: `src/domain/cookbookV6/migrateV5ToV6.test.ts`
- Modify: `src/test/ingredientBuilders.ts`

**Interfaces:**
- Produces: `CookbookV6IngredientLine.ingredientSpecificationId: string | null`
- Produces: edit `{ type: "ingredient-specification-select"; recipeId; lineId; specificationId; displayLabel }`
- Maintains: schema version `6.0.0` during the prototype; missing legacy field parses as `null` and canonical save writes it explicitly

- [ ] **Step 1: Write failing parser and round-trip tests**

```ts
test("parses and preserves a selected specification", () => {
  const document = makeCookbookV6Document();
  document.recipes[0]!.ingredients[0]!.ingredientSpecificationId = "spec-oyster-mae-krua";
  expect(parseCookbookV6(document).recipes[0]!.ingredients[0]!.ingredientSpecificationId)
    .toBe("spec-oyster-mae-krua");
});

test("treats a pre-field V6 draft as an unlinked draft without inventing identity", () => {
  const legacy = makeCookbookV6Document() as unknown as Record<string, unknown>;
  delete ((legacy.recipes as Array<{ ingredients: Array<Record<string, unknown>> }>)[0]!.ingredients[0]!.ingredientSpecificationId);
  expect(parseCookbookV6(legacy).recipes[0]!.ingredients[0]!.ingredientSpecificationId).toBeNull();
});
```

- [ ] **Step 2: Run the focused parser test and confirm RED**

```bash
npx vitest run src/domain/cookbookV6/parseCookbookV6.test.ts
```

Expected: FAIL because the property is not defined.

- [ ] **Step 3: Extend the line type and parser**

```ts
export interface CookbookV6IngredientLine {
  // existing fields remain in existing order
  ingredientSpecificationId: string | null;
}
```

Parse with `nullableString(value.ingredientSpecificationId ?? null)`. Migration from V5 must set `null`; it must not map legacy `ingredientId` automatically.

- [ ] **Step 4: Write failing edit tests for direct/component exclusivity**

```ts
test("selects one specification and snapshots its kitchen label", () => {
  const edited = applyCookbookV6Edits(makeDocument(), [{
    type: "ingredient-specification-select",
    recipeId: "RCP-026",
    lineId: "egg",
    specificationId: "spec-egg-size-2",
    displayLabel: "ไข่ไก่ เบอร์ 2",
  }]);
  expect(edited.recipes[0]!.ingredients[0]).toMatchObject({
    kind: "ingredient",
    name: "ไข่ไก่ เบอร์ 2",
    ingredientSpecificationId: "spec-egg-size-2",
    componentRecipeId: null,
  });
});

test("rejects specification selection on a component line", () => {
  expect(() => applyCookbookV6Edits(componentDocument, [selection]))
    .toThrow("INVALID_INGREDIENT_IDENTITY_STATE");
});
```

- [ ] **Step 5: Implement the explicit edit**

Add the edit union member and enforce:

```ts
if (line.kind !== "ingredient" || line.componentRecipeId !== null) {
  fail("INVALID_INGREDIENT_IDENTITY_STATE");
}
line.ingredientSpecificationId = edit.specificationId;
line.name = edit.displayLabel;
line.ingredientId = null;
```

When changing a line to `prepared_recipe`, clear `ingredientSpecificationId`; when changing it back to `ingredient`, clear `componentRecipeId` but do not invent a specification.

- [ ] **Step 6: Run all V6 domain tests**

```bash
npx vitest run src/domain/cookbookV6
```

Expected: PASS and all fixtures explicitly include `ingredientSpecificationId: null` or the selected ID.

- [ ] **Step 7: Commit**

```bash
/opt/homebrew/bin/git add src/domain/cookbookV6/types.ts src/domain/cookbookV6/parseCookbookV6.ts src/domain/cookbookV6/parseCookbookV6.test.ts src/domain/cookbookV6/editCookbookV6.ts src/domain/cookbookV6/editCookbookV6.test.ts src/domain/cookbookV6/migrateV5ToV6.ts src/domain/cookbookV6/migrateV5ToV6.test.ts src/test/ingredientBuilders.ts
/opt/homebrew/bin/git commit -m "feat(cookbook): persist recipe ingredient specifications"
```

---

### Task 3: Add a Fail-closed Culinary Approval Gate

**Files:**
- Create: `src/domain/cookbookV6/recipeApproval.ts`
- Create: `src/domain/cookbookV6/recipeApproval.test.ts`
- Modify: `src/domain/cookbookV6/projectCookbookV6.ts`
- Modify: `src/domain/cookbookV6/projectCookbookV6.test.ts`

**Interfaces:**
- Produces: `evaluateRecipeApproval(recipe, ingredientMaster): RecipeApprovalResult`
- Result: `{ approvable: boolean; issues: RecipeApprovalIssue[] }`
- Issue codes: `MISSING_INGREDIENT_SPECIFICATION`, `UNKNOWN_INGREDIENT_SPECIFICATION`, `UNAPPROVED_INGREDIENT_SPECIFICATION`, `INACTIVE_INGREDIENT_SPECIFICATION`, `INVALID_INGREDIENT_IDENTITY_STATE`

- [ ] **Step 1: Write the failing approval matrix**

```ts
test.each([
  [null, "MISSING_INGREDIENT_SPECIFICATION"],
  ["spec-missing", "UNKNOWN_INGREDIENT_SPECIFICATION"],
  ["spec-pending", "UNAPPROVED_INGREDIENT_SPECIFICATION"],
  ["spec-inactive", "INACTIVE_INGREDIENT_SPECIFICATION"],
])("fails closed for %s", (specificationId, code) => {
  const recipe = makeRecipeWithDirectLine(specificationId);
  expect(evaluateRecipeApproval(recipe, ingredientMaster)).toEqual({
    approvable: false,
    issues: [expect.objectContaining({ code, recipeId: recipe.recipeId, lineId: "line-1" })],
  });
});

test("does not require a specification on component lines", () => {
  expect(evaluateRecipeApproval(componentRecipe, ingredientMaster)).toEqual({ approvable: true, issues: [] });
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx vitest run src/domain/cookbookV6/recipeApproval.test.ts
```

Expected: FAIL because the evaluator is absent.

- [ ] **Step 3: Implement one pure evaluator**

The evaluator reads only active lines. It validates the selected specification against Ingredient Master and sorts issues by `recipeId`, `lineId`, `code`. It never changes `reviewState` and never backfills IDs.

- [ ] **Step 4: Integrate readiness without marking every historical recipe ready**

Change `projectCookbookV6` to accept an optional Ingredient Master snapshot:

```ts
export function projectCookbookV6(
  document: CookbookV6Document,
  mediaSnapshot: CookbookSnapshot,
  ingredientMaster: IngredientMasterSnapshot | null = null,
): CookbookV6Projection
```

If a master is present, a recipe with approval issues is draft. If it is absent, preserve current readiness rather than guessing approval.

- [ ] **Step 5: Run focused tests**

```bash
npx vitest run src/domain/cookbookV6/recipeApproval.test.ts src/domain/cookbookV6/projectCookbookV6.test.ts
```

Expected: PASS, including a regression that pending cost evidence does not block culinary approval.

- [ ] **Step 6: Commit**

```bash
/opt/homebrew/bin/git add src/domain/cookbookV6/recipeApproval.ts src/domain/cookbookV6/recipeApproval.test.ts src/domain/cookbookV6/projectCookbookV6.ts src/domain/cookbookV6/projectCookbookV6.test.ts
/opt/homebrew/bin/git commit -m "feat(cookbook): gate recipe approval on culinary identity"
```

---

### Task 4: Replace the Free-text Direct Ingredient Field with One Picker

**Files:**
- Create: `src/features/ingredients/IngredientMasterProvider.tsx`
- Create: `src/features/ingredients/IngredientMasterProvider.test.tsx`
- Create: `src/features/ingredients/IngredientSpecificationPicker.tsx`
- Create: `src/features/ingredients/IngredientSpecificationPicker.test.tsx`
- Create: `src/features/ingredients/IngredientCreateUnavailablePage.tsx`
- Create: `src/features/ingredients/IngredientCreateUnavailablePage.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `src/features/cookbook/CookbookDocumentProvider.tsx`
- Modify: `src/features/cookbook/CookbookDocumentProvider.test.tsx`
- Modify: `src/features/recipe/RecipeEditor.tsx`
- Modify: `src/features/recipe/RecipeEditor.test.tsx`
- Modify: `src/features/recipe/recipe-editor.css`

**Interfaces:**
- Produces: `useIngredientMaster(): { snapshot; revision; state }`
- Produces: `<IngredientSpecificationPicker value onSelect createHref disabled />`
- Consumes: Task 1 catalog query and Task 2 selection edit

- [ ] **Step 1: Write failing picker interaction tests**

```tsx
test("selects Mae Krua once and exposes no second Food Cost control", async () => {
  renderPicker();
  await user.type(screen.getByRole("combobox", { name: "วัตถุดิบ" }), "ซอสหอย");
  await user.click(screen.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/ }));
  expect(onSelect).toHaveBeenCalledWith({
    specificationId: "spec-oyster-mae-krua",
    displayLabel: "ซอสหอยนางรม แม่ครัว",
  });
  expect(screen.queryByText(/เชื่อม.*ต้นทุน|cost/iu)).not.toBeInTheDocument();
});

test("offers create-return without manufacturing a match", async () => {
  renderPicker();
  await user.type(screen.getByRole("combobox", { name: "วัตถุดิบ" }), "ยี่ห้อที่ไม่มี");
  expect(screen.getByRole("link", { name: "เพิ่มในทะเบียนวัตถุดิบ" }))
    .toHaveAttribute("href", expect.stringContaining("returnTo="));
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx vitest run src/features/ingredients/IngredientSpecificationPicker.test.tsx
```

Expected: FAIL because the component is absent.

- [ ] **Step 3: Implement the accessible picker**

Use native combobox/listbox semantics, visible selected label and plain Thai states:

```tsx
<label htmlFor={inputId}>วัตถุดิบ</label>
<input id={inputId} role="combobox" aria-expanded={open} aria-controls={listId} />
<ul id={listId} role="listbox">
  {results.map((item) => (
    <li key={item.specificationId} role="option" aria-selected={item.specificationId === value}>
      <button type="button" onClick={() => onSelect({
        specificationId: item.specificationId,
        displayLabel: item.label,
      })}>
        <strong>{item.label}</strong><span>{item.ingredientName}</span>
      </button>
    </li>
  ))}
</ul>
```

Secondary attributes may distinguish results; do not show price, supplier or package as the selected value.

- [ ] **Step 4: Integrate the provider in `App`**

Add optional injection for tests and a default `HttpIngredientMasterClient`. Nest `IngredientMasterProvider` outside `CookbookDocumentBoundary`; pass the loaded snapshot or `null` into `CookbookDocumentProvider`, which calls Task 3's `projectCookbookV6(document, mediaSnapshot, ingredientMaster)`. Loading or missing-master states must keep current recipes readable and show `ทะเบียนวัตถุดิบยังไม่พร้อม` in the editor instead of silently falling back to name matching.

- [ ] **Step 5: Integrate direct and component line modes in Recipe Editor**

For `kind === "ingredient"`, render the picker and amount/unit fields. For `kind === "prepared_recipe"`, retain the existing Component Recipe selector. Selecting a specification updates both the ID and label; typing alone does not.

Do not remove the create-return link. Its target is `/ingredients/new?returnTo=<encoded current hash route>&lineId=<encoded line id>`. Add `IngredientCreateUnavailablePage` and the exact route `/ingredients/new`. It validates that `returnTo` starts with `/recipes/` and ends with `/edit`; invalid input falls back to `/recipes?mode=manage`. The page says `การเพิ่มทะเบียนวัตถุดิบยังไม่เปิดใช้` and provides one `กลับไปแก้สูตร` link. It creates no Ingredient Master record.

- [ ] **Step 6: Add editor validation tests**

Cover:

```ts
expect(savedLine).toMatchObject({
  name: "ซอสหอยนางรม แม่ครัว",
  ingredientSpecificationId: "spec-oyster-mae-krua",
  componentRecipeId: null,
});
```

Also prove draft save with `ingredientSpecificationId: null`, branded choices remain separate, inactive specs cannot be newly selected, and no second cost-link control exists.

- [ ] **Step 7: Run the focused component tests**

```bash
npx vitest run src/features/ingredients src/features/recipe/RecipeEditor.test.tsx src/features/cookbook/CookbookDocumentProvider.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
/opt/homebrew/bin/git add src/features/ingredients src/app/App.tsx src/app/router.tsx src/app/router.test.tsx src/features/cookbook/CookbookDocumentProvider.tsx src/features/cookbook/CookbookDocumentProvider.test.tsx src/features/recipe/RecipeEditor.tsx src/features/recipe/RecipeEditor.test.tsx src/features/recipe/recipe-editor.css
/opt/homebrew/bin/git commit -m "feat(cookbook): select culinary ingredient specifications"
```

---

### Task 5: Project the Same Identity into Food Cost without Leaking It into Kitchen Documents

**Files:**
- Create: `src/domain/ingredients/foodCostIdentityProjection.ts`
- Create: `src/domain/ingredients/foodCostIdentityProjection.test.ts`
- Modify: `src/domain/cookbookV6/projectCookbookV6.ts`
- Modify: `src/domain/cookbookV6/projectCookbookV6.test.ts`
- Modify: `src/domain/cookbook/types.ts`
- Modify: `src/features/work/WorkStagePage.test.tsx`
- Modify: `src/features/print/WorkstationCard.test.tsx`

**Interfaces:**
- Produces: `projectRecipeLineCostIdentity(line, master, snapshotAt): RecipeLineCostIdentityResult`
- Result states: `ready`, `missing-specification`, `missing-cost-observation`, `missing-conversion`, `missing-yield-evidence`
- Kitchen `IngredientLine` gains no supplier, pack, price, mapping or alternative field

- [ ] **Step 1: Write failing cost-identity tests**

```ts
test("uses the recipe-selected specification and latest eligible approved observation", () => {
  expect(projectRecipeLineCostIdentity(line("spec-oyster-mae-krua"), master, "2026-08-12T00:00:00.000Z"))
    .toMatchObject({ state: "ready", specificationId: "spec-oyster-mae-krua", observationId: "cost-mae-krua-2026-08" });
});

test.each([
  [null, "missing-specification"],
  ["spec-no-price", "missing-cost-observation"],
  ["spec-no-conversion", "missing-conversion"],
  ["spec-no-yield", "missing-yield-evidence"],
])("fails closed for %s", (specificationId, state) => {
  expect(projectRecipeLineCostIdentity(line(specificationId), master, snapshotAt).state).toBe(state);
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx vitest run src/domain/ingredients/foodCostIdentityProjection.test.ts
```

Expected: FAIL because the projection is absent.

- [ ] **Step 3: Implement the identity-only Food Cost seam**

Use `selectEffectiveObservation` and `validateYieldEvidence`. Return evidence IDs and the selected specification; do not calculate total recipe cost in this task. Multiple mappings/observations under one specification are allowed and never change `line.ingredientSpecificationId`.

- [ ] **Step 4: Preserve the kitchen label snapshot in V6 projection**

`projectCookbookV6` continues to project `line.name` as `itemName`. It must not look up the current Ingredient Master label for kitchen Work/print because historical approved revisions retain their snapshot label.

- [ ] **Step 5: Add negative kitchen projection assertions**

```ts
const text = screen.getByRole("article", { name: /ซอสยากินิกุ/ }).textContent ?? "";
expect(text).toContain("ซอสหอยนางรม แม่ครัว");
expect(text).not.toMatch(/supplier|sku|pack|ราคา|65 บาท|แกลลอน|cost basis/iu);
```

Also assert serializing the Kitchen `IngredientLine` contains no `ingredientSpecificationId`; that ID belongs to costing/editor projections, not the printed operator model.

- [ ] **Step 6: Prove package/price changes do not change recipe or print bytes**

Clone Ingredient Master, append a new approved `CostObservation` and a second approved mapping, render the same `WorkstationCard` before and after with Testing Library, then assert:

```ts
expect(recipeAfter).toEqual(recipeBefore);
const before = render(<WorkstationCard page={page} media={media} previewMode="approved" readiness="ready" />)
  .container.innerHTML;
cleanup();
const after = render(<WorkstationCard page={page} media={media} previewMode="approved" readiness="ready" />)
  .container.innerHTML;
expect(after).toBe(before);
expect(projectRecipeLineCostIdentity(line, changedMaster, laterDate)).not.toEqual(costBefore);
```

- [ ] **Step 7: Run focused tests**

```bash
npx vitest run src/domain/ingredients/foodCostIdentityProjection.test.ts src/domain/cookbookV6/projectCookbookV6.test.ts src/features/work/WorkStagePage.test.tsx src/features/print/WorkstationCard.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
/opt/homebrew/bin/git add src/domain/ingredients/foodCostIdentityProjection.ts src/domain/ingredients/foodCostIdentityProjection.test.ts src/domain/cookbookV6/projectCookbookV6.ts src/domain/cookbookV6/projectCookbookV6.test.ts src/domain/cookbook/types.ts src/features/work/WorkStagePage.test.tsx src/features/print/WorkstationCard.test.tsx
/opt/homebrew/bin/git commit -m "feat(cookbook): project recipe costing identity safely"
```

---

### Task 6: Prove the Selection Vertical Slice in an Isolated Browser

**Files:**
- Create: `tests/cookbook-ingredient-selection.spec.ts`
- Modify: `playwright.v6.local.config.ts`
- Modify: `tests/media-print.spec.ts`
- Modify: `tests/no-production-network.spec.ts`

**Interfaces:**
- Consumes: Tasks 0–5
- Produces: actual-App evidence for picker → V6 save → reload → Work → print; no real artifact mutation

- [ ] **Step 1: Write the failing isolated E2E**

```ts
test("selects one culinary specification and persists it without a cost-link step", async ({ page }) => {
  await page.goto("/#/recipes/RCP-011/edit");
  const row = page.getByRole("group", { name: /แถววัตถุดิบ รายการ 1/ });
  await row.getByRole("combobox", { name: "วัตถุดิบ" }).fill("ซอสหอย");
  await row.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/ }).click();
  await page.getByRole("button", { name: "บันทึกสูตร" }).click();
  await page.reload();
  await expect(row.getByRole("combobox", { name: "วัตถุดิบ" }))
    .toHaveValue("ซอสหอยนางรม แม่ครัว");
  await expect(page.getByText(/เชื่อม.*ต้นทุน|cost/iu)).toHaveCount(0);
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx playwright test --config playwright.v6.local.config.ts tests/cookbook-ingredient-selection.spec.ts
```

Expected: FAIL before the integration is complete.

- [ ] **Step 3: Extend the E2E through Work and print**

Assert the saved label, amount and unit appear in Work and A5 print; supplier, package, price, mapping, alternatives and `cost_basis_text` do not. Assert one DOM sheet maps to one A5 MediaBox and no sheet clips.

- [ ] **Step 4: Add missing-master recovery coverage**

Run the app against an isolated vault without `ingredient-master.json`. Existing recipes remain readable; editor shows `ทะเบียนวัตถุดิบยังไม่พร้อม`; save does not erase current IDs or labels.

- [ ] **Step 5: Run the Slice A sequential gate**

```bash
npx vitest run src/domain/ingredients src/domain/cookbookV6 src/features/ingredients src/features/recipe/RecipeEditor.test.tsx src/features/work/WorkStagePage.test.tsx src/features/print/WorkstationCard.test.tsx
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npx playwright test tests/media-print.spec.ts
npm run test:e2e
npm run test:e2e:v6
```

Expected: all commands exit `0`. Stop at the first failure and fix before continuing.

- [ ] **Step 6: Recheck real data safety**

Repeat Task 0’s V4/V5/V6 receipt commands. Expected: byte-identical to the before-test receipts.

- [ ] **Step 7: Commit**

```bash
/opt/homebrew/bin/git add tests/cookbook-ingredient-selection.spec.ts playwright.v6.local.config.ts tests/media-print.spec.ts tests/no-production-network.spec.ts
/opt/homebrew/bin/git commit -m "test(cookbook): verify ingredient selection vertical slice"
```

---

### Task 7: Add a Separate Recipe Revision Ledger and Pure Replacement Analysis

**Files:**
- Create: `src/domain/ingredients/recipeRevisionLedger.ts`
- Create: `src/domain/ingredients/recipeRevisionLedger.test.ts`
- Create: `src/domain/ingredients/ingredientReplacement.ts`
- Create: `src/domain/ingredients/ingredientReplacement.test.ts`
- Create: `src/data/revisions/RecipeRevisionStore.ts`
- Create: `src/data/revisions/InMemoryRecipeRevisionStore.ts`
- Create: `src/data/revisions/InMemoryRecipeRevisionStore.test.ts`

**Interfaces:**
- Produces: `RecipeRevisionRecord`
- Produces: `materializeCurrentRevisionLedger(document, ingredientMaster, cookbookBaseSha256, createdAt): RecipeRevisionLedger`
- Produces: `analyzeIngredientReplacement(document, master, oldSpecificationId, newSpecificationId): IngredientReplacementImpact`
- Produces: `createReplacementDrafts(ledger, impact, selectedRecipeIds, createdAt): RecipeRevisionRecord[]`
- Produces: CAS store `read()` / `compareAndSwap()`

- [ ] **Step 1: Define the failing revision-history tests**

```ts
export interface RecipeRevisionRecord {
  revisionId: string;
  recipeId: string;
  revisionNumber: number;
  status: "approved" | "draft" | "superseded";
  createdAt: string;
  reason: "current-v6-baseline" | "ingredient-specification-replacement";
  parentRevisionId: string | null;
  snapshot: CookbookV6Recipe;
}

export interface RecipeRevisionLedger {
  schemaVersion: "1.0.0";
  generatedAt: string;
  records: RecipeRevisionRecord[];
}

export function materializeCurrentRevisionLedger(
  document: CookbookV6Document,
  ingredientMaster: IngredientMasterSnapshot,
  cookbookBaseSha256: string,
  createdAt: string,
): RecipeRevisionLedger;

export function createReplacementDrafts(
  ledger: RecipeRevisionLedger,
  impact: IngredientReplacementImpact,
  selectedRecipeIds: readonly string[],
  createdAt: string,
): RecipeRevisionRecord[];

test("creates selected drafts and preserves approved source revisions", () => {
  const baseline = materializeCurrentRevisionLedger(document, master, cookbookBaseSha256, createdAt);
  const approvedBefore = structuredClone(baseline.records);
  const drafts = createReplacementDrafts(baseline, impact, ["RCP-101"], createdAt);
  expect(drafts).toHaveLength(1);
  expect(drafts[0]).toMatchObject({ recipeId: "RCP-101", status: "draft", parentRevisionId: "rev-RCP-101-3" });
  expect(drafts[0]!.snapshot.ingredients.find(({ lineId }) => lineId === "sauce"))
    .toMatchObject({ ingredientSpecificationId: "spec-oyster-gold-label", name: "ซอสหอยนางรม ตราฉลากทอง" });
  expect(baseline.records).toEqual(approvedBefore);
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx vitest run src/domain/ingredients/recipeRevisionLedger.test.ts src/domain/ingredients/ingredientReplacement.test.ts
```

Expected: FAIL because the modules are absent.

- [ ] **Step 3: Implement deterministic impact analysis**

`materializeCurrentRevisionLedger` creates deterministic immutable baseline records from the current V6 bytes using revision IDs `current:<cookbookBaseSha256>:<encoded recipeId>`. A baseline is `approved` only when its culinary approval gate passes and `reviewState` contains `confirmed`; every other current record is `draft` and cannot be the source of an ingredient-replacement draft. The function changes no V6 bytes and exists so the future real migration can publish explicit baseline receipts rather than pretending the current V6 array already contains revision history.

The impact includes every active direct line using the old specification whose current baseline is approved:

```ts
export interface IngredientReplacementImpactLine {
  recipeId: string;
  recipeName: string;
  recipeKind: CookbookV6Recipe["kind"];
  lineId: string;
  amountText: string;
  unitText: string;
  oldSpecificationId: string;
  newSpecificationId: string;
  compatibility: "same-unit" | "conversion-evidence-present" | "missing-conversion-evidence";
}
```

Sort by recipe name, recipe ID and line ID. Never infer compatibility from matching labels.

- [ ] **Step 4: Implement selected-only draft creation**

Require every selected recipe ID to be in the impact. One recipe with multiple affected lines creates one draft and replaces all affected lines in that recipe. Unselected recipes and current V6 document remain byte-identical. The draft snapshot label is the new specification label. Append both any missing deterministic baseline records and the selected drafts to the next ledger value in memory, then publish them together through one later CAS; never publish a baseline without its requested draft batch.

- [ ] **Step 5: Write and implement CAS store tests**

Prove monotonic opaque revisions, clone-on-read, stale writer rejection with `STALE_RECIPE_REVISION_LEDGER`, and no mutation after failure.

- [ ] **Step 6: Run focused tests**

```bash
npx vitest run src/domain/ingredients/recipeRevisionLedger.test.ts src/domain/ingredients/ingredientReplacement.test.ts src/data/revisions/InMemoryRecipeRevisionStore.test.ts
```

Expected: PASS, including inactive old-spec historical readability and inactive/pending new-spec rejection.

- [ ] **Step 7: Commit**

```bash
/opt/homebrew/bin/git add src/domain/ingredients/recipeRevisionLedger.ts src/domain/ingredients/recipeRevisionLedger.test.ts src/domain/ingredients/ingredientReplacement.ts src/domain/ingredients/ingredientReplacement.test.ts src/data/revisions/RecipeRevisionStore.ts src/data/revisions/InMemoryRecipeRevisionStore.ts src/data/revisions/InMemoryRecipeRevisionStore.test.ts
/opt/homebrew/bin/git commit -m "feat(cookbook): model reviewed ingredient replacements"
```

---

### Task 8: Commit Replacement Drafts Atomically and Add the Owner Impact Screen

**Files:**
- Create: `src/data/revisions/IngredientReplacementTransaction.ts`
- Create: `src/data/revisions/IngredientReplacementTransaction.test.ts`
- Create: `src/data/revisions/HttpRecipeRevisionStore.ts`
- Create: `src/data/revisions/HttpRecipeRevisionStore.test.ts`
- Create: `src/features/ingredients/IngredientReplacementPage.tsx`
- Create: `src/features/ingredients/IngredientReplacementPage.test.tsx`
- Create: `src/features/ingredients/ingredient-replacement.css`
- Modify: `src/app/router.tsx`
- Create: `src/features/revisions/RecipeRevisionProvider.tsx`
- Create: `src/features/revisions/RecipeRevisionProvider.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `dev/cookbookSotPlugin.ts`
- Modify: `dev/cookbookSotPlugin.test.ts`

**Interfaces:**
- Produces: `executeIngredientReplacement(input, stores): Promise<ReplacementReceipt>`
- Produces: `HttpRecipeRevisionStore` implementing the Task 7 CAS interface
- Produces: `useRecipeRevisions(): { ledger; revision; state; store; reload }`
- Endpoint: `GET/PUT /__cookbook/recipe-revisions`; no POST, PATCH or DELETE
- Route: `/ingredients/replace`
- Consumes: Task 7 impact and drafts

```ts
export interface IngredientReplacementTransactionStores {
  cookbook: { read(): Promise<{ document: CookbookV6Document; revision: string }> };
  ingredientMaster: { read(): Promise<{ snapshot: IngredientMasterSnapshot; revision: string }> };
  recipeRevisions: RecipeRevisionStore;
}

export interface IngredientReplacementTransactionInput {
  oldSpecificationId: string;
  newSpecificationId: string;
  selectedRecipeIds: readonly string[];
  cookbookBaseSha256: string;
  ingredientMasterRevision: string;
  revisionLedgerRevision: string | null;
  createdAt: string;
}
```

- [ ] **Step 1: Write a failing all-or-nothing transaction test**

```ts
test("publishes no partial draft batch when the revision CAS is stale", async () => {
  const before = await revisionStore.read();
  await expect(executeIngredientReplacement({
    oldSpecificationId: "spec-oyster-mae-krua",
    newSpecificationId: "spec-oyster-gold-label",
    selectedRecipeIds: ["RCP-101", "SRCP-014"],
    cookbookBaseSha256,
    ingredientMasterRevision,
    revisionLedgerRevision: "stale",
    createdAt,
  }, stores)).rejects.toThrow("STALE_REPLACEMENT_TRANSACTION");
  expect(await revisionStore.read()).toEqual(before);
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx vitest run src/data/revisions/IngredientReplacementTransaction.test.ts
```

Expected: FAIL because the transaction is absent.

- [ ] **Step 3: Implement one owned transaction boundary**

The transaction re-reads Cookbook base SHA, Ingredient Master revision and revision-ledger revision; recomputes impact; validates the selected new specification; creates the whole draft batch in memory; then performs one ledger CAS. It must not write V6 or Ingredient Master.

Return:

```ts
export interface ReplacementReceipt {
  oldSpecificationId: string;
  newSpecificationId: string;
  createdRevisionIds: string[];
  untouchedRecipeIds: string[];
  ledgerRevision: string;
}
```

- [ ] **Step 4: Implement and test isolated revision persistence**

`HttpRecipeRevisionStore` uses:

```ts
export const RECIPE_REVISION_ENDPOINT = "/__cookbook/recipe-revisions";
```

`GET` returns `{ ledger, revision }`. `PUT` requires identical `If-Match` and body `expected_revision`, parses the whole ledger, writes a same-directory `.tmp`, `fsync`s and renames atomically. The target is restricted to `Operations/CookBook/revisions/cookbook-recipe-revisions.json` below the configured isolated vault. Missing GET returns an empty canonical ledger with revision `null`; only PUT may create the exact `revisions/` directory. Any stale precondition returns `409 STALE_RECIPE_REVISION_LEDGER`. Add tests for traversal/symlink rejection, stale writers, write failure cleanup and unsupported methods.

Wrap routes in `RecipeRevisionProvider` in `App`, with optional store injection for tests and default `HttpRecipeRevisionStore`. Extend `CookbookDocumentContextValue` with read-only `baseSha256`; the replacement page consumes `cookbook.document`, `cookbook.baseSha256`, Ingredient Master `snapshot/revision`, and Recipe Revision `ledger/revision/store`. No page imports filesystem or calls the V6 PUT route.

- [ ] **Step 5: Write failing page tests**

Cover old/new specification selection, affected Recipe Masters and Component Recipes, quantity/unit compatibility, missing conversion warning, selected count, default-unchecked behavior and confirmation copy.

```tsx
expect(screen.getByRole("checkbox", { name: /RCP-101/ })).not.toBeChecked();
expect(screen.getByText("ยังไม่ได้เลือกสูตร — ระบบจะไม่แก้สูตรใด"))
  .toBeInTheDocument();
expect(screen.queryByText(/แทนอัตโนมัติ|ถูกที่สุด|มีสต็อก/)).not.toBeInTheDocument();
```

- [ ] **Step 6: Implement the owner impact screen**

Use progressive disclosure:

1. old and new specification selectors;
2. impact summary;
3. affected rows with owner checkboxes;
4. confirmation panel stating that selected recipes receive draft revisions and approved recipes remain unchanged;
5. one primary action `สร้างร่างสูตรที่เลือก`.

Disable the action if no row is selected or any selected row lacks required conversion evidence.

- [ ] **Step 7: Add the route without making it a kitchen-staff primary nav item**

Add `/ingredients/replace`. Link to it from the management section only, labelled `เปลี่ยนวัตถุดิบในสูตร`. Do not introduce role logic or production auth.

- [ ] **Step 8: Run focused tests**

```bash
npx vitest run src/data/revisions/IngredientReplacementTransaction.test.ts src/data/revisions/HttpRecipeRevisionStore.test.ts src/features/ingredients/IngredientReplacementPage.test.tsx src/app/router.test.tsx dev/cookbookSotPlugin.test.ts
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
/opt/homebrew/bin/git add src/data/revisions/IngredientReplacementTransaction.ts src/data/revisions/IngredientReplacementTransaction.test.ts src/data/revisions/HttpRecipeRevisionStore.ts src/data/revisions/HttpRecipeRevisionStore.test.ts src/features/ingredients/IngredientReplacementPage.tsx src/features/ingredients/IngredientReplacementPage.test.tsx src/features/ingredients/ingredient-replacement.css src/features/revisions/RecipeRevisionProvider.tsx src/features/revisions/RecipeRevisionProvider.test.tsx src/app/App.tsx src/app/router.tsx src/app/AppShell.tsx src/app/router.test.tsx src/features/cookbook/CookbookDocumentProvider.tsx src/features/cookbook/CookbookDocumentProvider.test.tsx dev/cookbookSotPlugin.ts dev/cookbookSotPlugin.test.ts
/opt/homebrew/bin/git commit -m "feat(cookbook): review ingredient replacement impact"
```

---

### Task 9: Verify Replacement, Print Safety and Documentation End to End

**Files:**
- Create: `tests/ingredient-replacement.spec.ts`
- Modify: `tests/media-print.spec.ts`
- Modify: `tests/no-production-network.spec.ts`
- Modify: `docs/HANDOFF.md`
- Modify: `docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md`
- Modify: `CHANGELOG.md` if present; otherwise modify `README.md`

**Interfaces:**
- Consumes: Tasks 0–8
- Produces: verified Slice B evidence and an explicit managed-persistence/migration handoff

- [ ] **Step 1: Write the failing selected-only E2E**

```ts
async function selectReplacement(
  page: Page,
  oldLabel: string,
  newLabel: string,
): Promise<void> {
  await page.getByRole("combobox", { name: "วัตถุดิบเดิม" }).selectOption({ label: oldLabel });
  await page.getByRole("combobox", { name: "วัตถุดิบใหม่" }).selectOption({ label: newLabel });
}

async function loadRevisionLedger(page: Page): Promise<unknown> {
  const response = await page.request.get("/__cookbook/recipe-revisions");
  expect(response.ok()).toBe(true);
  return (await response.json() as { ledger: unknown }).ledger;
}

test("creates drafts only for owner-selected affected recipes", async ({ page }) => {
  await page.goto("/#/ingredients/replace");
  await selectReplacement(page, "ซอสหอยนางรม แม่ครัว", "ซอสหอยนางรม ตราฉลากทอง");
  await expect(page.getByRole("checkbox", { name: /RCP-101/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /SRCP-014/ })).toBeVisible();
  await page.getByRole("checkbox", { name: /RCP-101/ }).check();
  await page.getByRole("button", { name: "สร้างร่างสูตรที่เลือก" }).click();
  await expect(page.getByRole("status")).toHaveText(/สร้างร่าง 1 สูตร/);
  const ledger = await loadRevisionLedger(page) as {
    records: Array<{ recipeId: string; status: string; reason: string }>;
  };
  expect(ledger.records).toEqual(expect.arrayContaining([
    expect.objectContaining({ recipeId: "RCP-101", status: "draft", reason: "ingredient-specification-replacement" }),
  ]));
  expect(ledger.records.filter(({ recipeId, status }) => recipeId === "SRCP-014" && status === "draft"))
    .toHaveLength(0);
});
```

- [ ] **Step 2: Run and confirm RED**

```bash
npx playwright test tests/ingredient-replacement.spec.ts
```

Expected: FAIL before the isolated revision adapter is wired into the test app.

- [ ] **Step 3: Complete isolated browser wiring and negative assertions**

Prove:

- approved source revisions remain byte-identical;
- a failed stale transaction writes no draft;
- inactive historical specification remains readable in an existing revision;
- inactive or pending specification is absent from new-selection options;
- price/package change changes Food Cost evidence but not recipe or print bytes;
- Work and print contain the selected culinary label/quantity/unit and exclude supplier/SKU/pack/price/mapping/alternatives/`cost_basis_text`;
- no request reaches Stock, Supabase or production domains.

- [ ] **Step 4: Run the full sequential gate**

```bash
npm run test:ingredients:inputs
npm test
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npx playwright test tests/media-print.spec.ts
npm run test:e2e
npm run test:e2e:local-draft
npm run test:e2e:v6
npx playwright test tests/cookbook-ingredient-selection.spec.ts tests/ingredient-replacement.spec.ts
/opt/homebrew/bin/git diff --check
```

Expected: every command exits `0`; record exact unit/E2E counts and the first failure if any command is red.

- [ ] **Step 5: Recheck immutable real artifacts**

Repeat Task 0’s V4/V5/V6 commands. Expected: V4 5/5 and V5/V6 byte-identical to the before-test receipts.

- [ ] **Step 6: Update durable handoff and roadmap**

Document exactly:

- implemented selection/persistence/approval/cost-identity/print boundaries;
- implemented pure replacement/revision transaction and isolated UI evidence;
- no real Ingredient Master publication or real recipe migration;
- no production adapter/deploy/Stock write;
- the next required milestone is owner reconciliation plus managed Ingredient Master/revision persistence and an explicit real-data migration plan.

- [ ] **Step 7: Commit documentation and E2E gates**

```bash
/opt/homebrew/bin/git add tests/ingredient-replacement.spec.ts tests/media-print.spec.ts tests/no-production-network.spec.ts docs/HANDOFF.md docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md README.md
/opt/homebrew/bin/git commit -m "docs(cookbook): close ingredient selection checkpoint"
```

---

## Self-review Record

- **Spec coverage:** Sections 1–4 are covered by Tasks 1–6; Section 5 by Tasks 7–9; kitchen/print projection by Tasks 5, 6 and 9; failure/recovery by Tasks 1, 3, 5, 7–9; all 12 acceptance items map in the acceptance table.
- **Scope control:** no procurement UI, automatic substitution, role system, production backend, Supabase, Stock mutation or real data migration is introduced.
- **Identity consistency:** `ingredientSpecificationId` is the only recipe-line culinary/cost identity. `ingredientId` remains legacy/migration evidence and is cleared on explicit specification selection; `componentRecipeId` remains exclusive to Component Recipe lines.
- **Revision consistency:** the unique-current V6 `recipes` array is not changed into a multi-revision collection. Replacement drafts are stored in `RecipeRevisionStore`, preserving approved current bytes and avoiding duplicate `recipeId` parser failures.
- **Projection consistency:** Kitchen Work/print use the revision-snapshotted `line.name`; Food Cost uses `ingredientSpecificationId`; supplier/package/price data stays in Ingredient Master evidence.
- **Placeholder scan:** no unresolved placeholder markers, inferred default, unbounded error-handling instruction or undefined follow-on implementation is required by a task.
