# Production Cookbook 87-Recipe Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the current Cookbook prototype into a clean 87-recipe product with a read-first library, a standard ingredient/method editor, and preserved Work/Print behavior.

**Architecture:** Introduce an immutable V6 domain document from the identity union of the 85-recipe V1 catalog and current V5 source, including two new cooked-rice prepared recipes, then expose it through a guarded repository boundary. Project V6 into the existing tested CookbookSnapshot so dependency, Work and Print logic remain reusable while the App Shell, Library, Detail and Editor adopt the production workflow.

**Tech Stack:** React 19, TypeScript 6, Vite 8, React Router 7, Vitest, Testing Library, Playwright, Vite dev middleware.

## Global Constraints

- Cookbook scope only; do not modify Stock V1/V2, auth, Supabase, production, deployment, MAW or CROO.
- Do not modify V4 or V5. Tests must use isolated stores and must not create or mutate the real V6 artifact.
- Do not commit until TINE gives a separate explicit commit instruction.
- Preserve exact source quantity text and never convert units automatically.
- Normal UI must not show AI, Prototype, Mock, V4/V5/V6, schema, source review, blocker, provenance, candidate, Supabase, gateway, snapshot or local-session language.
- Keep Food Cost, routing, branch and sales controls out of the product.
- Preserve dependency traversal, removed-dependency exclusion, Work projections, cost-basis exclusion and all PDF page-box/clipping guarantees.
- Support desktop and an iPhone 15 Pro Max viewport without unintended horizontal overflow.

---

## File Structure

### New domain/data files

- `src/domain/catalog/recipeCatalog.ts` — validates and exposes the 85 recipe identities.
- `src/domain/catalog/recipeCatalog.test.ts` — catalog count, uniqueness and kind tests.
- `src/data/catalog/recipe-catalog-85.json` — checked-in generated identity catalog from the read-only original index.
- `scripts/build-recipe-catalog.mjs` — deterministic index-to-catalog generator; never writes the vault.
- `src/domain/cookbookV6/types.ts` — V6 document, recipe, ingredient and method types.
- `src/domain/cookbookV6/parseCookbookV6.ts` — fail-closed runtime parser.
- `src/domain/cookbookV6/parseCookbookV6.test.ts` — parser and mixed-identity tests.
- `src/domain/cookbookV6/migrateV5ToV6.ts` — exact V5 plus catalog migration.
- `src/domain/cookbookV6/migrateV5ToV6.test.ts` — 87/19/68 migration and text-preservation tests.
- `src/domain/cookbookV6/editCookbookV6.ts` — pure recipe edit operations.
- `src/domain/cookbookV6/editCookbookV6.test.ts` — add/remove/rename/reorder/unit/method tests.
- `src/domain/cookbookV6/projectCookbookV6.ts` — V6 to existing CookbookSnapshot projection.
- `src/domain/cookbookV6/projectCookbookV6.test.ts` — Work/Print compatibility tests.
- `src/data/CookbookDocumentClient.ts` — V6 load/save interface and HTTP adapter.
- `src/data/CookbookDocumentClient.test.ts` — transport, stale and error parsing tests.
- `src/features/cookbook/CookbookDocumentProvider.tsx` — canonical document state, dirty state and save actions.
- `src/features/cookbook/CookbookDocumentProvider.test.tsx` — provider load/save/reload/stale preservation tests.

### New/changed product files

- `src/app/AppShell.tsx` and `src/app/AppShell.test.tsx` — production navigation and accessible shell.
- `src/app/product.css` — shared production screen styles and responsive tokens.
- `src/features/library/RecipeLibraryPage.tsx` — production 87-recipe union catalog.
- `src/features/library/RecipeLibraryPage.test.tsx` — counts, filters and forbidden-copy tests.
- `src/features/recipe/RecipeDetailPage.tsx` — read-first recipe page.
- `src/features/recipe/RecipeEditor.tsx` and `.test.tsx` — standard recipe editor.
- `src/features/recipe/ingredientUnits.ts` and `.test.ts` — standard and custom unit behavior.
- `src/features/work/WorkStagePage.tsx` — V6 projection and clean copy.
- `src/features/print/PrintCenterPage.tsx` — V6 projection and clean copy.
- `src/app/router.tsx` and `.test.tsx` — default library and editor route.
- `src/app/App.tsx` and `.test.tsx` — V6 provider integration and removal of prototype chrome.
- `tests/cookbook-product.spec.ts` — actual-app library/detail/editor/mobile flow.
- `tests/cookbook-v6-persistence.spec.ts` — isolated save/reload/stale flow.
- `scripts/prepare-cookbook-v6-test-vault.mjs` — isolated V4/V5/V6 test vault.
- `playwright.v6.local.config.ts` — isolated persistence configuration.

---

### Task 1: Build and validate the 85-recipe identity catalog

**Files:**
- Create: `src/domain/catalog/recipeCatalog.ts`
- Create: `src/domain/catalog/recipeCatalog.test.ts`
- Create: `src/data/catalog/recipe-catalog-85.json`
- Create: `scripts/build-recipe-catalog.mjs`
- Read only: `Operations/CookBook/true-originals/00-INDEX.md`

**Interfaces:**
- Produces: `RecipeCatalogEntry`, `RecipeCatalogKind`, `parseRecipeCatalog(value): readonly RecipeCatalogEntry[]`.
- Consumes: the read-only Markdown index at generation time only.

- [x] **Step 1: Write the failing catalog test**

```ts
import catalogJson from "../../data/catalog/recipe-catalog-85.json";
import { parseRecipeCatalog } from "./recipeCatalog";

test("loads the active 85-recipe catalog without excluded package records", () => {
  const catalog = parseRecipeCatalog(catalogJson);
  expect(catalog).toHaveLength(85);
  expect(catalog.filter((entry) => entry.kind === "sellable_menu")).toHaveLength(51);
  expect(catalog.filter((entry) => entry.kind === "prepared_recipe")).toHaveLength(33);
  expect(catalog.filter((entry) => entry.kind === "sub_recipe")).toHaveLength(1);
  expect(new Set(catalog.map((entry) => entry.code)).size).toBe(85);
  expect(catalog.some((entry) => entry.code.startsWith("PKG-"))).toBe(false);
});
```

- [x] **Step 2: Run the test and verify RED**

Run: `npm test -- src/domain/catalog/recipeCatalog.test.ts`  
Expected: FAIL because the module and generated catalog do not exist.

- [x] **Step 3: Implement the parser and deterministic generator**

```ts
export type RecipeCatalogKind = "sellable_menu" | "prepared_recipe" | "sub_recipe";

export interface RecipeCatalogEntry {
  code: string;
  name: string;
  kind: RecipeCatalogKind;
  legacyBomLineCount: number | null;
  legacyMethodAvailable: boolean;
}

export function parseRecipeCatalog(value: unknown): readonly RecipeCatalogEntry[] {
  if (!Array.isArray(value)) throw new Error("INVALID_RECIPE_CATALOG");
  const entries = value.map(parseEntry);
  if (entries.length !== 85 || new Set(entries.map(({ code }) => code)).size !== 85) {
    throw new Error("INVALID_RECIPE_CATALOG");
  }
  return entries;
}
```

The generator reads the three active tables, maps menu/prep/sub to the three domain kinds, excludes the 27-row `ไม่นับ` table, writes stable JSON ordered by source section then code, and refuses any total other than 85.

- [x] **Step 4: Generate the fixture and verify GREEN**

Run: `node scripts/build-recipe-catalog.mjs /Users/trirongyinwichapoon/tt3p/vault/nntn/Operations/CookBook/true-originals/00-INDEX.md src/data/catalog/recipe-catalog-85.json`  
Run: `npm test -- src/domain/catalog/recipeCatalog.test.ts`  
Expected: PASS with 85 total, 51/33/1 kinds and no duplicate codes.

- [x] **Step 5: Verify the generator is deterministic**

Run the generator twice and compare `shasum -a 256 src/data/catalog/recipe-catalog-85.json`.  
Expected: identical SHA on both runs and no vault file changes.

- [x] **Step 6: Prepare the Task 1 commit boundary**

Record the four Task 1 paths and test output; do not run `git commit` without TINE's separate instruction.

---

### Task 2: Define V6 and migrate 19 populated plus 68 blank recipes

**Files:**
- Create: `src/domain/cookbookV6/types.ts`
- Create: `src/domain/cookbookV6/parseCookbookV6.ts`
- Create: `src/domain/cookbookV6/parseCookbookV6.test.ts`
- Create: `src/domain/cookbookV6/migrateV5ToV6.ts`
- Create: `src/domain/cookbookV6/migrateV5ToV6.test.ts`
- Create: `src/data/catalog/v5-recipe-crosswalk.json`
- Test fixture: current isolated V5 copy

**Interfaces:**
- Consumes: `RecipeCatalogEntry[]`, `KitchenSotDocument`, explicit catalog-code crosswalk.
- Produces: `CookbookV6Document`, `parseCookbookV6(value)`, `migrateV5ToV6(input)` and `formatV6Quantity(line)`.

- [x] **Step 1: Write the failing V6 parser and migration tests**

```ts
test("migrates the identity union into 19 populated and 68 blank recipes", () => {
  const document = migrateV5ToV6({ catalog, v5, crosswalk });
  expect(document.recipes).toHaveLength(87);
  expect(document.recipes.filter((recipe) => recipe.lineage.source === "v5")).toHaveLength(19);
  expect(document.recipes.filter((recipe) => recipe.ingredients.length === 0 && recipe.methodSteps.length === 0)).toHaveLength(68);
});

test("round-trips every populated quantity without conversion", () => {
  const document = migrateV5ToV6({ catalog, v5, crosswalk });
  for (const recipe of document.recipes) {
    for (const line of recipe.ingredients) {
      expect(formatV6Quantity(line)).toBe(line.sourceDisplayText);
    }
  }
});
```

- [x] **Step 2: Run the tests and verify RED**

Run: `npm test -- src/domain/cookbookV6/parseCookbookV6.test.ts src/domain/cookbookV6/migrateV5ToV6.test.ts`  
Expected: FAIL because the V6 types, parser and migration do not exist.

- [x] **Step 3: Implement the V6 types**

```ts
export interface CookbookV6IngredientLine {
  lineId: string;
  name: string;
  kind: "ingredient" | "prepared_recipe";
  amountText: string;
  unitText: string;
  sourceDisplayText: string;
  ingredientId: string | number | null;
  componentRecipeCode: string | null;
  servingNote: string;
  active: boolean;
}

export interface CookbookV6MethodStep {
  stepId: string;
  stage: "prep" | "cook" | "service";
  instruction: string;
}

export interface CookbookV6Recipe {
  code: string;
  name: string;
  kind: "sellable_menu" | "prepared_recipe" | "sub_recipe";
  category: string;
  active: boolean;
  yieldText: string;
  operationalNotes: string[];
  ingredients: CookbookV6IngredientLine[];
  methodSteps: CookbookV6MethodStep[];
  lineage: { source: "v5" | "catalog"; sourceRecipeId: string | number | null };
}

export interface CookbookV6Document {
  schemaVersion: "6.0.0";
  generatedAt: string;
  derivedFrom: { v5Path: string; v5Sha256: string; catalogSha256: string };
  recipes: CookbookV6Recipe[];
}
```

- [x] **Step 4: Implement fail-closed parsing and explicit crosswalk migration**

The migration must verify every V5 record maps to exactly one stable recipe identity, every catalog-backed target exists, no target is reused, and the migrated display value equals the original `candidate_text`. The two prepared-rice records that do not have a safe catalog match keep stable candidate identities and `code: null`; no public recipe code is invented. A V5 quantity is stored as `sourceDisplayText`; safe standard-unit suffixes may populate `amountText` and `unitText` only when recombining them produces the original bytes.

- [x] **Step 5: Run the targeted tests and verify GREEN**

Run: `npm test -- src/domain/cookbookV6/parseCookbookV6.test.ts src/domain/cookbookV6/migrateV5ToV6.test.ts`  
Expected: PASS with 87 total, 19 V5 lineage, 68 blank, exact quantity round-trip and mixed identity preservation.

- [x] **Step 6: Prepare the Task 2 commit boundary**

Record the six Task 2 paths, current V5 SHA and test output; do not commit.

---

### Task 3: Add pure V6 recipe editing operations

**Files:**
- Create: `src/domain/cookbookV6/editCookbookV6.ts`
- Create: `src/domain/cookbookV6/editCookbookV6.test.ts`
- Create: `src/features/recipe/ingredientUnits.ts`
- Create: `src/features/recipe/ingredientUnits.test.ts`

**Interfaces:**
- Consumes: `CookbookV6Document` and a discriminated `CookbookV6Edit`.
- Produces: `applyCookbookV6Edits(document, edits): CookbookV6Document`, `STANDARD_INGREDIENT_UNITS`, `normalizeSelectedUnit(selection, customUnit)`.

- [x] **Step 1: Write failing tests for add, rename, reorder, remove and units**

```ts
test("adds, renames, reorders and removes ingredient lines without changing another recipe", () => {
  const edited = applyCookbookV6Edits(document, [
    { type: "ingredient-add", recipeId: "RCP-026", afterLineId: null, line: newLine },
    { type: "ingredient-rename", recipeId: "RCP-026", lineId: newLine.lineId, name: "น้ำมันรำข้าว" },
    { type: "ingredient-move", recipeId: "RCP-026", lineId: newLine.lineId, toIndex: 0 },
    { type: "ingredient-remove", recipeId: "RCP-026", lineId: originalLineId },
  ]);
  expect(edited.recipes.find(({ code }) => code === "RCP-026")?.ingredients[0]?.name).toBe("น้ำมันรำข้าว");
  expect(edited.recipes.find(({ code }) => code === "RCP-002")).toEqual(beforeRcp002);
});

test("keeps a custom kitchen unit verbatim", () => {
  expect(normalizeSelectedUnit("__custom__", "ช้อนโต๊ะพูนๆ")).toBe("ช้อนโต๊ะพูนๆ");
});
```

- [x] **Step 2: Run tests and verify RED**

Run: `npm test -- src/domain/cookbookV6/editCookbookV6.test.ts src/features/recipe/ingredientUnits.test.ts`  
Expected: FAIL because the edit reducer and unit helpers do not exist.

- [x] **Step 3: Implement discriminated edit operations**

```ts
export type CookbookV6Edit =
  | { type: "recipe-update"; recipeId: string; patch: RecipeEditablePatch }
  | { type: "ingredient-add"; recipeId: string; afterLineId: string | null; line: CookbookV6IngredientLine }
  | { type: "ingredient-update"; recipeId: string; lineId: string; patch: IngredientEditablePatch }
  | { type: "ingredient-rename"; recipeId: string; lineId: string; name: string }
  | { type: "ingredient-move"; recipeId: string; lineId: string; toIndex: number }
  | { type: "ingredient-remove"; recipeId: string; lineId: string }
  | { type: "method-add"; recipeId: string; step: CookbookV6MethodStep }
  | { type: "method-update"; recipeId: string; stepId: string; patch: MethodEditablePatch }
  | { type: "method-move"; recipeId: string; stepId: string; toIndex: number }
  | { type: "method-remove"; recipeId: string; stepId: string };
```

All functions return new objects, reject duplicate IDs and unknown targets, accept blank optional values, and touch only the selected recipe.

- [x] **Step 4: Run targeted and domain regression tests**

Run: `npm test -- src/domain/cookbookV6 src/domain/graph src/domain/work src/domain/print`  
Expected: PASS with no mutation of the input document.

- [x] **Step 5: Prepare the Task 3 commit boundary**

Record the four Task 3 paths and test output; do not commit.

---

### Task 4: Add guarded V6 load/save without touching real data in tests

**Files:**
- Create: `src/data/CookbookDocumentClient.ts`
- Create: `src/data/CookbookDocumentClient.test.ts`
- Create: `src/domain/cookbookV6/cookbookV6Transport.ts`
- Modify: `dev/cookbookSotPlugin.ts`
- Modify: `dev/cookbookSotPlugin.test.ts`
- Create: `scripts/prepare-cookbook-v6-test-vault.mjs`
- Create: `playwright.v6.local.config.ts`

**Interfaces:**
- Produces: `CookbookDocumentClient.load()`, `.save(document, baseSha256)`, `GET/PUT /__cookbook/v6-draft`.
- Consumes: V6 parser/migration, verified V5 source and checked-in catalog.

- [x] **Step 1: Write failing client and middleware tests**

```ts
test("loads a synthesized 87-recipe V6 document when no V6 file exists", async () => {
  const response = await request(handler, "GET", "/__cookbook/v6-draft");
  expect(response.status).toBe(200);
  expect(response.body.document.recipes).toHaveLength(87);
  expect(await pathExists(realV6Path)).toBe(false);
});

test("rejects a stale save and keeps first-writer bytes authoritative", async () => {
  const first = await save(handler, baseSha, firstDocument);
  const second = await save(handler, baseSha, secondDocument);
  expect(first.status).toBe(200);
  expect(second.status).toBe(409);
  expect(await readFile(testV6Path, "utf8")).toBe(first.body.serializedDocument);
});
```

- [x] **Step 2: Run tests and verify RED**

Run: `npm test -- src/data/CookbookDocumentClient.test.ts dev/cookbookSotPlugin.test.ts`  
Expected: FAIL because the V6 transport and route are absent.

- [x] **Step 3: Implement V6 allowlist, synthesis and atomic persistence**

Use the existing realpath containment, bounded-body, atomic temp-plus-rename, lock and compare-and-swap patterns. Add only:

- `Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json`;
- `GET /__cookbook/v6-draft`;
- `PUT /__cookbook/v6-draft`.

GET synthesizes in memory from verified V5 plus catalog when V6 is absent and does not create a file. PUT requires matching body `base_sha256` and `If-Match`, validates the full V6 document, then atomically writes only the allowed V6 target.

- [x] **Step 4: Run middleware and client tests**

Run: `npm test -- src/data/CookbookDocumentClient.test.ts dev/cookbookSotPlugin.test.ts`  
Expected: PASS for no-write GET, atomic first save, stale 409, traversal rejection and real V4/V5 immutability.

- [x] **Step 5: Verify isolated vault preparation**

Run: `node scripts/prepare-cookbook-v6-test-vault.mjs`  
Expected: creates only `node_modules/.cache/cookbook-v6-e2e-vault`, copies verified V4/V5 there and reports that the real V6 path was not touched.

- [x] **Step 6: Prepare the Task 4 commit boundary**

Record transport paths, tests and checksum evidence; do not commit.

---

### Task 5: Project V6 into existing dependency, Work and Print behavior

**Files:**
- Create: `src/domain/cookbookV6/projectCookbookV6.ts`
- Create: `src/domain/cookbookV6/projectCookbookV6.test.ts`
- Create: `src/features/cookbook/CookbookDocumentProvider.tsx`
- Create: `src/features/cookbook/CookbookDocumentProvider.test.tsx`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.test.tsx`

**Interfaces:**
- Produces: `projectCookbookV6(document, mediaSnapshot): CookbookSnapshot`, `useCookbookDocument()`.
- Consumes: V6 document client and existing `CookbookSnapshot` consumers.

- [x] **Step 1: Write failing projection and provider tests**

```ts
test("projects all 87 recipes and keeps removed dependencies excluded", () => {
  const snapshot = projectCookbookV6(document, mediaFixture);
  expect(snapshot.recipes).toHaveLength(87);
  expect(dependencyNames(snapshot, "SRCP-014")).not.toContain("ซอสอเนกประสงค์");
  expect(dependencyNames(snapshot, "SRCP-015")).toContain("ซอสอเนกประสงค์");
});

test("keeps unsaved editor state after a stale save", async () => {
  renderProvider({ saveRejectsWith: "STALE_DOCUMENT" });
  await user.type(screen.getByLabelText("ชื่อสูตร"), "สูตรที่แก้ในหน้า");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  expect(screen.getByLabelText("ชื่อสูตร")).toHaveValue("สูตรที่แก้ในหน้า");
  expect(screen.getByRole("alert")).toHaveTextContent("มีการบันทึกจากหน้าต่างอื่น");
});
```

- [x] **Step 2: Run tests and verify RED**

Run: `npm test -- src/domain/cookbookV6/projectCookbookV6.test.ts src/features/cookbook/CookbookDocumentProvider.test.tsx`  
Expected: FAIL because projection/provider are absent.

- [x] **Step 3: Implement the projection and provider**

Map active ingredient lines to existing `IngredientLine`, component codes to recipe identities, method steps to stage work documents, source display text to `sourceText`, and incomplete records to draft readiness. Provider keeps `loadedDocument`, `workingDocument`, `baseSha256`, `loadState`, `saveState` and `saveError` separate so a failed save never discards the form.

- [x] **Step 4: Replace the App-level V5 provider with the V6 provider**

The V5 parser/migration remains an internal fallback source. Production Library and Detail prefer `useCookbookDocument()` and its projected snapshot. The legacy V5 context remains temporarily nested only for the old Source Review compatibility route until Task 6 removes that route; Work and Print switch in Task 8.

- [x] **Step 5: Run projection/provider and existing domain tests**

Run: `npm test -- src/domain/cookbookV6 src/features/cookbook src/domain/graph src/domain/work src/domain/print`  
Expected: PASS with 87 projected recipes and unchanged graph/print invariants.

- [x] **Step 6: Prepare the Task 5 commit boundary**

Record six paths and test evidence; do not commit.

---

### Task 6: Build the production App Shell, Library and read-first Detail

**Files:**
- Create: `src/app/AppShell.tsx`
- Create: `src/app/AppShell.test.tsx`
- Create: `src/app/product.css`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.test.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `src/features/library/RecipeLibraryPage.tsx`
- Modify: `src/features/library/RecipeLibraryPage.test.tsx`
- Modify: `src/features/recipe/RecipeDetailPage.tsx`
- Modify: `src/features/recipe/RecipeDetailPage.test.tsx`

**Interfaces:**
- Consumes: `useCookbookDocument()` and `CookbookSnapshot` projection.
- Produces: `/recipes`, `/recipes/:recipeCode`, `/recipes/:recipeCode/edit`, shared production navigation.

- [x] **Step 1: Write failing App Shell and Library tests**

```tsx
test("opens the product at the 87-recipe library", async () => {
  renderAppAt("/");
  expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.getByText("87 สูตร")).toBeVisible();
  expect(screen.getByText("51 เมนูขาย")).toBeVisible();
  expect(screen.getByText("35 สูตรเตรียม")).toBeVisible();
  expect(screen.getByText("1 สูตรย่อย")).toBeVisible();
});

test("normal screens contain no internal product language", async () => {
  renderAppAt("/recipes");
  const page = await screen.findByRole("main");
  expect(page).not.toHaveTextContent(/AI|Prototype|Mock|V[456]|schema|blocker|provenance|candidate|Supabase|snapshot/i);
});
```

- [x] **Step 2: Run UI tests and verify RED**

Run: `npm test -- src/app/AppShell.test.tsx src/app/router.test.tsx src/features/library/RecipeLibraryPage.test.tsx src/features/recipe/RecipeDetailPage.test.tsx`  
Expected: FAIL because the old header, route and prototype copy remain.

- [x] **Step 3: Implement the App Shell and library**

Use semantic header/nav/main, active-route state, searchable/filterable 87-row catalog, status labels `พร้อมใช้` and `รอข้อมูล`, and no technical copy. Preserve Thai name sorting and stable code-based route identities.

- [x] **Step 4: Implement read-first Recipe Detail**

Show identity, yield, ingredients, method, notes, dependencies and the three actions `แก้ไขสูตร`, `เปิดใบงาน`, `พิมพ์`. Render blank sections with `ยังไม่มี...` plus `ทีมครัวเติมภายหลัง`, not alerts.

- [x] **Step 5: Implement production visual tokens and responsive layout**

Use dark green `#173d20`, restrained brass `#c9962c`, cool gray-green surfaces, system fonts, 48px minimum controls, 8/16 radii and the approved spacing scale. Remove prototype export chrome and avoid card nesting.

- [x] **Step 6: Run targeted UI, accessibility and route tests**

Run: `npm test -- src/app src/features/library src/features/recipe`  
Expected: PASS for 87 counts, filters, blank recipe detail, forbidden-copy scan and route navigation.

- [x] **Step 7: Prepare the Task 6 commit boundary**

Record changed paths and screenshots at desktop and 430px width; do not commit.

---

### Task 7: Build the standard Recipe Editor

**Files:**
- Create: `src/features/recipe/RecipeEditor.tsx`
- Create: `src/features/recipe/RecipeEditor.test.tsx`
- Create: `src/features/recipe/recipe-editor.css`
- Modify: `src/app/router.tsx`
- Modify: `src/app/router.test.tsx`

**Interfaces:**
- Consumes: `useCookbookDocument()`, `applyCookbookV6Edits`, standard/custom unit helpers.
- Produces: `/recipes/:recipeCode/edit` with one guarded `บันทึกสูตร` operation.

- [x] **Step 1: Write failing editor behavior tests**

```tsx
test("edits a blank recipe with standard ingredients and method steps", async () => {
  renderEditor(blankRecipe);
  await user.click(screen.getByRole("button", { name: "เพิ่มวัตถุดิบ" }));
  await user.type(screen.getByLabelText("ชื่อวัตถุดิบ รายการ 1"), "น้ำมันรำข้าว");
  await user.type(screen.getByLabelText("ปริมาณ รายการ 1"), "2");
  await user.selectOptions(screen.getByLabelText("หน่วย รายการ 1"), "ช้อนโต๊ะ");
  await user.click(screen.getByRole("button", { name: "เพิ่มขั้นตอน" }));
  await user.type(screen.getByLabelText("วิธีทำ ขั้นตอน 1"), "ตั้งกระทะให้ร้อน");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ recipes: expect.any(Array) }));
});

test("keeps blank optional fields and custom units", async () => {
  renderEditor(blankRecipe);
  await addIngredient("ไข่ไก่", "2", "__custom__", "ฟองใหญ่");
  await user.click(screen.getByRole("button", { name: "บันทึกสูตร" }));
  expect(savedLine.unitText).toBe("ฟองใหญ่");
  expect(savedRecipe.yieldText).toBe("");
});
```

- [x] **Step 2: Run editor tests and verify RED**

Run: `npm test -- src/features/recipe/RecipeEditor.test.tsx src/app/router.test.tsx`  
Expected: FAIL because the edit route and editor do not exist.

- [x] **Step 3: Implement recipe, ingredient and method form state**

Use a local working copy keyed by stable line/step IDs. Add buttons are explicit. Remove marks a row for deletion with an undo action until save. Up/down buttons reorder without drag-only interaction. The unit select exposes the standard list plus a custom-unit input.

- [x] **Step 4: Implement save, stale and unsaved-navigation behavior**

Save converts form state into pure V6 edits, validates duplicate IDs and empty required recipe identity, then calls one provider save. A stale response keeps form state and displays `มีการบันทึกจากหน้าต่างอื่น กรุณาตรวจข้อมูลก่อนบันทึกอีกครั้ง`. Register a before-unload prompt only while dirty.

- [x] **Step 5: Run editor tests and full unit suite**

Run: `npm test -- src/features/recipe/RecipeEditor.test.tsx src/domain/cookbookV6 src/features/cookbook`  
Expected: PASS for add/remove/undo/rename/reorder/standard unit/custom unit/method/save/stale behavior.

- [x] **Step 6: Prepare the Task 7 commit boundary**

Record editor paths, test output and accessibility checks; do not commit.

---

### Task 8: Move Work and Print to V6 and clean every normal screen

**Files:**
- Modify: `src/features/work/WorkStagePage.tsx`
- Modify: `src/features/work/WorkStagePage.test.tsx`
- Modify: `src/features/print/PrintCenterPage.tsx`
- Modify: `src/features/print/PrintCenterPage.test.tsx`
- Modify: `src/features/print/WorkstationCard.tsx`
- Modify: `src/features/print/print.css`
- Modify: `tests/media-print.spec.ts`
- Modify: `tests/print-layout.browser.mjs`

**Interfaces:**
- Consumes: V6-projected `CookbookSnapshot` and existing print planner.
- Produces: clean Work and Print pages using the same current recipe data as Library/Detail.

- [x] **Step 1: Write failing cross-surface and copy tests**

```tsx
test("shows a newly edited V6 quantity in Detail, Work and Print", () => {
  const document = withIngredientEdit(v6, "RCP-026", "ไข่ไก่", "2", "ฟอง");
  expect(renderDetail(document)).toHaveTextContent("ไข่ไก่ 2 ฟอง");
  expect(renderWork(document)).toHaveTextContent("ไข่ไก่ 2 ฟอง");
  expect(renderPrint(document)).toHaveTextContent("ไข่ไก่ 2 ฟอง");
});

test("keeps cost basis out of kitchen documents", () => {
  expect(renderWork(v6)).not.toHaveTextContent("ข้าวสารญี่ปุ่นดิบ 72 กรัม");
  expect(renderPrint(v6)).not.toHaveTextContent("ข้าวสารญี่ปุ่นดิบ 72 กรัม");
});
```

- [x] **Step 2: Run Work/Print tests and verify RED**

Run: `npm test -- src/features/work/WorkStagePage.test.tsx src/features/print/PrintCenterPage.test.tsx`  
Expected: FAIL because Work/Print still consume the V5 provider and show technical copy.

- [x] **Step 3: Switch Work and Print to V6 projection**

Remove direct V5-provider lookups from normal pages. Use provider snapshot/readiness maps. Replace `DRAFT`, session and source wording with `ข้อมูลยังไม่ครบ`, `พร้อมใช้` and normal print labels while preserving exact missing-data evidence inside print content where required.

- [x] **Step 4: Run unit, browser layout and focused PDF tests**

Run: `npm test -- src/features/work src/features/print src/domain/print`  
Run: `npm run test:browser`  
Run: `npx playwright test tests/media-print.spec.ts`  
Expected: all PASS, one DOM sheet per PDF page, exact MediaBoxes, no clipping and no blank tail pages.

- [x] **Step 5: Prepare the Task 8 commit boundary**

Record Work/Print paths, test counts and PDF evidence; do not commit.

---

### Task 9: Add actual-app product and persistence acceptance

**Files:**
- Create: `tests/cookbook-product.spec.ts`
- Create: `tests/cookbook-v6-persistence.spec.ts`
- Modify: `package.json`
- Modify: `playwright.config.ts`
- Create: `playwright.v6.local.config.ts`
- Modify: `docs/HANDOFF.md` only after independent GO

**Interfaces:**
- Consumes: complete V6 application.
- Produces: reproducible release evidence for local product completion.

- [x] **Step 1: Write the failing actual-app product test**

```ts
test("uses the 87-recipe product flow on desktop and iPhone 15 Pro Max", async ({ page }) => {
  await page.goto("/#/recipes");
  await expect(page.getByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  await expect(page.getByText("87 สูตร")).toBeVisible();
  await page.getByRole("link", { name: /ไข่ข้น/ }).click();
  await page.getByRole("link", { name: "แก้ไขสูตร" }).click();
  await expect(page.getByRole("button", { name: "เพิ่มวัตถุดิบ" })).toBeVisible();
  await expect(page.locator("html")).toHaveJSProperty("scrollWidth", await page.locator("html").evaluate((node) => node.clientWidth));
});
```

- [x] **Step 2: Write the isolated persistence/stale test**

Open two pages against the isolated V6 vault, save an ingredient from page one, verify reload persistence, attempt a stale save from page two, and assert page-one bytes remain authoritative while page-two form text remains visible.

- [x] **Step 3: Run E2E tests and verify RED, then wire configuration only**

Run: `npx playwright test tests/cookbook-product.spec.ts`  
Run: `npx playwright test --config playwright.v6.local.config.ts tests/cookbook-v6-persistence.spec.ts`  
Expected before configuration: FAIL because the new isolated V6 server/config is absent. After wiring: PASS without touching the real V6 path.

- [ ] **Step 4: Run the full sequential gate**

Run in this exact order and stop at the first failure:

1. `npm test`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run build`
5. `npm run test:browser`
6. `npm run test:browser:export`
7. `npm run test:e2e`
8. `npm run test:e2e:local-draft`
9. V6 isolated persistence command
10. `git diff --check`

Expected baseline minimums: unit count at least 803 plus new V6 tests, default E2E at least 25 plus the new product scenario, local V5 draft 3/3, V6 persistence all PASS.

- [x] **Step 5: Verify safety and forbidden-copy evidence**

- V4 `SHA256SUMS.txt` reports 5/5 OK.
- Real V5 SHA remains the pre-implementation SHA or a later TINE-authored SHA recorded before coding.
- Tests did not create or mutate real V6.
- Search rendered normal routes for the forbidden vocabulary and require zero matches.
- Inspect `/recipes`, one populated recipe, one blank recipe, its editor, Work and Print at desktop and 430px width.

- [x] **Step 6: Request independent verification**

Send exact HEAD, tracked diff SHA, status-porcelain SHA, V4/V5 hashes, test counts and browser/PDF evidence to the independent verifier. Do not mark HANDOFF GO until the verifier returns APPROVED.

- [x] **Step 7: Prepare the final commit boundary**

List exact files and recommended commit splits. Do not commit, push or deploy without separate TINE instructions.
