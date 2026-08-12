# NNTN Cookbook Context

NNTN Cookbook is the culinary knowledge and costing context. It defines recipes, reusable preparations, kitchen-facing quantities, ingredient identity and derived Food Cost without owning operational stock movement.

## Recipes and ingredients

**Recipe Set (ชุดสูตร)**:
A collection used to find, browse and print recipes of the same operational family, such as เมนูอาหาร, เตรียมเนื้อ, or ซอสและน้ำจิ้ม. It does not determine when or where kitchen work happens.
_Avoid_: หมวดหมู่, เล่ม, จุดงาน

**Sellable Menu (เมนูขาย)**:
A Recipe Master that represents a customer-facing menu item. It may use direct ingredients and Component Recipes without copying those component recipes into itself.
_Avoid_: สูตรเตรียม, ชุดสูตร

**Recipe Master**:
The durable identity of a sellable menu, prepared recipe or sub-recipe across revisions.
_Avoid_: Recipe copy, print recipe

**Recipe Revision**:
One controlled snapshot of a Recipe Master whose ingredients, kitchen-facing labels, method, yield and evidence take effect together. Later renaming of an Ingredient Master does not rewrite what an approved historical revision printed.
_Avoid_: Latest JSON, edited copy

**Component Recipe**:
A reusable prepared recipe consumed by another recipe, such as sauce, broth, cooked rice or marinated meat.
_Avoid_: Ingredient, embedded recipe

**Direct Ingredient (วัตถุดิบที่ใช้ตรง)**:
A Cookbook Ingredient used directly by a recipe rather than through a Component Recipe. It is a recipe line, not a recipe, kitchen phase or work sheet of its own.
_Avoid_: สูตรเตรียม, จุดงาน

**Cookbook Ingredient**:
The stable culinary identity selected by a recipe line, such as oyster sauce, rice, or sugar. It owns the kitchen-facing name and aliases without assuming a brand, supplier package, or Stock identity.
_Avoid_: Stock item, SKU, brand row

**Ingredient Specification**:
An approved subtype of a Cookbook Ingredient that matters to the recipe or kitchen outcome, such as Mae Krua oyster sauce, unrefined sugar, a required cut, or another owner-confirmed brand/form. A recipe line may require one specification or remain specification-neutral when approved alternatives are interchangeable.
_Avoid_: Duplicate ingredient, free-text note, Stock SKU

**Ingredient Alias**:
A former or alternate search name attached to the same Cookbook Ingredient or Ingredient Specification. Renaming never creates a new identity; the previous name remains searchable as an alias.
_Avoid_: Duplicate row, copied ingredient

**Ingredient Reconciliation**:
The explicit, reviewable decision that maps a legacy row to a canonical identity, leaves it unmapped, or merges a duplicate through a recorded redirect. Reconciliation never silently deletes or combines source evidence.
_Avoid_: Automatic name normalization, destructive deduplication

**Inactive Ingredient**:
A Cookbook Ingredient or Ingredient Specification unavailable for new recipe selection. Existing Recipe Revisions remain readable and printable; a recipe locked to an inactive specification requires an owner-approved replacement rather than automatic substitution.
_Avoid_: Deleted ingredient, automatic brand replacement

**Stock Item**:
An operational inventory identity for a purchasable or countable item, package or SKU. It owns vendor/package and stock movement concerns outside Cookbook.
_Avoid_: Cookbook Ingredient

**Ingredient Mapping**:
The owner-approved relationship between an Ingredient Specification and one or more Stock Items without merging their identities. One specification may map to multiple packages or suppliers, but one Stock Item maps to at most one specification. Recipes never reference Stock Items directly, and name similarity may only produce a review suggestion.
_Avoid_: Shared row, name matching

## Quantity and cost

**Kitchen Quantity**:
The exact amount and unit the kitchen uses or serves, preserved from approved evidence.
_Avoid_: Normalized quantity, cost quantity

**Purchase Unit**:
The package or commercial unit in which a Stock Item is bought.
_Avoid_: Kitchen unit

**Unit Conversion Evidence**:
An approved relationship used only for costing between a purchase or specification unit and a kitchen unit. The system may apply exact same-dimension metric identities (`kg` to `g`, `L` to `ml`); package, spoon, piece, raw-to-cooked, and mass-to-volume conversions require explicit owner or source evidence. Conversion never rewrites the Kitchen Quantity shown to staff.
_Avoid_: Assumed density, default pack size, normalized recipe text

**Usable Yield**:
The approved proportion of an Ingredient Specification remaining after trimming or other preparation loss. Ingredients used directly from their package may be explicitly marked `no yield adjustment` (100%); a legacy value of `1` is unconfirmed until reviewed.
_Avoid_: Default 100%, recipe batch output

**Recipe Yield**:
The approved output of one Recipe Revision, such as portions, bags, litres, or cooked weight. It belongs to the recipe and is distinct from an ingredient's Usable Yield.
_Avoid_: Ingredient yield, inferred batch size

**Cost Basis**:
The approved price, quantity, unit, yield and provenance needed to derive ingredient cost at an effective date.
_Avoid_: Current price, kitchen quantity

**Costing Specification**:
The Ingredient Specification explicitly selected by TINE to price a specification-neutral recipe line. The selection is locked by the Cost Snapshot and never rewrites the culinary recipe. If no costing specification is approved, the line has Missing Cost Evidence.
_Avoid_: Cheapest SKU, average price, automatic brand choice

**Cost Observation**:
An append-only price fact for an Ingredient Specification containing purchase price, package quantity/unit, currency, effective time, approval state, and source reference. A newer observation never overwrites an older one.
_Avoid_: Mutable current price, price without date or source

**Cost Snapshot**:
A dated set of Cost Basis values used to calculate reproducible recipe costs. It selects the latest approved Cost Observation effective on or before the snapshot date, never a future observation; an unavailable observation becomes Missing Cost Evidence.
_Avoid_: Live stock value

**Food Cost Projection**:
A derived result for recipe batch cost, portion cost, Food Cost percentage or gross margin. It never replaces Kitchen Quantity or approved source evidence.
_Avoid_: Accounting cost, stock valuation

**Missing Cost Evidence**:
A state where Food Cost cannot be calculated safely because price, unit conversion, yield or provenance is absent.
_Avoid_: Zero cost

## Operational boundary

**Kitchen Phase (ช่วงงานครัว)**:
One of three moments in kitchen work: เตรียมล่วงหน้า, ปรุงหน้าเตา, or จัดเสิร์ฟ. It describes when a work sheet is used, not a physical room, counter or ingredient.
_Avoid_: จุดงาน, สถานี, ตำแหน่งวัตถุดิบ

**Recipe Work Sheet (ใบงานของสูตร)**:
The kitchen-facing projection of one recipe for one Kitchen Phase. A recipe can have more than one work sheet, while each Component Recipe retains its own work sheets.
_Avoid_: สูตรสำเนา, จุดงานของวัตถุดิบ

**Primary Work Sheet (ใบงานหลักของสูตร)**:
The default Recipe Work Sheet used for the recipe's active ingredients and method steps. It does not change the Recipe Set or the work sheets owned by Component Recipes.
_Avoid_: จุดงานหลัก, หมวดหมู่

**Work Sheet Routing (การแยกรายการไปใบงานอื่น)**:
An uncommon instruction that places a specific ingredient line or method step on a different Recipe Work Sheet from the Primary Work Sheet. It never turns the ingredient into a Kitchen Phase.
_Avoid_: จุดงานของวัตถุดิบ, ข้อยกเว้นการพิมพ์

**Cookbook**:
The bounded context for recipes, components, culinary ingredients, methods, yields, revisions, printing and Food Cost projections.
_Avoid_: Stock system, ERP

**Stock**:
The bounded context for on-hand quantity, receiving, dispensing, purchase operations and stock movements.
_Avoid_: Ingredient Master, Food Cost editor
