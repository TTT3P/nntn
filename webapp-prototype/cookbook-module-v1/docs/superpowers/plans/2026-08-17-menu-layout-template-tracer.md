# Menu Layout Template Tracer

**Status:** Implemented as local print tracer; browser/PDF matrix pending, 2026-08-17
**Decision owner:** TINE
**Research:** `../../research/2026-08-17-owner-feedback-pricing-branch-print-kb.md`

## Outcome

One frozen Menu Version can be rendered through explicit, reusable layout
templates for A4/A3, portrait/landscape and one/multiple columns or panels while
preserving customer copy, order and approved prices exactly.

## Template facts

- paper size: `A4 | A3`;
- orientation: `portrait | landscape`;
- column count: positive bounded integer supported by the chosen paper size;
- panels per sheet: one full menu or repeated panels for cutting/folding;
- typography/spacing density from an approved token set, not arbitrary CSS text;
- template ID/revision so historical exports remain reproducible.

## Invariants

1. Template changes presentation only; Menu Version content and price stay frozen.
2. An item is never split across a page/column when it fits in one fragment.
3. Unsupported paper/orientation/column combinations fail closed.
4. Density never silently shrinks below the approved readable type floor.
5. Overflow is reported as an output blocker, not hidden by clipping or scaling.
6. Browser/PDF output must load the same deterministic Thai font before capture.

## Delivery order

1. Pure layout-template parser and planner.
2. Preview controls that update URL state for reproducible review.
3. CSS paged-media templates and A4/A3 portrait/landscape output.
4. Multi-column/panel fragmentation rules.
5. Browser/PDF matrix with long Thai copy and 10-item density fixtures.

## Out of scope

- final brand artwork and production copy;
- printer-driver automation or silent printing;
- arbitrary user-authored CSS;
- changing Menu Version facts to make a template fit.

## Implementation evidence

- bounded template contract and customer-safe planner:
  `src/domain/menuProduction/menuLayoutTemplate.ts`;
- reproducible query-state parser:
  `src/features/menuProduction/menuLayoutUrlState.ts`;
- A4/A3, portrait/landscape, 1–4 columns, one/two panels and two approved
  density tokens are exposed on the published customer-print route;
- hidden exact-size measurement waits for bundled Noto Sans Thai and blocks the
  print action when content overflows;
- unsupported deep links fail closed and template changes do not alter frozen
  customer facts;
- remaining gate is a real browser/PDF matrix using long Thai copy and a
  10-item fixture; unit/static checks cannot replace this evidence.
