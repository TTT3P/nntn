# Cookbook Ingredient Master Migration Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a transport-neutral, test-first Ingredient Master and reversible migration core that preserves the two approved source sets, forces explicit reconciliation, relinks recipe lines to durable Cookbook identities, and produces inspectable reports/exports without mutating current Cookbook or Stock data.

**Architecture:** Add one deep domain module under `src/domain/ingredients/`. Immutable source adapters produce staged source records; pure reconciliation functions produce proposals and accept only explicit decisions; a transactional publisher produces a validated `IngredientMasterSnapshot`; a recipe relinker produces discriminated ingredient/component/unmapped links plus historical display-label snapshots. Persistence is represented only by an owned compare-and-swap interface and an in-memory test adapter. Physical database tables, managed storage, Food Cost arithmetic, reconciliation UI, auth, and deployment remain separate plans.

**Tech Stack:** TypeScript 6, Vitest 4, existing React/Vite toolchain, Node `crypto` only inside tests/scripts, existing V1 import JSON, existing Cookbook V6 domain document, no new dependency

## Global Constraints

- Source of truth for behavior: `docs/superpowers/specs/2026-08-11-cookbook-ingredient-master-identity-migration-design.md`.
- Treat `../outputs/nntn-cookbook-import/NNTN-Kitchen-Cookbook-Import-v1.json`, V4, real V5, current V6 draft, and Stock data as read-only evidence.
- Never write Stock V1/V2, Supabase, auth, production data, deployment configuration, MAW, or CROO.
- Do not choose a physical database or table schema in this plan; issue #31 owns that decision.
- Do not implement Food Cost totals, recursive costing, rounding, stale-price thresholds, or margin UI; issue #26 owns that contract.
- Do not implement Ingredient Master or reconciliation screens; issue #28 owns the prototype after the calculation contract is approved.
- Do not create a synthetic default specification, approve a name match, infer package/spoon/piece/raw-cooked conversion, infer 100% usable yield, or turn missing evidence into zero.
- Preserve raw source bytes by manifest and preserve raw records without normalization. Re-running the same source SHA is idempotent.
- Cookbook identity is opaque and independent of legacy ID, display name, code, brand, Stock item, or package.
- Direct ingredient, prepared component, and unmapped are mutually exclusive recipe-line states.
- All new logic is pure or behind an owned interface. Browser, legacy JSON, database, and future Stock access remain adapters.
- Use `/opt/homebrew/bin/git`. Do not commit, push, create cloud resources, or deploy without a separate explicit TINE instruction.
- Tests must use fixtures, in-memory stores, or read-only imports. They must not create or modify real V5/V6 artifacts.
- Dependent gates run sequentially and stop at the first failure.

## Plan Boundary and Follow-on Plans

This plan delivers the migration core and proves it with isolated fixtures plus read-only inventory gates. It deliberately stops before these follow-on plans:

1. **Food Cost contract and engine (#26):** costing-specification selection, eligible observation policy, stale-price threshold, recursive components, rounding, and margin.
2. **Ingredient reconciliation UI (#28):** operator queue, bulk review, Ingredient Master CRUD, aliases, inactive-state workflow, and exports exposed in the product.
3. **Managed persistence and cutover (#31):** database schema/adapter, revision boundary, live price refresh, shadow-read infrastructure, rollback selector, auth, and deployment.

## Proposed File Structure

```text
src/
  data/ingredients/
    IngredientMasterStore.ts
    InMemoryIngredientMasterStore.ts
    InMemoryIngredientMasterStore.test.ts
  domain/ingredients/
    types.ts
    parseIngredientMaster.ts
    parseIngredientMaster.test.ts
    ingredientPolicy.ts
    ingredientPolicy.test.ts
    legacyIngredientSnapshot.ts
    legacyIngredientSnapshot.test.ts
    reconciliation.ts
    reconciliation.test.ts
    publishIngredientMaster.ts
    publishIngredientMaster.test.ts
    relinkRecipeIngredients.ts
    relinkRecipeIngredients.test.ts
    ingredientMigrationReport.ts
    ingredientMigrationReport.test.ts
    ingredientMigrationTracer.test.ts
  test/
    ingredientBuilders.ts
scripts/
  verify-ingredient-migration-inputs.mjs
docs/
  HANDOFF.md
  research/2026-08-11-ingredient-cost-source-audit.md
```

`IngredientMasterSnapshot` is a deterministic transport projection, not a database-table design. Later adapters may normalize it physically as long as they preserve the domain contract and exact export.

---

## Design Acceptance Coverage

| Design acceptance | Plan evidence |
|---|---|
| 1–2 source bytes and V1 counts | Tasks 0, 3, 8 |
| 3 absent legacy IDs remain explicit | Tasks 0, 7, 8 |
| 4 missing prices never become zero | Tasks 5, 7, 8 |
| 5–6 first-set and V1 direct-line closure | Tasks 3, 6, 8 |
| 7 ingredient/component exclusivity | Tasks 2, 4, 6 |
| 8 approved specification, no synthetic default | Tasks 1, 4, 5 |
| 9 no display-name identity | Tasks 4, 6 |
| 10 no unsupported automatic conversion | Task 2 |
| 11 legacy yield remains unconfirmed | Tasks 2, 5 |
| 12 generic costing requires later Cost Snapshot selection | Task 2 plus #26 engine gate |
| 13 historical labels survive rename/inactive/export | Tasks 5–7; rollback portion remains #31 |
| 14 Stock mapping cardinality | Tasks 1, 5 |
| 15 append-only observations and deterministic time ordering | Tasks 2, 5; eligibility/staleness remain #26 |
| 16 inspectable exact JSON export | Task 7 |
| 17 idempotent repeat import | Tasks 3, 5, 8 |
| 18 no current-data mutation | Global constraints and Tasks 0, 8 |
| 19 shadow-read browser/print preservation | Existing regression gates run in Task 8; live adapter comparison remains #31 |
| 20 rollback by adapter selection | Not implemented here; explicit #31 cutover gate |

---

### Task 0: Lock Inputs and Prove the Read-only Boundary

**Files:**
- Create: `scripts/verify-ingredient-migration-inputs.mjs`
- Modify: `package.json`
- Test: `src/domain/ingredients/legacyIngredientSnapshot.test.ts`
- Reference: `../outputs/nntn-cookbook-import/NNTN-Kitchen-Cookbook-Import-v1.json`
- Reference: `src/data/fixtures/first-set.json`
- Reference: `src/data/catalog/recipe-catalog-85.json`

**Interfaces:**
- Input: source path plus expected SHA-256/count receipt
- Output: a JSON receipt printed to stdout; no source write path

- [ ] **Step 1: Write the failing source-inventory test**

Create the first test with the approved legacy baseline:

```ts
import source from "../../../../outputs/nntn-cookbook-import/NNTN-Kitchen-Cookbook-Import-v1.json";
import { inspectLegacyIngredientSnapshot } from "./legacyIngredientSnapshot";

test("reproduces the approved V1 inventory without mutation", () => {
  expect(inspectLegacyIngredientSnapshot(source)).toEqual({
    ingredients: 138,
    recipes: 101,
    lines: 519,
    directLines: 426,
    componentLines: 93,
    missingPriceIngredients: 2,
    absentIngredientIds: 16,
    affectedRecipes: 39,
    affectedDirectLines: 44,
  });
});
```

- [ ] **Step 2: Run the test and confirm RED**

Run:

```bash
npm test -- src/domain/ingredients/legacyIngredientSnapshot.test.ts
```

Expected: FAIL because `legacyIngredientSnapshot.ts` does not exist.

- [ ] **Step 3: Add a read-only verifier script**

Implement `verify-ingredient-migration-inputs.mjs` with `readFile`, `createHash("sha256")`, JSON parsing, and count assertions. It must never call a write API. Accept the expected SHA via a checked-in constant copied from the approved audit, and print:

```json
{"path":"../outputs/nntn-cookbook-import/NNTN-Kitchen-Cookbook-Import-v1.json","sha256":"473975a555da7b1e67f2357ac0dbb0d65af6cc6f36d6095eededa376e6537a94","ingredients":138,"recipes":101,"lines":519,"directLines":426,"componentLines":93}
```

Add:

```json
"test:ingredients:inputs": "node scripts/verify-ingredient-migration-inputs.mjs"
```

- [ ] **Step 4: Implement the smallest inventory inspector**

Create `legacyIngredientSnapshot.ts` with no mutation and no conversion. Count `recipe_items` by `item_kind === "direct_ingredient"` versus `item_kind === "prepared_recipe"`; derive missing and absent sets from the source rather than hardcoding record IDs.

- [ ] **Step 5: Run the source gate twice and compare receipts**

Run:

```bash
npm run test:ingredients:inputs > /private/tmp/cookbook-ingredient-input-1.json
npm run test:ingredients:inputs > /private/tmp/cookbook-ingredient-input-2.json
cmp /private/tmp/cookbook-ingredient-input-1.json /private/tmp/cookbook-ingredient-input-2.json
npm test -- src/domain/ingredients/legacyIngredientSnapshot.test.ts
```

Expected: identical receipts and PASS. Do not write beside the source file.

---

### Task 1: Define and Parse the Transport-neutral Domain Snapshot

**Files:**
- Create: `src/domain/ingredients/types.ts`
- Create: `src/domain/ingredients/parseIngredientMaster.ts`
- Create: `src/domain/ingredients/parseIngredientMaster.test.ts`
- Create: `src/test/ingredientBuilders.ts`

**Interfaces:**
- `IngredientMasterSnapshot`: deterministic export/read projection
- `parseIngredientMaster(value: unknown): IngredientMasterSnapshot`: fail-closed boundary parser
- IDs remain opaque strings

- [ ] **Step 1: Write failing parser tests for a valid minimal snapshot**

Use builders to express the required record families:

```ts
const parsed = parseIngredientMaster(makeIngredientMasterSnapshot());
expect(parsed.schemaVersion).toBe("1.0.0");
expect(parsed.ingredients[0].ingredientId).toBe("ing-oyster-sauce");
expect(parsed.specifications[0].ingredientId).toBe("ing-oyster-sauce");
```

- [ ] **Step 2: Write failing invariant tests**

Cover all of these independently:

```ts
test.each([
  "duplicate ingredientId",
  "specification references missing ingredient",
  "alias references missing ingredient",
  "stock item maps to two specifications",
  "mapping references missing specification",
  "cost observation references missing specification",
  "costable ingredient has no approved specification",
])("rejects %s", (scenario) => {
  const invalidSnapshot = makeInvalidIngredientMasterSnapshot(scenario);
  expect(() => parseIngredientMaster(invalidSnapshot))
    .toThrow("INVALID_INGREDIENT_MASTER_SNAPSHOT");
});
```

Implement `makeInvalidIngredientMasterSnapshot` in `src/test/ingredientBuilders.ts` as an exhaustive `switch` over the seven scenario strings so every case mutates exactly one invariant. Use exact external error code `INVALID_INGREDIENT_MASTER_SNAPSHOT`; assertions inside domain tests may additionally check a structured issue path returned by `validateIngredientMaster`.

- [ ] **Step 3: Define discriminated domain records**

Implement the following shapes without database concerns:

```ts
export type RecordStatus = "active" | "inactive";
export type ApprovalState = "pending" | "approved" | "rejected";

export interface CookbookIngredient {
  ingredientId: string;
  primaryName: string;
  category: string;
  status: RecordStatus;
  costingState: "not_costed" | "requires_specification";
}

export interface IngredientSpecification {
  specificationId: string;
  ingredientId: string;
  label: string;
  attributes: Record<string, string>;
  status: RecordStatus;
  approvalState: ApprovalState;
}

export interface IngredientAlias {
  aliasId: string;
  ingredientId: string;
  text: string;
  sourceRecordId: string;
}

export interface IngredientMapping {
  mappingId: string;
  specificationId: string;
  stockItemId: string;
  approvalState: ApprovalState;
}

export interface IngredientRedirect {
  redirectId: string;
  fromIngredientId: string;
  toIngredientId: string;
  decisionId: string;
}

export type RecipeLineLink =
  | { state: "ingredient"; recipeId: string; lineId: string; ingredientId: string; requiredSpecificationId: string | null; historicalLabel: string }
  | { state: "component"; recipeId: string; lineId: string; componentRecipeId: string; historicalLabel: string }
  | { state: "unmapped"; recipeId: string; lineId: string; sourceRecordId: string; reason: string; historicalLabel: string };
```

Add the remaining transport records with these exact minimum fields:

```ts
export interface SourceManifest {
  manifestId: string;
  sourcePath: string;
  sha256: string;
  byteLength: number;
  extractedAt: string;
  sourcePolicy: string;
  expectedCounts: Record<string, number>;
}

export interface LegacySourceRecord {
  stagingId: string;
  manifestId: string;
  sourceSha256: string;
  recordType: "ingredient" | "recipe" | "recipe_line";
  sourceRecordId: string;
  raw: unknown;
}

export interface UnitConversionEvidence {
  conversionId: string;
  specificationId: string;
  fromUnit: string;
  toUnit: string;
  factor: number;
  sourceReference: string;
  approvalState: ApprovalState;
}

export interface UsableYieldEvidence {
  yieldEvidenceId: string;
  specificationId: string;
  mode: "no_adjustment" | "usable_yield";
  factor: number;
  sourceReference: string;
  approvalState: ApprovalState;
}

export interface CostObservation {
  observationId: string;
  specificationId: string;
  stockItemId: string | null;
  price: number;
  currency: string;
  purchaseQuantity: number;
  purchaseUnit: string;
  effectiveAt: string;
  recordedAt: string;
  sourceReference: string;
  approvalState: ApprovalState;
}

export type ReconciliationAction =
  | { type: "create_ingredient"; ingredient: CookbookIngredient; firstSpecification: IngredientSpecification }
  | { type: "create_specification"; specification: IngredientSpecification }
  | { type: "link_ingredient"; ingredientId: string; requiredSpecificationId: string | null }
  | { type: "merge_redirect"; fromIngredientId: string; toIngredientId: string }
  | { type: "link_component_recipe"; componentRecipeId: string }
  | { type: "mark_unmapped"; reason: string };

export interface ReconciliationDecision {
  decisionId: string;
  proposalId: string;
  manifestId: string;
  sourceSha256: string;
  sourceRecordId: string;
  decidedBy: string;
  decidedAt: string;
  note: string;
  approvalState: Exclude<ApprovalState, "pending">;
  action: ReconciliationAction;
}

export interface IngredientMasterSnapshot {
  schemaVersion: "1.0.0";
  generatedAt: string;
  sourceManifests: SourceManifest[];
  legacySourceRecords: LegacySourceRecord[];
  ingredients: CookbookIngredient[];
  specifications: IngredientSpecification[];
  aliases: IngredientAlias[];
  redirects: IngredientRedirect[];
  mappings: IngredientMapping[];
  unitConversions: UnitConversionEvidence[];
  usableYields: UsableYieldEvidence[];
  costObservations: CostObservation[];
  reconciliationDecisions: ReconciliationDecision[];
  recipeLineLinks: RecipeLineLink[];
}
```

`IngredientMasterSnapshot` owns every logical record named in design §8 plus redirect and relink records required by §§3.4 and 4. Cost Snapshots remain excluded until #26 defines their complete contract.

- [ ] **Step 4: Implement the fail-closed parser and validator**

Follow `parseCookbookV6.ts`: accept `unknown`, use small field readers, validate references after parsing, reject duplicate stable IDs, and reject non-finite/negative numeric evidence. Do not coerce strings to numbers or synthesize missing fields.

- [ ] **Step 5: Add round-trip and field-order determinism tests**

Assert:

```ts
const first = JSON.stringify(parseIngredientMaster(snapshot), null, 2) + "\n";
const second = JSON.stringify(parseIngredientMaster(JSON.parse(first)), null, 2) + "\n";
expect(second).toBe(first);
```

- [ ] **Step 6: Run focused tests**

```bash
npm test -- src/domain/ingredients/parseIngredientMaster.test.ts
npm run typecheck
```

Expected: PASS with no `any`, unused field, or Node-only import in browser domain code.

---

### Task 2: Encode Unit, Yield, Price-selection, and Identity Policies as Pure Functions

**Files:**
- Create: `src/domain/ingredients/ingredientPolicy.ts`
- Create: `src/domain/ingredients/ingredientPolicy.test.ts`
- Modify: `src/domain/ingredients/parseIngredientMaster.ts`

**Interfaces:**
- `exactMetricFactor(fromUnit, toUnit): number | null`
- `validateYieldEvidence(evidence): DomainIssue[]`
- `selectEffectiveObservation(observations, snapshotAt): CostObservation | null`
- `validateRecipeLineLink(link, snapshot): DomainIssue[]`

- [ ] **Step 1: Write the exact-conversion matrix tests**

```ts
expect(exactMetricFactor("kg", "g")).toBe(1000);
expect(exactMetricFactor("g", "kg")).toBe(0.001);
expect(exactMetricFactor("L", "ml")).toBe(1000);
expect(exactMetricFactor("ml", "L")).toBe(0.001);
expect(exactMetricFactor("ช้อนโต๊ะ", "g")).toBeNull();
expect(exactMetricFactor("ฟอง", "g")).toBeNull();
expect(exactMetricFactor("ดิบ", "สุก")).toBeNull();
```

- [ ] **Step 2: Write yield-policy tests**

Prove that:

- `no_adjustment` is valid only when explicitly approved and factor is exactly `1`;
- `usable_yield` requires an approved factor `> 0 && <= 1` plus a non-empty source reference;
- imported legacy `1` with pending approval remains unconfirmed;
- missing required yield returns `MISSING_YIELD_EVIDENCE`, never `1`.

- [ ] **Step 3: Write deterministic observation-selection tests**

Use four observations to prove future and unapproved rows are excluded, then sort by effective time, recorded time, and stable observation ID:

```ts
expect(selectEffectiveObservation(observations, "2026-08-11T00:00:00.000Z")?.observationId)
  .toBe("obs-003");
```

This helper only selects an already eligible observation. Source eligibility, staleness, arithmetic, and rounding remain blocked by #26.

- [ ] **Step 4: Write recipe-link policy tests**

Cover:

- generic line with `requiredSpecificationId: null` is valid identity but not yet costable without a later Cost Snapshot selection;
- exact specification must belong to the linked ingredient;
- inactive specification remains readable historically but reports `INACTIVE_SPECIFICATION` for new selection;
- component and ingredient states cannot coexist because the discriminated union offers no such shape;
- unmapped state carries a source record and cannot be costable.

- [ ] **Step 5: Implement the policy module without a general conversion engine**

Use explicit tuple matching for the four metric directions. Do not normalize Thai/English unit synonyms and do not parse package labels.

- [ ] **Step 6: Integrate validation and run focused gates**

```bash
npm test -- src/domain/ingredients/ingredientPolicy.test.ts src/domain/ingredients/parseIngredientMaster.test.ts
npm run lint
npm run typecheck
```

Expected: PASS. There must be no helper named `guess`, `infer`, `normalizeUnit`, `cheapest`, or `averagePrice`.

---

### Task 3: Parse Immutable Legacy Sources into Idempotent Staging Records

**Files:**
- Modify: `src/domain/ingredients/legacyIngredientSnapshot.ts`
- Modify: `src/domain/ingredients/legacyIngredientSnapshot.test.ts`
- Modify: `src/test/ingredientBuilders.ts`

**Interfaces:**
- `stageLegacyIngredientSnapshot(input, manifest): LegacyStagingBatch`
- `LegacyStagingBatch` contains raw ingredient, recipe, and line records keyed by source SHA plus source identity
- Duplicate import of the same manifest returns the same stable staging IDs

- [ ] **Step 1: Write failing raw-preservation tests**

Given a source record with unusual key order and Thai text, assert:

```ts
expect(batch.records[0].raw).toEqual(source.ingredients[0]);
expect(batch.records[0].sourceSha256).toBe(manifest.sha256);
expect(batch.records[0].sourceRecordId).toBe("ingredient:9");
```

Also snapshot `JSON.stringify(record.raw)` before and after staging and require byte-identical output for the in-memory value.

- [ ] **Step 2: Write failing idempotency and collision tests**

Prove:

- same source SHA + source record identity yields the same staging IDs and no duplicates;
- same source identity under a different SHA is a distinct staged revision;
- duplicate identities inside one source fail with `DUPLICATE_SOURCE_IDENTITY`;
- count mismatch between manifest and parsed source fails before returning a batch.

- [ ] **Step 3: Implement source-specific parsing at the adapter boundary**

Parse only enough fields to identify and rank records. Keep `raw: unknown` as the evidence. Do not put legacy field names into canonical Ingredient interfaces.

Derive stable staging IDs with a collision-free textual key:

```ts
`${manifest.sha256}:${recordType}:${sourceRecordId}`
```

- [ ] **Step 4: Add first-set staging coverage**

Add an adapter function accepting a parsed `CookbookV6Document` and generating source records for populated direct lines while preserving the V6 line object as raw evidence. The adapter must derive its direct-line count and must not read or write a draft endpoint.

- [ ] **Step 5: Prove approved inventory closure**

Add tests that derive rather than hardcode per-record decisions:

```ts
expect(v1Batch.directLines).toHaveLength(426);
expect(v1Batch.componentLines).toHaveLength(93);
expect(firstSetBatch.records.every((record) => record.sourceSha256 === firstSetManifest.sha256)).toBe(true);
```

- [ ] **Step 6: Run focused tests and the immutable source gate**

```bash
npm run test:ingredients:inputs
npm test -- src/domain/ingredients/legacyIngredientSnapshot.test.ts
```

Expected: PASS. Re-run the source script and confirm its SHA receipt did not change.

---

### Task 4: Generate a Review Queue and Accept Only Explicit Reconciliation Decisions

**Files:**
- Create: `src/domain/ingredients/reconciliation.ts`
- Create: `src/domain/ingredients/reconciliation.test.ts`
- Modify: `src/domain/ingredients/types.ts`
- Modify: `src/test/ingredientBuilders.ts`

**Interfaces:**
- `buildReconciliationQueue(batch, snapshot): ReconciliationProposal[]`
- `recordReconciliationDecision(proposal, input): ReconciliationDecision`
- Proposals rank candidates; decisions alone authorize publish

Use this review-only proposal shape; it does not become canonical until a decision is recorded:

```ts
export interface ReconciliationProposal {
  proposalId: string;
  manifestId: string;
  sourceSha256: string;
  sourceRecordId: string;
  actionType: ReconciliationAction["type"];
  suggestedTargetId: string | null;
  evidence: Array<{ label: string; value: string }>;
  consequences: string[];
}
```

- [ ] **Step 1: Write failing proposal tests for every approved action**

Create fixtures for:

1. create ingredient plus first approved specification;
2. create specification under an existing ingredient;
3. link to existing ingredient/specification;
4. duplicate merge/redirect;
5. reclassify as component recipe;
6. explicit unmapped.

Assert every proposal includes raw source reference, consequences, and evidence labels, but `approvalState` is absent from proposals.

- [ ] **Step 2: Write the no-auto-approval tests**

```ts
expect(buildReconciliationQueue(exactNameBatch, snapshot)[0].suggestedTargetId)
  .toBe("ing-oyster-sauce");
expect(() => publishWithoutDecision()).toThrow("MISSING_RECONCILIATION_DECISION");
```

Exact name, alias, legacy code, and legacy ID may affect rank only. None may construct an approved decision.

- [ ] **Step 3: Write decision validation tests**

Reject:

- decision for another source SHA or source record;
- create-ingredient without a first approved specification when it will be costable or Stock-mapped;
- link-specification where the specification belongs to another ingredient;
- component reclassification to a missing recipe;
- merge redirect to self or through a redirect cycle;
- bulk decision whose source records are not byte-identical under the declared comparison fields.

- [ ] **Step 4: Implement deterministic proposal generation**

Sort proposals by `sourceSha256`, record type, source record ID, then proposal ID. Candidate ranking may use exact alias/code/name evidence but must expose the evidence and consequence; it must not mutate either batch or snapshot.

- [ ] **Step 5: Implement explicit decision recording**

Require `decidedBy`, `decidedAt`, action payload, source SHA, proposal ID, and a non-empty note. Preserve rejected decisions rather than deleting proposals.

- [ ] **Step 6: Run focused tests**

```bash
npm test -- src/domain/ingredients/reconciliation.test.ts
npm run typecheck
```

Expected: PASS, including exact-name-without-decision remaining unpublished.

---

### Task 5: Publish Canonical Identities Transactionally

**Files:**
- Create: `src/domain/ingredients/publishIngredientMaster.ts`
- Create: `src/domain/ingredients/publishIngredientMaster.test.ts`
- Modify: `src/domain/ingredients/parseIngredientMaster.ts`
- Modify: `src/domain/ingredients/types.ts`

**Interfaces:**
- `publishReconciliationBatch(current, staging, decisions): PublishResult`
- Result is either one fully validated next snapshot or structured issues; never partial state

- [ ] **Step 1: Write failing all-or-nothing tests**

Given three decisions where the third is invalid, assert:

```ts
const before = JSON.stringify(current);
expect(() => publishReconciliationBatch(current, staging, decisions)).toThrow();
expect(JSON.stringify(current)).toBe(before);
```

- [ ] **Step 2: Write canonical identity tests**

Prove:

- IDs come from approved decision payloads, not names/codes;
- rename adds an alias and preserves identity;
- merge creates a redirect and preserves both raw source rows;
- inactive records remain present and historical links still parse;
- new selection cannot target inactive specification;
- one specification maps to multiple Stock item IDs;
- one Stock item cannot map to two specifications.

- [ ] **Step 3: Write evidence-import tests**

Legacy `cost_per_unit_v1` becomes a pending `CostObservation`, never an approved current price. Legacy `yield_pct_v1 === 1` becomes pending `UsableYieldEvidence`. The two absent prices create no zero-valued observation.

Also prove append-only observation behavior: an existing observation ID with changed bytes fails; a newer observation receives a new ID and leaves the older row byte-identical.

- [ ] **Step 4: Implement transactional publish with copy-on-write**

Clone the parsed current snapshot, apply decisions in deterministic order, validate the complete next snapshot once, and return it only if every decision succeeds. Record every decision and every staged source row in the next snapshot.

- [ ] **Step 5: Add publish idempotency**

Reapplying the same approved decision IDs to the same snapshot must return an unchanged snapshot and list them under `alreadyAppliedDecisionIds`. Reusing a decision ID with different bytes must fail.

- [ ] **Step 6: Run focused tests**

```bash
npm test -- src/domain/ingredients/publishIngredientMaster.test.ts src/domain/ingredients/parseIngredientMaster.test.ts
npm run lint
npm run typecheck
```

Expected: PASS with no mutation of input values.

---

### Task 6: Relink Recipes Without Losing Component Boundaries or Historical Labels

**Files:**
- Create: `src/domain/ingredients/relinkRecipeIngredients.ts`
- Create: `src/domain/ingredients/relinkRecipeIngredients.test.ts`
- Modify: `src/domain/ingredients/types.ts`
- Reference: `src/domain/cookbookV6/types.ts`

**Interfaces:**
- `relinkRecipeIngredients(document, decisions): RecipeRelinkResult`
- Input `CookbookV6Document` stays immutable
- Output contains one discriminated link per active source line and a deterministic issue list

- [ ] **Step 1: Write failing ingredient/component/unmapped tests**

Use three lines and assert exactly one state per line:

```ts
expect(result.links.map(({ state }) => state)).toEqual([
  "ingredient",
  "component",
  "unmapped",
]);
```

- [ ] **Step 2: Write component-reclassification tests**

A legacy direct line representing cooked rice or prepared sauce may become `component` only through an approved decision. Reject any payload that also supplies an Ingredient ID or references a missing component recipe.

- [ ] **Step 3: Write historical label tests**

Relink the Mae Krua oyster-sauce line, rename the master specification, then assert the existing Recipe Revision still prints the stored historical label while a newly authored revision may use the new primary label.

- [ ] **Step 4: Write inactive and removed-line tests**

Inactive specifications remain resolvable for historical display but report a replacement warning. Lines with `active === false` remain preserved as source evidence and must not become active recipe dependencies.

- [ ] **Step 5: Implement pure relinking**

Index decisions by the tuple `(sourceSha256, recipeId, lineId)`. Never fall back to display-name equality. Preserve `amountText`, `unitText`, `sourceDisplayText`, serving note, decision evidence, and historical label exactly.

- [ ] **Step 6: Add closure checks for each source**

Implement:

```ts
export function assertDirectLineClosure(expected: number, links: RecipeLineLink[]): void {
  if (links.length !== expected || new Set(links.map((link) => `${link.recipeId}:${link.lineId}`)).size !== expected) {
    throw new Error("RECIPE_LINE_CLOSURE_FAILED");
  }
}
```

Tests must prove the approved 426-line V1 direct inventory and the approved 108-line first-set baseline are never dropped or duplicated; if a later manifest has a different count, the manifest must change explicitly rather than weakening the assertion.

- [ ] **Step 7: Run focused tests**

```bash
npm test -- src/domain/ingredients/relinkRecipeIngredients.test.ts
npm run typecheck
```

Expected: PASS and zero mutation of the input V6 document.

---

### Task 7: Add Exact Export, Migration Report, and Compare-and-swap Store Seam

**Files:**
- Create: `src/domain/ingredients/ingredientMigrationReport.ts`
- Create: `src/domain/ingredients/ingredientMigrationReport.test.ts`
- Create: `src/data/ingredients/IngredientMasterStore.ts`
- Create: `src/data/ingredients/InMemoryIngredientMasterStore.ts`
- Create: `src/data/ingredients/InMemoryIngredientMasterStore.test.ts`

**Interfaces:**
- `serializeIngredientMaster(snapshot): string`
- `buildIngredientMigrationReport(snapshot, expectedBySource): IngredientMigrationReport`
- `IngredientMasterStore.read()` and `compareAndSwap(expectedRevision, nextBytes)`

- [ ] **Step 1: Write failing report-category tests**

Build one case for every required visible state:

- mapped;
- unmapped;
- duplicate candidate;
- inactive;
- missing price;
- missing conversion;
- missing yield.

Assert categories are distinct and zero is never used as a missing price.

- [ ] **Step 2: Write deterministic exact-export tests**

```ts
const bytes = serializeIngredientMaster(snapshot);
expect(bytes.endsWith("\n")).toBe(true);
expect(serializeIngredientMaster(parseIngredientMaster(JSON.parse(bytes)))).toBe(bytes);
```

Export must include manifests, raw source records, decisions, canonical records, evidence, mappings, redirects, and recipe relinks. Pending proposals are regenerated deterministically from raw records plus the canonical snapshot and are not duplicated into the authoritative snapshot. Export must not include derived Food Cost totals.

- [ ] **Step 3: Define the owned store interface**

```ts
export interface IngredientMasterStore {
  read(): Promise<{ bytes: string; revision: string } | null>;
  compareAndSwap(input: {
    expectedRevision: string | null;
    nextBytes: string;
  }): Promise<{ revision: string }>;
}
```

The interface accepts validated serialized bytes so a later filesystem, Blob, or database adapter cannot silently reserialize domain data.

- [ ] **Step 4: Write stale-write and byte-authority tests**

Two writers read the same revision. The first compare-and-swap succeeds; the second fails with `STALE_INGREDIENT_MASTER`. The bytes written by the first remain authoritative. Reading returns an independent byte string, never a mutable object reference.

- [ ] **Step 5: Implement the in-memory adapter only**

Revision may be a monotonic opaque test token such as `rev-1`, `rev-2`. Do not implement filesystem, browser storage, Supabase, Blob, SQL, HTTP, or cloud access.

- [ ] **Step 6: Run focused tests**

```bash
npm test -- src/domain/ingredients/ingredientMigrationReport.test.ts src/data/ingredients/InMemoryIngredientMasterStore.test.ts
npm run lint
npm run typecheck
```

Expected: PASS, including deterministic export and stale-write rejection.

---

### Task 8: Prove the Tracer Migration and Guard Existing Cookbook Behavior

**Files:**
- Create: `src/domain/ingredients/ingredientMigrationTracer.test.ts`
- Modify: `docs/research/2026-08-11-ingredient-cost-source-audit.md`
- Modify: `docs/HANDOFF.md`
- Modify: `README.md`

**Interfaces:**
- One test exercises stage → propose → decide → publish → relink → report → exact export → store CAS
- No UI or real data mutation

- [ ] **Step 1: Write the end-to-end tracer test before wiring the final path**

Use representative fixtures for:

- generic oyster sauce with explicit future costing-specification requirement;
- exact Mae Krua oyster sauce;
- unrefined versus white sugar;
- multiple Stock packages mapped to one specification;
- inactive specification preserving an old label;
- missing price;
- unmapped legacy ID;
- cooked rice reclassified as a component recipe.

The test must assert the raw source still equals its pre-run JSON and that the result contains no calculated Food Cost.

- [ ] **Step 2: Add the full read-only legacy inventory gate**

Read the checked-in V1 import and prove:

```ts
expect(report.sourceCounts.v1).toMatchObject({ direct: 426, component: 93, total: 519 });
expect(report.missingPrices).toHaveLength(2);
expect(report.unmappedLegacyReferences).toMatchObject({ lines: 44, recipes: 39, ingredientIds: 16 });
```

Do not auto-generate 426 owner decisions. This gate proves evidence preservation and queue coverage, not fake reconciliation completion.

- [ ] **Step 3: Add a double-import rehearsal**

Run the same staged batch and decision set twice. Assert the second run has zero new canonical records, stable bytes, and the same report.

- [ ] **Step 4: Run all unit and static gates sequentially**

```bash
npm run test:ingredients:inputs
npm test
npm run lint
npm run typecheck
npm run build
/opt/homebrew/bin/git diff --check
```

Expected: all PASS. Stop on the first failure and repair before continuing.

- [ ] **Step 5: Run existing browser and persistence regression gates**

```bash
npm run test:browser
npm run test:browser:export
npm run test:e2e
npm run test:e2e:local-draft
npm run test:e2e:v6
```

Expected: all PASS using their isolated fixtures. Confirm real V5/V6 hashes and V4 SHA256SUMS are unchanged before and after.

- [ ] **Step 6: Update operator-facing documentation**

Document:

- implemented migration-core boundary;
- exact source receipts and fresh gate counts;
- what remains blocked by #26, #28, and #31;
- how to run the read-only input verifier and tracer test;
- explicit statement that no master records were published to a real database.

- [ ] **Step 7: Perform the plan acceptance audit**

Create a checklist in the implementation handoff mapping design acceptance 1–18 to test names or explicit future gates. Acceptance 19–20 remain future adapter/cutover gates and must be labeled `NOT EXECUTED — blocked by #31`, not silently marked complete.

---

## Completion Evidence Required

Implementation of this plan is complete only when the handoff contains:

- immutable-source verifier SHA/count receipt;
- focused test counts for every new module;
- full unit, lint, typecheck, build, browser, export, E2E, local-draft, and V6 gate exits;
- exact export determinism evidence;
- double-import idempotency evidence;
- stale-write rejection evidence;
- V1 closure/count evidence and first-set closure evidence;
- before/after hashes proving V4, real V5, and current V6 artifacts were not mutated;
- a statement that no Stock, Supabase, auth, cloud, or deployment surface was accessed or changed;
- an explicit list of the #26/#28/#31 work that remains.

Do not claim Food Cost, production migration, shadow-read browser cutover, rollback, or deployment complete from this plan alone.
