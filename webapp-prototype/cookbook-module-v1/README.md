# NNTN Cookbook

Isolated React/TypeScript Cookbook product under active development. Recipe, Food Cost, Pricing,
Menu R&D and Menu Production work remain behind Cookbook-scoped local adapters. A separately
gated `managed-owner` composition can read the Commercial Foundation from Supabase and exposes
revision-aware Branch/Channel RPCs; it does not mutate Stock V1/V2, recipe data, Storage,
analytics, CDN or the four product workflows.

## Product direction

The approved next initiative adds a Cookbook-owned culinary Ingredient Master and reproducible Food Cost while preserving the Stock boundary:

- Cookbook owns Recipe Masters, Component Recipes, kitchen quantities, culinary ingredient identity, yield, Cost Basis and Food Cost projections.
- Stock owns SKU/package/vendor, on-hand quantity, receiving, dispensing and stock movements.
- Initial prices are imported with provenance and effective date. Any later Stock connection is read-only first.
- Initial Food Cost covers recursive component cost, batch/portion cost, selling price, Food Cost percentage, gross margin and missing-cost warnings.

Planning and implementation are coordinated through the [Wayfinder map](https://github.com/TTT3P/nntn/issues/22) and [GitHub Project](https://github.com/users/TTT3P/projects/5). Start with the [roadmap](docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md), [handoff](docs/wayfinder/2026-08-11-cookbook-ingredient-food-cost-handoff.md), [domain glossary](CONTEXT.md) and active [product design](docs/DESIGN.md).

Current rail checkpoint: CP4 Measurement + Food Cost and the CP5 local read/browser slice are complete; CP6 Managed Persistence is the next protected frontier. A bounded local culinary-identity slice is implemented under the [recipe ingredient selection design](docs/superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md), and the pure Food Cost engine follows the [approved calculation contract](docs/superpowers/specs/2026-08-13-food-cost-calculation-contract-design.md). Recipe lines select one approved Ingredient Specification; changing culinary identity creates owner-selected recipe drafts through one atomic local revision ledger. No real data was published. New ideas are routed to a named checkpoint or Cookbook Extension so they do not silently replace the active milestone.

The current evidence baseline is documented in the [ingredient/cost source audit](docs/research/2026-08-11-ingredient-cost-source-audit.md) and [convenience/export research](docs/research/2026-08-11-cookbook-convenience-export-research.md). Do not implement Food Cost by copying legacy `cost_per_unit_v1` values or inferring purchase-to-kitchen conversions.

The implementation-specific ERP pattern check is documented in [ERP patterns for recipe replacement](docs/research/2026-08-12-erp-patterns-for-replacement-tasks-7-9.md). It confirms the narrow contract used here: exact specification identity, unchanged approved recipe bytes, selected-only replacement drafts, atomic compare-and-swap publication, and separation of purchasing/cost evidence from kitchen documents.

## Local setup and run

Prerequisites: Node.js 20 or newer, npm, and Google Chrome for the interactive operator check. Automated browser/print gates use Playwright's pinned Chromium headless shell so they do not depend on the locally installed Chrome version. Run these commands from `webapp-prototype/cookbook-module-v1/` in the isolated Cookbook worktree; do not run them from Stock V1 or the production checkout.

```bash
npm ci
npm run test:browser:install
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

## Static Preview build (no database)

The web framework can be reviewed before the Cookbook data set is complete. Build the explicit read-only fixture artifact with:

```bash
npm run build:preview
```

The command writes a static site to `dist/` with base path `/nntn-cookbook/`. It makes the runtime choice explicit as `fixture-demo`, does not require Supabase, auth, secrets, the local vault, or complete SOP data, and does not enable edit/replacement/Food Cost routes. Importing DOCX, handwriting, GLASS service instructions, or later owner-approved recipes remains a separate content operation and does not require rebuilding the framework.

Do not use `vite preview`, Playwright, Chrome, or another long-lived local server on the low-RAM Mac. Serve the generated `dist/` only from the designated Windows/remote QA lane or a separately approved static Preview host. See [Static Preview release boundary](docs/PREVIEW-RELEASE.md).

## Commands

- `npm run dev` starts the local Vite development server.
- `npm test` runs the Vitest suite once.
- `npm run lint` runs ESLint.
- `npm run typecheck` checks TypeScript without emitting files.
- `npm run build` creates the production bundle in `dist/`.
- `npm run build:preview` creates the fail-closed static fixture Preview in `dist/` without database or local-vault access.
- `npm run test:browser` runs the focused print geometry/capacity harness in headless Chrome.
- `npm run test:browser:export` runs the real JSON download and object-URL lifecycle harness.
- `npm run test:browser:install` installs the Playwright-pinned Chromium headless shell into the ignored module cache; run it after `npm ci` or a Playwright version change.
- `npm run test:e2e` builds the app, starts an isolated loopback preview on port 4187, and runs the Playwright QA suite.
- `npm run test:e2e:v6` prepares an isolated V6/Ingredient Master vault and verifies V6 persistence, ingredient selection, replacement safety, and the no-production-network boundary.

Browser evidence for V1 is Chromium-only evidence. The npm browser gates use the Playwright-pinned headless shell from `node_modules/.cache/ms-playwright` and launch it in single-process mode so the local Codex sandbox does not block Chromium's Mach IPC rendezvous. A caller can still opt into a remote managed BrowserServer with `PLAYWRIGHT_WS_ENDPOINT`; direct config use outside the npm scripts retains the existing `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` and system-Chrome fallback.

See [docs/HANDOFF.md](docs/HANDOFF.md) for scope, source precedence, limitations, and the
separate release gates for managed persistence.

## Managed Commercial Foundation boundary

`managed-owner` can bind the canonical owner membership, Branch and Channel foundation when
the deployment supplies both browser-safe variables:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

The browser uses the official Supabase client, an existing authenticated Supabase session, RLS
for reads and only `rpc_branch_upsert` / `rpc_channel_upsert` for mutations. Service-role keys,
direct table writes and client-supplied actor/audit timestamps are rejected by design. The
current UI shows foundation counts and missing facts on Settings; it does not yet provide a
sign-in screen or Branch/Channel editor. If no authenticated owner session exists, the
foundation remains not ready or shows a sanitized access error.

This binding does **not** make Menu R&D, Pricing, Menu Production or Branch Commercial available
in `managed-owner`. Those routes stay closed until their own tables, RPCs and managed providers
exist. No production-main write is part of repository verification.

## Ingredient Master migration core

The repository now contains a transport-neutral, test-first Ingredient Master migration core under `src/domain/ingredients/`. It can stage immutable source evidence, produce review proposals, record explicit decisions, publish an isolated canonical snapshot, relink recipe lines, report missing evidence, export exact JSON, and exercise an in-memory compare-and-swap store. The tracer is intentionally local and read-only with respect to real Cookbook artifacts:

```bash
npm run test:ingredients:inputs
npm test -- src/domain/ingredients/ingredientMigrationTracer.test.ts
```

The verified V1 inventory is 426 direct plus 93 component lines (519 total), including two missing prices and 44 lines across 39 recipes referencing 16 absent ingredient IDs. The current first set remains exactly 108 unresolved direct lines; the migration core does not manufacture owner decisions for either source.

The local pure Food Cost calculator now lives in `src/domain/foodCost/`. It uses exact rational arithmetic, explicit Purchase Pack/conversion/yield evidence, recursive Component Recipe costing and dated observations. Missing evidence fails only the affected cost line; Known Cost Subtotal and line coverage remain available, and prices older than 30 elapsed days calculate with a warning. This is not yet a reconciliation/cost UI, recipe database migration, production cutover, rollback or deployment. No Ingredient Master records have been published to a real database, and the Food Cost workflow does not write Stock V1/V2 or Supabase.

The CP5 local human workflow is available at `/#/food-cost` and each recipe has a stable deep link at `/#/food-cost/:recipeId`. Search/filter state, Print workspace settings and the safe Ingredient Replacement pair are also addressable according to the [app-wide routing contract](docs/superpowers/specs/2026-08-13-app-wide-routing-deep-link-contract.md) tracked in [GitHub issue #35](https://github.com/TTT3P/nntn/issues/35). It reads the current Cookbook V6 and Ingredient Master providers, shows complete/partial/empty recipes, Known Cost Subtotal, line coverage, stale-price warnings and Thai explanations for missing evidence. It is read-only: it does not publish cost evidence, alter recipe readiness or send cost data to Work/Print. Focused visual acceptance passed in the `tt3p` Chrome lane on 2026-08-14 at desktop and mobile widths; the separate CLI Playwright launch limitation remains documented in [HANDOFF](docs/HANDOFF.md).

## Ingredient selection and replacement checkpoint

Implemented locally:

- Direct V6 recipe lines persist one `ingredientSpecificationId`; component-recipe lines remain mutually exclusive.
- New selection options contain only active, approved Ingredient Specifications. Historical inactive specifications remain readable in existing approved revisions.
- Recipe approval fails closed when a direct line has missing, unknown, inactive, pending, or otherwise invalid identity.
- Kitchen Work/print use the revision-snapshotted culinary label, quantity, and unit. Supplier, SKU, package, price, mapping, alternatives, specification IDs, and `costBasisText` remain outside kitchen documents.
- The central replacement page lists exact impacted recipes and creates drafts only for owner-checked recipes. It re-reads Cookbook, Ingredient Master, and ledger revisions, then publishes one atomic ledger compare-and-swap; stale writes create no partial batch.

Not implemented or authorized: real Ingredient Master publication, real recipe migration,
managed persistence for the four product workflows, deployment, Stock writes, Cookbook sign-in
UI, automatic substitution, procurement, or approval/application of replacement drafts. The
Commercial Foundation adapter is a narrow exception: it can use an existing Supabase owner
session for canonical membership/Branch/Channel reads and revision-aware RPCs only.

Until the full sequential Chrome gate below is recorded green in [HANDOFF](docs/HANDOFF.md), this checkpoint remains **NOT-GO for browser acceptance** even when unit/static tests pass.
