# Branch Commercial Configuration Tracer

**Status:** Implemented as local tracer; production integration remains gated, 2026-08-17
**Decision owner:** TINE
**Research:** `../../research/2026-08-17-owner-feedback-pricing-branch-print-kb.md`

## Outcome

An owner selects existing branch-agnostic Sales Items for a branch, configures
each branch/channel's dated commercial assumptions, and projects those facts
into a Price Set without copying recipes or rewriting Recipe Cost.

## Domain identities

- `Sales Item`: central customer offer tied to Recipe Master/configuration;
- `Branch Menu Assignment`: selected Sales Item IDs for one branch;
- `Channel Route`: one branch's front-counter, POS or delivery route;
- `Commercial Configuration`: effective fees/adjustments for one Channel Route;
- `Overhead Scenario`: fixed THB/item, percent of sales, or monthly pool divided
  by an explicit forecast volume;
- `Price Set`: consumes the branch/channel projection and remains separately
  approved.

## Invariants

1. Assignment references Sales Item IDs; it never owns Recipe Master or method.
2. One active assignment contains no duplicate Sales Item ID.
3. Channel identity includes branch and channel; generic `Grab` alone is not a
   complete operational target.
4. Recipe Cost is an input and never changes during commercial projection.
5. Missing fee, pool, forecast volume, identity or effective date fails closed.
6. Monthly-pool output is explicitly estimated and retains pool plus allocation
   driver facts.
7. Approval is owner-only; automation may prepare a draft but cannot approve it.
8. Approved/effective configuration is immutable; corrections create a new
   revision/effective period.

## Tracer delivery

1. Pure assignment/configuration domain with stable errors and exact arithmetic.
2. Projection into existing `PricingScenarioInput` through one deep interface.
3. Local-only `/branches` owner page showing central items, per-branch selection,
   channel assumptions and estimated-vs-configured labels.
4. No database, POS/platform API, actual settlement, accounting entry or deploy.

## Acceptance

- two branches can select different subsets from the same central Sales Items;
- selecting an item never clones or mutates its recipe/sales identity;
- fixed, percent and monthly-pool overhead project deterministically;
- monthly pool without positive forecast volume is rejected;
- branch/channel configuration can produce different proposals from one central
  Recipe Cost while leaving that cost byte-equivalent;
- owner approval records actor/effective timestamp; automation approval fails;
- local UI labels all figures as evaluation data and exposes no fake actuals;
- focused/full tests, ESLint, TypeScript and build pass; visual browser review
  remains a separate environment-specific release gate.

## Implementation evidence

- domain and exact projection:
  `src/domain/sales/branchCommercialConfiguration.ts`;
- local branch/channel controls:
  `src/features/branches/BranchCommercialPage.tsx`;
- domain/UI regression suites:
  `branchCommercialConfiguration.test.ts` and `BranchCommercialPage.test.tsx`;
- fixture and managed runtimes fail closed; no database, external channel or
  production Price Set write is present.
- rendered browser evidence is intentionally not claimed from unit/static tests;
  it remains queued with the customer-menu PDF matrix.
