# ERP Print Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the approved ERP-style Print Center with grouped selection, explicit output/dependency choices, proof preview, and a real reading-order booklet while preserving existing A4/A5 print behavior.

**Architecture:** Preserve the existing snapshot capture and print planner as the canonical execution path. Add optional recipe category metadata, a pure collection-grouping helper, and a dedicated booklet projection component. Refactor only the Print Center presentation and mode orchestration; readiness, dependency graph, work-document projection, and physical station-card rendering remain existing sources of truth.

**Tech Stack:** React 19, TypeScript, React Router, Vitest/Testing Library, Playwright, CSS named pages.

## Global Constraints

- Follow `docs/superpowers/specs/2026-08-10-erp-print-center-design.md`.
- Use TDD: every production behavior starts with a focused failing test.
- No recipe-name heuristics for grouping.
- No new package.
- No real V4/V5/V6 mutation and no real draft creation in tests.
- Cost basis must not appear in kitchen output.
- Do not touch Stock V1/V2, auth, Supabase, production, deployment, MAW, or CROO.
- Do not commit without a separate explicit TINE request.

---

### Task 1: Preserve editable category metadata and derive print collections

**Files:**
- Modify: `src/domain/cookbook/types.ts`
- Modify: `src/domain/cookbookV6/projectCookbookV6.ts`
- Create: `src/features/print/printCollections.ts`
- Create: `src/features/print/printCollections.test.ts`

**Interfaces:**
- Produces `RecipeVersion.category?: string | null`.
- Produces `buildPrintCollections(recipes: RecipeVersion[]): PrintCollection[]` where each collection has `key`, `label`, and sorted `recipes`.
- Print Center consumes the helper without inspecting recipe names.

- [ ] Write a failing test proving V6 category text groups recipes and kind fallback groups blank categories.
- [ ] Run `npm test -- src/features/print/printCollections.test.ts` and confirm the helper is missing.
- [ ] Add optional category metadata to the projection and implement the pure grouping helper.
- [ ] Re-run the focused test and relevant V6 projection tests.

### Task 2: Render a reading-order Cookbook booklet

**Files:**
- Create: `src/features/print/CookbookBooklet.tsx`
- Create: `src/features/print/CookbookBooklet.test.tsx`
- Modify: `src/features/print/print.css`

**Interfaces:**
- Consumes selected `RecipeVersion[]`, readiness map, and `includeComponents` label/context.
- Produces accessible `.cookbook-booklet` with cover, contents, and `.cookbook-page--recipe` articles.

- [ ] Write failing tests for cover, contents order, component reference, missing method/yield `รอเติม`, and absence of cost/technical copy.
- [ ] Run the focused test and confirm the component is missing.
- [ ] Implement minimal reading-order markup using only captured recipe fields.
- [ ] Add named A5 portrait print CSS without changing workstation/two-up geometry.
- [ ] Re-run focused tests.

### Task 3: Replace the flat control form with the approved ERP workspace

**Files:**
- Modify: `src/features/print/PrintCenterPage.test.tsx`
- Modify: `src/features/print/PrintCenterPage.tsx`
- Modify: `src/features/print/print.css`

**Interfaces:**
- Adds local `OutputIntent = "master" | "station" | "booklet"`.
- Adds local `DependencyPolicy = "reference" | "include"`.
- Existing `PrintTemplate`, stage, multiplier, preview mode, planner, and `window.print()` remain in use.

- [ ] Add failing tests for the three intent buttons, grouped `<details>`, name/code search, selected-set summary, clear selection, and explicit dependency policy.
- [ ] Run the focused Print Center test and verify failures are caused by the old flat interface.
- [ ] Implement searchable grouped selection and selected summary while retaining exact checkbox accessible names.
- [ ] Map `station` to planner template `station`, `master` to `two-up`, and `booklet` to the new booklet projection.
- [ ] For reference-only booklet use selected recipes; for include-components booklet use dependency-first reachable recipes.
- [ ] Preserve stage, multiplier, and ready/all controls inside a compact advanced section for A4/A5.
- [ ] Implement proof header counts and paper-size copy without technical implementation language.
- [ ] Re-run focused tests until green.

### Task 4: Lock print and responsive behavior

**Files:**
- Modify: `src/features/print/print.css`
- Modify: `tests/media-print.spec.ts`
- Modify: `tests/cookbook-product.spec.ts`

**Interfaces:**
- Normal screen uses `.print-workspace`, `.print-sidebar`, and `.print-proof`.
- Print media hides shell/sidebar/proof chrome and emits only the selected output pages.

- [ ] Write failing browser assertions for desktop two-pane structure and booklet cover/contents visibility.
- [ ] Add responsive CSS that stacks below the desktop breakpoint without changing physical page dimensions.
- [ ] Add print CSS that hides new controls and retains existing exact named-page rules.
- [ ] Run focused unit and Playwright discovery/targeted gates.

### Task 5: Sequential regression and safety verification

**Files:**
- Verification only unless a failing regression requires an in-scope fix.

**Interfaces:**
- No new interface.

- [ ] Run focused Vitest for Print Center, collections, booklet, planner, and WorkstationCard.
- [ ] Run full unit suite.
- [ ] Run lint and typecheck.
- [ ] Run build.
- [ ] Run browser/export/E2E/local-draft sequentially where the environment supports Chrome.
- [ ] Run `git diff --check`.
- [ ] Verify V4 checksums remain 5/5 and hash any pre-existing real V5/V6 document before/after without writing it.
- [ ] Report changed files, exact pass counts, browser gaps, and remaining booklet printer/binding risk.

## Self-review

- Spec coverage: Tasks 1–4 cover grouping, outputs, dependency policy, booklet, responsive and print behavior; Task 5 covers regression and safety.
- Placeholder scan: no implementation placeholder is required for the approved initial scope; explicit component selection remains excluded by the approved two-policy initial interface.
- Type consistency: `RecipeVersion.category`, `PrintCollection`, `OutputIntent`, and `DependencyPolicy` are defined before their consumers.

