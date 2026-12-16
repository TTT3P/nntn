# Handoff: Cookbook Ingredient Master + Food Cost Wayfinder

## Current mode

Wayfinder map charted; no product implementation has started in this map session. The owner explicitly requested that later map tickets carry the effort through verified implementation, while live deployment remains a separate authorization.

## Canonical pointers

- Map: [Wayfinder: NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22)
- Project: [NNTN Cookbook — Ingredient & Food Cost](https://github.com/users/TTT3P/projects/5)
- Roadmap: [`docs/roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md`](../roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md)
- Product design: [`docs/DESIGN.md`](../DESIGN.md)
- Domain language: [`CONTEXT.md`](../../CONTEXT.md)
- Research: [`docs/research/2026-08-11-commercial-cookbook-feature-scan.md`](../research/2026-08-11-commercial-cookbook-feature-scan.md)
- Ingredient/cost audit: [`docs/research/2026-08-11-ingredient-cost-source-audit.md`](../research/2026-08-11-ingredient-cost-source-audit.md)
- Convenience/export research: [`docs/research/2026-08-11-cookbook-convenience-export-research.md`](../research/2026-08-11-cookbook-convenience-export-research.md)

## Next action

Work the protected checkpoints by name. Do not bypass GitHub dependencies:

1. CP0 evidence audit, CP1 identity policy and the local CP2 migration core are complete.
2. CP3 [`Define the NNTN Stock Connector and Purchase Pack contract`](https://github.com/TTT3P/nntn/issues/34) is complete in `docs/superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md`.
3. CP4 [`Define the Food Cost calculation contract`](https://github.com/TTT3P/nntn/issues/26) is the active design slice. It must test liquid-by-volume, egg-by-count and seasoning-by-spoon examples and fail closed without conversion evidence.
4. CP5–CP8 remain downstream: human reconciliation/cost workflow, persistence/refresh, migration/release, then Sales Catalog/channel pricing/Menu Publishing.

## Standing decisions

- Cookbook owns culinary ingredient identity, units, yield, Cost Basis and Food Cost projection.
- Stock owns SKU/package/vendor, on-hand quantity and operational movements.
- Initial Food Cost includes recursive components, cost per batch/portion, selling price, Food Cost %, gross margin and missing-cost warnings.
- Initial prices are imported with provenance/effective date; later Stock refresh is read-only first.
- NNTN Stock enters through a read-only, snapshot-first Cookbook Extension. Stock Item and Cookbook Ingredient identities never merge.
- Purchase Pack separates commercial label (`แกลลอน`) from net content (`3.2 L`); its Cost Observation adds dated price and provenance. Food Cost uses an evidenced costing unit, not universal grams.
- Convenience features—not keyboard shortcuts—are the focus.
- Exact JSON plus one recipe-list CSV are the V1 export tracer bullet. Restore/import and ingredient-line CSV wait for stable revision and Ingredient Master contracts.
- The legacy import is an immutable evidence snapshot, not the Ingredient Master. Missing identity, price, conversion, or yield must fail Food Cost closed.

## Safety and workspace state

- Do not mutate Stock V1/V2, production Supabase, production data or deployment resources without explicit authorization.
- Do not commit or discard the existing dirty Cookbook worktree implicitly.
- `ponytail` and `9armskill` were not found; do not fabricate them.
- The issue-body drafts under `docs/wayfinder/drafts/` correspond to the published map children.

## Suggested skills

- Wayfinder issue/project operations for map/frontier changes.
- `research` for the two research tickets.
- `grilling` plus `domain-modeling` for decision tickets.
- `prototype` plus Superpowers brainstorming for the visual product ticket.
- `karpathy-guidelines`, Superpowers test-driven-development and verification-before-completion for implementation tickets after design approval.
