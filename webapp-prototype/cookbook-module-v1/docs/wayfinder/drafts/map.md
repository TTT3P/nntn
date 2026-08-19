## Destination

Deliver an implemented, production-deployable NNTN Cookbook codebase that owns recipe masters, reusable component recipes, a culinary Ingredient Master, and verifiable Food Cost projections, while keeping Stock V1/V2 as the owner of operational inventory. The route includes product design, implementation, migration tooling, tests, documentation, and handoff; live deployment remains a separate explicit release gate.

## Notes

- This map explicitly carries execution through verified implementation, overriding Wayfinder's planning-only default.
- Working board: https://github.com/users/TTT3P/projects/5
- Versioned roadmap: `webapp-prototype/cookbook-module-v1/docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md`
- Session handoff: `webapp-prototype/cookbook-module-v1/docs/wayfinder/2026-08-11-cookbook-ingredient-food-cost-handoff.md`
- Product language and visual rules must follow `webapp-prototype/cookbook-module-v1/docs/DESIGN.md`.
- Engineering principles from `2026-07-30_devbook-digest.html` are mandatory once a readable copy and checksum exist inside the Cookbook workspace.
- Standing owner decisions from 2026-08-11:
  - Cookbook owns culinary ingredient identity, standard kitchen units, yield and cost basis.
  - Stock owns SKU/package/vendor/on-hand and stock movements; the two contexts connect through an explicit mapping.
  - Initial Food Cost covers recursive component cost, cost per batch/portion, selling price, Food Cost %, gross margin and missing-cost warnings; it does not mutate Stock.
  - Initial prices are imported with provenance and effective date; live price refresh is later and read-only first.
  - The first Stock connection is an approved read-only, snapshot-first connector. It separates purchase label, net content quantity/unit and price; it never copies ambiguous legacy cost as approved truth.
  - Food Cost does not normalize every ingredient to grams. It uses an evidenced Costing Unit and fails closed when dimensions cannot be connected.
- Convenience means product capabilities—not a keyboard-shortcut project. Investigate JSON/CSV export, backup/restore, undo, autosave, bulk actions, comparison, preview, clipboard/share, notifications, useful empty/error states, visual guidance and restrained micro-interactions.
- Use `karpathy-guidelines` for surgical implementation, Superpowers brainstorming before each design slice, writing-plans after approval, TDD for behavior, and verification-before-completion before claims.
- `ponytail` and `9armskill` were requested but are not installed in the searched Codex, Claude or repository skill locations; do not invent their behavior.
- Preserve existing Cookbook work and user changes. Do not write Stock V1/V2, production Supabase, production data or deployment resources without a separate explicit authorization.
- Refer to map and ticket links by title, not bare issue number.

## Decisions so far

- Ingredient identity and migration policy: `docs/superpowers/specs/2026-08-11-cookbook-ingredient-master-identity-migration-design.md`.
- [NNTN Stock Connector and Purchase Pack contract](https://github.com/TTT3P/nntn/issues/34): `docs/superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md`.
- CP8 Sales Catalog, pricing, Menu R&D and publishing direction: `docs/superpowers/specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`.
- Protected rail: evidence -> ingredient identity -> connector/pack -> measurement/cost contract -> human workflow -> persistence -> migration/release -> Sales Catalog/Menu Publishing.

### CP8 downstream branches

CP8 is one downstream destination with bounded branches, not a second independent framework:

1. **Recipe/Menu R&D** — Menu Development Project, Experiment Revision, tasting feedback and approved promotion into a Recipe Revision.
2. **Sales identity** — Sales Item, Recipe Configuration, portion/size choices and channel-safe Modifier Groups without copying recipe identity.
3. **Cost policy** — editable Food Cost knowledge rules, configurable overhead scenarios and explicit estimated-versus-actual facts.
4. **Pricing** — branch/channel Price Sets, owner-selectable rounding, minimum-profit warnings and Campaigns kept separate from base price.
5. **Pilot and settlement** — Pilot Sale evidence plus later read-only settlement observations from each sales channel.
6. **Menu publication** — immutable Menu Versions, customer-facing templates and branch/channel rollout verification.
7. **Provider automation** — optional API publication only after the manual workflow and read-back verification are proven.

The R&D model may be prototyped locally before CP7, but production authority and persistence remain gated by CP6. Real catalog publication remains gated by CP7 migration/release evidence. No CP8 branch may invent or rewrite culinary source facts merely to satisfy a cost or price target.

### CP8 execution truth — 2026-08-19

- Production `cookbook_commercial` contains the M4–M7 Sales Catalog, Pricing,
  Branch Commercial and Menu Version persistence contracts behind RLS and fixed RPCs.
  Managed owner web routes for those four workflows are implemented; web deployment remains a
  separate release action.
- Pricing uses an explicit approval worklist: `draft → review → approved`, with audited
  `review → draft` withdrawal when a submitted price must be corrected. Sending for review does
  not claim email or push notification.
- Menu Production uses the same visible worklist/withdrawal pattern for Menu Version review.
  Customer printing is a downstream publication output: the destination is always visible, but the
  print link is unlocked only from an immutable `published` snapshot.
- Recipe/Menu R&D remains local-only; promotion/campaign calculation, settlement/accounting,
  external marketplace APIs and production notification delivery remain later capabilities.

Ingredient/Food Cost authority, purchase-pack, unit, yield, snapshot and legacy-reconciliation
rules are recorded in
[`../../knowledge-base/ingredient-food-cost-provenance.md`](../../knowledge-base/ingredient-food-cost-provenance.md).
Legacy cost quantities remain evidence only and cannot overwrite current kitchen Recipe facts.

## Not yet specified

- Final production persistence shape for the approved Ingredient Master and mappings.
- Food Cost observation selection, yield/waste, staleness and recursive missing-data behavior after the approved Connector boundary.
- Recursive component costing, cycle handling, effective price selection and how revisions freeze or refresh derived cost.
- Which convenience capabilities earn space in V1, their interaction hierarchy, and motion/accessibility limits.
- JSON versus CSV export contracts, import/restore safety, and which formats preserve recipe graphs and provenance.
- Production Recipe/Ingredient document boundary, revision history, backup and recovery. The
  commercial M4–M7 relational boundary, auth session, RLS and optimistic conflicts are specified
  and implemented; remaining document-store release evidence stays separate.
- Migration and reconciliation of the current 87-recipe catalog plus existing ingredient/cost data.
- Vertical implementation waves, full verification gates, release evidence and rollback.
- Factual CP8 inputs that still require evidence: channel Food Cost benchmarks, fee contracts/effective dates, settlement export mappings, initial overhead presets/forecast volumes, customer menu templates/copy and future provider/API permissions.

## Out of scope

- Stock counting, receiving, dispensing, purchase orders, supplier workflow, operational stock movements, POS, delivery routing and accounting.
- Automatic writes into Stock V1/V2 or production Supabase from the Cookbook project.
- Generative AI that invents recipe quantities, units, yields, methods or food-cost conversions.
- A full Odoo/MRP clone, direct printer-hardware control, marketplace, subscription billing or multi-tenant SaaS.
