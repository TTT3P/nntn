# Wayfinder — Cookbook Ingredient Master + Food Cost

The canonical map is [Wayfinder: NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22). The working board is [NNTN Cookbook — Ingredient & Food Cost](https://github.com/users/TTT3P/projects/5).

## Current frontier

- **CP3 — [Stock Connector + Purchase Pack contract](https://github.com/TTT3P/nntn/issues/34):** complete on 2026-08-12 with committed design and native dependency evidence.
- **CP4 — [Food Cost calculation contract](https://github.com/TTT3P/nntn/issues/26):** local calculation engine complete; it consumes evidence rather than inferring conversions from legacy fields.
- **CP5 — Human workflow:** local read/browser slice complete; write and approval authority remain gated.
- **CP6 — Managed persistence:** current protected frontier.
- **CP7 — Migration and release:** downstream of CP6.
- **CP8 — Sales Catalog/Menu Publishing:** owner-confirmed design direction captured; implementation remains downstream of CP6/CP7.

The remaining open tickets are wired with native GitHub dependencies. Do not start a blocked ticket by bypassing its prerequisite.

## Standing boundaries

- Cookbook owns Recipe Master, Component Recipe, Cookbook Ingredient, Kitchen Quantity, Cost Basis and Food Cost Projection.
- Stock owns Stock Item, supplier/package, on-hand quantity and stock movements.
- Initial price data is imported with provenance and effective date. A future Stock connection is read-only first.
- The NNTN Stock Connector is a Cookbook Extension. It captures source records and appends pending evidence; it never makes Stock Item the recipe identity.
- `unit=แกลลอน`, `qty_per_pack=3.2` and a price are not enough to claim cost per gram. Purchase label, content quantity and content unit must be explicit, and cross-dimension conversion requires evidence.
- Product conveniences are broader than keyboard shortcuts: export/import, backup/restore, undo, conflict recovery, bulk actions, preview, comparison, notification, visual guidance and restrained motion.
- Live deployment, production Supabase writes and Stock V1/V2 mutation require separate explicit authorization.

## Supporting artifacts

- [Roadmap](../roadmaps/2026-08-11-cookbook-ingredient-food-cost-roadmap.md)
- [Completed prerequisite — CP3 Stock Connector](./2026-08-12-stock-connector-checkpoint.md)
- [CP4 Food Cost contract ticket](https://github.com/TTT3P/nntn/issues/26) — local calculation engine complete; ticket/dependency state must still be reconciled before external publication
- [Local recipe Ingredient Specification checkpoint](../superpowers/specs/2026-08-12-recipe-ingredient-link-and-bulk-replacement-design.md) — implementation complete locally; no real publication or migration; browser acceptance remains gated in HANDOFF
- [CP3 Stock Connector + Purchase Pack design](../superpowers/specs/2026-08-12-nntn-stock-connector-purchase-pack-design.md)
- [CP8 Sales Catalog, pricing, Menu R&D and publishing design](../superpowers/specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md)
- [Session handoff](./2026-08-11-cookbook-ingredient-food-cost-handoff.md)
- [Commercial feature scan](../research/2026-08-11-commercial-cookbook-feature-scan.md)
- [Product design](../DESIGN.md)
- [Domain glossary](../../CONTEXT.md)

The issue-body source drafts are retained in [`drafts/`](./drafts/) so later edits can be reviewed against the published tickets.
