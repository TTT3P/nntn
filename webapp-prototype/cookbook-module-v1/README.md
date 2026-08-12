# NNTN Cookbook

Isolated React/TypeScript Cookbook product under active local development. The current pilot reads and writes only through Cookbook-scoped local development adapters; it does not mutate Stock V1/V2, production Supabase, Storage, analytics, CDN, or any production service.

## Product direction

The approved next initiative adds a Cookbook-owned culinary Ingredient Master and reproducible Food Cost while preserving the Stock boundary:

- Cookbook owns Recipe Masters, Component Recipes, kitchen quantities, culinary ingredient identity, yield, Cost Basis and Food Cost projections.
- Stock owns SKU/package/vendor, on-hand quantity, receiving, dispensing and stock movements.
- Initial prices are imported with provenance and effective date. Any later Stock connection is read-only first.
- Initial Food Cost covers recursive component cost, batch/portion cost, selling price, Food Cost percentage, gross margin and missing-cost warnings.

Planning and implementation are coordinated through the [Wayfinder map](https://github.com/TTT3P/nntn/issues/22) and [GitHub Project](https://github.com/users/TTT3P/projects/5). Start with the [roadmap](docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md), [handoff](docs/wayfinder/2026-08-11-cookbook-ingredient-food-cost-handoff.md), [domain glossary](CONTEXT.md) and active [product design](docs/DESIGN.md).

Current rail checkpoint: CP4 Measurement + Food Cost remains the program frontier. A bounded local culinary-identity slice is now implemented under the [recipe ingredient selection design](docs/superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md): Recipe lines select one approved Ingredient Specification; changing culinary identity creates owner-selected recipe drafts through one atomic local revision ledger. This does not publish real data or replace the CP4 evidence gate. New ideas are routed to a named checkpoint or Cookbook Extension so they do not silently replace the active milestone.

The current evidence baseline is documented in the [ingredient/cost source audit](docs/research/2026-08-11-ingredient-cost-source-audit.md) and [convenience/export research](docs/research/2026-08-11-cookbook-convenience-export-research.md). Do not implement Food Cost by copying legacy `cost_per_unit_v1` values or inferring purchase-to-kitchen conversions.

The implementation-specific ERP pattern check is documented in [ERP patterns for recipe replacement](docs/research/2026-08-12-erp-patterns-for-replacement-tasks-7-9.md). It confirms the narrow contract used here: exact specification identity, unchanged approved recipe bytes, selected-only replacement drafts, atomic compare-and-swap publication, and separation of purchasing/cost evidence from kitchen documents.

## Local setup and run

Prerequisites: Node.js 20 or newer, npm, and Google Chrome for the verified browser/print checks. Run these commands from `webapp-prototype/cookbook-module-v1/` in the isolated Cookbook worktree; do not run them from Stock V1 or the production checkout.

```bash
npm ci
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/nntn-cookbook/` (or the loopback port printed by Vite if 5173 is unavailable). Keep the terminal open while using the pilot, then press `Ctrl-C` to stop it. Nothing is deployed and a reload restores the versioned fixture.

### Pilot operator check

Before kitchen use, confirm this short flow in Chrome:

1. Search by recipe name for `ข้าวหน้าเนื้อตุ๋น`.
2. Open its dependency and confirm `เนื้อตุ๋น (ราดข้าว)` is reachable.
3. Open Source Review and confirm conflicts/missing values remain visible instead of being guessed.
4. Open Service print and confirm cooked rice is `180 กรัม`, not the `72 กรัม` raw-rice cost basis.
5. Export JSON and confirm the browser downloads a prototype snapshot; it is not a save, approval, or production write.

The pilot is local and session-only. Do not enter new authoritative recipe values, treat DEMO media as kitchen evidence, or use this module for production approval or persistence. Run the complete release and print gates in [the verification guide](../docs/COOKBOOK-V1-VERIFICATION.md) before accepting a new commit for pilot use.

To exercise the production bundle locally:

```bash
npm run build
npm run preview -- --host 127.0.0.1
```

## Commands

- `npm run dev` starts the local Vite development server.
- `npm test` runs the Vitest suite once.
- `npm run lint` runs ESLint.
- `npm run typecheck` checks TypeScript without emitting files.
- `npm run build` creates the production bundle in `dist/`.
- `npm run test:browser` runs the focused print geometry/capacity harness in headless Chrome.
- `npm run test:browser:export` runs the real JSON download and object-URL lifecycle harness.
- `npm run test:e2e` builds the app, starts an isolated loopback preview on port 4187, and runs the Playwright QA suite.
- `npm run test:e2e:v6` prepares an isolated V6/Ingredient Master vault and verifies V6 persistence, ingredient selection, replacement safety, and the no-production-network boundary.

Browser evidence for V1 is empirical Chrome-only evidence. Playwright uses `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when supplied, otherwise detects common system Chrome/Chromium locations and only falls back to Playwright's bundled browser when one is already available. The test commands do not install or download a browser.

See [docs/HANDOFF.md](docs/HANDOFF.md) for scope, source precedence, limitations, and the separately gated future Supabase boundary.

## Ingredient Master migration core

The repository now contains a transport-neutral, test-first Ingredient Master migration core under `src/domain/ingredients/`. It can stage immutable source evidence, produce review proposals, record explicit decisions, publish an isolated canonical snapshot, relink recipe lines, report missing evidence, export exact JSON, and exercise an in-memory compare-and-swap store. The tracer is intentionally local and read-only with respect to real Cookbook artifacts:

```bash
npm run test:ingredients:inputs
npm test -- src/domain/ingredients/ingredientMigrationTracer.test.ts
```

The verified V1 inventory is 426 direct plus 93 component lines (519 total), including two missing prices and 44 lines across 39 recipes referencing 16 absent ingredient IDs. The current first set remains exactly 108 unresolved direct lines; the migration core does not manufacture owner decisions for either source.

This is not a Food Cost calculator, reconciliation UI, database migration, production cutover, rollback, or deployment. Those boundaries remain with issues #26, #28, and #31. No Ingredient Master records have been published to a real database, and the migration-core work does not access or write Stock V1/V2, Supabase, auth, cloud, deployment, MAW, or CROO.

## Ingredient selection and replacement checkpoint

Implemented locally:

- Direct V6 recipe lines persist one `ingredientSpecificationId`; component-recipe lines remain mutually exclusive.
- New selection options contain only active, approved Ingredient Specifications. Historical inactive specifications remain readable in existing approved revisions.
- Recipe approval fails closed when a direct line has missing, unknown, inactive, pending, or otherwise invalid identity.
- Kitchen Work/print use the revision-snapshotted culinary label, quantity, and unit. Supplier, SKU, package, price, mapping, alternatives, specification IDs, and `costBasisText` remain outside kitchen documents.
- The central replacement page lists exact impacted recipes and creates drafts only for owner-checked recipes. It re-reads Cookbook, Ingredient Master, and ledger revisions, then publishes one atomic ledger compare-and-swap; stale writes create no partial batch.

Not implemented or authorized: real Ingredient Master publication, real recipe migration, production persistence, deployment, Stock writes, Supabase, auth, automatic substitution, procurement, or approval/application of replacement drafts. The next milestone is owner reconciliation plus managed Ingredient Master/revision persistence and an explicit real-data migration/rollback plan.

Until the full sequential Chrome gate below is recorded green in [HANDOFF](docs/HANDOFF.md), this checkpoint remains **NOT-GO for browser acceptance** even when unit/static tests pass.
