# Primary Recipe Work Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace ingredient-level “workstage” configuration as the normal path with one human-readable Primary Recipe Work Sheet choice, while preserving existing line-level routing, component-recipe ownership, and Save → Work → Print behavior.

**Architecture:** Add an optional `primaryWorkStage` policy to each V6 recipe and one atomic domain edit that applies the approved transition rules to the materialized `workDocuments`. Recipe Editor derives legacy single-stage values without mutating on open, presents the primary choice first, and moves per-line/per-step routing into a collapsed advanced section. A shared language module supplies the same Thai labels to Library, Editor, Work, and Print without renaming internal `WorkStage` types or URL values.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Vitest, Testing Library, Playwright, existing Cookbook V6 document client.

## Global Constraints

- Canonical user terms are `ชุดสูตร`, `ใบงานหลักของสูตร`, `เตรียมล่วงหน้า`, `ปรุงหน้าเตา`, `จัดเสิร์ฟ`, and `แยกบางรายการไปใบงานอื่น`.
- `หมวดหมู่`, `จุดงาน`, `จุดงานหลัก`, and `ข้อยกเว้นการพิมพ์` must not remain primary labels in Recipe Editor, Library, Work, or Print.
- A Recipe Set groups recipes; it never changes work-sheet routing.
- A Component Recipe keeps its own work sheets when a parent menu changes.
- A Direct Ingredient never becomes a Kitchen Phase or a work sheet.
- Preserve the internal values `prep`, `cook`, and `service`; do not migrate URLs or print-planner types.
- Existing V6 documents without `primaryWorkStage` remain valid and are not mutated merely by opening a page.
- Do not add dependencies, a new token layer, animation libraries, database code, or print-planner state.
- Tests use isolated V6/V5 vaults and must not write the real V5/V6 documents.
- V4 SHA256SUMS remains 5/5; Stock V1/V2, auth, Supabase, production, deployment, MAW, and CROO remain untouched.
- Do not commit implementation without a separate direct TINE instruction.

---

## File Structure

- `src/domain/work/workSheetLanguage.ts` — the single user-facing Thai label/description map for the three Kitchen Phases.
- `src/domain/cookbookV6/types.ts` — optional persisted `primaryWorkStage` policy.
- `src/domain/cookbookV6/parseCookbookV6.ts` — accepts absent policy, rejects invalid present values, and preserves absence.
- `src/domain/cookbookV6/recipeWorkSheets.ts` — pure legacy inference and membership helpers; no React or persistence.
- `src/domain/cookbookV6/editCookbookV6.ts` — one atomic `recipe-primary-work-stage-update` edit and new-line default behavior.
- `src/features/recipe/RecipeEditor.tsx` — human primary path, effective-summary derivation, and collapsed routing controls.
- `src/features/recipe/recipe-editor.css` — responsive radio cards, badges, and advanced ledger using existing tokens.
- `src/features/library/RecipeLibraryPage.tsx` — `ช่วงงานครัว` filter language.
- `src/features/work/WorkStagePage.tsx` — `ใบงาน` navigation, errors, and empty states.
- `src/features/print/PrintCenterPage.tsx`, `PrintCollectionPicker.tsx`, `CookbookBooklet.tsx`, `WorkstationCard.tsx` — `ชุดสูตร` and `ใบงาน` language with the shared phase labels.
- Unit, component, and Playwright tests beside the changed behavior.

---

### Task 1: Lock the V6 Primary Work Sheet Contract

**Files:**
- Create: `src/domain/cookbookV6/recipeWorkSheets.ts`
- Create: `src/domain/cookbookV6/recipeWorkSheets.test.ts`
- Modify: `src/domain/cookbookV6/types.ts`
- Modify: `src/domain/cookbookV6/parseCookbookV6.ts`
- Modify: `src/domain/cookbookV6/parseCookbookV6.test.ts`

**Interfaces:**
- Produces: `primaryWorkStage?: CookbookV6Stage` on `CookbookV6Recipe`.
- Produces: `inferPrimaryWorkStage(recipe: CookbookV6Recipe): CookbookV6Stage | null`.
- Produces: `ingredientWorkStages(recipe, lineId): CookbookV6Stage[]` and `isInheritedIngredientRouting(recipe, lineId, primary): boolean` for Editor presentation.

- [ ] **Step 1: Write parser RED tests for absent, valid, and invalid policies**

Add assertions that an absent key stays absent, `primaryWorkStage: "prep"` round-trips, and `primaryWorkStage: "packing"` throws `INVALID_COOKBOOK_DOCUMENT`.

- [ ] **Step 2: Run parser tests and verify RED**

Run: `npm test -- src/domain/cookbookV6/parseCookbookV6.test.ts`

Expected: the valid-property assertion fails because the parser drops the field.

- [ ] **Step 3: Add the optional type and strict parser branch**

Use a conditional object spread so absent input remains absent rather than becoming `primaryWorkStage: undefined`.

- [ ] **Step 4: Run parser tests and verify GREEN**

Run: `npm test -- src/domain/cookbookV6/parseCookbookV6.test.ts`

- [ ] **Step 5: Write inference RED tests**

Cover explicit policy wins, exactly one legacy document infers, zero documents returns `null`, and mixed Cook/Service returns `null`.

- [ ] **Step 6: Implement the pure inference and membership helpers**

Keep the helper read-only. It must not add a property or modify `workDocuments`.

- [ ] **Step 7: Run the focused domain tests**

Run: `npm test -- src/domain/cookbookV6/parseCookbookV6.test.ts src/domain/cookbookV6/recipeWorkSheets.test.ts`

Expected: PASS.

### Task 2: Apply Primary Work Sheet Changes Atomically

**Files:**
- Modify: `src/domain/cookbookV6/editCookbookV6.ts`
- Modify: `src/domain/cookbookV6/editCookbookV6.test.ts`

**Interfaces:**
- Consumes: `primaryWorkStage` and inference helpers from Task 1.
- Produces edit: `{ type: "recipe-primary-work-stage-update"; recipeId: string; stage: CookbookV6Stage }`.
- Guarantees: the edit updates policy, ingredient memberships, method stages, and work-document step IDs in one parsed transaction.

- [ ] **Step 1: Write RED tests for the four transition classes**

Cover:

1. no documents → all active ingredients and methods move to the selected phase;
2. mixed legacy documents → effective memberships stay unchanged and only the selected phase becomes primary;
3. explicit Prep → Cook → only exact-Prep ingredient lines and Prep methods move;
4. Component Recipe document bytes remain unchanged when its parent menu changes.

- [ ] **Step 2: Verify the new edit is RED**

Run: `npm test -- src/domain/cookbookV6/editCookbookV6.test.ts`

Expected: TypeScript/test failure because `recipe-primary-work-stage-update` does not exist.

- [ ] **Step 3: Implement the minimal atomic edit**

For first selection with no documents, create only the selected document and include active lines plus all method steps after setting their stage. For first selection with existing documents, preserve all memberships and method stages. For A → B, move ingredients whose membership is exactly `[A]`, move method steps whose stage is A, and preserve empty/multiple/different routing.

- [ ] **Step 4: Make new ingredients inherit the explicit primary phase**

Update `stagesForNewLine` so `requested` wins, then explicit `primaryWorkStage`, then the existing one-document legacy fallback.

- [ ] **Step 5: Run focused domain tests and the full cookbookV6 directory**

Run: `npm test -- src/domain/cookbookV6`

Expected: PASS with the prior edit cases unchanged.

### Task 3: Build the Human Recipe Editor Path

**Files:**
- Modify: `src/features/recipe/RecipeEditor.tsx`
- Modify: `src/features/recipe/recipe-editor.css`
- Modify: `src/features/recipe/RecipeEditor.test.tsx`

**Interfaces:**
- Consumes: `inferPrimaryWorkStage`, membership helpers, and `recipe-primary-work-stage-update`.
- Produces: one `ใบงานหลักของสูตร` radiogroup and one collapsed `แยกบางรายการไปใบงานอื่น` details section.

- [ ] **Step 1: Replace old component expectations with RED human-path tests**

Assert:

- the collection combobox is named `ชุดสูตร` and its helper is exact;
- RCP-PREP-ONLY displays inferred `เตรียมล่วงหน้า` without saving on open;
- RCP-NO-STAGE displays no selected primary and keeps unrelated saving allowed;
- selecting a primary on an empty legacy recipe assigns its active line;
- RCP-011 mixed routing is not guessed;
- normal ingredient rows show `อยู่ในใบ…ตามสูตร` or `แยกไปใบ…` badges;
- advanced ingredient/method controls are absent from the accessibility tree until `แยกบางรายการไปใบงานอื่น` is expanded.

- [ ] **Step 2: Run RecipeEditor tests and verify RED**

Run: `npm test -- src/features/recipe/RecipeEditor.test.tsx`

Expected: failures reference missing `ชุดสูตร` and `ใบงานหลักของสูตร` controls.

- [ ] **Step 3: Add primary policy to the draft and edit builder**

Derive the display value with `inferPrimaryWorkStage`. Emit `recipe-primary-work-stage-update` only when a non-null effective value differs from the persisted explicit value; this persists safe legacy inference on an actual save but never on open.

- [ ] **Step 4: Render the primary radio cards and live outcome**

Use one labeled radiogroup with 44px targets and exact copy:

- `เตรียมล่วงหน้า — ทำเป็นหม้อหรือเป็นชุดก่อนเปิดขาย`
- `ปรุงหน้าเตา — ทำเมื่อมีออเดอร์`
- `จัดเสิร์ฟ — ตัก ประกอบ หรือจัดจาน`

The `aria-live="polite"` summary describes effective work sheets rather than ingredient names.

- [ ] **Step 5: Move routing controls into one native details section**

Keep ingredient and method edit semantics, but render their multi/single-phase controls in a separate routing ledger. Main ingredient/method rows show read-only human badges. Keep the explicit warning `ยังไม่อยู่ในใบงาน — รายการนี้จะไม่ถูกพิมพ์`.

- [ ] **Step 6: Default newly added steps to the primary phase**

When primary is selected, `เพิ่มขั้นตอน` creates the draft step with that phase. With no primary it remains blank and validation says `เลือกใบงานของขั้นตอนที่ N`.

- [ ] **Step 7: Add responsive CSS without changing the visual system**

Use the existing green/brass tokens, native details, 44px targets, and grid collapse at notebook/mobile widths. Do not add nested cards, gradients, or animation dependencies.

- [ ] **Step 8: Run RecipeEditor tests and typecheck**

Run: `npm test -- src/features/recipe/RecipeEditor.test.tsx && npm run typecheck`

Expected: PASS.

### Task 4: Use One Human Language Across Library, Work, and Print

**Files:**
- Create: `src/domain/work/workSheetLanguage.ts`
- Create: `src/domain/work/workSheetLanguage.test.ts`
- Modify: `src/features/library/RecipeLibraryPage.tsx`
- Modify: `src/features/library/RecipeLibraryPage.test.tsx`
- Modify: `src/features/home/CookbookHomePage.tsx`
- Modify: `src/features/work/WorkStagePage.tsx`
- Modify: `src/features/work/WorkStagePage.test.tsx`
- Modify: `src/features/print/PrintCenterPage.tsx`
- Modify: `src/features/print/PrintCenterPage.test.tsx`
- Modify: `src/features/print/PrintCollectionPicker.tsx`
- Modify: `src/features/print/PrintCollectionPicker.test.tsx`
- Modify: `src/features/print/CookbookBooklet.tsx`
- Modify: `src/features/print/WorkstationCard.tsx`
- Modify affected print/media tests that assert the approved visible labels.

**Interfaces:**
- Produces: `KITCHEN_PHASE_LABELS: Record<WorkStage, "เตรียมล่วงหน้า" | "ปรุงหน้าเตา" | "จัดเสิร์ฟ">`.
- Produces: `KITCHEN_PHASE_DESCRIPTIONS` for the Editor helper copy.

- [ ] **Step 1: Write RED tests for the shared map and cross-surface labels**

Assert the map values exactly and update page tests to expect `ช่วงงานครัว`, `ทุกใบงาน`, `เลือกใบงานที่จะพิมพ์`, `A5 ใบงาน`, and `ชุดสูตร` language.

- [ ] **Step 2: Run the focused page tests and verify RED**

Run: `npm test -- src/domain/work/workSheetLanguage.test.ts src/features/library/RecipeLibraryPage.test.tsx src/features/work/WorkStagePage.test.tsx src/features/print/PrintCenterPage.test.tsx src/features/print/PrintCollectionPicker.test.tsx`

- [ ] **Step 3: Add the shared language map and replace local label maps**

Internal route values and `WorkStage` remain unchanged. Printed A5 cards use the same three phase names so users do not learn a second vocabulary.

- [ ] **Step 4: Replace technical or ambiguous copy**

Use:

- Library filter: `ช่วงงานครัว` / `ทุกใบงาน`;
- Work navigation: `เลือกใบงาน` / `ทุกใบงาน`;
- Print advanced control: `เลือกใบงานที่จะพิมพ์` / `ทุกใบงาน`;
- collection actions: `พิมพ์ชุดสูตร`, `ชุดสูตรนี้ยังไม่มีสูตร`, `ยังไม่จัดชุดสูตร`;
- errors name `ใบงาน`, never schema or adapter terms.

- [ ] **Step 5: Run focused page tests**

Run the command from Step 2 again. Expected: PASS.

### Task 5: Prove Save → Work → Print and Component Ownership

**Files:**
- Modify: `tests/cookbook-v6-persistence.spec.ts`
- Modify: `tests/cookbook-product.spec.ts`
- Modify: `tests/media-print.spec.ts` only where visible phase labels changed.

**Interfaces:**
- Consumes the UI and persisted edit contract from Tasks 1–4.
- Proves the exact user path and absence of component-recipe side effects.

- [ ] **Step 1: Write an E2E RED path using the new primary control**

In the isolated V6 vault, open RCP-021, verify no legacy primary is guessed, choose `จัดเสิร์ฟ`, preserve its Cook-routed lines as routed items, save, reload, and verify Work/Print show identical effective documents.

- [ ] **Step 2: Add a component-ownership assertion**

Capture a referenced Component Recipe before the parent save and assert its ingredients, methods, `primaryWorkStage`, and `workDocuments` are unchanged after the parent menu changes.

- [ ] **Step 3: Verify E2E is RED before implementation-dependent assertions pass**

Run: `npm run test:e2e:v6`

Expected before Tasks 1–4: locator failure for `ใบงานหลักของสูตร`; after implementation: PASS.

- [ ] **Step 4: Add responsive assertions at 1440px, 1280px, and 430px**

Assert the primary controls, routing details summary, and save bar have no horizontal overflow and every phase target is at least 44px high.

- [ ] **Step 5: Run the isolated persistence and product E2E suites**

Run: `npm run test:e2e:v6 && npx playwright test tests/cookbook-product.spec.ts tests/media-print.spec.ts`

Expected: PASS with no real V6 mutation.

### Task 6: Sequential Regression and Safety Gate

**Files:**
- Verify only; fix only failures caused by this feature.

- [ ] **Step 1: Record safety identities before tests**

Record `git diff`, V4 `SHA256SUMS.txt` results, and real V5/V6 hashes. Confirm test configs point to isolated cache vaults.

- [ ] **Step 2: Run required verification sequentially**

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npm run test:e2e
npm run test:e2e:local-draft
npm run test:e2e:v6
git diff --check
```

- [ ] **Step 3: Re-check frozen and real documents**

V4 must remain 5/5 and real V5/V6 hashes must equal Step 1. If any identity changes, stop and report the exact artifact before any cleanup.

- [ ] **Step 4: Inspect the actual application with the existing Chrome profile when available**

Verify RCP-015 shows oyster sauce as `อยู่ในใบเตรียมตามสูตร`, RCP-021 is not guessed, and Library → Editor → Work → Print uses the approved language without horizontal overflow.

- [ ] **Step 5: Report without committing**

Report changed paths, RED/GREEN evidence, unit/browser/E2E counts, safety hashes, and remaining risks. Leave implementation uncommitted until TINE gives a separate commit instruction.
