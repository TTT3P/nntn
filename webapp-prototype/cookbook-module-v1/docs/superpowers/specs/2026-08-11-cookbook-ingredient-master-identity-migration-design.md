# Cookbook Ingredient Master Identity and Migration Design

Date: 2026-08-11
Status: Owner-approved design; implementation and physical database decisions remain separate gates

## 1. Purpose

Create a Cookbook-owned Ingredient Master that gives every recipe line a durable culinary identity, preserves brand or form requirements without confusing them with Stock SKUs, and supports reproducible Food Cost. Migrate legacy evidence into the future managed database through a staged, reversible process.

This design resolves the logical identity and reconciliation policy. It does not choose a cloud vendor, create database resources, deploy code, mutate Stock V1/V2, or authorize production writes. Physical persistence is decided by [Choose production persistence, revision, and price-refresh boundaries](https://github.com/TTT3P/nntn/issues/31).

## 2. Evidence baseline

The read-only V1 import contains:

- 138 ingredient records;
- 101 recipes;
- 519 recipe lines: 426 direct ingredients and 93 component recipes;
- 519 lines still requiring source review, with no final quantity/unit/source locator and no applied conversion;
- 44 direct lines across 39 recipes referencing 16 ingredient IDs absent from the ingredient collection;
- two ingredients without `cost_per_unit_v1`;
- 14 direct recipe-line unit strings and 17 purchase-unit strings;
- one legacy yield other than `1`, while the remaining `1` values are not proven owner confirmations;
- 108 direct lines in the current first-set fixture that migration deliberately leaves with `ingredientId: null`.

The complete evidence and derivation are in `docs/research/2026-08-11-ingredient-cost-source-audit.md`.

## 3. Approved model

### 3.1 Cookbook Ingredient

A stable culinary family such as oyster sauce, sugar, Japanese rice, or beef shank. It owns the primary kitchen name, aliases, status, and allowed specification categories. It does not own supplier package, Stock balance, or price.

The stable ID is opaque and never derived from the display name, legacy numeric ID, code, brand, or Stock SKU. Renaming preserves the ID.

### 3.2 Ingredient Specification

An approved culinary item under a stable ingredient family. It may be generic when brand is irrelevant, or brand/form/grade/cut-specific when that materially affects the recipe or kitchen outcome. Examples:

- Cookbook Ingredient `ซอสหอยนางรม` with specifications `ซอสหอยนางรมทั่วไป`, `แม่ครัว` and `ไฮนซ์` when each is explicitly approved for use;
- Cookbook Ingredient `น้ำตาล` with specifications `ทรายไม่ขัดสี` and `ทรายขาว`.

A direct recipe line selects exactly one active approved Ingredient Specification. The selected specification is both the kitchen identity and the Food Cost lookup identity. A generic requirement is represented by an explicitly approved generic specification such as `น้ำเปล่า`, not by an unbound line or a second costing choice.

Package size and supplier are Stock concerns and do not create new specifications by themselves.

Every ingredient that participates in costing or maps to Stock must have at least one explicitly approved Ingredient Specification. Reconciliation may create the Ingredient and its first Specification in one reviewed decision. Migration never invents an unnamed or synthetic default specification.

### 3.3 Component Recipe boundary

A transformation with its own method or yield remains a Component Recipe, not an Ingredient Specification. Cooked rice, marinated meat, prepared sauce, and broth are component recipes when NNTN performs the transformation. A purchased ready-to-use product may be a specification only when no internal recipe is being represented.

### 3.4 Alias, inactive state, and duplicate reconciliation

- Renaming preserves identity and records the former name as an alias.
- Aliases improve search but never create identity or approve a mapping.
- Duplicate candidates are resolved by an explicit reconciliation decision and recorded redirect; source rows are not deleted or silently merged.
- Inactive ingredients/specifications are unavailable for new selection but remain readable and printable in historical Recipe Revisions.
- A recipe requiring an inactive specification displays a replacement warning; the system never substitutes another brand automatically.

## 4. Recipe linkage and costing selection

Each direct recipe line stores:

- a discriminated linkage state: `linked` with one Cookbook Ingredient ID and one required Specification ID, or `unmapped` with the source-record ID and reason;
- the approved kitchen quantity and display unit preserved from recipe evidence;
- the approved kitchen-facing ingredient/specification label snapshot belonging to that Recipe Revision.

Only a `linked` line may participate in Food Cost. `Unmapped` is a valid migration state but never a costable identity. Ingredient and Component Recipe linkage are mutually exclusive.

The Cost Snapshot uses the Ingredient Specification already selected by the recipe line. There is no second `Costing Specification` selection. If that specification lacks eligible approved cost evidence, the line reports Missing Cost Evidence. The system never chooses the cheapest specification, averages prices, or substitutes another specification.

Recipe text and quantities shown to staff are independent of costing conversions. Costing never rewrites the culinary recipe.

## 5. Units and yield

### 5.1 Automatic conversion

The calculation layer may apply only exact same-dimension metric identities:

- kilograms to grams and grams to kilograms;
- litres to millilitres and millilitres to litres.

### 5.2 Evidenced conversion

Package, spoon, cup, bottle, bag, piece, egg, raw-to-cooked, and mass-to-volume conversions require explicit owner or source evidence. Unknown conversion remains missing; it is never inferred from a familiar name, density assumption, package label fragment, or legacy `cost_per_unit_v1` value.

### 5.3 Yield

- Ingredients used directly from their package may be explicitly marked `no yield adjustment`, representing approved 100% usable yield.
- Ingredients with trimming, cooking, drying, draining, or other loss require approved Usable Yield evidence.
- Legacy `yield_pct_v1=1` imports as unconfirmed evidence, not an approved default.
- Recipe Yield is the batch output of a Recipe Revision and is separate from ingredient Usable Yield.
- Missing required yield produces Missing Cost Evidence.

## 6. Cost observations and snapshots

A Cost Observation is append-only and contains:

- Ingredient Specification identity;
- optional source Stock Item identity;
- purchase price and currency;
- purchase quantity and unit;
- effective time;
- approval state;
- source reference and recorded time.

A newer price never overwrites an older observation. A Cost Snapshot selects from approved observations whose source is eligible for the Ingredient Specification selected by the recipe line. It chooses the latest observation effective on or before the snapshot date, then breaks equal effective times by recorded time and stable observation ID. It never selects a future or unapproved observation. If no eligible observation exists, cost is incomplete. Source eligibility and stale-price policy are finalized with the calculation contract.

Price staleness duration, rounding, recursive component calculation, and gross-margin rules are deferred to [Define the Food Cost calculation contract](https://github.com/TTT3P/nntn/issues/26).

## 7. Stock boundary

- One Ingredient Specification may map to multiple Stock Items for package or supplier alternatives.
- One Stock Item maps to at most one Ingredient Specification.
- Every mapping requires owner approval; name similarity only creates a review suggestion.
- Recipes reference Cookbook identities, never Stock SKUs.
- A later adapter may read approved price evidence from Stock, but Cookbook never writes Stock identity, quantity, movement, receiving, dispensing, or purchasing data.

## 8. Logical records

The future persistence adapter must support these logical records without requiring these exact table names:

- `CookbookIngredient`
- `IngredientSpecification`
- `IngredientAlias`
- `IngredientMapping`
- `UnitConversionEvidence`
- `UsableYieldEvidence`
- `CostObservation`
- `LegacySourceRecord`
- `ReconciliationDecision`
- recipe-line ingredient/specification references
- Cost Snapshot observation references

The domain layer consumes these records through owned interfaces. Browser, database, legacy JSON, and future Stock APIs remain adapters at the boundary.

## 9. Staged migration

### Stage 0 — Freeze and identify sources

- Record source path, byte length, SHA-256, extraction time, and source policy.
- Verify the raw source before and after every migration rehearsal.
- Never modify the V1 import, V4 frozen source, real V5 draft, or Stock data.

### Stage 1 — Raw staging

- Load each source record unchanged into an immutable landing area keyed by source SHA and source record identity.
- Preserve raw JSON/text and original field order where exact evidence requires it.
- Re-running the same source is idempotent and produces no duplicate canonical data.

### Stage 2 — Reconciliation queue

Generate review suggestions for:

- a new Cookbook Ingredient;
- a new Ingredient Specification under an existing ingredient;
- mapping to an existing ingredient/specification;
- duplicate merge/redirect;
- link or reclassify the source line as a Component Recipe;
- explicit `unmapped`.

Exact legacy IDs, codes, and names may improve ranking but never approve a decision. The queue must show the raw source beside the proposed target and the consequences for recipe lines.

### Stage 3 — Owner approval and canonical publish

- TINE approves decisions individually or through a reviewable bulk action for identical cases.
- Publishing writes canonical identities, aliases, evidence, and mappings while preserving the decision record.
- Rejected or unresolved proposals remain staged and cannot participate in Food Cost.

### Stage 4 — Recipe relink

- Replace name-only direct recipe references with stable Cookbook Ingredient IDs and required Specification IDs for linked active direct lines.
- Keep component-recipe relationships as recipe identities and permit an owner-approved reconciliation decision to repair a legacy direct line that is actually a prepared component.
- Enforce ingredient-versus-component exclusivity for every line.
- Produce a deterministic report of mapped, unmapped, duplicate-candidate, inactive, missing-price, missing-conversion, and missing-yield states.

### Stage 5 — Shadow read and reconciliation proof

- Read the new canonical projection without making it the active write source.
- Compare recipe counts, line counts, names, quantities, component relationships, and readiness against the preserved source.
- Prove representative cases: an approved generic specification, exact Mae Krua requirement, unrefined versus white sugar, multiple Stock packages, inactive specification, missing price, and an unmapped legacy ID.

### Stage 6 — Adapter cutover

- Switch the Cookbook read adapter only after all acceptance gates pass.
- Keep the previous adapter and source hashes available for rollback.
- Production cutover, credentials, hosting, and deployment require separate explicit authorization.

## 10. Rollback

Migration never destroys the source. Rollback means selecting the previous read adapter and document revision, not reversing Stock transactions or reconstructing overwritten rows. Canonical writes created during rehearsal remain isolated and disposable until release approval.

## 11. Error handling

- Invalid source schema, hash mismatch, duplicate source identity, or impossible relation fails before canonical publish.
- A failed batch preserves all pending review work and identifies the exact source record and rule.
- Partial canonical publish is transactionally rejected or recorded as an unapplied batch; no half-mapped recipe graph is exposed.
- Missing identity, price, conversion, yield, or effective observation is a visible domain state, never zero cost.
- Concurrency and stale-review protection are required before multi-session editing and are finalized with the persistence design.

## 12. Acceptance

1. The immutable import re-verifies byte-for-byte with its recorded SHA after every rehearsal.
2. Rehearsal reproduces 138 legacy ingredients, 101 recipes, and 519 lines before reconciliation.
3. The 44 lines across 39 recipes referencing 16 absent ingredient IDs remain explicit unmapped evidence until an owner decision resolves them.
4. The two missing prices remain Missing Cost Evidence rather than zero.
5. All 108 current first-set direct lines end as either linked to a stable Cookbook Ingredient or explicitly unmapped.
6. For each named source, `linked + explicitly unmapped = all direct source lines`, with no dropped or duplicated lines: 426 for the V1 import and 108 for the current first set.
7. A legacy line representing an internally prepared item can be reclassified to exactly one Component Recipe and cannot simultaneously link to an Ingredient.
8. Every costable or Stock-mapped Ingredient has at least one explicitly approved Specification; migration creates no synthetic unnamed default.
9. No recipe line relies on display-name equality for identity.
10. No package, spoon, piece, mass-volume, or raw-cooked conversion appears without approved evidence.
11. Legacy 100% yield values remain unconfirmed until reviewed or explicitly marked no-adjustment.
12. Every linked active direct line selects one active approved Ingredient Specification; a generic line uses an approved generic specification and cannot calculate until that same specification has eligible cost evidence.
13. Exact specification requirements and historical kitchen-facing labels survive rename, inactive state, export, migration, and rollback; printing an old Recipe Revision is unchanged after a master rename.
14. One specification may map to multiple Stock Items; a Stock Item cannot map to two specifications.
15. Cost Observations are append-only, only approved eligible sources participate, and tied observations resolve deterministically by effective time, recorded time, and stable ID.
16. Raw source, reconciliation decisions, canonical records, and recipe relinks export to inspectable JSON without mutating current data.
17. A second import of the same source is idempotent.
18. No migration path writes Stock V1/V2, production Supabase, V4, or real V5.
19. Shadow-read browser and print checks preserve existing recipe quantities and kitchen-facing cost-basis exclusion.
20. Rollback restores the previous read adapter without data reconstruction.

## 13. Devbook constraints

- One authoritative representation per piece of knowledge; preserve raw sources rather than copying mutable facts.
- Boundary adapters isolate legacy, persistence, browser, and future Stock concerns.
- Defensive validation rejects invalid external data before mutation.
- Tracer bullets prove one real ingredient-to-recipe-to-cost path end to end.
- Tests cover domain states and boundaries, not only lines of code.
- Migration and verification are automated and repeatable; operators review decisions, not mechanical steps.
- Small, reversible increments are preferred over a big-bang rewrite.

## 14. Explicit exclusions

- Physical database vendor, table DDL, cloud resources, auth, and deployment.
- Automatic Stock writes or live price synchronization.
- Food Cost arithmetic, rounding, staleness threshold, and profitability UI.
- Automatic alias approval, name-based merge, cheapest-price choice, average price, or brand substitution.
- Revision UI and multi-role permissions.
