# Pricing Bridge Tracer Bullet

**Status:** Implemented as local tracer; production integration remains gated, 2026-08-17
**Decision owner:** TINE
**Source contract:** `../specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`

## Outcome

One local Sales Item pricing scenario can consume an evidenced Recipe Cost,
preserve named variable/channel/overhead layers, calculate an exact minimum,
apply an explicit rounding policy, receive owner approval and supply that stored
approved customer price to a Menu Version draft. Evaluation inputs remain visibly
non-production and never rewrite Recipe Food Cost.

## In scope

- exact fixed-amount and percentage-of-sales adjustments;
- target Food Cost percentage, minimum contribution and minimum loaded margin;
- calculated minimum, rounding proposal and approved price as separate facts;
- rounding exact/upward 1/5/10 THB or upward to an owner-chosen ending of
  `0`, `5` or `9`;
- explicit below-minimum manual owner override with a non-empty reason;
- auditable Draft → Review → Approved → Retired Price Set lifecycle;
- local owner UI and a one-way approved-price projection into Menu Version;
- tests, typecheck, lint, build and independent review.

## Not in this slice

- real restaurant prices, platform contracts or benchmark presets;
- monthly-pool allocation without evidenced volume (implemented separately by
  the branch commercial tracer when both pool and forecast volume are explicit);
- campaigns, modifiers, settlement imports or actual profitability;
- managed provider, database migration, deployment or external publication.

## Invariants

1. Recipe Cost is an immutable input; fees and overhead never rewrite it.
2. Missing/invalid amounts or impossible percentage denominators fail closed with
   named issue codes; they are never converted to zero.
3. Calculated minimum, rounded proposal, manual override, approved price and
   published price remain distinct.
4. Automatic rounding never goes below the calculated minimum.
5. A below-minimum price requires both owner authority and an explicit reason.
6. Automation may calculate or prepare a draft but cannot approve a Price Set.
7. Menu Version receives only a stored approved price projection, never a live
   recalculation or an unapproved proposal.

## Acceptance

- percentage-of-sales costs solve algebraically against price rather than being
  added as if they were fixed THB;
- every active target contributes a named minimum and the highest constraint wins;
- invalid values, total rates at or above 100%, or non-positive targets fail closed;
- rounding policies are deterministic and upward-only;
- invalid lifecycle jumps and non-owner approval throw stable domain errors;
- manual overrides retain price, reason, actor and timestamp;
- customer/Menu projection exposes the approved price but not scenario internals;
- no production or managed persistence is touched.

## Current evidence

- Exact pricing kernel implements fixed THB and percentage-of-sales layers,
  algebraic minimum constraints, upward rounding and typed incomplete results.
- Price Set lifecycle and manual override retain actor, authority, reason and
  timestamp; automation cannot approve.
- Local owner UI exposes editable evaluation-only commercial configuration while
  keeping Recipe Cost read-only. A stored approved projection can create a Menu
  Version draft; unapproved pricing leaves Menu review disabled.
- Independent review by `1:nntn` approved the math, lifecycle and bridge. Its INFO
  ambiguity was resolved in favor of the written contract: active targets must be
  positive; `null` means inactive and explicit zero fails closed.
- Owner-chosen endings `0`, `5` and `9` are explicit policies and all retain the
  upward-only calculated-minimum floor; they are not presented as universal
  pricing advice.
- Managed persistence, real prices, restaurant configurations, external channels,
  database writes and deployment remain untouched.
