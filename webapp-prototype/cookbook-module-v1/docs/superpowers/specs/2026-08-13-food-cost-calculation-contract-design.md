# NNTN Cookbook Food Cost Calculation Contract

**Status:** Owner-approved design — 2026-08-13
**Wayfinder:** [Issue #26](https://github.com/TTT3P/nntn/issues/26)
**Checkpoint:** CP4 Measurement + Food Cost contract
**Scope:** Pure calculation contract and executable golden examples. No production data, Stock write, database, deployment or kitchen-document cost output.

## 1. Outcome

Cookbook can derive reproducible Food Cost from one Recipe Revision, one dated Cost Snapshot and approved Measurement Knowledge without blocking normal Cookbook work when cost evidence is incomplete.

The user-facing rule is fail-local:

- recipe reading, editing, Work and SOP printing remain available;
- a missing price, conversion, yield or component cost blocks only that affected cost line and any complete-total claim that depends on it;
- a Known Cost Subtotal and Cost Coverage remain visible;
- an observation older than 30 elapsed days remains calculable with a clear stale-price warning;
- no missing value becomes zero, one, 100% yield, density or a guessed package conversion.

## 2. Inputs and ownership

The engine consumes an immutable calculation input. It never edits its sources.

### Recipe cost input

- stable recipe and revision identity;
- active ingredient/component lines in recipe order;
- an exact numeric costing quantity plus the kitchen unit for each line;
- an optional explicit Recipe Yield quantity/unit;
- optional selling price in THB for margin analysis.

Free-form kitchen display text remains unchanged. Mapping free-form text into a numeric costing quantity is a CP5 authoring concern; CP4 never parses Thai prose such as `ครึ่งช้อนชา` by guessing.

### Direct-ingredient Cost Basis

- one approved active Ingredient Specification;
- one latest eligible approved Cost Observation effective and recorded on or before the snapshot time;
- Purchase Pack: commercial label, pack count, net-content quantity and net-content unit;
- approved conversion evidence when the Kitchen Quantity unit cannot connect through an exact same-dimension metric conversion;
- approved Usable Yield evidence, including an explicit `no adjustment` record when factor is `1`.

### Component-recipe Cost Basis

A component line consumes the child Recipe Revision's batch cost and explicit Recipe Yield. The parent line cost is:

`child batch cost × parent required quantity ÷ child yield quantity`

Units must match or have approved conversion evidence. A component cycle is incomplete evidence, not an exception that crashes the projection.

## 3. Exact arithmetic and rounding

- Decimal source strings are converted to rational values; binary floating-point is not authoritative.
- Supported numeric grammar is a positive integer, decimal using `.`, or simple fraction such as `1/2`. Zero is allowed only for selling price analysis, never for pack size, yield or conversion factors.
- Intermediate price, conversion, yield and recursive-component operations remain exact rational values.
- Money is rounded half-up to two decimal THB only at a presentation boundary.
- Batch total is rounded from the exact sum, not from the sum of already-rounded display lines.
- Portion cost is `exact batch total ÷ explicit portion yield`, then rounded half-up to two decimals.
- Food Cost percentage is `exact portion cost ÷ selling price × 100`, rounded half-up to two percentage points.
- Gross margin per portion is `selling price − exact portion cost`, rounded half-up to two decimals.
- Missing Recipe Yield leaves portion cost, Food Cost percentage and gross margin unavailable while preserving direct batch-cost results.
- Selling price `<= 0` leaves percentage and margin unavailable; it does not invalidate the recipe or batch cost.

## 4. Cost formulas

For a direct ingredient:

1. convert the Kitchen Quantity into the Purchase Pack net-content unit;
2. divide by approved Usable Yield factor to obtain purchased quantity required;
3. divide by total pack content (`packCount × netContentQuantity`);
4. multiply by the observed pack price.

`direct line cost = price × converted kitchen quantity ÷ usable yield ÷ total pack content`

The commercial label such as `แกลลอน` is display/provenance only. It never supplies a conversion constant.

## 5. Observation eligibility and staleness

- Eligible means approved, valid, effective on or before the Cost Snapshot time and recorded on or before that time.
- Selection order is latest effective time, then latest recorded time, then stable observation ID.
- Future, pending, rejected, malformed or wrong-currency observations are ineligible.
- CP4 supports `THB` only. Another currency returns `UNSUPPORTED_CURRENCY` for that line.
- A selected observation older than exactly 30 elapsed 24-hour days is stale. Age `<= 30` days is fresh; age `> 30` days adds `STALE_COST_OBSERVATION`.
- Staleness is warning-only. Calculation continues from the last eligible observation.

## 6. Projection states

Each active costable line returns exactly one state:

- `ready`: exact cost and evidence identifiers are present;
- `incomplete`: no cost is emitted and one stable reason code explains the first local blocker.

Required reason codes:

- `MISSING_SPECIFICATION`
- `MISSING_COST_OBSERVATION`
- `UNSUPPORTED_CURRENCY`
- `INVALID_PURCHASE_PACK`
- `INVALID_QUANTITY`
- `MISSING_CONVERSION`
- `MISSING_YIELD_EVIDENCE`
- `INVALID_YIELD`
- `MISSING_COMPONENT_RECIPE`
- `MISSING_RECIPE_YIELD`
- `COMPONENT_UNIT_MISMATCH`
- `COMPONENT_INCOMPLETE`
- `COMPONENT_CYCLE`

The recipe projection returns:

- ordered line results;
- Known Cost Subtotal from ready lines;
- Cost Coverage `{ readyLines, totalLines }`;
- complete batch total only when every active costable line is ready;
- portion and selling-price metrics only when their own evidence is complete;
- deduplicated warning codes and evidence IDs.

Inactive and removed recipe lines do not participate in cost or coverage.

## 7. Golden examples

All examples use a snapshot at `2026-08-13T00:00:00.000Z`.

### A. Liquid by volume

- Purchase Pack: `1 แกลลอน`, actual net content `3.2 L`;
- approved price: `52 THB`;
- explicit no-yield-adjustment factor `1`;
- recipe uses `160 ml`.

Exact metric conversion gives `0.16 L`. Cost is `52 × 0.16 ÷ 3.2 = 2.60 THB`. No gram value is created.

### B. Egg by count

- Purchase Pack: `1 แผง`, actual net content `30 ฟอง`;
- approved price: `120 THB`;
- recipe uses `2 ฟอง`;
- no-yield-adjustment factor `1`.

Cost is `120 × 2 ÷ 30 = 8.00 THB`. No gram conversion is required.

### C. Seasoning by spoon

- Purchase Pack: net content `1 kg` at `100 THB`;
- recipe uses `1/2 ช้อนชา`;
- no-yield-adjustment factor `1`.

Without approved specification-specific `ช้อนชา -> g` evidence, the line is `MISSING_CONVERSION`, cost is absent and Known Cost Subtotal remains available from other ready lines.

With approved `1 ช้อนชา = 5 g`, exact cost is `100 × 2.5 ÷ 1000 = 0.25 THB`.

### D. Usable yield

- Purchase Pack: `1 kg` at `300 THB`;
- recipe needs `180 g` usable meat;
- approved Usable Yield factor `0.8`.

Purchased quantity required is `225 g`; exact cost is `67.50 THB`.

### E. Stale observation

The liquid example uses an otherwise eligible observation effective 31 days before the snapshot. Cost remains `2.60 THB` and warning `STALE_COST_OBSERVATION` is present.

### F. Recursive component

A child sauce costs `20.00 THB` per explicit `1000 ml` batch. A parent uses `100 ml`; component cost is `2.00 THB`. If the child contains one incomplete seasoning line, the parent component line is `COMPONENT_INCOMPLETE`; the parent's other ready lines still contribute to Known Cost Subtotal.

### G. Portion and selling price

A complete recipe batch costs `100.00 THB` and yields `10 portion`. Portion cost is `10.00 THB`. At selling price `50.00 THB`, Food Cost is `20.00%` and gross margin is `40.00 THB` per portion.

## 8. Safety and boundary guarantees

- No Stock V1/V2 read or write is required by the pure engine.
- No Supabase, auth, backend, production data or deployment work belongs to CP4.
- The engine receives copied immutable values and performs no network or filesystem I/O.
- Raw `costBasisText`, supplier, SKU, purchase pack, prices, margins and missing-cost diagnostics never enter Work or kitchen print projections.
- Cost incompleteness cannot change recipe readiness or approval state.
- UI implementation belongs to CP5 after this engine and its golden examples pass.

## 9. Acceptance

1. Examples A–G are executable tests with exact expected outputs.
2. Same Recipe Revision plus Cost Snapshot produces byte-stable serialized results.
3. Missing conversion, yield, price, component yield and cycles return stable local reason codes without throwing.
4. A 31-day price calculates with a warning; a 30-day price is fresh.
5. Known Cost Subtotal and line coverage survive partial evidence, while complete total and profitability never masquerade as known.
6. Exact sum rounding is proved with a case where rounding each line first would produce a different total.
7. Recipe/Work/Print regressions prove no cost field or cost failure leaks into kitchen surfaces.
8. V4 checksum and real V5/V6 hashes remain unchanged after tests.

## 10. Explicitly deferred

- CP5 authoring UI for costing quantities, conversion evidence, reconciliation and cost explanations;
- managed Cost Snapshot persistence, revision, restore and auth;
- live or scheduled read-only Stock refresh;
- real catalog migration and publication;
- Sales Catalog, channel fees, price sets and A4 Menu Publishing;
- production deployment.
