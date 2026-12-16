# Friendly Recipe View Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Recipe Library open as a simple read-first list, add a compact reading view, and reserve table-style controls for recipe management without changing Cookbook data or persistence.

**Architecture:** Introduce a pure URL-state module that owns the allowlisted `mode`, `view`, search and filter parameters. Keep `RecipeLibraryPage` as the data/filter orchestrator and move result rendering into a focused component with read, compact, manage and work variants. Reuse the current V6 projection and readiness map unchanged.

**Tech Stack:** React 19, React Router 7, TypeScript, CSS, Vitest, Testing Library, Playwright

## Global Constraints

- Default `/recipes` view is `read`; invalid or missing query values fail safely to documented defaults.
- URL parameters are limited to `q`, `kind`, `status`, `stage`, `view` and `mode` with the allowlisted values from the approved spec.
- Normal product copy must not contain AI, Prototype, Mock, V4/V5/V6, schema, blocker, provenance, candidate, Supabase, gateway, snapshot or local-session.
- Do not change V6 schema, migration, persistence, readiness, dependency, Work or Print contracts.
- Do not touch Stock V1/V2, auth, Supabase, production, deployment, MAW or CROO.
- Tests must use isolated data and must not create or modify real V4, V5 or V6 artifacts.
- Do not add dependencies.
- Do not commit until TINE gives a separate explicit commit instruction.

---

## File Structure

- Create `src/features/library/recipeLibraryUrlState.ts` — parses and serializes the allowlisted library URL state.
- Create `src/features/library/recipeLibraryUrlState.test.ts` — pure URL-state contract tests.
- Create `src/features/library/RecipeLibraryResults.tsx` — renders read, compact, manage-table/mobile and work result variants.
- Create `src/features/library/RecipeLibraryResults.test.tsx` — semantic row/action/accessibility tests.
- Modify `src/features/library/RecipeLibraryPage.tsx` — composes data, URL state, search, filters and results.
- Modify `src/features/library/RecipeLibraryPage.test.tsx` — page-level search/filter/disclosure/mode tests.
- Modify `src/app/product.css` — responsive list/table/filter styles using existing product tokens.
- Modify `tests/cookbook-product.spec.ts` — actual-app view, reload, Back/Forward and 430px checks.
- Modify `tests/no-production-network.spec.ts` — preserve loopback-only browsing across view changes.

---

### Task 1: Allowlisted Recipe Library URL State

**Files:**
- Create: `src/features/library/recipeLibraryUrlState.ts`
- Create: `src/features/library/recipeLibraryUrlState.test.ts`

**Interfaces:**
- Consumes: browser-compatible `URLSearchParams`.
- Produces:

```ts
export type LibraryMode = "read" | "work" | "manage";
export type LibraryView = "read" | "compact";
export type RecipeKindFilter = "all" | "sellable_menu" | "prepared_recipe" | "sub_recipe";
export type RecipeStatusFilter = "all" | "ready" | "waiting";
export type RecipeStageFilter = "all" | "prep" | "cook" | "service";

export interface RecipeLibraryUrlState {
  mode: LibraryMode;
  view: LibraryView;
  query: string;
  kind: RecipeKindFilter;
  status: RecipeStatusFilter;
  stage: RecipeStageFilter;
}

export function parseRecipeLibraryUrlState(params: URLSearchParams): RecipeLibraryUrlState;
export function updateRecipeLibraryUrlState(
  current: URLSearchParams,
  patch: Partial<RecipeLibraryUrlState>,
): URLSearchParams;
```

- [x] **Step 1: Write failing parser tests**

```ts
test("uses the friendly read view when URL state is absent or invalid", () => {
  expect(parseRecipeLibraryUrlState(new URLSearchParams())).toEqual({
    mode: "read", view: "read", query: "", kind: "all", status: "all", stage: "all",
  });
  expect(parseRecipeLibraryUrlState(new URLSearchParams("mode=admin&view=grid&kind=bad"))).toEqual({
    mode: "read", view: "read", query: "", kind: "all", status: "all", stage: "all",
  });
});

test("reads the documented compact view and filters", () => {
  expect(parseRecipeLibraryUrlState(new URLSearchParams(
    "q=เนื้อ&kind=sellable_menu&status=ready&stage=service&view=compact&mode=work",
  ))).toMatchObject({
    mode: "work", view: "compact", query: "เนื้อ", kind: "sellable_menu", status: "ready", stage: "service",
  });
});
```

- [x] **Step 2: Run the parser tests and verify RED**

Run:

```bash
./node_modules/.bin/vitest run src/features/library/recipeLibraryUrlState.test.ts
```

Expected: FAIL because the module does not exist.

- [x] **Step 3: Implement strict parsing and default omission**

Implementation rules:

```ts
const modes = new Set(["work", "manage"]);
const views = new Set(["compact"]);
const kinds = new Set(["sellable_menu", "prepared_recipe", "sub_recipe"]);
const statuses = new Set(["ready", "waiting"]);
const stages = new Set(["prep", "cook", "service"]);
```

`parseRecipeLibraryUrlState` returns default values when a parameter is missing or not in its allowlist. `updateRecipeLibraryUrlState` preserves valid unrelated parameters, trims `q`, deletes parameters whose values equal defaults, and deletes unsupported keys instead of echoing them back.

- [x] **Step 4: Write serializer and preservation tests**

```ts
test("updates one field while preserving other valid state and omitting defaults", () => {
  const current = new URLSearchParams("q=ข้าว&kind=sellable_menu&view=compact&junk=x");
  const next = updateRecipeLibraryUrlState(current, { status: "ready", view: "read" });
  expect(next.toString()).toBe("q=%E0%B8%82%E0%B9%89%E0%B8%B2%E0%B8%A7&kind=sellable_menu&status=ready");
});
```

- [x] **Step 5: Run targeted tests and TypeScript**

Run:

```bash
./node_modules/.bin/vitest run src/features/library/recipeLibraryUrlState.test.ts
./node_modules/.bin/tsc -b --pretty false
```

Expected: all URL-state tests PASS and TypeScript exits 0.

- [x] **Step 6: Record the Task 1 review boundary**

Record changed-file scope and test output. Do not commit.

---

### Task 2: Read and Compact Result Views

**Files:**
- Create: `src/features/library/RecipeLibraryResults.tsx`
- Create: `src/features/library/RecipeLibraryResults.test.tsx`
- Modify: `src/features/library/RecipeLibraryPage.tsx`
- Modify: `src/features/library/RecipeLibraryPage.test.tsx`

**Interfaces:**
- Consumes:

```ts
export interface RecipeLibraryRow {
  recipe: RecipeVersion;
  draft: boolean;
}

export interface RecipeLibraryResultsProps {
  rows: readonly RecipeLibraryRow[];
  mode: LibraryMode;
  view: LibraryView;
}
```

- Produces semantic recipe links for read/compact, Work links for work mode, and manage actions for Task 3.

- [x] **Step 1: Write failing default-view tests**

```tsx
test("opens as a simple read-first list without dashboard summary cards", async () => {
  renderLibrary("/recipes");
  expect(await screen.findByRole("heading", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.getByRole("searchbox", { name: "ค้นหาชื่อหรือรหัสสูตร" })).toBeVisible();
  expect(screen.getByRole("button", { name: "ดูง่าย", pressed: true })).toBeVisible();
  expect(screen.getByRole("button", { name: "รายการย่อ", pressed: false })).toBeVisible();
  expect(screen.queryByLabelText("สรุปสูตรอาหาร")).not.toBeInTheDocument();
  expect(screen.getByText("87 สูตร")).toBeVisible();
});
```

- [x] **Step 2: Write failing semantic row tests**

```tsx
test("uses one full-row recipe link with the facts needed to choose a recipe", () => {
  render(<RecipeLibraryResults rows={[readyMenu]} mode="read" view="read" />);
  const link = screen.getByRole("link", { name: /ข้าวหน้าเนื้อยากินิกุ/ });
  expect(link).toHaveTextContent("RCP-069");
  expect(link).toHaveTextContent("เมนูขาย");
  expect(link).toHaveTextContent("พร้อมใช้");
  expect(link).toHaveTextContent("ส่วนผสม 5 รายการ");
  expect(within(link).queryByRole("button")).not.toBeInTheDocument();
});
```

- [x] **Step 3: Run the UI tests and verify RED**

Run:

```bash
./node_modules/.bin/vitest run src/features/library/RecipeLibraryPage.test.tsx src/features/library/RecipeLibraryResults.test.tsx
```

Expected: FAIL because the result component, read rows and view switch do not exist.

- [x] **Step 4: Implement the read/compact result component**

Render a single semantic `Link` per row. Use modifier classes only for density:

```tsx
<li className={`recipe-result recipe-result--${view}`}>
  <Link className="recipe-result__link" to={`/recipes/${encodeRecipeIdentity(recipe.recipeId)}`}>
    <span className="recipe-result__name">{recipe.name}</span>
    {code !== null && <span className="recipe-result__code">{code}</span>}
    <span>{typeLabel(recipe)}</span>
    <span>{draft ? "รอข้อมูล" : "พร้อมใช้"}</span>
    <span>ส่วนผสม {recipe.lines.length} รายการ</span>
  </Link>
</li>
```

Do not add row-level edit buttons in read or compact mode.

- [x] **Step 5: Replace local filter state with URL state**

In `RecipeLibraryPage`, derive state from `useSearchParams()` and update it through `updateRecipeLibraryUrlState`. Search input writes `q`; view buttons write `view`; all changes retain other valid parameters.

- [x] **Step 6: Implement collapsed filters and removable chips**

The `ตัวกรอง` button controls a disclosure panel with `aria-expanded`. Render type/status/stage fields only while expanded. When a non-default filter is active, render a named remove button such as `ลบตัวกรอง เมนูขาย`. Render `ล้างตัวกรอง` only while at least one of `q`, `kind`, `status` or `stage` is active.

- [x] **Step 7: Run page/result tests**

Run:

```bash
./node_modules/.bin/vitest run src/features/library/recipeLibraryUrlState.test.ts src/features/library/RecipeLibraryPage.test.tsx src/features/library/RecipeLibraryResults.test.tsx
```

Expected: all tests PASS, including search by Thai name and public code.

- [x] **Step 8: Record the Task 2 review boundary**

Record component responsibilities, accessibility assertions and test output. Do not commit.

---

### Task 3: Work and Manage Variants

**Files:**
- Modify: `src/features/library/RecipeLibraryResults.tsx`
- Modify: `src/features/library/RecipeLibraryResults.test.tsx`
- Modify: `src/features/library/RecipeLibraryPage.tsx`
- Modify: `src/features/library/RecipeLibraryPage.test.tsx`
- Modify: `src/app/product.css`

**Interfaces:**
- Consumes the Task 1 `LibraryMode` and Task 2 `RecipeLibraryRow`.
- Produces Work links and responsive manage markup without changing route identities.

- [x] **Step 1: Write failing Work-mode tests**

```tsx
test("work mode exposes only the Work action", () => {
  render(<RecipeLibraryResults rows={[readyMenu]} mode="work" view="read" />);
  expect(screen.getByRole("link", { name: /เปิดใบงาน ข้าวหน้าเนื้อยากินิกุ/ })).toHaveAttribute(
    "href", "/work/RCP-069?stage=all",
  );
  expect(screen.queryByRole("link", { name: /แก้ไข/ })).not.toBeInTheDocument();
});
```

- [x] **Step 2: Write failing Manage-mode tests**

```tsx
test("manage mode renders a desktop table and one explicit edit action", () => {
  render(<RecipeLibraryResults rows={[readyMenu]} mode="manage" view="read" />);
  expect(screen.getByRole("table", { name: "รายการจัดการสูตร" })).toBeVisible();
  expect(screen.getByRole("columnheader", { name: "รหัส" })).toBeVisible();
  expect(screen.getByRole("columnheader", { name: "ชื่อสูตร" })).toBeVisible();
  expect(screen.getByRole("link", { name: "แก้ไข ข้าวหน้าเนื้อยากินิกุ" })).toHaveAttribute(
    "href", "/recipes/RCP-069/edit",
  );
});
```

- [x] **Step 3: Run the mode tests and verify RED**

Run:

```bash
./node_modules/.bin/vitest run src/features/library/RecipeLibraryResults.test.tsx src/features/library/RecipeLibraryPage.test.tsx
```

Expected: Work and Manage assertions FAIL against the read-only result markup.

- [x] **Step 4: Implement Work and Manage markup**

- Work mode keeps one-column result rows and uses a single `เปิดใบงาน <recipe name>` link.
- Manage mode renders one semantic table on desktop and a parallel mobile list hidden through CSS media queries.
- Manage mobile rows expose the same fields and one `แก้ไข <recipe name>` link.
- Do not render the read/compact switch in Manage mode because its responsive variants are determined by viewport.

- [x] **Step 5: Implement responsive CSS with existing tokens**

Use the existing `--cb-*` variables. Required behavior:

```css
.recipe-results { display: grid; gap: .5rem; }
.recipe-result__link { min-height: 4.5rem; display: grid; }
.recipe-result--compact .recipe-result__link { min-height: 3rem; }
.manage-recipe-cards { display: none; }

@media (max-width: 36rem) {
  .manage-recipe-table { display: none; }
  .manage-recipe-cards { display: grid; }
}
```

The page must not use horizontal scrolling to expose required fields or actions.

- [x] **Step 6: Run component, accessibility and CSS-adjacent tests**

Run:

```bash
./node_modules/.bin/vitest run src/app/AppShell.test.tsx src/features/library/recipeLibraryUrlState.test.ts src/features/library/RecipeLibraryPage.test.tsx src/features/library/RecipeLibraryResults.test.tsx
./node_modules/.bin/eslint src/app/AppShell.tsx src/features/library
./node_modules/.bin/tsc -b --pretty false
```

Expected: all focused tests PASS; ESLint and TypeScript exit 0.

- [x] **Step 7: Record the Task 3 review boundary**

Record responsive behavior and mode-specific action evidence. Do not commit.

---

### Task 4: Actual-App Flow, Responsive Gate and Safety

**Files:**
- Modify: `tests/cookbook-product.spec.ts`
- Modify: `tests/no-production-network.spec.ts`
- Modify: `docs/superpowers/plans/2026-08-10-friendly-recipe-view-modes.md` — mark completed steps only after fresh evidence.

**Interfaces:**
- Consumes completed view-mode UI and existing isolated V6 Playwright server.
- Produces browser evidence for URL restoration, responsive behavior and loopback-only network use.

- [x] **Step 1: Write the actual-app view-state scenario**

```ts
test("keeps the friendly view, search and filters through reload and browser history", async ({ page }) => {
  await page.goto("#/recipes");
  await expect(page.getByRole("button", { name: "ดูง่าย" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("searchbox", { name: "ค้นหาชื่อหรือรหัสสูตร" }).fill("เนื้อ");
  await page.getByRole("button", { name: "ตัวกรอง" }).click();
  await page.getByLabel("ประเภทสูตร").selectOption("sellable_menu");
  await page.getByRole("button", { name: "รายการย่อ" }).click();
  await expect(page).toHaveURL(/q=.*&kind=sellable_menu&view=compact/);
  await page.reload();
  await expect(page.getByRole("button", { name: "รายการย่อ" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("searchbox", { name: "ค้นหาชื่อหรือรหัสสูตร" })).toHaveValue("เนื้อ");
  await page.goBack();
  await expect(page.getByRole("button", { name: "ดูง่าย" })).toHaveAttribute("aria-pressed", "true");
});
```

- [x] **Step 2: Add mode-specific actual-app assertions**

Assert:

- `/recipes?mode=work` has `เปิดใบงาน` and no edit action.
- `/recipes?mode=manage` has the manage table at 1440px.
- At 430px, the manage table is hidden, manage cards are visible and `document.documentElement.scrollWidth === document.documentElement.clientWidth`.
- All 87 recipes remain reachable after clearing search and filters.

- [x] **Step 3: Preserve the loopback-only network guard**

Update `no-production-network.spec.ts` to navigate read, compact, work and manage modes while rejecting any request whose hostname is not `127.0.0.1`, `localhost`, `[::1]` or equivalent canonical loopback.

- [ ] **Step 4: Run the full sequential gate**

Run in this order and stop at the first product assertion failure:

```bash
./node_modules/.bin/vitest run
./node_modules/.bin/eslint .
./node_modules/.bin/tsc -b --pretty false
./node_modules/.bin/vite build
./node_modules/.bin/playwright test tests/cookbook-product.spec.ts tests/no-production-network.spec.ts
./node_modules/.bin/playwright test tests/media-print.spec.ts
./node_modules/.bin/playwright test --config playwright.v6.local.config.ts tests/cookbook-v6-persistence.spec.ts
/opt/homebrew/bin/git diff --check
```

Expected:

- unit, lint, typecheck and build exit 0;
- actual-app tests pass at desktop and 430px;
- existing PDF/media tests remain green;
- isolated V6 stale-save test remains green;
- diff check exits 0.

- [x] **Step 5: Verify source safety**

Run:

```bash
(cd /Users/trirongyinwichapoon/tt3p/vault/nntn/Operations/CookBook/sot/v4-2026-08-05 && shasum -c SHA256SUMS.txt)
shasum -a 256 /Users/trirongyinwichapoon/tt3p/vault/nntn/Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json
test ! -e /Users/trirongyinwichapoon/tt3p/vault/nntn/Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json
```

Expected: V4 `5/5 OK`, V5 SHA unchanged from the start of this task, and real V6 remains absent unless TINE separately authorizes a real save.

- [x] **Step 6: Request independent Codex verification**

Verifier checks the approved spec against the final diff, runs focused tests, confirms mode/action separation, and reports `PASS` or exact residual blockers. Claude availability is not required.

- [x] **Step 7: Prepare the final review boundary**

Report changed files, fresh gate counts, source safety and the Chrome/profile limitation if actual browser automation cannot launch. Do not commit, push or deploy.
