# Food Cost Calculation Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the CP4 pure Food Cost engine and executable golden examples without blocking Cookbook recipe, Work or Print flows.

**Architecture:** Add an isolated `src/domain/foodCost/` module. Exact decimal/fraction inputs become internal rational values; a direct-line calculator consumes explicit Purchase Pack, conversion and yield evidence; a graph calculator resolves component recipes recursively and returns partial local results instead of throwing. Existing Recipe/Work/Print projections remain untouched except for regression tests proving their exclusion boundary.

**Tech Stack:** TypeScript 6, Vitest, existing Cookbook V6 and Ingredient Master domain types; no new dependency.

## Global Constraints

- Follow [`docs/superpowers/specs/2026-08-13-food-cost-calculation-contract-design.md`](../specs/2026-08-13-food-cost-calculation-contract-design.md).
- Apply TDD: every production behavior starts with an observed failing test.
- Do not parse arbitrary Thai quantity prose or invent conversion/yield evidence.
- Cost failure is local; Recipe, Work, SOP and Print remain usable.
- Do not touch Stock V1/V2, Supabase, auth, production, deployment, MAW or CROO.
- Do not commit without a separate TINE instruction; use diff hashes and HANDOFF checkpoints instead.

---

### Task 1: Exact decimal and rational arithmetic

**Files:**
- Create: `src/domain/foodCost/exactNumber.ts`
- Create: `src/domain/foodCost/exactNumber.test.ts`

**Interfaces:**
- Produces: `parseExactNumber(text): ExactNumber | null`, `multiply`, `divide`, `add`, `compare`, `roundHalfUp`, and stable numerator/denominator serialization.
- Consumes: no application state.

- [x] Write RED tests for integer, decimal, `1/2`, invalid/negative input, exact addition and half-up rounding.
- [x] Run `vitest` and verify failure because `exactNumber.ts` does not exist.
- [x] Implement normalized `bigint` numerator/positive-denominator arithmetic without floating-point conversion.
- [x] Run the focused test and keep all assertions green.

### Task 2: Direct ingredient cost basis

**Files:**
- Create: `src/domain/foodCost/types.ts`
- Create: `src/domain/foodCost/directIngredientCost.ts`
- Create: `src/domain/foodCost/directIngredientCost.test.ts`

**Interfaces:**
- Consumes: explicit costing quantity, Cost Observation with nested Purchase Pack, optional conversion evidence, approved yield and snapshot time.
- Produces: `calculateDirectIngredientCost(input): DirectLineCostResult` with `ready` or one stable `incomplete` reason plus warning codes.

- [x] Write RED golden tests for 3.2 L liquid `2.60 THB`, 30-egg tray `8.00 THB`, missing spoon conversion, approved spoon conversion `0.25 THB`, usable yield `67.50 THB`, 30-day fresh and 31-day stale.
- [x] Verify RED because the calculator is absent.
- [x] Implement observation eligibility, exact metric conversion, explicit conversion, yield division, THB-only policy and warning-only staleness.
- [x] Run focused tests and confirm all direct examples pass.

### Task 3: Recursive recipe projection and partial results

**Files:**
- Create: `src/domain/foodCost/calculateRecipeFoodCost.ts`
- Create: `src/domain/foodCost/calculateRecipeFoodCost.test.ts`

**Interfaces:**
- Consumes: `FoodCostRecipeInput[]`, evidence indexed by Ingredient Specification and one Cost Snapshot time.
- Produces: ordered line results, Known Cost Subtotal, Cost Coverage, nullable complete batch/portion/profitability metrics and stable warnings.

- [x] Write RED tests for a `20 THB / 1000 ml` child used at `100 ml`, an incomplete child with preserved parent subtotal, missing yield, unit mismatch, missing child and a cycle.
- [x] Write RED tests for `100 THB / 10 portions / 50 THB selling price` and exact-sum-before-rounding.
- [x] Verify failures are missing production functions, not malformed fixtures.
- [x] Implement depth-first memoized calculation with a recursion-stack cycle guard and no mutation of inputs.
- [x] Serialize the same result twice and assert byte equality.
- [x] Run focused tests green.

### Task 4: Kitchen boundary regressions and durable checkpoint

**Files:**
- Modify: `src/features/work/WorkStagePage.test.tsx`
- Modify: `src/features/print/WorkstationCard.test.tsx`
- Modify: `docs/HANDOFF.md`
- Modify: `docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: CP4 result only in tests; no Work/Print production consumer.
- Produces: evidence that cost details and cost failures remain outside kitchen documents.

- [x] Add RED boundary assertions using price, pack, supplier, margin and incomplete-cost sentinels; the production change that would fail them is any Work/Print rendering of Food Cost evidence.
- [x] Keep production Work/Print unchanged and confirm existing exclusion behavior passes.
- [x] Run full unit, lint, typecheck, build and `git diff --check`.
- [x] Verify V4 `5/5`, V5 SHA `9da9f445...637e7` and V6 SHA `96775abb...1695` remain unchanged.
- [x] Record exact counts, artifact diff hash and browser-test boundary in HANDOFF; do not claim CP5 UI, managed persistence, migration or deployment.
