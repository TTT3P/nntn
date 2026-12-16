# Ingredient specification, substitutes, purchasing packs, and kitchen print policy

**Research date:** 12 August 2026

**Request type:** Current best-practice research / implementation-reference lookup

**Scope:** NNTN Cookbook minimal data model. This is not food-safety or Thai regulatory advice.

## Direct answer

For a recipe/BOM line, reference a **canonical culinary ingredient specification** (`ingredient_spec`), not a supplier, supplier SKU, or pack size. The specification is what the cook must achieve: ingredient identity, required form/cut/grade, and—when it materially affects taste—its required brand or objectively testable sensory/technical specification.

Keep purchasing beneath that reference:

`recipe_line -> ingredient_spec <- purchase_offering (supplier + supplier SKU + pack + price + status)`

This lets purchasing change a price, supplier, or package without rewriting recipes. If a brand is an actual taste requirement, it is not merely purchasing metadata: make it part of the referenced culinary specification (for example, `Fish sauce — Brand A, approved flavour profile`) and require a culinary approval before mapping a different brand to it. Do **not** make every recipe line carry a three-way substitute policy or attempt SAP-style probabilistic substitution in Cookbook v1.

The pattern is consistent with restaurant systems: Apicbase treats ingredients as the recipe-linked records and attaches multiple packages and suppliers to each ingredient; Galley links one or more vendor items to an ingredient and ranks the first vendor item for costing/purchasing. Manufacturing ERPs provide alternate materials/BoMs and governed revisions, but those are heavier controls than a small kitchen needs for normal supplier/package maintenance. [Apicbase ingredient management](https://support.apicbase.com/help/how-to-manage-your-ingredients-in-apicbase), [Galley ingredient/vendor-item linking](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients), [ERPNext Item Alternative](https://docs.frappe.io/erpnext/item-alternative), [Odoo 19 ECOs](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/plm/manage_changes/engineering_change_orders.html).

## Recommended minimal model

### 1. Canonical `ingredient_spec` — the recipe-line target

This is the durable culinary identity and should be selectable from every recipe line.

| Field | Why it belongs here |
|---|---|
| `id`, `display_name_th`, `status` | Stable identity; archive rather than delete where history matters. |
| `base_ingredient` / category | “fish sauce”, “coconut milk”, “beef shank”; useful for finding comparable records. |
| `culinary_spec` | Only the constraints that alter the result: brand required, grade, fat %, salt level, origin, style, or accepted sensory note. Keep it human-readable and concise. |
| `brand_requirement` | `required`, `approved-equivalent`, or `not-relevant`. This is a specification rule, not a supplier choice. |
| `default_recipe_uom`, conversions | Recipes use net kg/g/ml/each; purchase packs convert into this unit. ERPNext likewise keeps alternative UoMs and a separate default purchase UoM. [ERPNext Item](https://docs.frappe.io/erpnext/item) |
| `allergen` / nutrition / yield defaults where used | Culinary attributes that affect recipe execution, cost, or disclosures. |
| `revision`, `effective_from`, `change_reason` | Supports reviewable changes where the culinary result changes. |

**Recipe line fields:** `ingredient_spec_id`, net quantity, recipe UoM, preparation/form/cut, sequence, waste/yield override (if needed), and a short cook-facing note. The recipe line may snapshot the **display label** for historical print/export, but the relational source remains `ingredient_spec_id`.

This separates identity from purchasing. Apicbase gives ingredients a unique ID, then adds multiple packages and suppliers to an ingredient; it also lets the recipe picker display package, supplier, and supplier article number to distinguish similar choices. [Apicbase ingredient management](https://support.apicbase.com/help/how-to-manage-your-ingredients-in-apicbase), [Apicbase: create a recipe](https://support.apicbase.com/help/create-a-new-recipe). Galley uses the same broad shape: vendor items are associated with an ingredient, potentially per location. [Galley: link vendor items with ingredients](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients).

### 2. `purchase_offering` — operational purchasing, not recipe composition

One row is one orderable/receivable version: `ingredient_spec_id`, supplier, supplier article/SKU, ordering name, pack quantity + pack UoM, conversion to recipe UoM, current/valid-from/valid-to status, price/currency, and optionally location. Several can map to one ingredient specification.

Add **one** `is_preferred` (or priority rank) per ingredient specification and location. The purchasing UI uses that row by default, but can select another *approved active* offering. Galley explicitly orders multiple vendor items and uses the first to cost and purchase; Apicbase requires package and supplier data for ordering and can hold multiple packages and suppliers per ingredient. [Galley](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients), [Apicbase](https://support.apicbase.com/help/how-to-manage-your-ingredients-in-apicbase).

Do not overwrite historical offerings. Close the old row and add a successor so past receiving, price, and traceability records retain the actual ordered pack.

### 3. `approved_equivalence` — add only after a real need appears

For v1, a replacement supplier offer maps directly to the same `ingredient_spec` **only after culinary approval**. That already covers most “supplier B sells the same approved product” and “same product, new carton size” cases.

If the team later needs explicit reusable approvals across distinct specs, add a small directed table:

`from_ingredient_spec_id`, `to_ingredient_spec_id`, `scope` (all recipes or named recipe/component), `approved_by`, `approved_at`, `effective dates`, `note`, `requires_recipe_revision`.

Do not expose automatic choice to a cook. An approved equivalent is an exception approved by an owner; it does not mean “anything similar is interchangeable.” ERPNext permits a manufacturing alternative only when the item/BoM/Work Order enables it, and selection is made in the stock-entry/work-order workflow. [ERPNext Item Alternative](https://docs.frappe.io/erpnext/item-alternative), [ERPNext BOM](https://docs.frappe.io/erpnext/bill-of-materials). SAP’s alternative-item groups likewise group alternatives in a BOM and can use usage probability for MRP/reservations—valuable for industrial planning, but unnecessary and potentially misleading for taste-sensitive kitchen work. [SAP S/4HANA 2025 FPS01: Alternative Item Group](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/18ee18df146f46e9a7738186eebceaa7/e305c453f57eb44ce10000000a174cb4.html).

### 4. Revision/change record — only for culinary change

Use a lightweight `ingredient_change` record whenever changing a specification, mapping a new brand as equivalent, or retiring a brand-required spec. Record old/new spec, reason, effective date, approver, test/acceptance note, and the affected recipe/component list. Do **not** create this for a price-only or package-only change.

The analogue in manufacturing is a governed BoM change: Odoo 19 makes a non-production revision, compares it to the current BoM, then applies it only after review/approval; ERPNext makes submitted BOMs immutable and requires a new submitted BOM for a change. [Odoo 19 ECOs](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/plm/manage_changes/engineering_change_orders.html), [ERPNext BOM](https://docs.frappe.io/erpnext/bill-of-materials). NNTN needs the **review and impact-list idea**, not full PLM states, engineering operations, or material-planning probabilities.

## Change handling matrix

| Change | Edit | Recipe impact/revision | Kitchen print impact |
|---|---|---|---|
| Price change; same supplier SKU and pack | `purchase_offering.price` | None | None |
| Same product, package-size change | Add/close `purchase_offering`; set conversion | None, provided net culinary content/specification is unchanged | None. Procurement/receiving sees the new pack; cook still sees recipe quantity. |
| Preferred supplier changes but the same approved offer/spec remains | Priority / `is_preferred` | None | None |
| Supplier changes but sells the exact approved branded/spec product | Add supplier offering under the existing specification | None after normal receiving/quality confirmation | None |
| New brand is demonstrated equivalent for the intended use | Add a new offering under the existing specification **only after culinary approval**, or use `approved_equivalence` once that model exists | Impact review; no recipe edits if the spec really remains true | None, unless the sheet deliberately says the brand is required |
| Brand/spec changes taste, yield, allergen, handling, or result | Create a new `ingredient_spec`; create change record; bulk-impact list recipes/components that point to the old spec | Review and revise only affected recipes; version/effective-date their output | New approved recipe revision; show the new required cook-facing constraint |
| Supplier discontinues a brand-required product | Mark its offering inactive; do not silently replace | Show shortage/escalation; culinary owner approves a new spec/equivalence and impact review | Keep the current requirement; optionally print “do not substitute—escalate” until revision is effective |

The important distinction is **physical purchase equivalence versus culinary equivalence**. A pack conversion is arithmetic. A brand swap is a recipe/material decision if taste matters. Apicbase explicitly supports swapping an old ingredient for a new one across recipes, which confirms that a genuine ingredient change is a library-level impact operation, not repeated hand edits; its help centre warns deletion unlinks the ingredient from recipes, packages, and suppliers. [Apicbase ingredient management](https://support.apicbase.com/help/how-to-manage-your-ingredients-in-apicbase).

## What kitchen documents should show

### Static master recipe / kitchen guide

Show only information needed to make the food correctly and identify the approved instruction:

- recipe name/ID, approved revision and effective date;
- canonical ingredient display label, net amount and recipe UoM;
- form/cut/preparation, sequence, yield/waste where relevant;
- a short **culinary** specification if required to execute safely/consistently, e.g. `น้ำปลา — ตรา A (required)` or `กะทิ UHT, 17–19% fat`;
- a concise exception only when action is authorized, e.g. `No substitute: notify chef`; and
- method, yield/portion, equipment, and approved critical/sensory checks.

Do **not** print supplier, supplier SKU, price, preferred-purchase flag, carton/bag size, purchasing history, or a general substitutes list. These fields are volatile, expose procurement data, and do not tell the cook the net amount to use. Galley’s recipe PDF is generated at recipe yield and includes the recipe and sub-recipes; its product model separately associates vendor items for automatic pricing. [Galley: print recipe](https://support.galleysolutions.com/how-do-i-print-a-recipe), [Galley: vendor linking](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients).

### Production/batch worksheet (only if NNTN prints one)

Start with the same recipe projection. Add blanks or captured values for `actual internal stock/lot`, receipt/batch date, actual quantity issued, operator, deviation, and approver **when traceability is in scope**. This is execution evidence, not a reason to put supplier data into every static recipe card. ERPNext’s alternative choice is recorded in stock/work-order transactions, reinforcing the separation between the planned BOM and actual consumption. [ERPNext Item Alternative](https://docs.frappe.io/erpnext/item-alternative).

## Manufacturing ERP patterns versus restaurant patterns

| Pattern | What the official documentation demonstrates | NNTN adoption |
|---|---|---|
| Manufacturing ERP | ERPNext BOMs name item materials and may allow alternate items; SAP groups alternative BOM items; Odoo governs a production BoM revision through ECO approval/effective application. [ERPNext](https://docs.frappe.io/erpnext/bill-of-materials), [SAP](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/18ee18df146f46e9a7738186eebceaa7/e305c453f57eb44ce10000000a174cb4.html), [Odoo](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/plm/manage_changes/engineering_change_orders.html) | Borrow stable material IDs, explicit alternatives, actual-consumption recording, impact review, approval, and effective dates. Do not build MRP probabilities, multiple alternative BoMs, or PLM workflow first. |
| Restaurant / culinary software | Apicbase links recipe ingredients to multiple packages/suppliers and offers all-recipe replacement; Galley separates ingredient records from vendor items, allows multiple links, and orders the preferred one first. [Apicbase](https://support.apicbase.com/help/how-to-manage-your-ingredients-in-apicbase), [Galley](https://support.galleysolutions.com/how-do-i-link-vendor-items-to-ingredients) | This is the direct v1 pattern: culinary item in recipe; supplier/pack/pricing below it; location/preference on the purchase link. |

## Trade-offs and explicit non-goals

- **One generic “fish sauce” record is too weak** when brand changes taste. Make the culinary requirement explicit in the specification; do not disguise it as a supplier preference.
- **One ingredient record per received pack is too granular**: package and vendor changes would create unnecessary recipe churn. Use a separate offering record and conversions.
- **A global “substitute” toggle is unsafe** for a flavor-sensitive restaurant. Start with owner-approved mappings and a clear escalation path.
- **Do not import stock identity blindly.** If existing NNTN stock items already represent the exact purchasable SKU, map them as `purchase_offering` records. Do not rename/rekey them as recipe identities in this phase.
- **Do not add versioned recipe-line overrides, automatic fallback selection, probabilities, supplier scorecards, or a change-approval engine** until a documented operational case requires them. The minimal model supports all described changes without mass editing recipes.

## Implementation sequence for Cookbook v1

1. Create/migrate the canonical `ingredient_spec` records for the ingredients actually used by active recipes. Add brand/spec language only where the culinary owner says it matters.
2. Map current stock/SKU/purchase-pack data into `purchase_offering` records and set one preferred active offering per ingredient/location.
3. Point recipe lines to `ingredient_spec`; store net recipe units and preparation locally.
4. Add an admin-only impact view: “recipes/components using this ingredient spec.” Use it before changing specs or approving a new brand.
5. Render recipe/kitchen prints from the recipe/spec fields only. Render purchases from offerings. Keep actual lot/supplier on a production/receiving record if needed.

## Version and evidence note

Evidence was retrieved 12 August 2026. The manufacturing references are current official documentation available then: **Odoo 19.0**, **SAP S/4HANA on-premise 2025 FPS01 (February 2026)**, and current ERPNext documentation (its Item Alternative page says it was last updated six months earlier). Apicbase and Galley help-centre pages are current product documentation but are SaaS documentation without a fixed public application version. The conclusion is a design synthesis from these documented patterns; none of the vendors prescribes NNTN’s exact schema.

## Reusable takeaway

**Recipe lines name the culinary thing; purchasing records name how it is bought.** Put brand/specification on the culinary record when it changes the food, attach multiple supplier packs below it, use one preferred offer for buying, and trigger an approved impact review only for real culinary changes. Kitchen prints show the approved culinary requirement and quantity—never supplier, pack, or price.
