# NNTN Stock Connector and Purchase Pack Design

**Status:** Owner-approved design checkpoint — 2026-08-12
**Wayfinder:** [NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22)
**Scope:** Contract and evidence flow only. No Stock write, production query, backend implementation, deployment, or Food Cost arithmetic.

## 1. Outcome

Cookbook can consume purchasing facts already maintained by NNTN without sharing database identity with Stock and without silently treating legacy calculated values as approved Food Cost evidence.

The approved route is a staged, read-only connector:

```text
NNTN Stock Item
  -> immutable connector source record
  -> owner-approved Ingredient Mapping
  -> pending Purchase Pack + Cost Observation
  -> approved Purchase Pack + Cost Observation
  -> Measurement Knowledge / conversion evidence
  -> Cost Basis
  -> reproducible Food Cost Projection
```

Cookbook Ingredient remains the culinary identity. Stock Item remains the operational inventory identity. Recipes never reference a Stock Item directly.

## 2. Why the legacy fields cannot be copied directly

The current NNTN Stock surface exposes useful evidence:

- `category`: operational grouping; the current source does not expose a distinct `product_type` field;
- `unit`: count or purchase label such as `แกลลอน`, `ถุง`, `ขวด`, or `แผง`;
- `price_per_pack` / `cost_per_pack`: a price associated with the purchased pack;
- `qty_per_pack`: currently described as `กก./ลิตร`, so the dimension is not stored separately;
- `yield_pct`: usable proportion;
- `brand`, supplier and Stock identity;
- legacy import fields such as `purchase_unit_v1`, `pack_quantity_v1`, `pack_price_v1`, and `cost_per_unit_v1`.

These fields are evidence, not an approved costing contract:

1. `qty_per_pack = 3.2` does not say whether the quantity is kilograms or litres without surrounding text.
2. `unit = แกลลอน` identifies the commercial pack label; it does not mean the pack contains one standard US gallon.
3. `cost_per_unit_v1` is derived legacy output. Its divisor and dimension are not explicit enough to make it authoritative.
4. `yield_pct = 1` may mean no loss or may be a historical default. It remains pending until reviewed.
5. A volume-to-mass conversion cannot be inferred from category, package label, or name.

The connector therefore preserves the raw source record and creates pending observations. It never promotes ambiguous values automatically.

## 3. Chosen approach

### 3.1 Rejected: recipes reference Stock Items directly

This is initially simple but merges two bounded contexts. Package replacement, supplier changes, inactive Stock rows, or inventory cleanup would change the meaning of a culinary recipe. It also prevents one Ingredient Specification from accepting multiple approved Stock packages.

### 3.2 Rejected: copy Stock rows into Ingredient Master as shared records

This avoids live coupling but duplicates identity and creates two competing owners for names, brands, packages and prices. Refresh would become overwrite-based and historical cost would be lost.

### 3.3 Approved: staged read-only connector

The connector imports immutable source facts into Cookbook-owned evidence records. An explicit Ingredient Mapping links one Stock Item to at most one Ingredient Specification; one Ingredient Specification may accept multiple Stock Items. Price and pack facts are append-only observations with source and effective time.

The first implementation uses explicit snapshot import. A later production adapter may refresh read-only observations, but it must use the same contract and may not update Stock.

## 4. Domain records

### 4.1 Connector Source Record

An immutable capture of the Stock record used as evidence. It contains:

- source system and source Stock Item ID;
- source checksum or revision token;
- captured time;
- unmodified source payload;
- adapter version.

Re-importing identical source bytes is idempotent. Changed bytes create new evidence; they do not rewrite the previous capture.

### 4.2 Ingredient Mapping

The existing Cookbook contract remains:

- one Stock Item maps to zero or one Ingredient Specification;
- one Ingredient Specification may map to many Stock Items;
- mapping requires explicit approval;
- name, SKU, brand or category may suggest a candidate but cannot approve it;
- an inactive or replaced Stock Item does not delete the Ingredient Specification or historical Recipe Revision.

### 4.3 Purchase Pack and Cost Observation

A Purchase Pack describes the package shape independently of a changing price:

| Field | Meaning |
| --- | --- |
| `purchaseUnitLabel` | Commercial label, e.g. `แกลลอน`, `ถุง`, `แผง` |
| `packCount` | Number of commercial packs represented by the price, normally `1` |
| `netContentQuantity` | Numeric content inside the pack, e.g. `3.2` |
| `netContentUnit` | Explicit content unit, e.g. `L`, `kg`, `piece` |

A Cost Observation records one dated price fact for that package shape:

| Field | Meaning |
| --- | --- |
| `specificationId` | Cookbook Ingredient Specification being costed |
| `stockItemId` | Source Stock identity, nullable for manual evidence |
| `purchasePack` | The explicit package shape above |
| `price` / `currency` | Purchase price fact |
| `effectiveAt` | When the price became applicable |
| `recordedAt` | When Cookbook captured it |
| `sourceReference` | Source record/checksum or owner evidence |
| `approvalState` | `pending`, `approved`, or `rejected` |

This refines the current migration-core `CostObservation`, whose `purchaseQuantity` and `purchaseUnit` cannot represent both the outer commercial label and its inner content unambiguously. The existing type must not be used as the production contract without this repair. Purchase Pack is a value inside the Cost Observation, not a second price-history table.

### 4.4 Conversion Evidence

Conversion is eligible only when its dimension and authority are explicit:

- exact metric conversions within one dimension are allowed: `kg -> g`, `L -> ml`;
- count conversions require evidence: `1 แผง -> 30 ฟอง`;
- package conversions require evidence: `1 แกลลอนของรายการนี้ -> 3.2 L`;
- kitchen-measure conversions require ingredient-specific evidence when needed: `1 ช้อนชา MSG -> 5 g`;
- mass-to-volume conversions require density or measured evidence: `ml -> g` is never assumed;
- raw-to-cooked change belongs to yield or a Component Recipe, not a unit conversion.

Approved conversion evidence is specification-specific unless it is a universal same-dimension metric identity.

### 4.5 Costing Unit

Food Cost does not require every ingredient to become grams. It chooses an evidenced unit that connects the Purchase Pack to the Kitchen Quantity:

- liquid recipe in `ml` can be costed from an approved `L -> ml` pack;
- egg recipe in `ฟอง` can be costed from `แผง -> ฟอง`;
- dry seasoning in `ช้อนชา` can be costed from `kg -> g` only when an approved `ช้อนชา -> g` conversion exists.

Kitchen Quantity remains unchanged and printable exactly as approved.

## 5. Concrete scenarios

### Soy sauce: one gallon-labelled pack, 3.2 litres, THB 52

Approved source facts:

- purchase unit label: `แกลลอน`;
- net content: `3.2 L`;
- price: `52 THB`.

Allowed derivation: `52 / 3,200 = 0.01625 THB/ml`.

Not allowed: calling this `0.01625 THB/g` without density or measured mass evidence. The pack label `แกลลอน` must not be converted using a generic gallon constant because the source already states the actual pack content.

### Eggs: one tray, 30 eggs, THB 120

Approved `1 แผง -> 30 ฟอง` evidence allows `4 THB/ฟอง`. No gram conversion is needed for a recipe using `2 ฟอง`.

### MSG: one kilogram pack, recipe uses half a teaspoon

`kg -> g` is exact, but cost for `1/2 ช้อนชา` remains unavailable until Measurement Knowledge contains an approved MSG-specific spoon-to-gram conversion. Missing evidence produces a visible blocked cost line, not zero.

## 6. Refresh and failure behavior

- Connector input is read-only and captured before interpretation.
- New prices append Cost Observations; they never overwrite historical observations.
- An observation is ineligible while pending or rejected.
- Ambiguous `qty_per_pack`, absent content dimension, missing effective date, missing mapping, or missing conversion fails closed.
- A stale or unavailable Stock source does not erase the last approved Cookbook observation; the UI reports its age and source.
- A connector failure cannot block recipe reading, kitchen work sheets, or printing. It blocks only affected cost refresh/calculation.
- Food Cost selects evidence through a dated Cost Snapshot so the same Recipe Revision and Cost Snapshot reproduce the same result.

## 7. Checkpoint and sequencing

This design inserts a required checkpoint between Ingredient identity and Food Cost arithmetic:

1. Evidence audit — complete.
2. Ingredient identity/reconciliation policy — complete.
3. Migration core — complete locally; no real publication.
4. **Stock Connector + Purchase Pack/Cost Observation contract — this approved checkpoint.**
5. Measurement Knowledge + Food Cost calculation contract.
6. Reconciliation/Ingredient/Cost interface.
7. Managed persistence and optional read-only refresh.
8. Migration, verification and release.
9. Sales Catalog, channel pricing and Menu Publishing after Food Cost is evidenced.

Ideas discovered during execution enter either a named later checkpoint or the Cookbook Extension backlog. They do not silently change the active checkpoint.

## 8. Verification contract for later implementation

The implementation plan must include executable tests proving:

- raw Stock fixture bytes remain unchanged;
- the connector performs no Stock write or production network call;
- repeat import of the same source revision is idempotent;
- changed price creates another observation without altering the previous one;
- ambiguous `qty_per_pack` remains pending;
- `L -> ml`, `kg -> g`, and `แผง -> ฟอง` eligible examples work;
- `ml -> g` and `ช้อนชา -> g` fail without explicit evidence;
- one specification can map to multiple Stock packages while a Stock Item cannot map to two specifications;
- affected Food Cost fails closed without breaking Recipe/Work/Print;
- cost fields never appear in kitchen-facing documents.

## 9. Non-goals

- Stock V1/V2 writes or schema changes;
- live production connection or credentials;
- purchasing, receiving, stock count or inventory valuation;
- automatic supplier selection or cheapest-package choice;
- treating `category` as canonical Cookbook ingredient identity;
- universal conversion to grams;
- Food Cost arithmetic, pricing UI, Sales Catalog or Menu Publishing implementation in this checkpoint.
