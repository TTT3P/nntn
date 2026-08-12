# Roadmap: NNTN Cookbook Ingredient Master + Food Cost

## Problem

The Cookbook can preserve and print recipes, but ingredient identity, cost provenance and recursive Food Cost are not yet a controlled product capability. Existing ingredient/cost evidence is split across legacy Cookbook artifacts, Stock-facing item fields and import JSON, so calculating cost immediately would risk duplicate ingredients, incorrect unit conversions and non-reproducible totals.

## Principle

Preserve source facts first; derive cost second. Cookbook owns culinary identity and Food Cost projection, while Stock remains the operational inventory owner.

## Target Outcome

TINE can maintain Recipe Masters and Cookbook Ingredients, see reproducible batch/portion/menu cost, understand every missing input, export or restore data safely, and use a production-quality interface without Cookbook mutating Stock V1/V2.

## Non-Goals

- Receiving, dispensing, stock counts, purchase orders or on-hand mutation.
- POS, accounting, supplier workflow or automatic purchasing.
- Unproven weight/volume conversion or invented yield.
- Full Odoo/MRP behavior, marketplace or multi-tenant SaaS.
- Live deployment without a separate release authorization.

## Protected execution checkpoints

These checkpoints are the rail. New ideas are recorded against a later checkpoint or the Cookbook Extension backlog; they do not silently replace the active checkpoint.

| Checkpoint | Capability / risk retired | Status | Continue gate |
| --- | --- | --- | --- |
| CP0 — Evidence baseline | Source counts, conflicts, missing prices and convenience research are inspectable. | Complete | Do not invent schema facts absent from the audit. |
| CP1 — Culinary identity | Cookbook Ingredient, Specification, alias, reconciliation and Stock mapping ownership are explicit. | Complete in design; local recipe-selection slice implemented, no real publication | Recipes must not reference Stock identity directly. |
| CP2 — Migration core | Immutable staging, decisions, publication, relinking, reports, exact export and CAS seam exist locally. | Complete locally; no real publication | Real data remains unchanged until reconciliation/persistence gates. |
| CP3 — Stock Connector + Purchase Pack | Purchase label, net content, price, date and provenance cross the Stock boundary without ambiguous conversion. | **Complete 2026-08-12 — [Wayfinder #34](https://github.com/TTT3P/nntn/issues/34)** | Food Cost contract may not treat `qty_per_pack` or `cost_per_unit_v1` as approved truth. |
| CP4 — Measurement + Food Cost contract | Costing-unit selection, conversion, yield, observation eligibility, staleness, recursion and rounding are executable examples. | **Active frontier** | No calculator until golden examples fail closed correctly. |
| CP5 — Human workflow | TINE can reconcile ingredients, approve evidence and explain missing cost through a production-quality interface. | Blocked by CP4 | No hidden auto-approval or system terminology. |
| CP6 — Managed persistence | Revision, restore, concurrency, auth and optional read-only refresh preserve approved evidence. | Blocked by CP5 | No production cutover without restore/rollback proof. |
| CP7 — Migration and release | Real catalog migration, graph/export round-trip, browser/mobile/print and security gates pass. | Blocked by CP6 | Deployment remains a separate explicit authorization. |
| CP8 — Sales Catalog + Menu Publishing | Evidenced recipe cost supports storefront/delivery pricing and A4 customer menu versions. | Protected downstream branch | Must consume Food Cost; must not fork Ingredient or Recipe identity. |

Approved design for CP3: [`2026-08-12-nntn-stock-connector-purchase-pack-design.md`](../superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md).

Recipe-selection refinement approved 2026-08-12: [`2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md`](../superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md). One Ingredient Specification selection is both the kitchen identity and the Food Cost link. Supplier/pack/price changes remain below it; the active design has no secondary Costing Specification picker and no per-line substitution policy.

Local checkpoint on 2026-08-12: the picker, V6 identity, fail-closed approval, Food Cost identity projection, kitchen exclusions, exact impact review, owner-selected replacement drafts and atomic isolated revision-ledger adapter are implemented. The bounded official-source check is [`2026-08-12-erp-patterns-for-replacement-tasks-7-9.md`](../research/2026-08-12-erp-patterns-for-replacement-tasks-7-9.md). No real Ingredient Master publication, recipe migration, production adapter, Stock write or deployment occurred. Browser acceptance remains **NOT-GO** until the full sequential Chrome gate is recorded green in HANDOFF.

## Versions

### V0 — Evidence and decision map

Goal: Make the current data and open decisions visible before schema or UI implementation.

Artifacts:
- [Wayfinder map](https://github.com/TTT3P/nntn/issues/22)
- [GitHub Project](https://github.com/users/TTT3P/projects/5)
- ingredient/cost source audit
- convenience/export research
- readable Devbook digest with checksum

Workflow: Work only unblocked Wayfinder frontier tickets; record each answer in its ticket and index it in the map.

Done When:
- Devbook principles are accessible and summarized into explicit engineering constraints;
- ingredient/cost sources have counts, IDs, missing values and conflict evidence;
- JSON/CSV and convenience recommendations have an approved V1/V2 split;
- every newly-visible decision is ticketed or ruled out of scope.

Risks: Data sources may share names but not identities; legacy costs may lack effective date or conversion provenance.

Stop/Continue Gate: Do not design the Ingredient Master schema until the source audit and ownership policy are resolved.

Status on 2026-08-11:
- Devbook bytes are locally readable at `webapp-prototype/DEV BOOK/2026-07-30_devbook-digest.html`, SHA-256 `86cc7f2bcf2625fcd0ed76528090fe1d41f04bb0e3318c58563de2c85aba77c2`. The file is still untracked outside this feature worktree, so durable branch inclusion remains open.
- The ingredient/cost audit is complete. The V1 import has 138 ingredients, 101 recipes and 519 unresolved lines; 44 lines reference 16 missing ingredient IDs and two ingredient prices are absent.
- Convenience/export research is complete. V1 is limited to exact JSON, one recipe-list CSV, search/filter, Print Center disclosure/sidebar, copy link, and explicit recoverable status/error feedback.
- The canonical ingredient identity and staged-migration policy is written at `docs/superpowers/specs/2026-08-11-cookbook-ingredient-master-identity-migration-design.md` and passed independent critic review. Owner review of the written artifact is the remaining gate before the Food Cost contract.

### V1 — Cookbook Ingredient Master

Goal: Provide canonical culinary ingredients and safe recipe-line selection without Stock writes.

Artifacts:
- approved Ingredient Master contract;
- deterministic import/reconciliation report;
- ingredient picker and ingredient detail/edit surface;
- explicit mappings to legacy/Stock identities;
- JSON round-trip backup.

Workflow: Import a reversible snapshot, review aliases/duplicates, then link recipe lines by stable identity.

Done When:
- no recipe line depends on name-only matching;
- imported data round-trips byte-equivalently for preserved fields;
- unknown conversion/yield remains visibly unresolved rather than defaulting to zero or one;
- all tests use isolated data and do not mutate Stock or production.

Risks: Brand-specific ingredients and multiple Stock SKUs may be collapsed incorrectly.

Stop/Continue Gate: Food Cost implementation starts only after golden ingredient mappings and unit evidence pass review.

CP3 refines this gate: the first Stock integration is a staged read-only Connector Source Record plus an approved Purchase Pack and Cost Observation. The legacy `category`, `qty_per_pack`, `yield_pct` and `cost_per_unit_v1` fields remain evidence until reviewed. Purchase-unit label, net-content quantity and net-content unit must be separate before calculation.

### V2 — Reproducible Food Cost

Goal: Calculate direct and recursive recipe cost from explicit Cost Basis evidence.

Artifacts:
- pure calculation engine;
- golden examples for direct ingredient, prepared component and sellable menu;
- batch cost, portion cost, Food Cost percentage and gross margin views;
- missing/stale-cost explanation;
- JSON and CSV exports with documented purposes.

Workflow: Select a dated Cost Snapshot, resolve component graph, calculate only evidenced conversions, and present drill-down totals.

Done When:
- the same Recipe Revision and Cost Snapshot always return the same result;
- dependency cycles, missing prices and missing conversions fail closed;
- totals reconcile to golden examples with an approved rounding rule;
- kitchen documents never expose raw cost fields.

Risks: Component yield and purchase-to-kitchen conversions can amplify small errors through the graph.

Stop/Continue Gate: Do not expose menu profitability as authoritative until cost coverage and stale-price rules pass acceptance.

### V3 — Production-quality workflow and conveniences

Goal: Make Ingredient, Recipe, Cost and Print work easy without turning the app into a dashboard or spreadsheet.

Artifacts:
- approved desktop/notebook/mobile prototype;
- undo or safe pending-change recovery;
- autosave/conflict behavior chosen explicitly;
- bulk select/action and side-panel patterns where they reduce work;
- preview/compare flows, status feedback and contextual help;
- restrained motion with reduced-motion support.

Workflow: Prototype real scenarios, approve hierarchy and states, then implement vertical slices with TDD.

Done When:
- a new user can add an ingredient, link it to a recipe, understand missing cost, review the total and print without system terminology;
- error, stale-save and partial-data states preserve typed work;
- notebook and mobile layouts have no unintended overflow;
- animations explain state change and never delay the task.

Risks: Convenience controls can crowd the primary recipe workflow or hide important cost uncertainty.

Stop/Continue Gate: No persistence migration until interaction states and unsaved-work recovery are approved.

### V4 — Managed persistence, revisions and price refresh

Goal: Replace the local-only document gateway with isolated production-ready persistence and controlled revisions.

Artifacts:
- approved storage/schema adapter;
- revision, comparison, effective-date and restore behavior;
- optimistic concurrency and backup/restore;
- single-account authentication/session behavior;
- optional read-only price refresh contract.

Workflow: Preserve local behavior behind adapters, migrate copies, verify hashes and switch only after rollback rehearsal.

Done When:
- approved Recipe Revision and Cost Snapshot can be restored;
- stale concurrent writes cannot overwrite newer data;
- read-only price refresh never modifies Stock and records provenance/effective time;
- backup restore passes on an isolated environment.

Risks: A migration can preserve JSON shape while changing identity or derived meaning.

Stop/Continue Gate: Live release requires explicit TINE authorization after security, data and rollback evidence.

### V5 — Release and learning loop

Goal: Operate the Cookbook safely, learn from real use and improve without silent recipe drift.

Artifacts:
- release checklist and rollback record;
- physical print and supported-device evidence;
- change/restore audit;
- prioritized feedback linked to reproducible scenarios.

Workflow: Release read/print first, observe, then enable broader editing only after revision and ownership gates hold.

Done When:
- the hosted app works while TINE's notebook is off;
- approved recipes and costs are recoverable from backup;
- every production edit has an actor, revision and effective time;
- unresolved feedback is captured as scoped issues rather than silent UI changes.

Risks: Early user feedback may expose workflow or data-model assumptions that require rollback.

Stop/Continue Gate: Stock transaction integration is a separate roadmap and requires a new authorization.

## Recommended First Cut

Complete CP3 as a written and executable contract, then define CP4 golden Food Cost examples. Do not begin the calculator while recipe lines remain name-only/unmapped or while purchase packs lack an explicit content dimension.

The recipe-selection slice retires the name-only identity risk for isolated V6 examples; it does not claim that real Cookbook lines have been reconciled or migrated. The next data milestone is owner reconciliation and an explicit migration report before any managed publication. The next infrastructure milestone is a production-safe Ingredient Master and Recipe Revision Store with backup, restore, concurrency and rollback proof. CP4 Food Cost remains evidence-first and consumes these identities without changing kitchen recipe bytes.

## Tooling

Required now:
- GitHub Wayfinder map and native dependencies;
- repository evidence and checksum tools;
- `DESIGN.md`, `karpathy-guidelines`, Superpowers brainstorming, writing-plans, TDD and verification-before-completion.

Later:
- isolated database/document adapter;
- browser/PDF verification and backup-restore rehearsal;
- read-only Stock price adapter after reconciliation.

Avoid for now:
- production credentials or schema mutation;
- generic role framework, live Stock sync, accounting or procurement;
- animation libraries or new dependencies before a proven interaction need.

## Decisions Needed

The active decisions and dependencies live in the [Wayfinder map](https://github.com/TTT3P/nntn/issues/22). CP3 is complete. CP4 Food Cost is the active frontier; CP5–CP8 remain protected downstream work.
