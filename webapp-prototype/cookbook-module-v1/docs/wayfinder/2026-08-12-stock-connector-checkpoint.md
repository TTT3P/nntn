# Checkpoint: NNTN Stock Connector + Purchase Pack

**Recorded:** 2026-08-12
**Status:** CP3 complete; CP4 Food Cost is the active frontier
**Map:** [Wayfinder: NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22)
**Checkpoint issue:** [Define the NNTN Stock Connector and Purchase Pack contract](https://github.com/TTT3P/nntn/issues/34)
**Next issue:** [Define the Food Cost calculation contract](https://github.com/TTT3P/nntn/issues/26)

## The protected rail

```text
CP0 Evidence audit                         complete
  -> CP1 Ingredient identity              complete
  -> CP2 Migration core                   complete locally; no real publication
  -> CP3 Stock Connector + Purchase Pack  current checkpoint
  -> CP4 Measurement + Food Cost           next
  -> CP5 Human reconciliation/cost UI
  -> CP6 Managed persistence/refresh
  -> CP7 Migration, verification, release
  -> CP8 Sales Catalog, Pricing, A4 Menu Publishing
```

The rail is a dependency order, not a ban on new ideas. A new idea is recorded against its destination checkpoint and waits there unless it exposes a safety or identity defect in an earlier checkpoint.

## Locked decisions

- Cookbook Ingredient and Stock Item remain separate identities.
- Stock owns SKU, operational category, package, supplier, on-hand quantity and movements.
- Cookbook owns culinary identity, Ingredient Specification, kitchen quantity, Measurement Knowledge, Cost Basis and Food Cost.
- The first Stock connection is a read-only, snapshot-first Cookbook Extension.
- Source records enter unchanged; proposed mappings and observations require explicit approval.
- Purchase Pack separates the outer purchase label from net content quantity/unit; Cost Observation adds price, effective date and provenance without creating a second package identity.
- `category` is the current operational grouping; the inspected source does not expose a separate `product_type` field.
- `qty_per_pack` mixes kg/L semantics and is pending evidence until its dimension is explicit.
- `cost_per_unit_v1` is legacy derived output, not authoritative source input.
- Food Cost uses the evidenced Costing Unit; it does not require universal conversion to grams.
- Missing mapping, dimension, price, date, yield or conversion fails closed.

## Concrete acceptance examples

1. **Soy sauce:** one pack labelled `แกลลอน`, net `3.2 L`, price `52 THB` may derive cost per `ml`; it may not derive cost per `g` without density/mass evidence.
2. **Egg:** one `แผง`, 30 `ฟอง`, price `120 THB` may derive `4 THB/ฟอง`; grams are unnecessary.
3. **MSG:** a kg pack plus recipe quantity `1/2 ช้อนชา` remains blocked until an approved MSG-specific spoon-to-gram conversion exists.

## Idea intake rule

When TINE adds an idea during execution:

1. capture the exact intent and example;
2. assign it to CP0–CP8 or Cookbook Extension;
3. record whether it is a dependency, acceptance criterion, or backlog branch;
4. do not alter the active checkpoint unless the idea invalidates its safety/identity assumptions;
5. update the Roadmap and Wayfinder issue when the idea changes an approved dependency or done gate.

Current protected downstream ideas:

- Ingredient Master shared by Recipe, Measurement, Cost and Sales capabilities — CP1/CP4;
- storefront and delivery Price Sets — CP8;
- user-defined cost adjustments — CP8;
- A4 one-sided/front-and-back customer menu — CP8;
- combo, promotion, POS, purchasing and accounting — Cookbook Extension backlog.

## Evidence and safety

- Design: [`2026-08-12-nntn-stock-connector-purchase-pack-design.md`](../superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md)
- Source audit: [`2026-08-11-ingredient-cost-source-audit.md`](../research/2026-08-11-ingredient-cost-source-audit.md)
- Domain language: [`CONTEXT.md`](../../CONTEXT.md)
- Roadmap: [`2026-08-11-cookbook-ingredient-food-cost-roadmap.md`](../roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md)

This checkpoint performed no Stock V1/V2 write, production query, Supabase/auth/deployment change, Cookbook data migration, or Food Cost calculation.

## Resume instruction

Start CP4 by turning the three acceptance examples above into the Food Cost calculation contract and golden executable examples. Do not implement a Stock adapter or calculator before that written contract is reviewed.
