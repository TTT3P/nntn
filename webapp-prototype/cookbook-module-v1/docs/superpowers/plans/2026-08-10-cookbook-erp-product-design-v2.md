# Cookbook ERP Product Design v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a coherent Cookbook ERP shell, Role Center, and standard page templates while preserving every verified recipe, persistence, readiness, dependency, Work, and Print behavior.

**Architecture:** Keep the current React/domain/data boundaries. Add presentation-only shell and overview components, route honest empty-state modules, and normalize shared visual patterns through the existing `product.css` tokens. Existing feature components continue to consume the same providers.

**Tech Stack:** React 19, React Router, TypeScript, CSS, Vitest, Testing Library, Playwright, Vite.

## Global Constraints

- No new dependency.
- No writes to V4, real V5, real V6, Stock V1/V2, Supabase, auth, production, deployment, MAW, or CROO.
- No commit without a separate TINE instruction.
- Use current PRD, `docs/DESIGN.md`, and the four approved preview images as the design contract.
- Preserve A5/A4 print-sheet CSS and business behavior.
- Use TDD for every behavior change.

---

### Task 1: ERP shell and route contract

**Files:**
- Modify: `src/app/AppShell.test.tsx`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/product.css`

**Interfaces:**
- Produces: persistent navigation links, mobile drawer control, `/home` root target, stable deep links.

- [ ] Add failing tests for sidebar landmarks, navigation ordering, active route, mobile menu control, and `/` redirecting to `/home`.
- [ ] Run targeted tests and confirm failure because the ERP shell and home route do not exist.
- [ ] Implement semantic sidebar/topbar shell without changing provider or feature contracts.
- [ ] Run targeted tests until green.

### Task 2: Data-derived Role Center

**Files:**
- Create: `src/features/home/CookbookHomePage.test.tsx`
- Create: `src/features/home/CookbookHomePage.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/product.css`

**Interfaces:**
- Consumes: current Cookbook document snapshot and recipe readiness map.
- Produces: `/home` page with exact document-derived counts and action links.

- [ ] Add failing tests with a controlled document for total, kind, ready/waiting, and action destinations.
- [ ] Run the test and confirm failure because the page is absent.
- [ ] Implement the Role Center with fail-closed loading/error behavior and no synthetic metrics.
- [ ] Run the test until green.

### Task 3: Honest ERP module templates

**Files:**
- Create: `src/features/modules/CookbookModulePages.test.tsx`
- Create: `src/features/modules/CookbookModulePages.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/product.css`

**Interfaces:**
- Produces: `/branches`, `/knowledge`, and `/settings` pages with common header, purpose, and honest empty state.

- [ ] Add failing route tests for the three modules and assert that no fake business records appear.
- [ ] Run targeted tests and confirm the routes are missing.
- [ ] Implement the module templates and meaningful next actions using only local navigation.
- [ ] Run targeted tests until green.

### Task 4: Existing page-template alignment

**Files:**
- Modify: `src/features/library/RecipeLibraryPage.tsx`
- Modify: `src/features/recipe/RecipeDetailPage.tsx`
- Modify: `src/features/recipe/RecipeEditor.tsx`
- Modify: `src/features/work/WorkStagePage.tsx`
- Modify: `src/features/print/PrintCenterPage.tsx`
- Modify: `src/app/product.css`
- Modify: `src/features/print/print.css`
- Modify: existing feature tests only when a stable semantic contract is added.

**Interfaces:**
- Preserves: all domain calls, route state, save behavior, print planning, and test selectors.
- Produces: shared page heading/action/content hierarchy across all primary workflows.

- [ ] Add or refine semantic assertions for page landmarks and actions before changing markup.
- [ ] Confirm targeted tests fail only for the new presentation contract.
- [ ] Apply shared classes/components without changing data transformation or action behavior.
- [ ] Run feature tests until green.

### Task 5: Verification and visual gate

**Files:**
- Modify only test/docs files needed to record reproducible viewport commands.

**Interfaces:**
- Consumes: approved preview images at 1440px.
- Produces: fresh unit/static/build evidence and the best available visual evidence in this sandbox.

- [ ] Run targeted unit tests, then full Vitest.
- [ ] Run lint, typecheck, and build.
- [ ] Run browser print/export and E2E gates sequentially when Chrome is available.
- [ ] Start a fresh preview origin and capture or report the exact browser-environment blocker.
- [ ] Run Impeccable static audit where supported and manually check its binding bans in React/CSS otherwise.
- [ ] Verify V4 checksums and real V5/V6 hashes remain unchanged.

