# CP8 Sales Catalog, Pricing, Menu R&D and Publishing

**Status:** Owner-confirmed design direction, 2026-08-16. Implementation remains downstream of CP6 managed persistence and CP7 real-data migration/release gates.

## 1. Outcome

NNTN can develop a dish from an existing recipe or a new idea, retain every trial and tasting result, approve one culinary revision, calculate each exact sellable configuration from evidenced costs, configure branch/channel expenses, approve a real selling price, run a limited pilot, and publish a frozen customer menu version. The system never changes recipe facts merely to make a desired price or percentage appear correct.

## 2. Governing principles

1. Data leads the framework. Missing facts stay missing and visible.
2. Recipe Food Cost contains culinary cost only; channel fees and overhead never rewrite Recipe BOM cost.
3. Calculated price, rounded proposal, approved price and published price are separate facts.
4. Estimated and actual financial observations are never presented as the same state.
5. Recipe, Sales Item, branch assignment, channel route, Price Set, Campaign and Menu Version are separate identities.
6. Published and historical records are immutable; correction creates a new revision or publication.
7. AI may propose and summarize but may not approve culinary facts, safety, price or publication.

## 3. Cost and price layers

The pricing explanation preserves these layers:

1. **Recipe Cost** — direct ingredients, Component Recipes, evidenced conversion, usable yield and loss.
2. **Variable Cost** — packaging, per-item labour or energy estimate, and other named per-sale amounts.
3. **Channel Cost** — percentage or fixed platform fee, payment fee, fee VAT, advertising, campaign share and other user-named adjustments.
4. **Allocated Overhead Scenario** — rent, fixed payroll, utilities, software, depreciation, central-kitchen expense or another named pool. It may be expressed as THB/item, percentage of sales, or a scenario that allocates a monthly pool. It never changes Recipe Food Cost.
5. **Profit Target** — target Food Cost, minimum contribution amount and/or margin after configured adjustments.

The main product view leads with Recipe Cost, selling price and Food Cost percentage. Contribution and fully loaded scenario results remain available as secondary drill-downs so the owner can see why a menu is expensive without collapsing every cost into one unexplained number.

## 4. Food Cost knowledge and policy

Values such as a 25% target or 35% warning boundary are editable policy presets, not universal truths. A Knowledge Rule records:

- business/menu/channel context;
- recommended range;
- source and source date;
- last-reviewed and next-review dates;
- limitations;
- the NNTN override and approving actor.

Policies may differ by menu category, branch and channel. An expired Knowledge Rule warns but never changes an approved Price Set automatically.

## 5. Sales identity and modifiers

A Sales Item references exactly one Recipe Master plus an exact Recipe Configuration. One platform listing may expose Modifier Groups rather than duplicating every combination as another Recipe Master. Every required choice or add-on maps to:

- an exact ingredient/configuration change;
- calculated cost delta;
- proposed price delta;
- optional owner override with reason;
- external channel identifier when available.

The calculation order is fixed:

```text
base approved price
→ modifier deltas
→ branch/channel Price Set
→ Campaign
→ customer price
→ applicable fees
→ contribution and scenario result
```

Promotions do not stack unless the Campaign explicitly permits it.

## 6. Pricing workflow

Price state is:

```text
calculated minimum
→ rounding proposal
→ owner-approved price
→ published price
```

A Rounding Policy is selected per Price Set and can leave the value exact, round upward to 1/5/10 THB, or produce a chosen ending such as 9. Rounding may never lower the proposal below an active minimum-profit rule. Manual override remains allowed with an owner reason.

The customer menu displays the real customer-facing price. VAT, service charge, fees and internal scenarios remain visible before approval but are not printed as internal costing detail. A separately charged customer amount is shown only where the applicable branch/channel actually uses it.

## 7. Campaigns and order-level scenarios

A Campaign is separate from the Price Set and records the period, eligible branch/channel/item, discount, funding split and stacking rule. It never overwrites the approved base price.

Order-level fees use an Average Basket Scenario or actual settlement allocation. Estimated allocation is labelled estimated. It is not stored as permanent Recipe Cost.

## 8. Menu and recipe R&D

The current Recipe Revision ledger is not used directly for unfinished experiments. A Menu Development Project contains Experiment Revisions:

```text
Idea
→ Experiment
→ Tasting
→ Approved Recipe
→ Priced
→ Pilot Sale
→ Published
→ Retired
```

Each experiment records the starting recipe, exact ingredient/method diff, one-line hypothesis, batch facts, author/date, photographs, cost, observations, problems and next action. Acceptance creates a normal approved Recipe Revision; rejected or paused experiments never leak into kitchen read/print surfaces.

## 9. Tasting feedback

The minimum tasting form is intentionally light:

- overall liking, 1–10;
- ready state: ready / continue testing / pause;
- what worked;
- what should change.

Optional attributes use a 1–5 scale for salt, sweetness, sourness, heat, aroma, texture, appearance or menu-specific attributes. Purchase intent is buy / maybe / would not buy. Owner, kitchen and trial-customer groups remain separate; the system never hides disagreement inside one average. Blind sample codes are supported but optional.

The dashboard compares experiment versions, cost changes, repeated feedback and group-specific scores. AI may summarize feedback, identify conflicting observations, detect that too many variables changed at once, and propose a new Experiment Draft. A human applies the change.

Structured, repeatable ballots and a known benchmark are preferred to memory-only tasting notes; Penn State describes this approach as useful for product development, monitoring and troubleshooting: https://extension.psu.edu/sensory-evaluation-guide-for-cheesemakers

## 10. Publish readiness and pilot

Ready-to-sell review requires, where applicable:

- approved Recipe Revision and yield;
- complete or explicitly bounded Food Cost coverage;
- approved Sales Item configuration and price;
- kitchen SOP;
- allergen, storage and shelf-life review;
- customer name/copy/image;
- owner approval.

AI may flag potential allergen or safety gaps but may not certify them.

Pilot Sale selects branches, channels, dates and success measures. KPI completion never auto-publishes. The owner chooses Publish, Continue Testing, Pause or Cancel after reviewing sales, feedback, cost, fees and operating problems.

## 11. Menu Version and rollout

A Menu Version freezes Sales Items, categories, order, customer copy, images, visible prices, assigned Price Sets, layout settings and effective period. One version may be assigned to multiple branches that share the same content and prices.

State is:

```text
Draft → Review → Approved → Scheduled → Published → Retired
```

Published versions are never edited in place. Rollback creates a new publication pointing to a prior approved version.

The same Menu Version can produce:

- customer A4/PDF;
- shareable image;
- QR/web menu;
- front-counter list;
- Grab/FoodStory/LINE MAN rollout checklist.

Templates change presentation, not customer names or prices. A small option set prints every price, for example `100g 189 · 200g 289`; “starting at” is used only when the full required-choice price detail remains accessible.

Initial platform rollout is manual. Each branch/channel task records actor, timestamp, external SKU and Menu Version; screenshot evidence is optional. API publishing is downstream and requires read-back verification before a task is marked complete.

Temporary stock-out uses an expiring Availability Override and does not create another Menu Version.

## 12. Estimated versus actual performance

Historical analysis uses the Recipe Revision, Cost Snapshot, Price Set, Campaign and fee policy effective when the sale occurred. Current prices may not rewrite historical profitability.

The current NNTN sales import contains sales, quantities, order counts, discounted prices, channels and modifiers, but not settlement/commission facts. A later read-only Settlement Import may add actual payouts, fees, taxes or marketing deductions. Missing settlement remains Estimated with visible coverage; configured fees are never relabelled Actual.

Grab documents detailed financial reports, payouts and downloadable CSV reports, so a future import can be evaluated against the real export rather than inferred from revenue: https://merchant.grab.com/th-th/guides/step-3-finance/financial-report

FoodStory/LINE MAN fields remain an evidence question until their actual exports are inspected.

## 13. Retention and audit

Sales Items, Price Sets, Campaigns, experiments, tasting feedback, Menu Versions and publications are retired rather than deleted when referenced by history. Every approval, rollout confirmation, override and rollback records actor and effective time.

Recipe versioning and menu/outlet financial comparison are established product patterns. Galley documents auditable recipe history and comparison/restore behavior, while Apicbase documents menus with financial targets, VAT, recipe comparison and outlet assignment:

- https://support.galleysolutions.com/can-i-restore-a-recipe-version
- https://support.apicbase.com/help/create-a-new-menu-2

## 14. Deliberately unresolved facts

The architecture is settled. These values must come from later evidence rather than design assumptions:

1. Thai/channel-specific Food Cost benchmark ranges and review cadence;
2. each branch/platform fee contract and effective dates;
3. exact Grab, FoodStory and LINE MAN settlement export mappings;
4. initial overhead recovery presets and forecast volumes;
5. first customer-menu templates and brand copy;
6. future provider/API availability and publication permissions.

These facts populate configuration, Knowledge Rules and imports. They do not change the identity model above.
