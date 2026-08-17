# Food Cost Human Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่มหน้า `ต้นทุนสูตร` ที่คำนวณจาก Cookbook V6 และ Ingredient Master จริง แสดง subtotal/coverage/ข้อมูลที่ขาดอย่างเป็นมิตร และไม่บล็อกงานครัวส่วนอื่น

**Architecture:** สร้าง pure adapter แปลงเอกสารปัจจุบันเป็น input ของ CP4 โดยไม่เดาหน่วยหรือหลักฐาน แล้วสร้าง pure presentation model สำหรับแปลผลเป็นภาษาไทย หน้า React อ่านสอง provider ปัจจุบันและ render list/detail จาก presentation model เท่านั้น การคำนวณผิดหรือข้อมูลขาดอยู่เฉพาะบรรทัดต้นทุน; Recipe, Work, SOP และ Print ไม่รับ dependency ใหม่

**Tech Stack:** React 19, TypeScript 6, React Router, Vitest, Testing Library, existing Cookbook V6/Ingredient Master providers and CP4 exact calculator; no new dependency

## Global Constraints

- Follow `docs/DESIGN.md`, `DEV BOOK/2026-07-30_devbook-digest.html` and `docs/superpowers/specs/2026-08-13-food-cost-human-workflow-design.md`.
- Use runtime data from existing providers only; no mock business data in production code.
- Missing evidence blocks only the affected cost line and complete-total claim; never Recipe, Work, SOP, Print or navigation.
- Do not expose domain codes, source internals, Stock IDs, supplier IDs or schema terms in UI copy.
- Do not write cost evidence, Cookbook V6, real V5/V6 or frozen V4.
- Do not touch Stock V1/V2, Supabase, auth, production, deployment, MAW or CROO.
- Do not commit without a separate TINE instruction.

---

### Task 1: Current-document adapter

**Files:**
- Create: `src/domain/foodCost/projectCurrentFoodCost.ts`
- Create: `src/domain/foodCost/projectCurrentFoodCost.test.ts`
- Modify: `src/domain/foodCost/directIngredientCost.ts`
- Modify: `src/domain/foodCost/directIngredientCost.test.ts`

**Interfaces:**
- Consumes: `CookbookV6Document`, `IngredientMasterSnapshot`, `snapshotAt`.
- Produces: `projectCurrentFoodCostInputs(document, master, snapshotAt): Omit<CalculateRecipeFoodCostInput, "recipeId">`.

- [x] Write RED tests proving active direct/component lines, approved observations, approved yield, exact purchase quantity and unit, and conservative recipe-yield parsing are projected without mutating inputs.
- [x] Write a RED test that approved `1 bottle = 700 g` evidence can cost a recipe quantity in grams through the mathematical inverse while retaining the original evidence ID.
- [x] Run focused tests and verify missing adapter/inverse behavior is the failure.
- [x] Implement the pure adapter; map one recorded purchase quantity to one purchase pack and omit pending/rejected evidence.
- [x] Extend approved conversion lookup to use an exact reciprocal when the approved tuple is the reverse direction; never infer density or a second unit.
- [x] Run focused tests green and serialize the adapter result twice to prove deterministic output.

### Task 2: Human presentation model

**Files:**
- Create: `src/features/foodCost/foodCostPresentation.ts`
- Create: `src/features/foodCost/foodCostPresentation.test.ts`

**Interfaces:**
- Consumes: current V6 recipes, `RecipeFoodCostProjection[]` and line names.
- Produces: `FoodCostRecipeView[]` with Thai status, subtotal, coverage, warnings, line explanations and sortable/filterable fields.

- [x] Write RED tests for complete, partial, zero-evidence, stale and component-incomplete projections.
- [x] Assert every `FoodCostIncompleteReason` maps to approved Thai copy and serialized output contains no uppercase system code.
- [x] Implement one exhaustive reason map and a pure view builder; preserve recipe/line order and never convert incomplete values to zero.
- [x] Run focused tests green.

### Task 3: Food Cost page and navigation

**Files:**
- Create: `src/features/foodCost/FoodCostPage.tsx`
- Create: `src/features/foodCost/FoodCostPage.test.tsx`
- Create: `src/features/foodCost/food-cost.css`
- Modify: `src/app/router.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/app/AppShell.test.tsx`
- Modify: `src/features/home/CookbookHomePage.tsx`

**Interfaces:**
- Consumes: `useCookbookDocument()`, `useIngredientMaster()`, Task 1 adapter and Task 2 presentation model.
- Produces: `/food-cost` list/detail workflow with search and filters `ทั้งหมด`, `คำนวณครบ`, `ยังขาดข้อมูล`, `ราคาเก่า`.

- [x] Write RED component tests for loading/error/empty, subtotal plus coverage, complete totals, stale warning, Thai missing-evidence copy, search/filter and usable navigation while partial.
- [x] Write RED shell/router tests for `ต้นทุนสูตร` in `จัดการระบบ`, active nav state and `/food-cost` rendering.
- [x] Implement the page with existing page-heading, toolbar, list, status and empty-state patterns; use no nested metric-card dashboard.
- [x] Add a home management link without changing Recipe/Work/Print routes.
- [x] Add responsive CSS for 1280/1440 and 393 widths, 44px controls, visible focus and reduced-motion compatibility.
- [x] Run Task 3 tests and the existing App/Home/Work/Print boundary tests green.

### Task 4: Browser smoke and checkpoint

**Files:**
- Create: `tests/cookbook-food-cost.spec.ts`
- Modify: `docs/HANDOFF.md`
- Modify: `docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: production route and isolated V6/Ingredient Master fixtures.
- Produces: route/interaction evidence and durable CP5 checkpoint.

- [x] Write browser assertions that `/food-cost` opens, search/filter work, partial data leaves Recipe and Work links usable, and no system code or cost data appears in Work/Print.
- [x] Run focused browser smoke in the available `tt3p` Chrome lane; record any environment limitation separately from product assertions. **Evidence 2026-08-14:** the current Chrome connector opened the isolated V6 fixture, verified search/status presentation, recipe deep links and reload, Work cost isolation, and zero horizontal overflow at `1280 × 800` and `393 × 852`. The separate CLI Playwright runner still exits when launching system Chrome and is not counted as this browser pass.
- [x] Run full sequential Vitest, ESLint, TypeScript, Vite build and `git diff --check`.
- [x] Verify V4 `SHA256SUMS.txt` is `5/5 OK`, V5 SHA remains `9da9f445...637e7`, and V6 SHA remains `96775abb...1695`.
- [x] Record exact counts, artifact hashes and remaining managed-persistence boundary; do not claim publish, migration, accounting, deployment or production approval.
