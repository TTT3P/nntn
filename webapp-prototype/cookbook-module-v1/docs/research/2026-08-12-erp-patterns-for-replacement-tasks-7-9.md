# ERP patterns for recipe replacement — Tasks 7–9

**Research date:** 2026-08-12

**Request type:** Current best-practice research / implementation-reference lookup
**Scope:** Narrow external-pattern check for the already approved Recipe Revision Ledger and owner-selected Ingredient Specification replacement slice. This note proposes no new dependency, schema, role system, production adapter, or scope expansion.

## Direct answer

Tasks 7–9 follow the useful, small subset of established ERP practice:

1. A recipe/BOM line should name the **specific approved material/specification** required for the result; a shared template/variant model is appropriate only where attributes actually distinguish the material.
2. A material change should create a reviewable new revision from an unchanged approved source, with an explicit comparison/impact set and controlled application—not an in-place rewrite or automatic substitute.
3. Cost is a derived/planning concern and must not leak into the kitchen projection. The current approved slice correctly proves this by excluding cost/purchasing fields from Work and print; server-enforced role/field permissions remain a future persistence/auth milestone, not a Task 7–9 deliverable.

The planned `ingredientSpecificationId` per direct line, immutable approved source snapshots, selected-only drafts, a single CAS publication, and print exclusions are therefore consistent with the evidence. No change to the approved task plan follows from this research.

## Official docs evidence

### Identity: template/variant versus the material actually consumed

- [Odoo 19.0 — Bill of materials](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing/basic_setup/bill_configuration.html) documents component lines that select a product, and an **Apply on Variants** restriction for components that apply only to particular product variants. This supports retaining an exact selected ingredient specification on a recipe line rather than deriving it from a label or a supplier/package.
- [Odoo 19.0 — Product variants](https://www.odoo.com/documentation/19.0/applications/sales/sales/products_prices/products/variants.html) defines a variant as a concrete combination of template attributes and distinguishes it from the template. [ERPNext — Item Variants](https://docs.frappe.io/erpnext/item-variants) likewise says only transaction-ready variants—not the template—are used in transactions. The applicable principle is exact operational identity; it does **not** imply adding a generic variant engine to Cookbook.

**Task 7–9 reading:** an impact comparison must use `ingredientSpecificationId`, never matching display labels. A new culinary specification is a material change; a package/price observation is not.

### Governed substitution and revision

- [Odoo 19.0 — Engineering change orders](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/plm/manage_changes/engineering_change_orders.html) separates the revised BoM from the production BoM, provides a difference view, and states that changes/tests in the revision do not affect production until applied. Its ECO has an effective setting and its approval guidance requires approval before application ([Odoo 19.0 — Approvals](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/plm/management/approvals.html)).
- [ERPNext — Bill of Materials](https://docs.frappe.io/erpnext/bill-of-materials) states that a submitted BOM cannot be edited; it must be cancelled, duplicated, changed, and submitted again. [ERPNext — BOM Comparison Tool](https://docs.frappe.io/erpnext/bom-comparison-tool) documents comparison of the resulting iterations.
- [ERPNext — Item Alternative](https://docs.frappe.io/erpnext/item-alternative) permits an alternative only when it is enabled in the Item/BOM/Work Order and records selection in the work/stock workflow. It is controlled configuration, not similarity-based automatic replacement.

**Task 7–9 reading:** keep the approved source revision byte-identical; produce drafts only for owner-selected affected recipes; reject inactive/pending targets; preserve historical readability; and prove a stale transaction creates no partial batch. These are the relevant governance controls without importing a PLM workflow or automatic substitutions.

### Cost data is separate from kitchen/operator material instructions

- [ERPNext — Bill of Materials](https://docs.frappe.io/erpnext/bill-of-materials) describes the BOM's material/operation list separately from its costing section, whose approximate cost derives from valuation rates and operation costs. This supports treating Food Cost as a derived projection, not a rewrite of kitchen quantities or recipe identity.
- [ERPNext — Role Based Permissions](https://docs.frappe.io/erpnext/permissions) documents role/document/field permission levels and, in Version 16, role-based masking/hiding of selected fields. It establishes the future enforcement pattern for sensitive cost data, but does not justify claiming that the present static/local slice has implemented authorization.

**Task 7–9 reading:** E2E proof that Work/print contain the revision-snapshotted culinary label, amount and unit while excluding price, pack, SKU, supplier, mapping and cost-basis text is the correct current boundary. Do not add role logic here; later managed persistence must enforce the same separation at its read boundary.

## Devbook cross-check

Source: `webapp-prototype/DEV BOOK/2026-07-30_devbook-digest.html` (read 2026-08-12).

| Devbook principle | Task 7–9 evidence to retain |
| --- | --- |
| Boundary adapters | `RecipeRevisionStore`/HTTP store is the only persistence boundary; pages do not import filesystem or write V6/Ingredient Master. This matches the Devbook guidance to control unknown boundaries with an adapter and boundary tests. |
| TDD | Each new behavior starts with the stated red test, then focused tests prove unchanged approved history, stale-writer rejection, selected-only drafts, and no mutation after failure. |
| Tracer bullet | Task 9 is the thin end-to-end path: choose old/new specification → inspect impact → choose recipe → create draft → read ledger → assert print and network exclusions. It crosses the real boundaries without bulk migration. |
| Shared state / atomicity | The Devbook identifies non-atomic read/decide/update sequences as race-prone. Task 8 re-reads all revisions, constructs the whole draft batch in memory, and performs one ledger CAS; a stale precondition must leave the store unchanged. |

## Version note and sufficiency

Evidence was retrieved on 2026-08-12. Odoo evidence is specifically **19.0** documentation; ERPNext documentation is current product documentation (the consulted Item Alternative and Item Variants pages report updates about five to six months earlier). The ERP documents are analogies for controlled recipe data, not a prescription to turn Cookbook into an ERP.

Official documentation is sufficient for the bounded pattern check; no third-party material or upstream source-code lookup was needed.

## Reusable takeaway

**A recipe revision records the approved culinary specification it uses; a replacement creates selected, reviewable drafts through one atomic boundary; price and purchasing facts stay out of the kitchen projection.**
