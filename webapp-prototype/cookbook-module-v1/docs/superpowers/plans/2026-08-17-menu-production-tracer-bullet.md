# Menu Production Tracer Bullet

**Status:** Local tracer complete; release integration gated, 2026-08-17
**Decision owner:** TINE
**Source contract:** `../specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`

## 1. Problem and outcome

Cookbook currently preserves recipes, kitchen work and evidenced Food Cost, but the product journey must continue through an owner-approved real selling price to a frozen customer menu. Missing recipe or commercial facts must remain visible; they must not prevent the framework from being built and they must never be invented to make a menu appear ready.

The tracer bullet succeeds when one locally evidenced Menu Version can move through its explicit lifecycle and produce a customer-safe projection that contains the real approved price but no internal cost, fee, overhead or profitability facts.

## 2. User flow

1. The owner creates a Menu Version draft from approved Sales Item facts.
2. The system shows exact publication blockers for every item.
3. The owner submits a structurally valid draft for review.
4. Only an owner can approve a fully ready version.
5. The approved version is scheduled and published through explicit actions.
6. Publication freezes customer names, descriptions, images, categories, order and visible prices.
7. The frozen projection can drive A4/PDF, image, QR/web, front-counter and manual platform rollout outputs.

## 3. In scope for the tracer bullet

- pure Menu Version lifecycle and transition rules;
- fail-closed publication readiness with exact issue codes;
- immutable audit trail and published snapshot;
- customer-safe projection with no internal commercial facts;
- stable `/menus/:menuVersionId` and `/menus/:menuVersionId/print` routes;
- local fixture or local persistence seam for owner evaluation;
- automated domain, UI, type, lint and build evidence.

## 4. Outside this local slice

- production provider binding, credentials, cloud resource creation or deployment;
- real database writes or migration of current restaurant data;
- external Grab, FoodStory or LINE MAN publication;
- benchmark Food Cost percentages, fee contracts, overhead presets and settlement mappings;
- final brand artwork and production menu copy.

These are configuration or release inputs. They may remain unresolved without changing the domain identity model.

## 5. Invariants

1. Recipe Revision, Sales Item, Price Set and Menu Version remain separate identities.
2. A visible price is the owner-approved real customer price, not a calculated suggestion.
3. Missing readiness evidence fails closed and is named; it is never converted to zero or assumed complete.
4. Published and retired Menu Versions cannot be edited in place.
5. Every transition records actor and timestamp.
6. Customer output contains customer-facing content only. It excludes recipe cost, platform fee, overhead, margin and internal approval evidence.
7. AI and automation may prepare a draft or report issues but may not perform owner approval or publication.

## 6. Acceptance criteria

- A draft with duplicate Sales Items, an invalid price or missing customer fields cannot enter review.
- A review with any culinary, costing, configuration, price, SOP, safety or customer-content blocker cannot be approved.
- Invalid lifecycle jumps fail with a stable domain error.
- Publishing produces a frozen snapshot and does not mutate the reviewed Menu Version input.
- Attempting to modify a published or retired version fails.
- The customer projection preserves category/order/price and exposes no internal cost or readiness fields.
- Local tests, TypeScript, ESLint and production build pass before this checkpoint is called complete.

## 7. Delivery checkpoints

1. **Domain kernel** — lifecycle, readiness, immutable publication snapshot.
2. **Owner tracer UI** — draft/review/approve/schedule/publish with exact blockers.
3. **Customer outputs** — responsive web preview and print projection from the same snapshot.
4. **Persistence seam** — local adapter first; managed provider remains behind the existing CP6 release gate.
5. **Release integration** — real data migration, provider binding, restore rehearsal and deployment only after explicit release authorization.

## 8. Current evidence

- Checkpoints 1–4 are implemented locally: domain lifecycle, owner tracer UI,
  frozen customer web/A4 projection, explicit multi-output manifest and a
  validated browser-local persistence adapter.
- Output lanes are typed as ready to generate, configuration required or manual
  action. Missing public URL, image template, front-counter target or channel
  targets remain named and cannot appear ready by default.
- Local restore accepts only schema-valid documents with a consistent lifecycle,
  monotonic audit trail and byte-equivalent published snapshot facts. Corrupted
  or mismatched data is rejected until the user explicitly resets it.
- Manual rollout now creates one explicit local task per branch/channel target
  after publication. Owner/operator confirmation retains external SKU, actor and
  timestamp, rejects automation and repeated completion, and never claims an
  external platform write occurred.
- Checkpoint 5 remains protected: no managed provider, database, external
  channel, deployment or production cutover is part of this tracer bullet.
