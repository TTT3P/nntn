# Task 8 Report — Ingredient Replacement Draft Transaction and Impact Screen

Date: 2026-08-12
Base commit: `81cea823ced2ee46c5d3301a4cf53f34fd2bdc26`

## Outcome

Task 8 is implemented as an isolated, owner-controlled draft workflow:

- `/ingredients/replace` shows an explicit old/new specification comparison and groups affected recipe lines by recipe.
- Every affected recipe starts unchecked. No recipe is substituted automatically.
- A selected recipe with missing unit-conversion evidence blocks the primary action.
- The transaction re-reads Cookbook, Ingredient Master, and revision-ledger revisions, constructs the full batch in memory, then performs one ledger compare-and-swap.
- Approved Cookbook V6 and Ingredient Master documents are never written by this workflow.
- Recipe-revision persistence is restricted to `Operations/CookBook/revisions/cookbook-recipe-revisions.json` through `GET/PUT /__cookbook/recipe-revisions`.

## Implementation

- `src/data/revisions/IngredientReplacementTransaction.ts`
  - Revalidates all three revisions.
  - Recomputes impact from current documents.
  - Rejects empty/duplicate selections and missing conversion evidence.
  - Publishes one atomic revision-ledger CAS and returns created/untouched recipe IDs.
- `src/data/revisions/HttpRecipeRevisionStore.ts`
  - Implements the Task 7 revision-store interface.
  - Uses identical `If-Match` and `expected_revision` preconditions.
  - Fails closed on malformed responses, malformed ledgers, stale writes, and network failures.
- `dev/cookbookSotPlugin.ts`
  - Adds the exact revision endpoint and exact filesystem target.
  - Missing GET returns the canonical empty ledger without creating a directory.
  - PUT alone may create the exact `revisions/` directory.
  - Rejects symlink/non-canonical paths and unsupported methods.
  - Writes a same-directory random `.tmp`, fsyncs, renames, and cleans failed temporary writes.
  - Serializes competing writers with the existing owned file-lock boundary and returns `409 STALE_RECIPE_REVISION_LEDGER` for stale preconditions.
- `src/features/revisions/RecipeRevisionProvider.tsx`
  - Exposes `{ ledger, revision, state, store, reload }` and fails closed on load errors.
- `src/features/cookbook/CookbookDocumentProvider.tsx`
  - Exposes the loaded Cookbook `baseSha256` as a read-only context field.
- `src/features/ingredients/IngredientReplacementPage.tsx`
  - Implements progressive disclosure: selectors, impact, per-recipe owner selection, confirmation, and one primary action.
  - Uses only provider/store boundaries; it does not import filesystem APIs or call the V6 save route.
- `src/app/App.tsx`, `src/app/router.tsx`, `src/app/AppShell.tsx`
  - Installs the revision provider, route, and management-only navigation entry.

## TDD Evidence

RED was observed before each production boundary existed:

- Transaction test failed because `IngredientReplacementTransaction` did not exist.
- HTTP store test failed because `HttpRecipeRevisionStore` did not exist.
- Plugin endpoint tests received `404` before the route was implemented.
- Provider and impact-page tests failed because their modules did not exist.
- Router test failed because `/ingredients/replace` was not registered.
- The precondition test exposed `422` for a missing body precondition; implementation was corrected to `428` before GREEN.

Focused GREEN:

```text
node_modules/.bin/vitest run \
  src/data/revisions/IngredientReplacementTransaction.test.ts \
  src/data/revisions/HttpRecipeRevisionStore.test.ts \
  src/features/ingredients/IngredientReplacementPage.test.tsx \
  src/app/router.test.tsx \
  dev/cookbookSotPlugin.test.ts

5 files passed; 69 tests passed.
```

Coverage includes stale/no-partial publication, selected-only drafts, approved-source immutability, malformed transport responses, canonical missing GET, exact method allowlist, matching preconditions, stale writers, symlink rejection, atomic-write cleanup, default-unchecked UI, quantity/unit display, missing-conversion blocking, and management-only routing.

## Verification

- Lint: `node_modules/.bin/eslint .` — exit 0.
- Typecheck: `node_modules/.bin/tsc -b --pretty false` — exit 0.
- Full unit suite: `VITE_CONFIG_NATIVE_IGNORE_WARNING=true node_modules/.bin/vitest run --reporter=default` — 74 files, 1,229 tests passed.
- Build: `node_modules/.bin/vite build` — exit 0; 89 modules transformed.
- Diff hygiene: `/opt/homebrew/bin/git diff --check` — exit 0.

Vite continues to emit pre-existing warnings about extensionless imports in `ingredientMigrationReport.ts`/`reconciliation.ts` and the existing bundle-size warning. Neither warning originates in Task 8.

## Safety Evidence

- V4 `SHA256SUMS.txt`: 5/5 files OK after all tests.
- Real V5 SHA-256: `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`.
- Real V6 SHA-256: `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- Tests use isolated temporary vaults; no test writes the real V5/V6 files.
- No Stock V1/V2, Supabase, auth, production, deployment, MAW, or CROO surface was changed.

## Scope Notes

- The existing untracked research note and screenshot/browser artifacts were not modified or staged.
- This task creates draft revisions only. Applying or approving those drafts remains outside Task 8.

## Review Fix Round 1

Review findings were reproduced with three deterministic RED regressions before production changes:

1. The impact screen supplied captured React snapshots to the transaction, so a second Cookbook/Ingredient Master load could change without preventing publication.
2. A typed `RecipeRevisionHttpError` from a real HTTP-store `409` escaped instead of using the transaction stale contract.
3. An invalid or newly unselectable specification was collapsed into the same `null` state as an incomplete selection and displayed no failure.

The boundary repair is intentionally narrow:

- Cookbook and Ingredient Master providers now expose read-only `readLatest()` boundaries backed by their original clients.
- Impact analysis and old-specification options use `cookbook.loadedDocument`, never unsaved editor state.
- Submit re-loads persisted Cookbook and Ingredient Master documents/revisions before the transaction compares all three revisions; the regression proves that changed second loads perform zero ledger CAS calls and publish no record.
- `isStaleRecipeRevisionError` is the single revision-conflict predicate for both the in-memory error contract and typed/code-bearing HTTP conflicts.
- Impact state is explicit (`incomplete | ready | error`); analysis failures render a visible Thai fail-closed alert and no publication action.

Round-1 RED/GREEN evidence:

```text
RED: 3 failed / 5 passed
- fresh second load incorrectly published a draft
- typed HTTP 409 was not normalized
- unselectable specification produced no alert

GREEN focused: 7 files, 79 tests passed
GREEN full suite: 74 files, 1,232 tests passed
```

Post-fix gates:

- Lint: exit 0.
- Typecheck: exit 0.
- Build: exit 0; 89 modules transformed.
- Diff check: exit 0.
- V4 checksum: 5/5 OK.
- Real V5/V6 hashes remain `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7` and `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
