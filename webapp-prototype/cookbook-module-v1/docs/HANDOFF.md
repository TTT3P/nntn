# CookingBook V1 Local Prototype Handoff

## Implemented scope

This repository contains a standalone React/TypeScript/Vite prototype for name-first recipe browsing, dependency graph inspection, source review, Prep/Cook/Service projections, ordered step media, A5 landscape and A4 two-up print planning, and a JSON snapshot export. In the local development pilot, Recipe Studio reads the verified Kitchen SOT V4 document and can persist an explicit V5 draft to a new local file. Other prototype edits remain session-only.

The browser QA covers the primary Thai flow (`ข้าวหน้าเนื้อตุ๋น` → related `เนื้อตุ๋น (ราดข้าว)` → Service print with cooked rice `180 กรัม` and no `72 กรัม`), every valid router surface and work-stage query, representative media-editor/print/export interactions, base-aware sample media, visible DEMO labeling, text-only steps, A5/A4/two-up/odd-tail geometry, accepted-boundary clipping checks, atomic over-capacity errors, responsive 1440 px and 390 px layouts, the downloaded export contract, and a read-only loopback request boundary.

## Source of truth and no-guess rule

The approved product references copied into this repository are [PRD.html](./PRD.html) and [DESIGN.md](./DESIGN.md). The implementation plan source is:

`~/tt3p/product-hub/nntn/.worktrees/kitchen-sot-prototype-v2/webapp-prototype/docs/superpowers/plans/2026-08-04-intelligent-cookbook-module-v1.md`

The versioned runtime fixture is [first-set.json](../src/data/fixtures/first-set.json), copied from the approved source:

`~/tt3p/product-hub/nntn/.worktrees/kitchen-sot-prototype-v2/webapp-prototype/data/kitchen-sot-first-set-v2.json`

Source kitchen text, value, and unit are authoritative. The prototype preserves the raw supplied fields and source precedence; it does not convert grams, milliliters, spoons, yields, or method text. Where sources conflict, newer handwritten corrections take precedence only when the approved source records that decision. Missing or conflicting values remain review items instead of being guessed.

## Local commands

```bash
npm ci
npm run dev -- --host 127.0.0.1
npm test
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npm run test:e2e
npm run test:e2e:local-draft
```

`npm run test:e2e` builds the production bundle and starts `vite preview` on `127.0.0.1:4187` with `reuseExistingServer: false`. The app base is `/nntn-cookbook/`. The suite uses the installed system Chrome/Chromium when detected (or the explicit `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`), without downloading a browser.

## Limitations and evidence boundary

- Recipe Studio V5 draft fields persist to the approved local draft path when the app is run through the Vite development server. Other prototype edits, selected local files, and object URLs last only for the current browser session.
- The three SVGs in `public/sample-media/` are clearly marked DEMO samples, not approved kitchen evidence. They demonstrate cut-size, doneness, and delivery placement only.
- JSON export includes recipe/media metadata and `binary-not-included` warnings for session-only media; it does not embed uploaded file binaries and is not a durable save or approval action.
- On a 390 px viewport, the page/body remains free of unintended horizontal overflow while the fixed physical-size print preview intentionally scrolls inside `.print-preview`.
- Browser and print results are empirical for the installed headless Google Chrome only. This handoff makes no Safari or Firefox compatibility claim and is not production-readiness or data-approval evidence.
- Production-preview evidence covers all three approved fixture media links in their actual recipe/stage/step containers. Each current fixture sequence contains one image. The separate source harness supplies the synthetic three-images-on-one-step case and asserts exact alt/caption order inside that step; the approved fixture is not modified to manufacture coverage.
- The automated guard tracks in-flight requests, waits for a bounded stable-idle interval, checks late responses/failures/console/page errors/broken images, then detaches listeners. It rejects non-loopback HTTP(S), redirects, methods other than GET/HEAD, request bodies, Supabase, external media, analytics, and CDN traffic. The prototype performs no writes or uploads.

## Future Supabase gate

Supabase is outside V1. Any future persistence work requires a separate approved brief covering schema, RLS policies, Storage buckets/policies, migration sequencing, rollback, backfill, data validation, and production access. No production Supabase mutation, Storage upload, remote migration, or network write is authorized by this handoff.

## Pilot M0 readiness — 2026-08-07

**Pilot decision: GO for the isolated local Cookbook pilot in Google Chrome at verified code commit `43597bd`.** This is not production readiness, deployment approval, or kitchen-data approval. Operators must use the local start/stop and acceptance flow in the module [README](../README.md).

The prior print blocker is corrected and covered by an actual-App Chrome regression. Fresh integrated evidence produced exactly one A5 landscape page for one SOP sheet and exactly two A4 pages for two two-up sheets, all with the expected A5/A4 MediaBoxes. The rendered PDFs contained no blank tail pages, clipped/overflowing SOP sheet content, export/session UI, or forbidden network requests. The persisted local artifact summary reported `RESULT=PASS`; the regression is also part of the Playwright suite.

Fresh sequential evidence on 2026-08-07 confirmed `npm ci`, 558/558 unit tests, lint, typecheck, production build, both browser harnesses, and 21/21 Playwright tests on the integrated candidate. The Vite application remained loopback-only, shutdown left no listener, and the accepted diff stayed inside the standalone Cookbook scope. Details are recorded in [PILOT-M0-RELEASE-VERIFICATION-2026-08-07.md](./PILOT-M0-RELEASE-VERIFICATION-2026-08-07.md).

Usable now:

- local name-first browsing, dependency and source review, Prep/Cook/Service projections, print planning, DEMO/session media, and JSON prototype export;
- review of the versioned first-set candidate while preserving raw source text, value, unit, precedence, conflicts, and blockers;
- Chrome-based A5 landscape and A4 two-up printing for the isolated local pilot at the verified commit.

Still gated:

- any claim that the first-set candidate is Final Approved kitchen SOT;
- production/network-backed durable save, approval, auth, audit, Supabase/Storage, production data, migration, deployment, or Stock V1/V2 integration;
- production release while the dependency advisory recorded in the parent verification guide remains open;
- Safari/Firefox support or kitchen print acceptance beyond the freshly recorded Chrome evidence.

## Pilot M1 Recipe Studio fill surface — 2026-08-07

**Pilot decision: GO for the isolated local M1 fill surface at verified code commit `3556733a492d184c15352b51470942651e0deed1`.** Independent verifier `05-nntn:nntn-codex.1` returned `[APPROVED][§13][M1]`. This GO is limited to entering and saving missing Kitchen SOT facts in the local Cookbook; it is not production, deployment, Supabase, Stock V1/V2, or kitchen-data approval.

Start the local pilot from `cookbook-module-v1`:

```bash
npm run dev -- --host 127.0.0.1
```

The development-only Vite middleware reads the frozen V4 source after verifying its checksum and writes only the new V5 draft path:

- read-only V4: `Operations/CookBook/sot/v4-2026-08-05/source/kitchen-sot-first-set-v2.json`
- approved V4 SHA-256: `09e5d64dc54fcd2103769088310d9028fe8317b11243c70341574465ed246f1d`
- writable V5 draft: `Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json`

The real V5 draft did not exist at verification time. It must be created only when TINE intentionally saves real kitchen input through Recipe Studio; tests use an isolated vault under `node_modules/.cache` and never fabricate a real V5 artifact. V4 remains `FIRST_SET_CANDIDATE`, not Final Approved kitchen SOT.

M1 behavior now verified:

- Recipe Studio renders all 18 real recipes: 4 sellable menus and 14 prepared recipes.
- Derived fill counts are 16 item targets and 13 blocker instances; counts are read from the document, not hardcoded.
- Owner quantity, optional serving/cost notes, method plus required no-invention note, yield, and blocker resolution history save into the lossless raw document without normalizing or reordering untouched data.
- Reload persistence, low-noise V5-versus-V4 output, atomic writes, stale-tab rejection, mixed ID types, canonical key order, and fresh-V4 cumulative validation are covered.
- Library, Recipe Detail, and Recipe Studio use the same raw three-condition readiness predicate. Actual Chrome matched the source for all 18 recipes: 5 READY and 13 DRAFT. Recipe 159 is DRAFT on all three surfaces until its missing owner provenance is supplied.
- Missing or unavailable raw readiness fails closed; the local app never promotes a recipe to READY from the lossy fixture projection.

Fresh sequential evidence on the verified code commit passed all eight gates:

1. unit tests: 29 files, 726/726;
2. lint;
3. typecheck;
4. production build;
5. browser layout harness;
6. browser export harness;
7. default Playwright E2E: 21/21; and
8. isolated local-draft E2E: 2/2, covering persistence and stale-tab rejection.

Actual-App Chrome evidence additionally confirmed 18/18 readiness agreement, recipe 159 consistency across the three M1 surfaces, zero page errors, unchanged V4 checksums (5/5 manifest entries), no real V5 artifact, and a clean worktree. The code/spec/security rereview found zero open issues.

## Pilot M2 Print Center V4/V5 printing — 2026-08-08

**Pilot decision: GO for the isolated local M2 Print Center.** Independent verifier `05-nntn:nntn-codex.1` returned `[APPROVED][§13][M2]`. This GO is limited to local-pilot engineering and Chrome printing; it is not production, deployment, Supabase, Stock V1/V2, or kitchen-data approval.

The verifier-bound implementation artifact, before this documentation-only HANDOFF update, was:

- base HEAD `9343241a5d388a4eb6ee269c1d3fcf2c3eed5564`;
- tracked implementation diff SHA-256 `5b406fb526e3bfc1187ad3152eb9dfee6e963c053bc0aae66d8f7e2b78b7b842`; and
- sorted untracked content-manifest SHA-256 `68082f85f911404f365a3d8fb2b958dcc12b1f6aa2da1f3291da4cb694b2bdf9`.

No commit is claimed for this worktree artifact. The independent verdict applies only while the base HEAD and both implementation hashes above match; this HANDOFF edit records that verdict and is not part of its tracked implementation hash.

M2 behavior now verified:

- Print Center reads the lossless local V5 draft when present and falls back to verified V4, rendering all 18 real recipes rather than print mock data.
- Printed ingredient quantities use `candidate_text` exactly. The projection performs no unit conversion, scaling, normalization, or numeric reconstruction.
- DRAFT readiness uses the shared raw-document predicate and fails closed. Unresolved blocker messages are printed verbatim; resolved history is retained without being shown as an active warning.
- Recipes with no method render as non-empty DRAFT sheets without invented steps. Recipe 162 produced one A5 page with four ingredient rows and zero workstation steps.
- The approved A5 Kitchen Guide, A4 two-up/Master, and Cookbook Booklet visual system remains in place; M2 changed data wiring and print-fit regressions, not the approved print information design.
- An isolated real save/reload test confirmed that a V5 draft value reaches Print Center while tests continue to use a temporary vault instead of creating the real V5 artifact.

Fresh independent evidence passed every gate:

1. unit tests: 30 files, 745/745;
2. lint;
3. typecheck;
4. production build;
5. browser print-layout harness;
6. browser export harness;
7. actual-App media-print: 8/8;
8. default Playwright E2E: 23/23; and
9. isolated local-draft E2E: 3/3.

Actual Chrome/PDF evidence confirmed:

- nine logical A5 sheets produced nine non-empty A5 landscape PDF pages, one sheet per page, with the expected MediaBoxes and no blank tail pages;
- recipe 164 produced six A5 pages with its exact long blocker visible and no sheet clipping or overflow;
- recipe 162 produced one non-empty A5 DRAFT page despite having no method;
- A4 two-up printing preserved an odd final sheet without clipping; and
- app-shell, export/session UI, and prototype snapshot controls were absent from printed output.

Safety verification remained green: V4 checksums passed all 5/5 manifest entries, the real `Operations/CookBook/sot/v5-draft` directory was absent, no temporary server remained listening, and no Stock V1/V2, auth, Supabase, production, deployment, MAW, or CROO surface was changed.

Still gated after this M2 GO:

- the Work-stage raw-data gap listed at M2 was resolved by the following Work-stage milestone; the M2 approval itself still covers Print Center only;
- intentional entry and approval of real kitchen facts in V5, and any claim that V4 or a future V5 is Final Approved kitchen SOT;
- production/network-backed persistence, auth, Supabase, deployment, Stock V1/V2 integration, or production-data mutation;
- Safari/Firefox compatibility and physical kitchen print acceptance beyond the recorded Chrome evidence.

## Pilot Work-stage V5/V4 data — 2026-08-08

**Pilot decision: GO for the isolated local Work-stage data surface.** Independent verifier `05-nntn:nntn-codex.1` returned `[APPROVED][§13][WORK-STAGE]`. This GO is limited to local-pilot engineering; it is not production, deployment, Supabase, Stock V1/V2, or kitchen-data approval.

The verifier-bound implementation artifact, before the documentation-only closing edits, was:

- base HEAD `9343241a5d388a4eb6ee269c1d3fcf2c3eed5564`;
- tracked full-diff SHA-256 `fa238e250f19fbeb22c677120c98c36897c2c76f7c89c59c824465807ac10964`;
- Work-stage scoped diff SHA-256 `5291bcf6adbd7c3e756cfb5363dca4f64925d476264d5b7f7b6e68911ecfb53a`; and
- sorted untracked content-manifest SHA-256 `dfde15af0e4ef163c936e5b11b8875b5e6446ed1d59b0460df2132690255ffc5`.

No commit is claimed for this worktree artifact. The independent verdict applies to the artifact identity above; this HANDOFF update and the matching spec status update only record that verdict.

Work-stage behavior now verified:

- Work-stage reads the same lossless local V5 draft used by Recipe Studio and Print Center, falling back to checksum-verified V4 when no V5 draft exists.
- All 18 recipes open with numeric/string identities preserved. Ingredient quantities use exact `candidate_text` without conversion, scaling, normalization, or numeric reconstruction.
- DRAFT readiness uses the shared raw three-condition predicate and fails closed. Recipe 159 remains DRAFT until its missing owner provenance is supplied.
- Only unresolved blocker messages from the raw document are displayed, verbatim. Resolved blocker history remains in the document without being shown as active.
- All five recipes without a method render as non-empty DRAFT work documents without invented steps. Recipe 162 renders four ingredient rows and zero workstation steps.
- The existing dependency-first ordering, Prep/Cook/Service routing, and session-only media editor remain unchanged. Session media is not written into V5.
- An isolated real save/reload test confirmed that a V5 value entered for recipe 164 appears in Work-stage after reload together with its exact blocker and DRAFT state.

Fresh independent evidence passed every gate:

1. Work-stage component tests: 55/55;
2. full unit tests: 30 files, 774/774;
3. lint;
4. typecheck;
5. production build;
6. browser layout and export harnesses;
7. actual-App media-print: 8/8;
8. default Playwright E2E: 23/23; and
9. isolated local-draft E2E: 3/3.

Safety verification remained green: V4 checksums passed all 5/5 manifest entries, the real `Operations/CookBook/sot/v5-draft` directory was absent, `git diff --check` was clean, and every dirty path remained within the Cookbook module. No Stock V1/V2, auth, Supabase, production, deployment, MAW, or CROO surface was changed.

Still gated after this Work-stage GO:

- intentional entry and approval of real kitchen facts in V5, and any claim that V4 or a future V5 is Final Approved kitchen SOT;
- production/network-backed persistence, auth, Supabase, deployment, Stock V1/V2 integration, or production-data mutation;
- Safari/Firefox compatibility and physical kitchen acceptance beyond the recorded Chrome evidence; and
- any commit, which still requires a separate explicit TINE instruction.

## Active Wayfinder initiative — Ingredient Master + Food Cost — 2026-08-11

The next product initiative is charted in [Wayfinder: NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22) and tracked in the [NNTN Cookbook — Ingredient & Food Cost project](https://github.com/users/TTT3P/projects/5). The owner explicitly requested that this map carry the effort through verified implementation; live deployment remains a separate release authorization.

The bounded-context decision is now explicit: Cookbook owns culinary ingredient identity, kitchen units, yield, Cost Basis and derived Food Cost; Stock owns SKU/package/vendor, on-hand quantity and operational movements. Initial cost data is imported with provenance and effective date. A future Stock connection is read-only first and must not write Stock V1/V2.

Continue from the [versioned roadmap](./roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md), [Wayfinder handoff](./wayfinder/2026-08-11-cookbook-ingredient-food-cost-handoff.md) and latest [CP3 Stock Connector checkpoint](./wayfinder/2026-08-12-stock-connector-checkpoint.md). Evidence audit, identity policy and the local migration core are complete. CP3 is owner-approved and tracked in Wayfinder #34; CP4 Food Cost follows after its committed evidence closes. Do not bypass the native GitHub dependency graph.

## Ingredient Master migration core handoff — 2026-08-11

Implemented boundary: immutable source staging; deterministic review proposals; explicit owner-decision records; isolated transactional publish; discriminated ingredient/component/unmapped recipe relinks; evidence-state migration reports; exact deterministic JSON export; and an owned in-memory compare-and-swap seam. This boundary contains no Food Cost calculation, reconciliation UI, physical database, production adapter, auth, Stock write, cloud resource, cutover, rollback, or deployment.

### Source and artifact receipts

- Immutable V1 verifier: SHA-256 `473975a555da7b1e67f2357ac0dbb0d65af6cc6f36d6095eededa376e6537a94`; 138 ingredients, 101 recipes, 519 lines, 426 direct, 93 component.
- Read-only V1 inventory: two missing prices; 44 direct lines / 39 recipes / 16 absent ingredient IDs. No 426-decision set was generated.
- Current first-set receipt: exactly 108 unresolved direct lines with `ingredientId: null`; no owner decisions were manufactured.
- Before-test V4 `SHA256SUMS.txt`: 5/5 entries OK; manifest SHA-256 `9b289542a031c0d5652a09d876a09a027e0838a2196f8bcb6315d47aa0090b70`.
- Before-test real V5: present at `Operations/CookBook/sot/v5-draft/kitchen-sot-first-set-v5-draft.json`, 168732 bytes, SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`.
- Before-test current real V6: present at `Operations/CookBook/sot/v6-draft/kitchen-cookbook-v6-draft.json`, 182093 bytes, SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- After-test receipts are byte-identical: V4 remains 5/5 with manifest SHA `9b289542a031c0d5652a09d876a09a027e0838a2196f8bcb6315d47aa0090b70`; real V5 remains `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; current real V6 remains `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`, with the same paths, presence, and byte lengths.

### Tracer and exact-output evidence

`ingredientMigrationTracer.test.ts` exercises stage → propose → decide → publish → relink → report → exact export → CAS with generic oyster sauce, exact Mae Krua, unrefined versus white sugar, two Stock packages mapped to one specification, historical inactive-specification labeling, missing price, explicit unmapped legacy identity, and cooked rice as a Component Recipe. It proves raw input JSON is unchanged and recursively rejects derived Food Cost/total/margin keys.

The same staged batch and decision set are imported twice. The replay reports every decision as already applied, adds zero canonical records, produces identical exact-export bytes and an identical migration report. Exact parse/export round-trip bytes match. CAS advances to `rev-1`, rejects a stale writer with `STALE_INGREDIENT_MASTER`, and leaves the first writer's bytes authoritative.

### Fresh gates

- Input verifier: npm wrapper exit `255`; direct verifier exit `0` with the V1 receipt above.
- Focused tracer: RED direct exit `1` (final intended RED: 1 failed / 3 passed because the inventory report function was absent); GREEN direct exit `0`, 1 file / 4 tests.
- Full Vitest: npm wrapper exit `255`; clean-checkout direct fallback exit `0`, 55 files / 1068 tests.
- ESLint: npm wrapper exit `255`; direct fallback exit `0`, no diagnostics.
- TypeScript: npm wrapper exit `255`; direct fallback exit `0`, no diagnostics.
- Production build: npm wrapper exit `255`; direct TypeScript and Vite exits `0`; 69 modules transformed.
- Full `git diff --check`: exit `0` before documentation closure.
- `test:browser`: local system Chrome still exits `134`, but the generic opt-in managed-browser connection ran the unchanged layout assertions with exit `0`.
- `test:browser:export`: managed-browser direct run exit `0`.
- Default Playwright E2E: managed-browser direct run exit `0`, 31/31 passed.
- Isolated V5 middleware persistence: managed-browser direct run exit `0`, 3/3 passed. The gate proves low-noise V4-to-V5 save/reload, a second sequential save with prior-edit preservation, and stale dual-writer rejection with authoritative first-writer bytes.
- Isolated V6 editor persistence: managed-browser direct run exit `0`, 1/1 passed.

The npm `255` behavior is the known controller wrapper limitation recorded in the migration-core ledger; direct local binaries provide the executable unit/static evidence. ERP/V6 prerequisite closure is committed at `be0a5d5`, and symlink-safe isolated V6 vault preparation is committed at `4c199e0`. A detached clean checkout of `4c199e0` passed the full unit/static/build gates. The five browser/persistence gates then ran sequentially against the same committed runtime/config/gate files through an ephemeral managed-browser endpoint. No endpoint, token, retry, timeout, or assertion exception is hardcoded, and the absent-endpoint local launch path remains unchanged.

### Design acceptance audit

| Acceptance | Evidence / gate |
| ---: | --- |
| 1 | `verify-ingredient-migration-inputs.mjs`; tracer raw-before/raw-after JSON equality; post-run artifact hashes below. |
| 2 | `ingredientMigrationTracer.test.ts` — `reports the full V1 evidence without manufacturing owner decisions`. |
| 3 | Same read-only V1 inventory test: 44 lines / 39 recipes / 16 IDs remain explicit evidence. |
| 4 | Same V1 inventory test plus tracer `MISSING_PRICE_EVIDENCE`; no zero price is synthesized. |
| 5 | `NOT EXECUTED — pending owner reconciliation decisions/#28`. The real first set remains 108 unresolved direct lines with `ingredientId: null`. Synthetic tests prove the closure guard can count 108 authorized outcomes without drops/duplicates; they do not claim those real decisions exist. |
| 6 | `NOT EXECUTED — pending owner reconciliation decisions/#28`. Synthetic 426- and 108-line tests prove collision-safe `linked + explicitly unmapped = direct` mechanics. No 426-decision V1 set or 108-decision first-set closure was manufactured. |
| 7 | Tracer cooked-rice component assertion and `creates exactly one ingredient, component, or explicit-unmapped state per active direct line`. |
| 8 | Parser/publisher specification invariants plus tracer approved explicit specifications; no synthetic default. |
| 9 | `relinkRecipeIngredients.test.ts` — `never converts display-name equality into identity without an explicit approved decision`. |
| 10 | `ingredientPolicy.test.ts` exact-metric and unsupported-conversion cases. |
| 11 | `publishIngredientMaster.test.ts` — `imports legacy price and 100-percent yield only as pending evidence`. |
| 12 | `ingredientPolicy.test.ts` generic-line costing-specification requirement; calculation selection remains a #26 gate. |
| 13 | Relink historical-label/inactive tests and exact export; production rollback selection remains a #31 gate. |
| 14 | Parser mapping-cardinality tests plus tracer two-package/one-specification assertion. |
| 15 | `ingredientPolicy.test.ts` deterministic effective/recorded/stable-ID observation selection; eligibility and staleness remain #26 gates. |
| 16 | `ingredientMigrationReport.test.ts` exact export and Task 8 exact parse/export byte equality. |
| 17 | Tracer double-import test and publisher replay/idempotency tests. |
| 18 | Read-only verifier, raw-input equality, isolated fixtures/in-memory CAS, and unchanged-artifact hash gate. No current-data mutation path exists in the tracer. |
| 19 | `NOT EXECUTED — blocked by #31` |
| 20 | `NOT EXECUTED — blocked by #31` |

### Explicit remaining work

- #26: costing-specification selection, eligible observation policy, stale-price threshold, recursive component Food Cost, rounding, portion/batch totals, margin, and missing-cost presentation.
- #28: owner reconciliation queue, bulk review, Ingredient Master CRUD, aliases/inactive workflow, and product-facing exports.
- #31: physical backend/schema/adapter, durable revision/CAS boundary, live read-only price refresh, shadow-read comparison, adapter cutover, rollback selector, auth, and deployment.

No Ingredient Master record was published to a real database. Task 8 did not access or change Stock V1/V2, Supabase, auth, cloud, deployment, MAW, CROO, or production data. Do not claim Food Cost, production migration, shadow-read browser cutover, rollback, release, or deployment complete from this handoff.

## Recipe Ingredient Specification checkpoint — 2026-08-12

**Current decision: NOT-GO for browser acceptance until the full sequential Chrome gate below is green.** Unit/static evidence and individual browser tests do not replace the complete gate.

Implemented local boundary:

- A direct V6 recipe line persists one stable `ingredientSpecificationId`; explicit selection snapshots the kitchen label and clears legacy `ingredientId`. A component-recipe line remains mutually exclusive through `componentRecipeId`.
- The picker lists only active, approved Ingredient Specifications and fails closed when Ingredient Master is missing or invalid. Historical inactive approved specifications remain readable in prior revisions but cannot be selected for a new change.
- Recipe approval rejects missing, unknown, inactive, pending/unapproved, and invalid direct-line identities.
- Food Cost resolves evidence by `ingredientSpecificationId`; Kitchen Work and print consume the snapshotted label/quantity/unit and exclude supplier, SKU, purchase pack, price, mapping, alternatives, specification IDs, and `costBasisText`.
- The replacement screen compares exact specification identities, computes affected approved recipes, leaves every recipe unchecked, and creates drafts only for owner-selected compatible recipes.
- Replacement re-reads Cookbook, Ingredient Master, and the revision ledger; one compare-and-swap publishes the whole draft batch. A stale precondition leaves the ledger unchanged and writes no partial draft. Approved Cookbook V6 and Ingredient Master bytes are never written by the replacement workflow.

Verification artifacts:

- implementation plan: [`2026-08-12-recipe-ingredient-specification-selection.md`](./superpowers/plans/2026-08-12-recipe-ingredient-specification-selection.md);
- approved interaction/domain design: [`2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md`](./superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md);
- official ERP pattern check: [`2026-08-12-erp-patterns-for-replacement-tasks-7-9.md`](./research/2026-08-12-erp-patterns-for-replacement-tasks-7-9.md).

Required sequential gate, stopping at the first failure:

```bash
npm run test:ingredients:inputs
npm test
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npx playwright test tests/media-print.spec.ts
npm run test:e2e
npm run test:e2e:local-draft
npm run test:e2e:v6
npx playwright test tests/cookbook-ingredient-selection.spec.ts tests/ingredient-replacement.spec.ts
/opt/homebrew/bin/git diff --check
```

Latest Task 9 attempt on 2026-08-12:

- Post-fix direct unit/static entrypoints were green on `cd5e41f`: `1233/1233` Vitest tests, repository ESLint, TypeScript, and Vite build all exited `0`.
- The earlier focused browser evidence (`ingredient-replacement` `2/2` and `no-production-network` `1/1`) was captured before the `cd5e41f` review fix. It is pre-fix evidence only and does not verify the current commit.
- The V6 Playwright config now discovers `7 tests / 4 files`, including both selected-only and stale/no-partial replacement scenarios; the prior `5 tests / 3 files` expectation is obsolete.
- The exact npm wrapper is not usable in this controller (`npm run test:ingredients:inputs` and `npm test` exit `255` before the child command prints results). Direct repo-local binaries were used for observable unit/static evidence; this does not waive the exact sequential gate.
- Current `cd5e41f` browser assertions remain unexecuted: both the focused replacement attempt and the sequential browser phase stopped when system Chrome exited `SIGABRT` before a page or test body opened. This is an environment/browser-launch failure, not a passed product assertion. Downstream browser commands were not counted as a full gate.
- Real artifacts remained unchanged after the attempt: V4 `5/5 OK`, V5 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`, V6 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.

Therefore the local implementation checkpoint is committed for review, while browser acceptance remains **NOT-GO**. Re-run the exact sequence in a lane where npm delegates normally and Chrome remains alive, stopping at the first product assertion failure.

### Integration follow-up on `f61ac71` plus the current uncommitted print fix

- Task 9 received final static **APPROVE** for both spec compliance and code quality. Follow-up commits `13aafff` and `f61ac71` respectively harden inactive Food Cost identity and append-only Recipe Revision transitions.
- The current worktree also contains an uncommitted TDD repair on top of `f61ac71`; do not describe it as a commit. An ingredient-only Work document whose method is still missing now produces one A5 station page instead of disappearing. A document with no method and no printable ingredients/facts still produces no empty page.
- Planner RED evidence was exact: expected one page, received zero. GREEN evidence on the current worktree is `3/3` targeted planner tests, `122/122` focused planner tests, and a fresh serialized full unit run of `74 files / 1242 tests`.
- Repository ESLint, TypeScript, Vite build, and `/opt/homebrew/bin/git diff --check` are clean. The ingredient-selection browser locator now uses exact accessible-name matching so it selects the ingredient combobox rather than a similarly named quantity/unit control.
- Empirical browser evidence was collected through the `tt3p` Playwright MCP Chrome 151 session against the current source: editor save/reload retained the selected label, quantity, and unit; Work showed the selected ingredient row; Print produced exactly one sheet; the private cost sentinel was absent; sheet geometry was `794 × 559` with no horizontal or vertical overflow; and the PDF contained exactly one A5 MediaBox, `594.95996 × 420` points.
- This MCP evidence does **not** complete the exact CLI Playwright sequence. The CLI runner cannot attach to the MCP-owned browser, and local Chrome still exits `SIGABRT` before a test body opens. Full browser acceptance therefore remains **NOT-GO** until the required sequential command list passes on the current source.
- Real artifacts remain untouched: V4 checksum manifest is still `5/5 OK`, V5 remains byte-identical, and the real V6 exists and remains byte-identical at SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`. Do not describe real V6 as absent.

Still outside the checkpoint: publishing a real Ingredient Master, reconciling or migrating real recipe lines, applying/approving replacement drafts, production persistence, auth, backup/restore cutover, deployment, Stock V1/V2 writes, Supabase, procurement, automatic substitution, or a completed Food Cost calculator.

### Recipe-editor ingredient alignment follow-up — 2026-08-13

- The direct-ingredient picker can render selected-specification context below its input. The prior row-level `align-items: end` aligned the bottom of that taller block with the plain quantity/unit/type fields and visibly lifted the ingredient input.
- The ingredient row now uses one explicit fields grid ordered `วัตถุดิบ → ปริมาณ → หน่วย → ประเภท`. Its four primary controls align from the top, while picker context and the optional custom-unit input grow downward without moving neighboring controls.
- The same grid collapses to two columns at notebook width and one column on mobile. Prepared-recipe selection uses the same first-column slot; method-row layout is unchanged.
- Regression coverage includes a static CSS contract and a Playwright geometry assertion requiring the four control tops to differ by at most one CSS pixel after choosing `ซอสหอยนางรม แม่ครัว`.
- Fresh local evidence: Recipe Editor `23/23`; full Vitest `75 files / 1243 tests`; ESLint, TypeScript, Vite build and `git diff --check` clean. The Impeccable executable is not installed and npm retrieval is unavailable in this environment, so the project-approved manual fallback checked the changed React/CSS for its binding bans and found none.
- The exact CLI Playwright launch still exits `SIGABRT` before the test body opens, but the same source was exercised in the `tt3p` Chrome profile against an isolated V6 fixture. After selecting `ซอสหอยนางรม แม่ครัว`, all four desktop controls had the exact same top coordinate (`356.6875px`, delta `0px`), each control was `48px` high, and the row had `scrollWidth === clientWidth === 1238px`. At a `393px` viewport the fields collapsed to one `327px` column, the row did not overflow, and the document had `scrollWidth === clientWidth === 393px`.
- Chrome evidence is saved as `cookbook-alignment-desktop.png` and `cookbook-alignment-mobile.png` in the Playwright artifact directory. This closes the visual alignment defect; it does not waive the broader required sequential CLI browser gate for the Ingredient Specification milestone.

Next milestone: owner reconciliation plus managed Ingredient Master/Recipe Revision persistence and an explicit real-data migration, validation, rollback and restore plan. Do not infer owner decisions or silently map labels during that migration.

## CP4 Food Cost calculation engine — 2026-08-13

- Owner-approved contract: [`2026-08-13-food-cost-calculation-contract-design.md`](./superpowers/specs/2026-08-13-food-cost-calculation-contract-design.md). Implementation checklist: [`2026-08-13-food-cost-calculation-engine.md`](./superpowers/plans/2026-08-13-food-cost-calculation-engine.md).
- Added an isolated pure domain under `src/domain/foodCost/`: normalized bigint rational arithmetic; direct Ingredient Specification costing from nested Purchase Pack evidence; deterministic as-of observation selection; exact metric and approved specification conversion; explicit usable yield; 30-day fresh / 31-day warning-only staleness; recursive Component Recipe costing; cycle/missing-child/missing-yield states; Known Cost Subtotal, line coverage, exact-sum rounding, portion cost, Food Cost percentage and gross margin.
- Fail-local is an invariant: missing cost evidence returns one stable line reason and suppresses only complete totals that depend on it. It does not throw, change recipe readiness, or block Recipe, Work, SOP or Print. Work/Print boundary regressions exclude prices, packs, supplier/SKU text, subtotal, stale/missing-conversion diagnostics and margin.
- TDD RED evidence was observed for every new production module. Mutation checks additionally exposed incorrect negative half-up rounding and acceptance of a zero purchase price; both boundaries were repaired. The focused Food Cost suite is now `3 files / 40 tests`, and Food Cost plus Work/Print boundaries pass `5 files / 104 tests`.
- The first full parallel Vitest attempt timed out in five unrelated files under resource contention. Those five files passed `104/104` with one worker. The authoritative fresh full run after the final guards used `--maxWorkers=1 --no-file-parallelism` and passed `77 files / 1283 tests`.
- Fresh direct static gates: ESLint exit `0`; TypeScript exit `0`; Vite production build exit `0`, 89 modules transformed. The npm wrapper still returns controller exit `255` without child output, so the same repo-local binaries used by prior checkpoints provide the observable evidence. `git diff --check` remains required after documentation closure.
- The sorted SHA-256 manifest of all files under `src/domain/foodCost/` is `70752acf88d6819572dfcf311fa2655d3152c0b54b78203c4ad4efb618013db9`; the contract SHA is `5a75c478fcc17892df42e8b12fb6ce49c7f62a1a7b26644b437dda3b80061dfd`, and the completed plan SHA is `258cdce9b40a6dd4b00d17a5bcfc5695936ddf7a96ff02fbb8115ee2ae14f411`.
- CP4 has no browser-facing production consumer: its executable acceptance is pure-domain plus Work/Print exclusion regression. No browser pass is claimed for CP4. Browser/actual-App evidence becomes required in CP5 when the human Food Cost workflow consumes this engine.
- Safety after the test runs: V4 `SHA256SUMS.txt` remains `5/5 OK`; real V5 remains SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 remains SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- CP4 is complete locally, not deployed and not connected to real Stock or managed persistence. CP5 Human workflow is next: show evidence, missing-line explanations, stale warnings, partial subtotal and coverage in production-quality language without exposing system codes or altering kitchen documents.

## CP5 Food Cost human workflow — 2026-08-13

- Owner direction: missing cost data must never block Recipe, Work, SOP, Print or navigation. The first local read workflow is implemented at `/#/food-cost` under [`2026-08-13-food-cost-human-workflow-design.md`](./superpowers/specs/2026-08-13-food-cost-human-workflow-design.md) and [`2026-08-13-food-cost-human-workflow.md`](./superpowers/plans/2026-08-13-food-cost-human-workflow.md).
- Food Cost recipe selection is addressable at `/#/food-cost/:recipeId`; Refresh, Back, Forward and shared links use the URL as the selection source of truth. The contract and issue draft are in [`2026-08-13-food-cost-deep-link-design.md`](./superpowers/specs/2026-08-13-food-cost-deep-link-design.md) and [`food-cost-recipe-deep-link-issue.md`](./wayfinder/drafts/food-cost-recipe-deep-link-issue.md).
- Treat [`2026-08-13-app-wide-routing-deep-link-contract.md`](./superpowers/specs/2026-08-13-app-wide-routing-deep-link-contract.md) and [GitHub issue #35](https://github.com/TTT3P/nntn/issues/35) as the app-wide Addressable UI gate. Food Cost recipe/search/filter state, Print workspace state and the safe Ingredient Replacement `from`/`to` pair are implemented locally. Future domain entities add routes only with approved real-data slices.
- Added a pure V6/Ingredient Master adapter, exact inverse use of approved unit conversion evidence, conservative one-token yield parsing, exhaustive Thai reason copy, complete/partial/empty/stale presentation, search/filter, list/detail route, sidebar and home entry. Empty root recipes never display zero-cost complete state; empty component recipes never make a parent complete at zero cost.
- Focused CP5 plus Work/Print boundary suite passes `10 files / 145 tests`. Fresh authoritative full sequential Vitest passes `80 files / 1302 tests`; ESLint exit `0`; TypeScript exit `0`; Vite build exit `0`, 96 modules transformed; `git diff --check` is required after this documentation update.
- The sorted SHA-256 manifest for all current files under `src/domain/foodCost/` and `src/features/foodCost/` is `fa0fdb9a0b676c09794de603cfa567b814f80b8c73c9d13ad59e4ae640e27604`; the CP5 design SHA is `aca1b099673acba71962871527dc9bb58068845b5c886652df36385426d8f3cc`, and the implementation-plan SHA is `f8972773fb9bd44dce4fd393e64c9e3026482955604d42ef579eb9cb473116fd`.
- Playwright V6 discovery is `9 tests / 5 files`, including two new Food Cost route/responsive assertions. Fresh `tt3p` Chrome evidence on 2026-08-14 opened the isolated V6 fixture at `/#/food-cost/RCP-011`, verified search/status presentation without system-code leakage, navigated to `RCP-017A`, retained the selected recipe after reload, kept Food Cost terms out of the Work document, and measured zero horizontal overflow at `1280 × 800` and `393 × 852`. This closes CP5 visual acceptance. The separate CLI Playwright runner still exits while launching system Chrome; that environment failure is not reported as a product pass.
- Safety after tests: frozen V4 remains `5/5 OK`; real V5 remains SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 remains SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- This checkpoint is read-only and local. It does not publish or edit cost evidence, migrate data, connect Stock/Supabase, implement accounting/VAT/fees, deploy, or claim production approval.

## Managed document gateway portable core — 2026-08-13

- Phase-1 Tasks 2–4 from [`2026-08-08-cookbook-phase-1-managed-read-print.md`](./superpowers/plans/2026-08-08-cookbook-phase-1-managed-read-print.md) are implemented locally without creating cloud resources or changing the browser transport contract.
- `KitchenSotGateway` is now the portable V4/V5 orchestration boundary. It verifies SHA-256 from exact bytes, validates frozen-source lineage and V4→V5 transitions, preserves the existing named error vocabulary, serializes canonical JSON deterministically and issues compare-and-swap writes only.
- `KitchenSotDocumentStore` exposes exact-byte source/draft reads and one draft CAS operation. There is no V4 write/delete operation. The in-memory contract proves first-write/stale behavior and the filesystem adapter retains exact path/symlink checks, manifest verification, owned exclusive temp files, fsync + atomic rename, lock serialization and replacement-lock preservation.
- Only V4/V5 routes were rewired through the new HTTP handler. Existing V6, Ingredient Master and Recipe Revision routes remain in the current plugin and were not redesigned or migrated in this slice.
- Fresh focused evidence: deterministic serialization and existing SOT domain `59/59`; gateway/domain/client/provider `127/127`; filesystem adapter + plugin + gateway `62/62`; isolated V5 local-draft E2E `3/3`; ESLint, TypeScript, Vite production build and `git diff --check` exit `0`.
- A monolithic full Vitest process was terminated by the controller before it emitted a summary, so the same sorted set of all 83 test files was executed deterministically in nine serial batches. All `83 files / 1,328 tests` passed; the batch totals were `104 + 90 + 118 + 193 + 388 + 64 + 117 + 187 + 67 = 1,328`.
- Safety after verification: V4 manifest remains `5/5 OK`; real V5 remains SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 remains SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- Still not started: Vercel Blob adapter, cloud accounts/resources, runtime owner/kitchen surfaces, auth/session D13 implementation, backup/restore, deploy, Stock/Supabase integration or production cutover. CP5 Chrome visual acceptance is complete; this does not authorize or imply any of those downstream mutations.

## Managed owner/kitchen runtime checkpoint — 2026-08-14

- Phase-1 Task 5 now has an explicit fail-closed runtime contract: `fixture-demo | local-filesystem | managed-owner | managed-kitchen`. `main.tsx` requires `VITE_COOKBOOK_RUNTIME`; it does not infer capability from Vite DEV mode. Local development and test servers name their local runtime explicitly.
- The fixed kitchen surface exposes only `สูตรอาหาร`, `สูตรเตรียม`, `ใบงานครัว` and `ศูนย์พิมพ์`. It removes overview, management, Food Cost, settings, data export and edit actions. Known management deep links redirect to `/recipes`; Detail, Work and Print remain addressable.
- No role table, permission record, cloud resource, backend adapter, auth/session configuration or deployment was added at this checkpoint. The same V6 read projection remains the source for Library/Detail/Work/Print. D13 was still open here and was closed by the later access/CAS checkpoint below.
- Fresh focused evidence is `4 files / 56 tests`; the fresh full sequential suite is `85 files / 1,355 tests`. ESLint, TypeScript, explicit local-runtime Vite build and `git diff --check` exit `0`. A dedicated `cookbook-managed-kitchen.spec.ts` contains the `/__cookbook/*` non-GET tripwire and route matrix.
- The Playwright CLI launch blocker was traced through two deterministic failures: missing read access to macOS `SystemAppearance.bundle`, then a denied Chromium Mach rendezvous. The `tine-free` profile now grants only the required appearance/font directories, and local Playwright launches use the pinned Chromium headless shell with `--single-process` instead of system Chrome. The dedicated managed-kitchen CLI gate now builds the isolated fixture and passes `1/1`; its first product-level rerun exposed only an ambiguous `พิมพ์` locator, corrected with an exact-role assertion.
- The broader sequential browser gate is not yet complete: before the font grants were loaded, the headless shell used fallback Thai metrics and the print harness correctly stopped on A5 overflow. Start a fresh Codex runtime, confirm `/System/Library/Fonts` and `/Library/Fonts` are readable, then rerun `test:browser`, export, default E2E, local-draft, V6, and managed-kitchen sequentially. Do not promote browser acceptance from the managed-kitchen result alone.
- Safety: fresh `shasum -c` reports V4 `5/5 OK`. Isolated fixture preparation reported V4 SHA-256 `09e5d64dc54fcd2103769088310d9028fe8317b11243c70341574465ed246f1d`, real V5 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`, and real V6 unchanged at `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.

## Managed owner/kitchen browser-gate closure — 2026-08-14

- The required macOS font directories were readable in the resumed runtime. A managed Playwright BrowserServer was used to cross the local Chromium Mach-rendezvous sandbox boundary; product requests and test servers remained restricted to the isolated loopback fixtures.
- Both direct browser harnesses pass: A5 print layout and Cookbook snapshot export. The export harness now names `local-filesystem` explicitly, matching the fail-closed runtime contract instead of relying on an absent runtime default.
- Fresh sequential Playwright evidence on the final source is: default `40/40`, isolated local-draft `3/3`, isolated V6 `10/10`, and managed-kitchen `1/1`.
- Browser failures found during the gate were repaired as contract drift or synchronization defects: Print selection now uses React optimistic state while preserving URL/history ownership; Ingredient Specification tests use the approved combobox workflow; missing Ingredient Master remains fail-closed with Save disabled; the stale-write scenario performs a valid append-only competing transition; Work/Print assertions use current component and stage semantics; and A4 assertions wait for the asynchronous projection before measuring sheets.
- Fresh static evidence is full serialized Vitest `85 files / 1,357 tests`, ESLint exit `0`, TypeScript exit `0`, explicit `local-filesystem` Vite build exit `0`, and `git diff --check` exit `0`.
- Safety remains intact: V4 manifest `5/5 OK`; real V5 SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- This closes the local browser gate only. It does not add or authorize auth, a cloud adapter, deployment, production cutover, Stock/Supabase writes, real-data migration, or owner approval of recipe/replacement drafts.

## D13 and local managed access/CAS checkpoint — 2026-08-14

- TINE accepted D13: kitchen signed read capability lasts 7 days; renewal begins with less than 24 hours remaining; the notebook refresh capability rotates on every use, is replay-resistant, revocable and expires permanently after 90 days; renewal does not require owner OTP; kitchen never receives `BLOB_READ_WRITE_TOKEN`.
- Added a provider boundary plus local implementations under `src/server/`: exact private V4/V5 reads with `useCache: false`; V5 atomic create and ETag conditional overwrite; one-winner same-base concurrency; immutable V4 surface; one fixed private refresh-state record storing only the token hash; and CAS rotation/revocation.
- The access service issues only two constant exact-path GET capabilities. It keeps the refresh token in a Secure + HttpOnly + SameSite=Strict host cookie, shortens the final access grant at the 90-day boundary, and rejects expired, revoked or replayed refresh capabilities.
- The trusted surfaces were corrected after provider research: owner data access is gated by a verified identity matching the configured TINE email; kitchen has no data Function or Blob token. A separately protected issuer accepts only the exact configured HTTPS kitchen origin and valid refresh cookie, rotates the cookie and returns signed GET URLs. Unknown paths/methods are rejected before datastore access.
- Focused evidence: `4 files / 18 tests` covers exact bytes, fixed keys, atomic first write, forced ETag race, no V4 mutation API, D13 lifetimes, renewal threshold, replay/expiry/revocation, cookie flags, owner identity/method gates and issuer origin/cookie gates. The full serialized suite passes `89 files / 1,375 tests`; full ESLint and TypeScript pass; the explicit local-filesystem Vite build passes with `98 modules`; `/opt/homebrew/bin/git diff --check` passes.
- Key-contract SHA-256 for `cookbook/v4-source.json`, `cookbook/v5-current.json` and `cookbook/access/kitchen-notebook.json` is `d7ba589256321a02fe4f118decd748974e8c79c785434b893884157a0002184e`. The sorted `src/server` source/test manifest SHA-256 is `6b39a6d8d3a06f10e00530264d1f947ed79dab3e62eba7ecfbdf42ddd8e1d60f`.
- Active server/package/Vite config contains no Stock project ID, Supabase integration or service-role secret. Frozen V4 remains `5/5 OK`; real V5 remains `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 remains `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- Still intentionally absent: `@vercel/blob`, `api/` entrypoint, `vercel.json`, provider credentials/resources, production identity assertion verifier, signed-URL SDK binding, initial notebook provisioning command, frontend renewal client, staging expiry-cycle evidence, commit and deployment. Vercel plan/protection cost is still unaccepted.
- Next architecture gate: the current application reads V6 plus Ingredient Master and Recipe Revision state, while the inherited managed gateway plan persists legacy V4/V5 only. Do not wire Task 7 production transport until TINE accepts the current managed document set and restore boundary; otherwise the deployment would persist a document the current UI no longer uses as its source of truth.

## D14 managed-current and kitchen transport checkpoint — 2026-08-14

- TINE accepted D14: managed current truth is exactly V6 Cookbook, Ingredient Master and Recipe Revision Ledger. V4/V5 are frozen lineage/import/rollback baselines only. The inherited V4/V5 provider adapter remains unbound migration-lineage evidence and must never be registered as the Task 7 current transport.
- Added fixed-path private current-document stores with exact-byte SHA revisions and Blob ETag compare-and-swap, plus `ManagedCurrentGateway` canonical/lineage/transition checks. The current owner handler exposes GET/PUT V6, GET Ingredient Master and GET/PUT Recipe Revision Ledger only after exact trusted-owner verification; frozen V4/V5 routes are absent from that handler.
- D13 issuance now grants exactly three signed GET capabilities. The managed-kitchen browser client renews one grant at a time when at most 24 hours remain, validates the 7-day/90-day bounds and exact path set, uses credentialed issuer POST plus credential-free signed GETs, loads canonical current documents, treats a missing ledger as empty, and denies V6/revision writes with 405. It never receives a Blob token.
- Browser validation found and fixed two defects missed by mocks: grant TTL must be validated against response receipt time rather than request start, and native browser `fetch` must be bound to `globalThis` before storing it as a client property. Regression tests cover both. The managed test port moved from blocked Fetch port 4190 to 4191.
- The managed-kitchen test issuer is enabled only by `COOKBOOK_MANAGED_KITCHEN_TEST=1`, accepts loopback Host only and serves isolated exact/canonical fixtures. The strict browser boundary allows only the exact empty-body session POST; it still rejects all other non-GET requests. Missing isolated revision state is represented by a canonical empty ledger so the browser gate has no expected 404/console noise.
- `package.json` no longer forces Chromium `--single-process`; the opt-in environment hook remains. After restart the forced flag caused deterministic alternating browser deaths, while normal pinned Chromium passed the full suite.
- Fresh local evidence: `src/server/__tests__` `6 files / 31 tests`; managed client `7/7`; focused server/client/plugin `8 files / 88 tests`; full Vitest `92 files / 1,395 tests`; ESLint, TypeScript, Vite build and `/opt/homebrew/bin/git diff --check` pass. Direct A5 print and snapshot-export harnesses pass. Sequential Playwright passes default `40/40`, local-draft `3/3`, V6 `10/10`, managed-kitchen `1/1`.
- Final local key-contract SHA-256 is `54bfa40fd97f5d53a1d4339b47c11e81c948d7081e05ccd9d22bead4ce5821e2`; `src/server` manifest SHA-256 is `398b94832a432fb52f413c45117ca4674de7ab645ba6d71d41aea838cbdd9d07`; managed-kitchen client/test manifest SHA-256 is `7799638159ab292a80578780fac59eaff2a349aec6d1003d94d392e75ea3433b`.
- Safety remains intact: V4 manifest `5/5 OK`; real V5 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`; active managed code/config has no Stock/Supabase secret/integration match.
- Still intentionally absent: provider SDK dependency, `api/` entrypoint, `vercel.json`, provider resources/secrets, trusted production assertion binding, signed-URL SDK binding, notebook provisioning command, owner browser transport/E2E, three-current-document export/restore rehearsal, staging expiry-cycle evidence, commit and deployment. Do not claim CP6/provider completion or production GO.

## Static Preview readiness checkpoint — 2026-08-15

- Added `npm run build:preview`, which names `fixture-demo` explicitly and creates a static `dist/` artifact at base `/nntn-cookbook/`. Preview does not require Supabase, auth, secrets, a database, local vault, complete SOP content, DOCX/handwriting extraction, or GLASS service instructions.
- Closed the prior fixture runtime leak: `fixture-demo` no longer mounts HTTP Cookbook/Ingredient/Revision clients. Its Ingredient Master remains explicitly unavailable, its revision store is read-only, and a regression proves the mounted application makes zero `fetch` calls.
- Closed the prior capability mismatch: non-writable owner runtime now redirects Recipe manage/edit, Ingredient create/replacement, and fixture-only Food Cost routes to the read-only Recipe Library. Preview navigation hides those actions and its data-export control.
- Local filesystem middleware is registered only when runtime explicitly equals `local-filesystem` or the isolated managed-kitchen test flag is enabled. A static Preview build does not activate the vault middleware.
- Fresh bounded evidence: focused runtime/app/router/shell/config suite `5 files / 69 tests`; targeted ESLint exit `0`; TypeScript exit `0`; Preview Vite build exit `0` with `105 modules`, `688K` output and no secret-marker matches; `/opt/homebrew/bin/git diff --check` exit `0`. No Vite/Playwright/Chrome server was started and all Cookbook ports remained closed.
- The Preview artifact is framework-review evidence only. Production remains NO-GO until owner transport, trusted production identity, provider resources/secrets, signed kitchen access, three-document backup/restore, staging security/concurrency/expiry, actual-device print, and explicit deploy/cutover approval are complete.

## Exact artifact-tool checkpoint — 2026-08-17

- Phase-1 Task 8 now has an isolated, provider-neutral core plus explicit CLI surfaces for the five fixed artifacts: frozen V4, accepted V5, current V6, Ingredient Master, and Recipe Revision Ledger. No source path, SHA, target label, store root, export root, or receipt path is inferred from the real vault.
- Import preflights all five sources before the first write, verifies exact SHA-256 and canonical current-document bytes, makes seed idempotent, refuses frozen-baseline replacement, refuses current-document replacement outside restore mode, rejects stale CAS, compensates earlier writes after a partial restore failure, and requires exact restore/production confirmations.
- The directory-backed CLI is an isolated test adapter only; the target environment is a receipt label and is not a provider binding. No Vercel SDK, resource, credential, API route, deployment, database, Supabase, or real Cookbook artifact was accessed or changed.
- Fresh Node evidence passes `8/8`, including wrong-SHA-before-write, immutable baselines, canonical exact export, stale rollback compensation, production confirmation, explicit CLI arguments, and a full CLI seed → changed current set → rollback → export cycle. The combined acceptance/candidate/artifact-tool Node gate passes `13/13`; focused managed-current gateway/provider tests pass `10/10`; ESLint, TypeScript, and the non-server Vite production build exit `0`.
- Gitignored evidence `cookbook-artifact-tool-rehearsal.owner-run1.json` has SHA-256 `2d394833549812964d2745e871c9d67d2df25aba347bda8433c2cb7e5bfe293f`. Synthetic set A was `cfc6db36ba67509cfc9e4e6c6bf2f713017d5a5a0a5cfacebd48ff4b083fc31e`, set B was `6441a6c53702367f6e98035ecca2a3ac74620533c3ee932ac5ddc37dd0afa392`, and the verified final export returned set A exactly; the temporary store was removed.
- The no-dual-write runbook now requires: edit freeze, exact export/hash capture, staging import, immediate export comparison, three-document restore rehearsal, deployment approval, old-writer stop, one controlled managed write/read/export, and only then local-writer retirement. Any mismatch keeps or returns to the prior single writer.
- The Windows CROO print-layout sheet-4 result is recorded as environment-specific: the module does not bundle Noto Sans Thai, Windows fell back to Leelawadee UI, and its taller metrics produced 23 px overflow under a zero-tolerance assertion. Linux CI remains authoritative at `100 passed / 2 skipped`; no layout change was made. Bundled Noto Sans Thai is optional future work for deterministic cross-machine PDFs.
- Fresh read-only safety checks after all tooling/tests report frozen V4 `5/5 OK`, real V5 SHA-256 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`, and real V6 SHA-256 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`. `git diff --check` could not execute because this restarted Mac lacks Xcode Command Line Tools; Node syntax checks plus the other static gates are green, and no commit is claimed.
- Managed staging and production remain NO-GO. Do not point these tools at real accepted V5/current V6/Ingredient Master/Revision artifacts until TINE separately authorizes migration rehearsal and a real managed adapter exists.

## Manifest-driven Phase-1 readiness checkpoint — 2026-08-17

- Added a read-only V6 readiness checker driven by the accepted manifest rather than restaurant-specific constants in framework code. The acceptance manifest now records every recipe's ingredient-line count and the aggregate 349-line denominator; candidate V6 bytes remain unchanged at `53e36ad7d015ae4c1a5359845b0922aeebfa9778b5dc81f26cf0cd26d38d0ac9`.
- The checker uses the canonical V6 parser, verifies recipe identity/name/active state and recipe/ingredient counts, excludes only explicitly deferred or retired manifest entries, and reports named counts for unresolved decisions, missing provenance, unresolved blockers, canonical DRAFT state, missing method without resolved `missing_method` N/A evidence, missing yield, and total not-ready recipes. It never writes the input document.
- Fixture evidence passes `3/3`; acceptance-builder plus readiness tests pass `6/6`. The regenerated acceptance manifest SHA-256 is `716bb5cc59b7e20ff25b1f5bc644e557ca8c12d22121148a8972acb33c64ba49`.
- The isolated owner candidate intentionally exits `1`: all 87 recipe identities and 349 ingredient lines match, with 0 unresolved ingredient decisions and 0 missing provenance, but 10 unresolved blockers, 30 missing methods, 65 missing yields, and 68 accepted recipes not ready. Receipt `phase1-readiness.owner-run1.json` SHA-256 is `49dd06fab069e65ab899e042d5c9bfcd97e2002e3380c399ff80cb2e03ff2e17`.
- This result is an honest fill-work queue, not a release failure and not permission to manufacture kitchen data. RCP-058 remains explicitly deferred; RCP-007/SRCP-008 remain retired lineage. Real V6, database, managed store, deployment, and production remain untouched.

### Japanese-rice exact owner update

- TINE re-supplied the current Japanese-rice Recipe Master: Sasanishiki 500 g, clean water 700 g, rice-bran or soybean oil 10 g; wash 6–8 times, mix oil, add water and rest 10 minutes, cook 35 minutes, fluff and rest in the cooker; store in a plastic container in the ordinary refrigerator compartment.
- Removed prior externally derived storage/reheating details and the obsolete 72 g cost-basis/menu-use notes from this recipe's operational print facts. The system still refuses to manufacture a cooked batch yield because no weighed output was supplied.
- Focused decision/compiler tests pass `5/5`. Owner-run59 applies 557 deterministic edits with zero unresolved/unmapped decisions. Candidate owner-run2 SHA is `ad59623d76c1ddbcecacc1be21f64342105aad713e531708d353abcb4bd59be8`; isolated rehearsal is byte-identical and rolls back to base `96775abb...1695`.
- Readiness counts do not change because owner-run1 already contained the three corrected quantities and four method steps; this update corrects exact wording and storage authority. The old screenshot remains the untouched real V6 source. Showing owner-run2 on the website requires the separately gated candidate-to-current migration, not a partial one-recipe write.

## SRCP-004/005/006 exact kitchen-formula checkpoint — 2026-08-17

- TINE confirmed the current SRCP-004 พริกน้ำส้ม batch: red and green Jinda chili 500 g each, unpeeled garlic 200 g, coriander root 50 g, vinegar 5 L, followed by five days of pickling. The original 1 kg/1 kg/400 g/90 g/10 L formula remains separate lineage; its vinegar was added in two rounds, but the second-round timing is still unknown. Do not describe the current batch as exactly half because the coriander-root ratio differs.
- TINE confirmed SRCP-005 กระเทียมเจียว at 5 kg unpeeled Chinese garlic plus 5000 ml palm oil. One production run yields both SRCP-005 fried garlic and SRCP-007 fried-garlic oil. SRCP-007 intentionally has no duplicate BOM or method, so input cost is not counted twice. The original two-normal-bottle oil basis remains unresolved because bottle volume is unknown.
- TINE confirmed SRCP-006 พริกผัด at peeled shallot 200 g, peeled Chinese garlic 200 g, shrimp paste **30 g**, tamarind water 200 g, SRCP-007 oil 300 g, and chili powder 1 kg. It is made immediately after fried garlic while the oil is hot. Extra SRCP-007 oil is an unquantified consistency adjustment and must not receive a fabricated amount.
- Focused decision/compiler tests pass `5/5`; TypeScript passes. Owner-run60 applies 571 deterministic edits with zero unresolved/unmapped decisions. Candidate owner-run3 contains 87 recipes and 362 ingredient lines at SHA-256 `611b75cad0c35e147d51c342e9236ea108f08c50b42d4e464946631b4cf59996`.
- Readiness remains honestly non-zero: 10 unresolved blockers, 30 missing methods, 65 missing yields, and 68 accepted recipes not ready. Isolated rehearsal exported byte-identical candidate bytes and rolled back to `96775abb...1695`.
- Read-only safety verification remains green: frozen V4 `5/5 OK`, real V5 `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`, and real V6 `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`. No real source, database, managed store, publication, or deployment was changed.

## Blocker lifecycle and actionable readiness checkpoint — 2026-08-17

- Added generic fail-closed V6 blocker editing: exact-code resolution and
  unresolved-message correction reject unknown, duplicate, already-resolved,
  blank, or invalid-timestamp input while preserving the original blocker text.
  Resolution kind is typed as `evidence_supplied` or `not_applicable`.
- Closed only four blockers already satisfied by owner evidence: RCP-007B,
  RCP-026, SRCP-017, and SRCP-018 `missing_method`. SRCP-017 records its exact
  non-separate one-batch soup integration yield. SRCP-018 remains blocked on
  weighed final yield and shelf life; Japanese rice remains blocked on cooker
  program and weighed cooked yield.
- Direct low-memory DOCX XML inspection confirmed that the remaining RCP-002,
  SRCP-001V2, and RCP-009 gaps are absent from the inspected source files. No
  OCR, browser, or local server was started, and no method/yield was inferred.
- The readiness artifact now includes exact actionable `issues` lists and fails
  closed if supplied method steps later disappear. Only an explicit typed
  `not_applicable` resolution can excuse an empty method. Current owner-run66 is
  664 edits with zero unresolved/unmapped decisions; owner-run9 is 87 recipes /
  362 ingredient lines with 68 Recipe Masters, 19 typed menu configurations,
  6 blockers, 11 missing methods, 45 missing yields, 11 named configuration
  issues, and 58 not-ready recipes.
- Current evidence SHA-256: dry-run
  `1fb85ee3d906b227f2e536a9708fe6e004b2405ff6eff2f75e4500314936b5f4`;
  acceptance `4855b7921c542bec3a18dae5b576e186d86176a520f3644c7b9f428791acff6e`;
  candidate `7b0d79815ea9098bdec0adce2e5100879b0d317a94b553348551fe3eaf4c7f07`;
  readiness `635e0663d0c609d667eeee55c051acf70eceb4adacbfc435e08afb4884f09a1d`;
  rehearsal `8eee374150fbfea3316d8c81c9b69dc289cc53e003641fac29c53a2644f797e1`.
- Fresh framework evidence passes `13 files / 229 tests`; Node acceptance and
  readiness gates pass `16/16`; targeted ESLint, TypeScript, and production build
  pass. Rehearsal exported
  byte-identical candidate bytes, restored `96775abb...1695`, and removed its
  temporary store. Real V6, database, managed store, publication, and deployment
  remain untouched.
- The additive typed configuration layer is implemented and backfilled in the
  evidence-cache candidate. Cookbook is branch-agnostic; Glass branch assignments
  are deferred to Sales/Menu; RCP-064–066 promotions are deferred there too.
  Data authoring is paused: do not fabricate the missing shared masters, methods,
  yields, parents, or deal components merely to make readiness green.

## Framework-first kitchen fill-back checkpoint — 2026-08-17

- Home, Recipe Library, Recipe Detail, Work sheets, and Print Center now present
  one operator-facing result: `ข้อมูลครบ` or `ข้อมูลยังไม่ครบ`, plus exact missing
  fields. This is deliberately simpler than exposing migration/readiness policy.
- Print Center accepts incomplete recipes and prints ruled kitchen fill-back areas
  for missing methods/yields. The kitchen's written tablespoon/teaspoon values are
  the operational source for later capture; food-cost conversion does not replace
  that text.
- The strict readiness checker remains a read-only audit and future promotion
  gate. It does not block framework completion. No real V6, database, managed
  store, publication, deployment, browser, or local server was changed or started
  by this framework slice.

## Menu Production endcap tracer checkpoint — 2026-08-17

- TINE confirmed that the Git-traced product destination is not Food Cost alone:
  it continues through an owner-approved real selling price to an immutable Menu
  Version and customer outputs. The local implementation plan is
  `docs/superpowers/plans/2026-08-17-menu-production-tracer-bullet.md`.
- Added a transport-neutral Menu Version domain kernel with the explicit lifecycle
  `Draft → Review → Approved → Scheduled → Published → Retired`, append-only audit
  events, exact positive-price validation, deterministic customer ordering and a
  frozen publication snapshot. Invalid jumps and early publication fail closed.
- Publish readiness names missing Recipe Revision approval, Food Cost coverage,
  Sales Item configuration, approved Price Set, kitchen SOP, allergen/storage/
  shelf-life review and customer copy/image. `explicitly_bounded` and
  `not_applicable` are typed states; missing evidence is never converted to zero or
  silently accepted.
- Added stable local routes `/menus/:menuVersionId` and
  `/menus/:menuVersionId/print`, owner action buttons for every lifecycle step,
  an A4-friendly customer projection and a print action. Unknown IDs fail closed.
  Managed and fixture runtimes do not pretend to have persisted Menu Version data.
- The visible local example is explicitly labelled evaluation-only. Its names and
  prices are test inputs, not restaurant data, approved prices or permission to
  publish. Customer projection excludes Recipe Revision IDs, Price Set IDs,
  readiness, Food Cost, fees, overhead and margin.
- Fresh low-RAM verification covered all `106` Vitest files / `1,489` tests in
  sequential chunks; all passed. Full ESLint, TypeScript and Vite production build
  passed (`111` modules). The build retains the existing non-blocking large-chunk
  warning. No browser, Vite server, database, managed-store write, provider binding,
  external publication, deployment or production cutover occurred.
- Independent read-only review by `1:nntn` approved the domain kernel against the
  plan invariants and acceptance criteria. Its only LOW diagnostic finding was
  closed with a dedicated `MISSING_SALES_ITEM_ID` issue and regression instead of
  mislabelling an empty identity as a duplicate.
- The next slice is now implemented: a typed output manifest names customer web,
  A4, PDF, share image, QR/web, front-counter and manual channel rollout. Missing
  public URL, image template, counter target or channel targets remain explicitly
  `requires_configuration`; browser PDF and external rollout remain manual actions.
- Added a validated browser-local document store. Restore rejects unknown schema,
  invalid readiness enums, impossible lifecycle/audit sequences, corrupted JSON,
  missing snapshots and snapshot/version mismatches. Rejected state cannot enter
  the owner lifecycle until the user explicitly clears it.
- Fresh focused evidence after this slice passes `6 files / 79 tests`; the full
  low-RAM regression passes `108 files / 1,492 tests`. Targeted ESLint, TypeScript,
  Vite build (`113` modules) and `git diff --check` pass. The existing non-blocking
  large-chunk warning remains. CP6/CP7 provider, database, restore rehearsal,
  migration and deploy gates remain authoritative and untouched.
- Independent read-only review by `1:nntn` approved the output/persistence slice.
  Its LOW local-tamper finding was closed by re-running full approval readiness
  whenever an approved, scheduled, published or retired document is restored;
  a lifecycle-shaped document with regressed readiness is now rejected.

## Pricing bridge tracer checkpoint — 2026-08-17

- Added the first exact, transport-neutral pricing tracer under
  `src/domain/pricing/priceSet.ts`. Its original per-item `Price Set` naming is
  superseded by the corrected M5 contract recorded below.
  Recipe Cost remains an immutable input; named variable, channel and overhead
  adjustments remain separate. Percentage-of-sales costs solve against price with
  `(fixed costs)/(1-rate)` rather than being treated as fixed THB.
- Active constraints are cost recovery, target Food Cost, minimum contribution and
  loaded-margin scenario; the highest exact minimum wins. Invalid facts, duplicate
  adjustments, explicit zero targets and impossible percentage denominators fail
  closed with named issue codes. `null` means that a target is inactive.
- Rounding is deterministic and upward-only at currency precision, 1/5/10 THB or
  ending 9. Manual owner override may be below the minimum only with a retained
  reason, actor and timestamp. Automation may draft/reprice/submit but cannot
  approve or retire a Price Set.
- Added local `/pricing/price-set-local-evaluation` owner UI with editable
  evaluation-only packaging/channel/overhead/target inputs. Recipe Cost is read-only.
  Only the approved-price projection can seed the local Menu Draft; before approval
  the Menu review action is disabled and exact missing-price issues remain visible.
- Independent read-only review by `1:nntn` approved the pricing math, lifecycle and
  Menu bridge with no blocking findings. Its INFO about zero targets was resolved
  to match the written fail-closed contract. No real prices, platform contracts,
  DB, managed provider, deployment or external publication were touched.
- Fresh low-RAM regression passes `110 files / 1,511 tests`; full ESLint,
  TypeScript, Vite build (`117` modules) and `git diff --check` pass. The existing
  non-blocking large-chunk warning remains. Real V6 SHA-256 remains
  `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- The independent delta review also approved editable commercial configuration
  and the zero-target rule. Its LOW UI finding was closed by validating a trimmed,
  strictly positive currency value before enabling manual override; `0`, `0.0`,
  `0.00` and whitespace variants remain disabled instead of throwing on click.
- Independent read-only browser QA by `1:nntn` now passes the real local tracer
  flow at desktop `1440 × 900` and mobile `390 × 844`: Pricing draft → rounding →
  review → owner approval → Menu Draft. There is no horizontal overflow, long Thai
  labels wrap, and the Menu surface exposes customer name/copy/category/price only;
  Recipe Cost, percentage rates, constraints, fees, overhead, Price Set ID and
  Recipe Revision ID do not leak. The QA lane did not edit source or touch a
  database, managed provider or deployment.

## Price Set / Sales Item Price contract correction — 2026-08-18

- Corrected the earlier category mismatch: `Price Set` is now the named
  branch/channel pricing context, while `Sales Item Price` owns one Sales Item's
  calculation, review, override and approved-price lifecycle inside that set.
- The parent set owns currency and rounding policy. Activation is owner-only,
  requires at least one approved matching entry, rejects duplicate Sales Items and
  compares rounding policies structurally rather than relying on object key order.
- Each Sales Item Price pins the Recipe Revision and Cost Snapshot used for
  calculation before review. The customer-safe projection now also requires an
  active matching Price Set, so callers cannot bypass the activation gate with an
  approved child price alone.
- Menu Version freezes both `priceSetId` and `salesItemPriceId` plus the stored
  customer price. Browser-local Menu Version documents moved to schema `2.0.0` and
  storage key `nntn-cookbook:menu-production:v2`; incompatible v1 documents fail
  closed and reset through the existing rejected-document path.
- Glossary, DESIGN and the M5 implementation plan now use the same parent/child
  language. Knowledge-base comparison supports the shape but does not import
  Shopify, Square or Stripe business rules into NNTN.
- Fresh evidence: full low-RAM Vitest `129 files / 1,729 tests`, focused M5
  verification `7 files / 80 tests`, ESLint, forced TypeScript and direct Vite
  build pass. The existing
  extensionless-import and large-chunk warnings remain non-blocking and unrelated.
- An independent Codex read-only review found one terminology blocker in DESIGN
  (`Price Set` versus `Sales Item Price` ownership of the pinned references). The
  correction was re-reviewed and approved with no blocker remaining.
- No M5 SQL, Supabase main mutation, managed capability, route cutover or deployment
  has been performed. Managed table/RPC design, provider binding and disposable-
  branch verification remain separate follow-up boundaries.

## Managed Pricing persistence seam checkpoint — 2026-08-18

- Added `SupabasePricingClient` behind a deep `PricingGateway` with only `load()`
  and `execute(command)`. The adapter owns a fixed four-table read allowlist and ten
  RPC command mappings; actor, authority and timestamp never come from the browser.
- Every response is parsed fail-closed for exact keys, canonical text, UUIDs,
  millisecond timestamps, sequential audit, lifecycle/authority, current-row/latest-
  audit agreement and duplicate live Price Set/Sales Item pairs.
- Independent Codex review found two high-severity gaps before commit. The final
  implementation now checks action-specific mutable fields between every audit
  revision and uses one in-flight guard across refresh and mutation, with regressions
  for hidden branch/Recipe-pin drift and refresh resetting a pending command.
- Added `ManagedPricingProvider` with last-good retention, sanitized errors,
  overlap protection and post-mutation reload. `App` mounts it only in
  `managed-owner` when a concrete gateway is injected. This internal dependency does
  not open the Pricing link or route without a product integration binding.
- Final fresh evidence: targeted provider/adapter/App `3 files / 28 tests`; full
  Vitest `131 files / 1,746 tests`; ESLint, TypeScript, Vite build and
  `git diff --check` passed. Independent final verdict: APPROVED, no blockers.
- This is an R0 code seam only. No M5 SQL/schema, disposable Supabase branch,
  PostgREST exposure, production-main write, managed route cutover or deploy occurred.

## Menu R&D and Pilot tracer checkpoint — 2026-08-17

- The active product/UI contract is now fixed in `docs/DESIGN.md` before UI code.
  The owner-facing primary task is to compare an experiment revision with
  group-specific tasting evidence and make the next explicit decision. Desktop
  uses a two-column decision surface; mobile preserves hypothesis, state, liking
  and next action without horizontal scrolling. Loading/empty/error/disabled/
  success, focus, touch target and long-Thai-content requirements are explicit.
- Added the pure `src/domain/menuDevelopment/menuDevelopmentProject.ts` kernel.
  Experiment Revisions are append-only, retain exact ingredient/method changes,
  batch facts, actor and monotonic timestamp, and never mutate Recipe Revision.
  Automation cannot apply an experiment revision, accept a recipe, start Pilot or
  decide publication.
- Tasting ballots enforce overall liking `1–10` and optional attributes `1–5`.
  Owner, kitchen and trial-customer summaries remain separate; no combined score
  can replace disagreement evidence. Acceptance creates an
  `ApprovedRecipeRevisionRequest`, not a Cookbook write.
- Pilot readiness names missing recipe, Food Cost, Sales Item, approved price,
  SOP, safety/storage/shelf-life/customer content, owner approval, branch,
  channel, period and success measure evidence. Observations carry a Pilot-cycle
  identity so a later cycle cannot consume prior KPI evidence.
- Completing every Pilot measure leaves the project in `pilot`. Only an owner can
  choose publish/continue/pause/cancel; publish creates a
  `MenuVersionDraftRequest` and state `approved_for_publication`, not `published`.
  The existing Menu Production lifecycle remains the only path to a published
  customer menu.
- Added the local-only route
  `/menu-development/menu-development-local-evaluation`, management navigation,
  separate experiment/tasting/Pilot sections, a minimum tasting form, exact
  blocker copy and explicit evaluation-only banner. Managed-kitchen routes remain
  read-only and fixture runtime does not expose the local R&D entry.
- Independent read-only review by `1:nntn` approved all invariants and acceptance
  criteria. Its LOW cross-cycle observation finding was closed with explicit
  `pilotCycleId` validation and current-cycle UI filtering. Its two INFO items are
  intentional slice boundaries: paused resume and published link-back belong to a
  future lifecycle extension rather than a hidden transition.
- Fresh post-fix focused verification passes `4 files / 74 tests`. Fresh full
  low-RAM verification passes `113 files / 1,541 tests` with one worker and no file
  parallelism. Full ESLint, forced TypeScript build, Vite production build (`121`
  modules) and `git diff --check` pass. The existing non-blocking large-chunk
  warning remains (`691.16 kB`, gzip `168.65 kB`). No local server was left open.
  Real V6 remains byte-identical at `182093` bytes and SHA-256
  `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.

## Menu R&D AI-slop cleanup checkpoint — 2026-08-17

- Locked two cleanup regressions before repair: a non-monotonic owner transition
  must render the existing actionable alert without leaving tasting, and runtimes
  without the local Menu R&D provider must not expose its navigation entry.
- Removed empty-string identity masking for the active Experiment Revision and
  Pilot cycle. Provider actions now calculate domain transitions synchronously
  before committing React state, so the page action boundary catches failures
  instead of allowing exceptions to escape from state-updater callbacks.
- Split the dense page into responsibility-focused experiment, tasting and Pilot
  panels; reused the existing Cookbook visual language; removed only the dead
  reduced-motion rule because this slice defines no motion to disable.
- Independent read-only review by `1:nntn` approved the cleanup. Its LOW
  managed-owner dead-end finding was closed by matching the navigation allow-list
  to the route guard: Menu R&D is visible only for `local-filesystem`. The delta
  review approved the closure with no findings remaining.
- Fresh final focused verification passes `4 files / 76 tests`; fresh final
  low-RAM verification passes `113 files / 1,543 tests`. Full ESLint, forced
  TypeScript, Vite production build (`121` modules), scoped boundary scan and
  `git diff --check` pass. Ports `4173` and `5173` are clear. Real V6 remains
  `182093` bytes with SHA-256
  `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.

## Production Integration capability checkpoint — 2026-08-18

- Added one fail-closed runtime capability contract shared by route guards,
  management navigation and the Settings status view. Managed Owner no longer
  exposes Pricing or Menu Production links while those routes still require
  unbound providers.
- The Settings page now shows the active runtime and six workflow capabilities as
  `พร้อมในโหมดนี้`, `รอเชื่อมระบบจริง` or `ไม่เปิดในโหมดนี้`, with explicit copy
  that this status is not production approval.
- Local Tracer remains the only runtime that opens Menu R&D, Pricing, Menu
  Production and Branch Commercial. Managed Owner keeps current recipe management
  and Food Cost available while the four product providers remain fail-closed.
- No identity provider, database, branch/channel record, secret, external API,
  managed write, deployment or production resource was created or changed.

## Product provider composition checkpoint — 2026-08-18

- Added a typed composition-root seam for Menu R&D, Pricing, Menu Production and Branch
  Commercial. A managed workflow becomes available only when its integration supplies a
  Provider boundary, a real route element and a valid workflow entry path.
- Navigation, route rendering and Settings derive from those concrete bindings. A blank or
  wrong-namespace entry path is discarded fail-closed; it cannot create a visible dead link.
- Local evaluation providers now mount only in `local-filesystem`. `managed-owner` no longer
  mounts local Pricing/Menu/R&D/Branch state behind hidden routes, and an injected managed
  route never receives local evaluation data as fallback.
- This seam does not implement or authorize a database adapter. ADR-0002 keeps Product
  workflow persistence behind a dedicated-schema decision plus canonical Branch/Channel and
  trusted owner-identity hard blockers.
- Fresh focused evidence passes `4 files / 75 tests`; targeted ESLint, forced TypeScript,
  production build (`129` modules) and `git diff --check` pass. The existing non-blocking
  large-chunk warning remains.
- Independent read-only review by `1:nntn` approved all five composition checks with no
  findings: concrete binding, navigation/route/Settings parity, invalid-path fail-closed,
  local/managed isolation and partial-workflow enablement.

## Commercial foundation contract checkpoint — 2026-08-18

- TINE accepted the recommended Production Integration foundation: dedicated schema
  `cookbook_commercial`, canonical Branch and Channel identities, and trusted owner membership
  keyed by Supabase Auth `auth.uid()`.
- Added a vendor-neutral strict snapshot contract and read port. It keeps identity separate from
  display labels, accepts only canonical lowercase non-nil Auth UUIDs, rejects unknown fields,
  unsupported roles and duplicate member/Branch/Channel identities or codes.
- Foundation readiness is fail-closed with three exact issues: no active owner, no active Branch
  and no active Channel. Inactive lineage remains parseable but cannot satisfy readiness.
- The initial privileged role vocabulary contains only `owner`. User-editable metadata is not an
  authorization source, and no default owner, Branch or Channel is invented.
- This checkpoint contains no SQL, Supabase client/SDK, credential, network request, production
  identity/record mutation, managed route binding, database apply, deploy or cutover.
- Independent read-only review by `1:nntn` approved all eight checks with no findings: strict
  fail-closed parsing, metadata/auth separation, canonical non-nil Auth UUID, duplicate rejection,
  inactive readiness, owner-only role, vendor-neutral port and honest production boundary. Its
  UTF-16 length-cap observation is informational and does not affect identity or authorization.
- Fresh focused verification passes `1 file / 12 tests`. Fresh full low-RAM verification passes
  `120 files / 1,644 tests`; full ESLint, forced TypeScript, production build (`129` modules) and
  `git diff --check` pass. The existing non-blocking large-chunk warning remains.

## Commercial foundation Supabase adapter checkpoint — 2026-08-18

- Aligned the local Commercial Foundation contract to the database fields confirmed by the
  schema owner: membership carries `user_id`, `role`, `created_at`; Branch/Channel carry
  `id`, `code`, `name`, `revision`, `created_at`, `updated_at`. No status, member label or
  separate member identity is invented; row existence is the current active rule.
- Added the official `@supabase/supabase-js` browser client behind strict configuration parsing.
  Only HTTPS Supabase origins and publishable/legacy-anon keys are accepted; secret and
  service-role-shaped keys are rejected. No key or project URL is hardcoded in production code.
- Reads select exact allowlisted columns from `cookbook_commercial`. Branch/Channel writes are
  available only through `rpc_branch_upsert` and `rpc_channel_upsert` with the current revision;
  direct DML, client actor and client audit time are absent.
- Postgres owner denial and revision conflicts map to named sanitized errors. Network and
  malformed-response details do not reach the UI. PostgREST microsecond/offset timestamps are
  normalized to canonical millisecond UTC before the strict domain parser runs.
- Added a managed provider with loading, ready, stale-with-warning, saving and error behavior.
  The last good snapshot is retained after failure, retries are manual and successful mutations
  reload the server snapshot.
- The composition root mounts this provider only for `managed-owner` when both Supabase env
  variables exist. Settings shows only Branch/Channel counts and missing facts. Local, fixture and
  kitchen modes remain isolated.
- This foundation binding does not open Menu R&D, Pricing, Menu Production or Branch Commercial;
  all four remain `รอเชื่อมระบบจริง` until their own tables, RPCs and managed providers exist.
  No sign-in screen or Branch/Channel editor is included; managed use requires an existing
  authenticated Supabase session.
- Independent read-only review by `1:nntn` approved all eight requested dimensions. The reviewer
  also compared the timestamp parser with a real PostgREST value
  (`T` separator, six fractional digits, `+00:00`) and confirmed the wire contract.
- Fresh focused evidence passes `8 files / 97 tests`; full low-RAM Vitest passes
  `125 files / 1,673 tests`. Full ESLint, forced TypeScript, managed-owner production build,
  `npm audit` (`0` vulnerabilities) and `git diff --check` pass.
- Repository verification used fakes and build-time dummy configuration only. It did not send a
  network request, mutate production main, apply SQL, create a Supabase branch, deploy or cut over.

## Commercial foundation live Supabase verification checkpoint — 2026-08-18

- Verified the committed Commercial Foundation adapter against an authorized disposable Supabase
  branch. A hostname guard rejected the production-main project reference before any authenticated
  operation could run.
- The synthetic owner session loaded its owner membership, created one Branch and one Channel
  through the allowlisted RPCs, observed revision `1`, updated both to revision `2`, and received the
  named revision-conflict error when retrying with stale revision `1`. The persisted revision `2`
  state remained intact after the rejected write.
- The synthetic non-owner session authenticated successfully but read an empty RLS projection and
  received the named forbidden error from the write RPC. The anonymous client could read only the
  published Branch/Channel view; a direct Branch-table read was denied.
- The live verification passed `1 test / 1 file`. Its temporary test file was deleted immediately,
  no credential or publishable key was written to the repository, and a repository scan found none
  of the temporary verification values.
- The disposable branch was deleted by the Platform owner after the pass and its billing stopped.
  Production main was not used or mutated by this verification.
- This proves the Commercial Foundation adapter and RLS/RPC boundary against real Supabase. It does
  not open the four Product workflows: Menu R&D, Pricing, Menu Production and Branch Commercial
  still require their own tables, RPCs and managed providers before their routes may be enabled.

## Sales Catalog M4 disposable-branch verification checkpoint — 2026-08-18

- The Sales Catalog domain contract and managed adapter/provider are committed in `e9d4e20` and
  `513f660`. The adapter uses exact SELECT/RPC allowlists, sends no client authority/actor/time,
  parses every response fail-closed and preserves the last good snapshot after a managed error.
- Authored two ordered M4 migrations in the `nntn-cookbook` migration repository:
  `20260819_01_membership_role_automation.sql` and
  `20260819_02_sales_catalog_foundation.sql`. Their reviewed SHA-256 values are respectively
  `292b0ff69804dc310e7483ac4d89b7cc4cd741e1d0df5992ce2bd654d66765ee` and
  `c90148a5b22272809fbc31a821f20497682000b56dd79ba311813d76fb6a7fdf`.
- The schema/authority owner independently reviewed the exact SQL, rechecked both hashes and applied
  those exact bytes only to an authorized disposable Supabase branch. The SQL battery passed the
  complete create/replace/approve/reopen/retire lifecycle, owner/automation/nonmember authority,
  RLS, revision conflict, immutable identity, evidence coherence, append-only audit, deferred audit
  invariants, ECMAScript trim parity, UTF-16 length parity and millisecond timestamps.
- The first real client run reproduced `PGRST106` because the disposable branch exposed only
  `public,graphql_public`. Branch PostgREST configuration was corrected to expose
  `cookbook_commercial`; a raw authenticated GET and RPC proved the profile and exact P0001 error
  shape before the unchanged client test was rerun.
- The actual `SupabaseSalesCatalogClient` plus the production transport, Supabase Auth and
  PostgREST passed `1/1`: automation created a draft but could not approve, the nonmember read no
  rows and could not create, the owner completed the five-revision lifecycle, one of two concurrent
  same-revision replacements won while the other returned the named conflict, and direct table
  insert was denied. The temporary live test was deleted immediately and no credential entered Git.
- Independent persisted-row read-back matched both live-test items exactly, including coherent
  approval evidence, actor lineage, audit count and strictly increasing timestamps. The disposable
  branch was then deleted and its billing stopped. Production main was never used or mutated.
- Production-main cutover remains a separate R1 step. Its packet must (1) own SECURITY DEFINER
  functions through a dedicated non-login least-privilege role, (2) deliberately expose
  `cookbook_commercial` through production PostgREST and (3) seed the real owner and any trusted
  automation membership. Managed workflow routes remain closed until their own persistence and
  release gates pass.

## Pricing M5 local migration candidate — 2026-08-18

- Managed Pricing now sends versioned calculation evidence on both review and owner approval.
  Evidence pins the current Recipe Revision, Cost Snapshot, scenario, Price Set rounding policy,
  calculated proposal and optional owner override. It carries no client actor, authority or time.
- The adapter recomputes `pricing-v1` locally and rejects malformed, stale or mathematically
  inconsistent evidence on commands and audit reads. Approved/retired rows still must equal the
  recomputed proposal or the recorded owner override.
- Two local migration candidates were authored in the separate `nntn-cookbook` repository:
  `20260820_01_pricing_foundation.sql` and `20260820_02_pricing_rpcs.sql`. They define Price Set,
  Sales Item Price, append-only audits, RLS, optimistic revision, server actor/time, a non-login
  SECURITY DEFINER owner and ten fixed RPCs matching the adapter allowlist.
- The migration intentionally does not duplicate pricing arithmetic in PostgreSQL. RPCs validate
  exact evidence/row coherence and owner authority; the application kernel remains the calculation
  implementation and the read adapter independently verifies its result.
- Independent Codex review found and closed two gaps before approval: the SQL price-text validator
  now enforces the adapter's 64-character boundary, and the Recipe-pin immutability regression now
  reaches the intended audit transition check with otherwise-valid calculation evidence.
- Fresh verification passes the complete Cookbook suite (`131 files / 1,748 tests`), full ESLint,
  TypeScript, production build and `git diff --check`. The migration contract passes `9/9` with its
  own ESLint, TypeScript and diff checks.
- Static migration contract checks are local-only. No Supabase branch was created, no SQL was
  applied, PostgREST was not changed, managed routes remain closed and production main is untouched.

## Menu Version M7 managed persistence candidate — 2026-08-18

- Added the managed Menu Version adapter/provider behind the existing composition seam. It reads
  exact allowlisted Menu Version, item, audit and publication facts; replays the complete lifecycle;
  retains the last good snapshot after failure; rejects overlapping commands; and sends business
  input plus expected revision only. The managed Menu Production route remains closed.
- Authored two ordered local migration candidates in the separate `nntn-cookbook` repository:
  `20260822_01_menu_version_foundation.sql` and `20260822_02_menu_version_rpcs.sql`. They define four
  normalized tables, seven fixed RPCs, member/owner authority separation, optimistic row locking,
  millisecond server timestamps, append-only audit/publication and RPC-only browser writes.
- Drafts may be empty, but any referenced item must already resolve to an approved Sales Item,
  approved Sales Item Price, active matching Price Set and exact stored customer price. Approval and
  publication additionally require complete readiness and an approved assignment for the same
  Price Set branch.
- Publication freezes only customer-facing copy, category/order, image and price plus provenance
  identity pins. Recipe Cost, Cost Snapshot, fees, overhead, margin, readiness and override evidence
  are excluded. Retirement never rewrites the frozen snapshot.
- Independent Codex review found and closed fail-open boundaries before approval: nullable expected
  revisions, cross-branch assignment reuse, incomplete item invariants, unapproved draft references,
  SQL JSON-null readiness, impossible wire timestamps, non-price response text and duplicate Sales
  Items. The final current-delta verdict is `APPROVED`.
- Full application verification passes `135 files / 1,783 tests`; full ESLint, TypeScript,
  production build and `git diff --check` pass. The migration repository passes `24 files / 582
  tests`, full ESLint, TypeScript, build and `git diff --check`.
- This is a local candidate only. No migration was applied, no disposable Supabase branch was
  created, PostgREST was not changed, no route was enabled, no deployment occurred and production
  main remains untouched. SQL execution proof still requires a separately authorized disposable-
  branch rehearsal.

## Production commercial cutover and managed web entry — 2026-08-18

- TINE authorized the production R1 cutover. The schema owner applied the exact committed M4–M7
  bytes to COOKBOOK MASTER `hvrwwlhgwzueuglyjoxz`; independent read-back reports 19 RLS tables,
  31 authenticated fixed RPCs, zero authenticated DML grants and no synthetic production member.
  `cookbook_commercial` is exposed through production PostgREST.
- The final disposable branch passed Auth/PostgREST/live-client lifecycle verification and
  independent persisted-row read-back for Sales Catalog, Pricing, Branch Commercial and Menu
  Version, then was deleted. Production retains the two pre-existing real owner memberships; no
  automation member was invented.
- Managed web composition now creates Auth, Foundation, Sales Catalog, Pricing, Branch Commercial
  and Menu Version gateways from one Supabase client. A fail-closed owner login boundary wraps all
  document and commercial data providers, so anonymous startup does not issue data requests.
- The first real managed route is `/sales-items`. It creates branch-agnostic Sales Item drafts and
  resolves approval evidence from the currently loaded Recipe Master/Configuration graph. Missing
  or required configuration blocks approval instead of inventing readiness.
- Pricing, Branch Commercial and Menu Version gateways are mounted after login but their navigation
  remains closed until each has a managed page. Local Tracer pages are deliberately not reused with
  production data. No web deployment was performed in this slice.

## Managed Pricing web workflow — 2026-08-18

- Added the production-data Pricing page at `/pricing/managed` and bound it only through the
  managed-owner product integration. Local/fixture runtimes do not receive this route or provider.
- The page creates Price Sets from canonical Branch and Channel identities, supports exact,
  round-up and chosen-ending policies, and creates Sales Item Prices only from approved Sales
  Items. Recipe Cost is explicitly pinned to an approved Cost Snapshot; Pricing does not calculate
  or mutate culinary cost. Channel fee and target Food Cost stay separate in the Pricing scenario.
- Review and owner approval send deterministic `PricingCalculationEvidence`. Price Set activation
  stays disabled until the set has at least one non-retired price and every non-retired linked price
  is approved with the set's rounding policy; active sets can be retired through the revision-aware
  managed command. Retired historical prices do not block activation, matching the RPC contract.
- Loading is fail-closed across Commercial Foundation, Sales Catalog and Pricing. An incomplete
  dependency never reveals a partially backed form; load failures show one retry that refreshes all
  three sources. A retained last-good snapshot remains visible but disables mutations until all
  required sources refresh cleanly. Errors are sanitized for the operator and optimistic conflicts
  do not leak server response details.
- `ManagedPricingPage` is now a short composition root. Four cohesive view components intentionally
  exceed 20 source lines: `PriceSetCreationSection` and `ItemPriceCreationSection` keep each semantic
  HTML form, browser validation and managed command projection together; `PriceSetCard` and
  `ItemPriceCard` keep one lifecycle entity's facts, readiness gate and state-specific commands
  together. Splitting those units further would separate the visible state from the command it
  authorizes and make trust-boundary review less reliable. Loading, stale-data handling and the two
  collections remain separate responsibilities.
- Corrected the managed Auth, Sales Catalog and Pricing styles to use the repository `--cb-*` tokens.
  The previous undefined `--color-*`, `--space-*` and `--radius-*` references silently dropped
  spacing, borders and surfaces in browsers. Controls now retain 44px targets, explicit disabled
  states, visible global focus treatment and single-column mobile layouts.
- Fresh verification passes `139 files / 1,802 tests`, full ESLint, TypeScript, production build,
  managed-token static scan
  and `git diff --check`. The existing Vite extensionless-import and large-chunk warnings remain
  non-blocking. M4-M7 persistence is live on COOKBOOK MASTER production and the disposable branch
  was removed; this slice changes repository web code only and does not deploy the web application
  or mutate production commercial rows.

## Managed Branch/Channel foundation editor — 2026-08-19

- Expanded the managed-owner Settings surface from read-only readiness into the canonical
  Branch/Channel editor required before Pricing and Branch Commercial can be used with an empty
  production foundation. The editor creates records through the existing fixed RPC gateway and
  edits only display names with the current expected revision.
- Branch/Channel codes are shown as permanent business identities after creation. The UI does not
  invent delete, deactivate or lifecycle actions that the foundation schema does not support, and
  it keeps branch/channel identities separate from menu assignments, prices and fees.
- Retained last-good data is visibly marked stale and disables every create/edit command until a
  refresh succeeds. Mutation failures keep the entered values, expose only a sanitized operator
  message and never retry a write automatically.
- `ManagedCommercialFoundationEditor` intentionally exceeds 20 source lines because it is the
  composition boundary that binds one coherent snapshot to the two create forms, two revision-aware
  collections and the shared stale/error command gate. Its forms and identity cards remain separate
  components; splitting the composition boundary further would duplicate the authorization gate or
  pass mutable workflow state through presentation-only wrappers. Reviewer approval is required by
  dev-standard rule 3.2.1 before commit.
- The layout uses only `--cb-*` tokens, 44px controls and two-column desktop / one-column mobile
  grids. No production row was created or changed by this repository slice; live owner data entry
  remains an explicit operator action after web deployment.
- Fresh verification passes `140 files / 1,808 tests`, full ESLint, TypeScript, production build,
  managed-token static scan and `git diff --check`. Existing Vite extensionless-import and
  large-chunk warnings remain non-blocking.

## Managed Branch Commercial web workflow — 2026-08-19

- Added the production-data Branch Commercial page at `/branches` and bound it only through the
  managed-owner integration. It keeps Recipe and Sales Item branch-agnostic: a branch selects
  approved central Sales Items into a dated assignment, then a branch/channel pair receives its
  own fee and overhead configuration.
- Assignment approval is disabled when any selected Sales Item is missing or not approved. Draft
  configuration creation is offered only from an approved assignment, and configuration approval
  stays disabled until the assignment is approved, effective no later than the configuration, and
  every edited field has been saved to the current revision.
- The page sends only business input and expected revisions through the fixed RPC gateway. Actor,
  authority and transition timestamps remain server-derived. It neither recalculates Recipe Cost
  nor copies Recipe content, pricing facts or customer menu snapshots into the branch layer.
- Loading is fail-closed across Commercial Foundation, Sales Catalog and Branch Commercial.
  Retained last-good data remains visible with a stale warning but every mutation is disabled until
  all three sources refresh successfully. Writes are never retried automatically.
- Five cohesive view functions intentionally exceed 20 source lines: `SalesItemChecklist` keeps
  missing/retired-reference reconciliation with the selectable item list; `AssignmentCreationSection`
  and `ConfigurationCreationSection` keep browser validation beside their exact command projection;
  `AssignmentCard` and `ConfigurationCard` keep one revisioned entity's visible readiness and
  authorized transitions together. Splitting them further would separate the state shown to the
  owner from the command being authorized. Independent reviewer approval is required before commit.
- The layout follows `docs/DESIGN.md`: only `--cb-*` tokens, 44px controls, explicit stale/error/
  disabled states, two-column desktop composition and one-column mobile behavior at 48rem or below.
  Independent review findings on function size and fail-closed coverage were closed, and the final
  verdict is `APPROVED`. Fresh verification passes `141 files / 1,824 tests`, full ESLint,
  TypeScript, production build, managed-token static scan and `git diff --check`. Existing Vite
  extensionless-import and large-chunk warnings remain non-blocking. This repository slice does not
  deploy the web application and does not mutate production rows.

## Managed Menu Production web workflow — 2026-08-19

- Added the production-data Menu Production page at `/menus/managed` and the frozen customer-print
  route at `/menus/:menuVersionId/print`. The managed-owner composition opens both routes only when
  Menu Version, Pricing, Sales Catalog, Branch Commercial and Commercial Foundation providers are
  bound; local/fixture runtimes remain isolated from these managed screens.
- A Menu Version draft can be created only from an approved branch assignment, an approved matching
  branch/channel commercial configuration, an active Price Set, an approved matching Sales Item
  Price and an approved central Sales Item. Identity, approved price text and rounding-policy
  coherence are checked before the item enters the draft.
- Relational data does not prove Recipe Revision approval, Food Cost coverage, SOP completeness,
  allergen/storage/shelf-life review or customer copy/image readiness. Those facts therefore start
  as `missing` and require explicit owner review in the draft; the UI does not invent green evidence.
- Review approval and scheduled publication re-check the current Sales Item, Price Set, approved
  item price, assignment and branch/channel configuration. Retired, missing or mismatched
  dependencies block the transition even if a prior draft attestation was ready. Every mutation
  sends the current expected revision and business input only; actor, authority and timestamps stay
  server-derived.
- Published customer output comes only from the frozen publication snapshot. The customer route
  exposes name, description, category, order and approved price text, but not Recipe Cost, fees,
  overhead, readiness evidence or internal revision/price identifiers.
- Loading is fail-closed across all five providers. A retained last-good snapshot is visibly marked
  stale and disables every mutation until all dependencies refresh. Any in-flight provider operation
  also disables all commands, and writes are never retried automatically.
- Three cohesive functions intentionally exceed 20 source lines: `MenuCreationSection` keeps one semantic creation
  form beside its exact five-source eligibility projection; `DraftEditor` keeps the complete
  revision-replacement payload with its dirty/readiness gates; `VersionActions` keeps the visible
  lifecycle state beside the single transition it authorizes. Splitting these units further would
  separate the fact shown to the owner from the command it permits. Independent reviewer approval
  is required by dev-standard rule 3.2.1 before commit. The reviewer findings on dependency-helper
  arguments, print error recovery, touch targets and mutation-disable coverage were closed; the
  final verdict is `APPROVED`.
- The page follows the repository design system with only `--cb-*` tokens, 44px controls, semantic
  headings/forms/status messages, explicit loading/empty/error/stale/disabled/success states,
  single-column behavior at 48rem or below and a dedicated print layout. Fresh verification passes
  `142 files / 1,847 tests`, full ESLint, TypeScript, production build, managed-token static scan and
  `git diff --check`. Existing Vite extensionless-import and large-chunk warnings remain
  non-blocking. This slice does not deploy the web application or mutate production rows.

## Managed owner UI design audit — 2026-08-19

- Audited Auth, Commercial Foundation, Sales Catalog, Pricing, Branch Commercial and Menu
  Production against the repository `docs/DESIGN.md`, the owner-facing design rule and
  `$dev-standard`. All six managed stylesheets now consume only `--cb-*` tokens, preserve 44px
  controls and collapse their working layouts at 48rem. A static regression rejects raw color
  literals and legacy token namespaces in these managed stylesheets.
- Closed a fail-open Sales Catalog state: a retained last-good list after refresh or mutation
  failure now shows a stale warning, disables create/approve/reopen/retire and offers one explicit
  read refresh. Failed draft creation is announced as an alert rather than a success status, while
  private transport details remain hidden.
- Four cohesive functions exceed the 20-line review threshold. `ManagedOwnerAuthBoundary` keeps
  the checking/authenticated/unauthenticated trust boundary together so managed children cannot be
  mounted from a presentation-only branch. `recipeEvidence` performs one exact Recipe Master /
  Configuration evidence projection. `CatalogItemCard` keeps one Sales Item lifecycle and its
  authorized commands together. `SalesItemCreationSection` keeps one semantic creation form,
  browser validation and the exact managed create projection together. Splitting those units
  further would separate the fact being displayed or validated from the command it authorizes;
  the independent reviewer returned `APPROVED` with no remaining findings.
- Rendered the six managed pages with realistic or worst-case labels at desktop `1440x900` and
  mobile `390x844`. Every page had zero horizontal overflow, every visible form/action control
  measured at least 44px high, and the Sales Catalog stale state remained readable in a single
  mobile column with write actions disabled. The temporary Windows preview and tunnel were removed
  after inspection.
- Fresh verification passes `143 files / 1,861 tests`, full ESLint, TypeScript, production build,
  the managed design-system regression and `git diff --check`. Existing Vite extensionless-import,
  GoTrue multi-client test and large-chunk warnings remain non-blocking. This audit does not deploy
  the web application or mutate production data.

## Approval worklists and customer-print discoverability — 2026-08-19

- Pricing and Menu Version now expose explicit owner worklists instead of leaving review records
  inside the general list. A submitted record is locked, appears in its workflow's approval queue
  and can be approved or withdrawn to a new draft revision. Withdrawal is audited and uses the
  existing expected-revision, server-actor and server-time boundaries; it is not a client-side
  state reset.
- Local tracers mirror the workflow without claiming a real account, notification or cross-device
  inbox. Managed pages use the production provider seam. The corresponding Pricing and Menu
  Version RPC migrations have been authored and tested, but remain unapplied to production behind
  a separate release gate.
- Menu Production now shows `เมนูลูกค้าและงานพิมพ์` before publication as a locked destination,
  so the print output cannot disappear from the user's mental model. It opens only after a frozen
  Menu Version publication exists; kitchen recipe/worksheet printing remains a separate Print
  Center responsibility.
- `docs/knowledge-base/commercial-workflows.md` records the source hierarchy, pricing algebra,
  overhead options, approval/withdraw pattern, branch-agnostic identities, print boundary and
  implementation matrix. `docs/wayfinder/drafts/map.md`, the commercial roadmap and `DESIGN.md`
  now describe the same execution truth rather than the earlier local-only status.
- Fresh evidence: application `143 files / 1,874 tests`, TypeScript, ESLint and production build
  pass; migration repository `24 files / 587 tests`, TypeScript, ESLint and build pass; both
  repositories pass `git diff --check`. Desktop and mobile browser checks confirm the Pricing queue,
  withdrawal, the always-visible customer-print destination, 44px actions and zero horizontal
  overflow at `390x844`. No web deploy, production migration or production data mutation occurred.
