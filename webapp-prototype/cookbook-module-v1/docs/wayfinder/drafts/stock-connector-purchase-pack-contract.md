## Question

What exact read-only contract should connect NNTN Stock purchasing facts to Cookbook Ingredient Specifications without merging identities or trusting ambiguous legacy derived values?

Lock the Connector Source Record, Ingredient Mapping, Purchase Pack, Cost Observation, conversion-evidence eligibility, refresh/idempotency behavior and fail-closed diagnostics. Test the contract against a gallon-labelled 3.2 L soy-sauce pack, an egg tray counted by piece and a dry seasoning measured by teaspoon.

## Required outcome

- Stock remains the owner of SKU, package, supplier, operational category, on-hand quantity and movements.
- Cookbook remains the owner of culinary ingredient identity, kitchen quantities, Measurement Knowledge, Cost Basis and Food Cost.
- The connector is read-only, snapshot-first and append-only on the Cookbook side.
- `category`, `qty_per_pack`, `yield_pct` and legacy `cost_per_unit_v1` enter as source evidence, not approved truth.
- The contract distinguishes purchase-unit label, pack content quantity and pack content unit.
- Mass-to-volume and kitchen-measure conversions fail closed without explicit evidence.

## Artifact

`webapp-prototype/cookbook-module-v1/docs/superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md`

## Done when

The owner approves the design, the Wayfinder map indexes the decision, the Food Cost contract is natively blocked by this checkpoint, and no Stock/production data or schema is mutated.
