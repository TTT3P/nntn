# Price Set Managed Foundation

**Status:** Local contract, managed adapter/provider and M5 migration candidate implemented; external apply pending, 2026-08-18
**Decision owner:** TINE
**Implementation owner:** `local:cookbook`
**Independent reviewer:** Codex read-only review approved after the DESIGN terminology correction
**Risk:** Current local code/docs are R0 and make no external writes. Any M5 SQL,
Supabase branch rehearsal or main cutover is a separate R1 action.
**Source contract:** `../specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`

## Outcome

Correct the local pricing tracer before managed persistence is added. A `Price Set`
must become the named branch/channel pricing context described by the product
language, while one independently reviewable price for one Sales Item becomes a
`Sales Item Price`. The calculation kernel remains exact and unchanged in purpose.

The slice succeeds when callers can distinguish the container from its entries,
an approved entry pins the exact Recipe Revision and Cost Snapshot used to price
it, and Menu Version consumes only an approved customer-price projection.

## Problem found in the current tracer

`src/domain/pricing/priceSet.ts` currently calls a record with one `salesItemId`,
one calculation and one approval lifecycle a `PriceSet`. That interface does not
match the existing glossary, which defines a Price Set as a named set containing
different Sales Item prices for one channel or use.

Leaving the current shape in place would make the database contract preserve a
category error:

- a Price Set could not have more than one Sales Item;
- branch/channel context would have to be repeated on every price record;
- `priceSetId` would ambiguously identify both a collection and one price;
- Menu Version could not identify the exact approved entry used within the set.

## Constraints

1. Recipe Cost remains culinary cost only and is read-only to Pricing.
2. Sales Item remains branch-agnostic.
3. Branch, Channel, Price Set, Sales Item Price and Menu Version are separate
   identities.
4. A Sales Item Price must pin one Recipe Revision and one Cost Snapshot before
   owner approval.
5. Missing references, incomplete calculations and invalid transitions fail
   closed with named issue/error codes.
6. Automation may create and reprice drafts but may not approve, activate,
   reopen or retire owner-governed commercial facts.
7. Approved and historical prices are immutable; changing a real selling price
   creates a new entry/revision rather than rewriting history.
8. Menu Version receives customer price plus the identities required for audit;
   it never receives Recipe Cost, fee, overhead, margin or override evidence.
9. Managed adapters use browser-safe Supabase credentials, RPC-only writes and
   server-derived actor/time. No production route opens in this slice.

## Design it twice

### Option A — keep the current per-item `PriceSet`

Add branch/channel, Recipe Revision and Cost Snapshot references to the current
record. The interface stays small and implementation churn is low.

Rejected because the name remains false: one record is still one item price, not
a named set. Supporting a second Sales Item would either duplicate set metadata
or require another breaking redesign during the managed migration.

### Option B — Price Set container plus Sales Item Price entries

```ts
interface PriceSet {
  priceSetId: string;
  code: string;
  name: string;
  branchId: string;
  channelId: string;
  currency: "THB";
  roundingPolicy: RoundingPolicy;
  state: "draft" | "active" | "retired";
  auditTrail: readonly PriceSetAuditEvent[];
}

interface SalesItemPrice {
  salesItemPriceId: string;
  priceSetId: string;
  salesItemId: string;
  recipeRevisionRef: string;
  costSnapshotRef: string;
  state: "draft" | "review" | "approved" | "retired";
  scenario: PricingScenarioInput;
  roundingPolicy: RoundingPolicy;
  calculation: PriceCalculation;
  manualOverride: ManualPriceOverride | null;
  approvedPriceText: string | null;
  auditTrail: readonly SalesItemPriceAuditEvent[];
}
```

Recommended. The parent interface owns reusable context and the child interface
owns the per-item calculation/approval workflow. Calculation complexity stays
behind the existing pure pricing module, while adapters can persist the two
identities separately.

## Recommended lifecycle

### Price Set

```text
Draft → Active → Retired
```

- automation may create or rename a Draft;
- only an owner may activate or retire;
- activation requires canonical branch/channel identities and at least one
  approved Sales Item Price;
- identity, branch, channel and currency are immutable after activation;
- retirement prevents new Menu Versions from selecting the set but does not
  rewrite published history.

### Sales Item Price

```text
Draft → Review → Approved → Retired
```

- automation may create/reprice a Draft and submit it for review;
- only an owner may approve or retire;
- approval requires resolvable Recipe Revision and Cost Snapshot pins plus a
  ready calculation; Sales Item approval and the remaining sellability evidence
  stay in the Menu Version readiness gate rather than being fabricated inside
  the local pricing kernel;
- approved price text is stored, not recalculated at projection time;
- a changed real price creates another draft entry or revision; an approved
  historical fact is never edited in place.

Approval is per Sales Item Price. Price Set activation is a separate owner gate;
it does not bulk-approve incomplete child entries.

## Projection seam

The customer-safe bridge becomes:

```ts
interface ApprovedSalesItemPriceProjection {
  priceSetId: string;
  salesItemPriceId: string;
  salesItemId: string;
  recipeRevisionRef: string;
  customerPriceText: string;
}
```

`costSnapshotRef` remains internal provenance and is frozen by the managed price
record. Menu Version stores the approved price-entry identity and the visible
price; it does not expose the Cost Snapshot to customer projections.

The projection also receives the parent Price Set and fails closed unless that
set is active and its identity and rounding policy match the approved entry.
Therefore a caller cannot bypass Price Set activation merely by holding an
approved child price.

## Implementation sequence

1. Add regression tests that describe Price Set container identity, child price
   uniqueness, owner gates, pinned references and customer-safe projection.
2. Introduce the `Sales Item Price` term in `CONTEXT.md` and sharpen `Price Set`
   without implementation details.
3. Refactor the current pricing lifecycle from `PriceSet` to `SalesItemPrice`;
   leave the exact calculation kernel intact.
4. Add the pure Price Set container lifecycle and readiness rules.
5. Update the local provider/page and Menu Version bridge to carry both IDs.
6. Run focused tests, full low-RAM Vitest, TypeScript, ESLint, Vite build and
   `git diff --check`; obtain independent contract review.
7. Only after the local contract is approved, design M5 tables/RPCs and rehearse
   them on a disposable Supabase branch. Main apply remains a separate R1 gate.

## Managed persistence direction

Expected relational shape, subject to schema-owner review:

- `price_set` references canonical `branch.id` and `channel.id`;
- `sales_item_price` references `price_set.id` and `sales_item.id`;
- Recipe Revision and Cost Snapshot remain validated references until their
  owning documents have canonical relational tables;
- each record owns optimistic revision, append-only audit and server actor/time;
- direct writes remain denied and mutations remain fixed RPCs.

The exact relationship to `BranchCommercialConfiguration` is still under schema
review and is queued with the schema owner while a higher-priority Stock task is
active. The implementation must not invent a foreign key to a table that does
not exist or duplicate an approved configuration silently.

## Managed adapter design — design it twice

### Option A — expose one gateway method per RPC

This would mirror every future database function as a React-facing method such as
`createPriceSet`, `activatePriceSet`, `approveSalesItemPrice` and `retirePriceSet`.
It looks convenient initially but makes the interface shallow: every schema change
expands the context and provider with another pass-through method, while callers can
no longer inspect one exhaustive command vocabulary.

Rejected because it leaks persistence shape across the application and repeats the
same operation guard, refresh and error policy around many nearly identical methods.

### Option B — one snapshot read plus one typed command seam

```ts
interface PricingGateway {
  load(): Promise<ManagedPricingSnapshot>;
  execute(command: PricingCommand): Promise<string>;
}
```

Chosen. `PricingCommand` is a closed discriminated union. The Supabase adapter owns
the exact table/RPC allowlists, validation and wire mapping; the provider owns
loading, last-good retention, overlap protection and server refresh. Domain and UI
remain independent of Supabase, SQL and PostgREST.

The local seam currently permits only these reads:

- `price_set` and `price_set_audit`;
- `sales_item_price` and `sales_item_price_audit`.

Mutations map to ten fixed RPC names covering create/replace/activate/retire for
Price Set and create/reprice/override/review/approve/retire for Sales Item Price.
No command accepts client actor, authority or timestamp. Responses are accepted only
when exact keys, canonical text, UUIDs, millisecond timestamps, sequential audit,
lifecycle, current-row/latest-audit agreement and live-pair uniqueness all hold.

The App may mount this provider only in `managed-owner` when a concrete gateway is
injected. This dependency binding deliberately does **not** supply a Pricing product
route, so navigation remains closed until schema/RPC implementation and external
verification have passed their own gate.

## Knowledge-base cross-check

- Shopify models a `PriceList` as contextual pricing attached to a catalog and
  exposes a collection of per-variant `PriceListPrice` records. This supports a
  container plus child-price model rather than one record carrying both roles:
  <https://shopify.dev/docs/api/admin-graphql/latest/queries/pricelist>
- Square keeps the sellable variation separate from a location-specific price
  override. This supports branch-specific commercial pricing without creating a
  branch-specific Sales Item:
  <https://developer.squareup.com/reference/square/objects/ItemVariationLocationOverrides>
- Stripe separates Product from Price and instructs systems to create a new
  Price and archive the old one when the amount changes, preserving transaction
  history. This supports immutable approved price facts:
  <https://docs.stripe.com/products-prices/how-products-and-prices-work>
- Supabase requires RLS on exposed tables, least-privilege function grants and
  careful review of every SECURITY DEFINER function. RLS helper functions should
  be placed outside exposed schemas, while intentionally exposed mutation RPCs
  retain exact grants and an empty `search_path`:
  <https://supabase.com/docs/guides/database/postgres/row-level-security>
  <https://supabase.com/docs/guides/database/functions>

These products are architectural references, not imported business rules. NNTN
still owns approval policy, branch/channel fees, overhead and real prices.

The cross-check supports all four boundaries in this slice: a contextual set plus
per-item price, branch/location separation, immutable approved price history and a
least-privilege RPC/RLS boundary. It does not prove that NNTN's future table/RPC
contract exists; that remains a separate schema-owner design and branch rehearsal.

## Not in this slice

- production migration/apply, PostgREST exposure, route cutover or deployment;
- real prices, fees, overhead presets or benchmark percentages;
- Campaign, modifiers, settlement import or accounting postings;
- automatic approval or publication;
- changes to Recipe Cost calculations or kitchen data.

## Rollback

Before commit, discard only the files listed by this slice. After commit, revert
the M5 commit as one unit. The local Menu Version storage key was intentionally
bumped to `v2`; reverting restores the previous `v1` reader without rewriting or
deleting either browser document.

## Acceptance

- `PriceSet` contains no `salesItemId` or pricing calculation fields;
- `SalesItemPrice` contains exactly one `priceSetId` and one `salesItemId`;
- two entries for the same `(priceSetId, salesItemId)` fail closed;
- approval fails without Recipe Revision and Cost Snapshot pins;
- activation fails without an approved child price;
- non-owner approval/activation/retirement fails with stable errors;
- approved projections include both IDs and the stored customer price but no
  cost, fee, margin, overhead or approval evidence;
- Menu Version freezes the approved entry identity and never live-recalculates;
- no managed capability or production database is opened by the local contract.

## Managed adapter verification checkpoint

- exact four-table SELECT allowlist and ten-command RPC allowlist implemented;
- audit parsing rejects immutable or action-incompatible changes between revisions,
  including branch identity or Recipe pin drift hidden inside a valid lifecycle;
- manual-override evidence must match the server audit actor and timestamp;
- one in-flight guard covers load and mutation, so refresh cannot reset a pending
  command's overlap protection;
- App mounts the provider only for `managed-owner` with an injected gateway and
  still keeps Pricing navigation/routes closed without product integration;
- focused final delta: 3 files / 28 tests passed;
- full regression: 131 files / 1,746 tests passed;
- ESLint, TypeScript, Vite build and `git diff --check` passed;
- independent Codex review found and verified closure of two high-severity issues:
  action-specific audit immutability and refresh/execute concurrency. Final verdict:
  APPROVED, no blockers;
- no M5 SQL apply, Supabase branch, PostgREST exposure, production-main mutation,
  route cutover or deployment occurred.

## M5 calculation-evidence boundary

The managed database does not implement a second pricing calculator. Review and
approval commands instead carry a versioned `PricingCalculationEvidence` built by
the pure TypeScript kernel from the exact Recipe Revision, Cost Snapshot, scenario,
rounding policy and manual override stored on the draft.

- submit and approve RPCs compare every evidence fact with the locked database row;
- only owner approval may copy `approvedPriceText` into the current row;
- audit stores the evidence on `submitted_for_review` and `approved` revisions;
- the managed adapter recomputes the proposal from scenario and policy on every read
  and rejects evidence or approved price that differs;
- actor, authority and timestamp remain server-derived and never appear in RPC args.

This is an explicit owner-attestation boundary, like M4 Recipe readiness evidence:
PostgreSQL proves row/evidence coherence while the versioned application kernel owns
the arithmetic. It avoids two implementations silently producing different prices.

The local-only M5 candidate lives in the migration repository as
`20260820_01_pricing_foundation.sql` and `20260820_02_pricing_rpcs.sql`, with a static
contract test at `src/migrations/pricingMigration.test.ts`. It has not been applied
to a disposable branch or production main. Those remain separate R1 gates.
