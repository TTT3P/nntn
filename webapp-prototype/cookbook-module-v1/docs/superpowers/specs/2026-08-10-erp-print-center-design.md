# NNTN ERP Print Center Design

Date: 2026-08-10  
Status: Approved visual direction; implementation authorized by TINE

## Goal

Replace the flat recipe-checkbox Print Center with the approved green-and-gold ERP-style workspace while preserving the current recipe source, readiness rules, dependency graph, A5/A4 geometry, and print-safety behavior.

## Product contract

The Print Center starts with the user's intended output rather than a technical paper-size setting:

1. `A4 สูตรเต็ม` — reference/master output.
2. `A5 ใบงาน` — execution output at a kitchen station.
3. `พิมพ์เป็นเล่ม` — reading/training output with cover, contents, sections, and recipe pages.

All outputs are projections of one canonical recipe/component graph. A book or collection is selection and ordering metadata, never a copied recipe.

## Approved information architecture

- Desktop workspace: left control sidebar and right proof preview.
- Step 1: choose output intent.
- Step 2: search and select recipes inside collapsible groups.
- Visible selected-set summary with count and clear action.
- Step 3: choose dependency behavior:
  - reference component names only;
  - include required component recipes;
  - select components explicitly (future enhancement; initial implementation may expose the safe first two modes).
- Proof header displays recipe count, component policy, page/sheet count when known, and paper size.
- Primary action is `พิมพ์ชุดที่เลือก`; no technical implementation terminology is exposed.

## Recipe grouping

- Preserve an optional recipe `category` from the editable V6 document projection.
- Use meaningful V6 category text as the collection heading.
- Fall back without guessing:
  - `sellable_menu` → `เมนูและการประกอบ`;
  - other kinds → `สูตรเตรียมและส่วนประกอบ`.
- Never classify a recipe by name heuristics.
- Categories remain editable through the existing recipe editor and can later become named books/volumes without migrating recipe contents.

## Missing information

- Existing values render immediately.
- Missing yield or method renders `รอเติม` or `รอเติมวิธีทำ`.
- Missing values do not block selecting, previewing, or printing a draft.
- The normal interface must not mention interviews, AI, blockers, provenance, source review, V4/V5/V6, schema, gateway, Supabase, or local-session internals.
- Draft/ready semantics remain derived from the canonical existing readiness source; the UI must not recompute them.

## Output behavior

### A5 station output

- Keep the existing `buildPrintPlan` station behavior, named CSS page, exact physical sheet geometry, splitting rules, and no-clipping checks.
- Keep dependency expansion behavior available and explicit in the sidebar.

### A4 two-up output

- Keep the existing two-up planner, odd-tail behavior, named CSS page, and exact physical geometry.

### Cookbook booklet

- Reading-order PDF, not printer-spread imposition.
- A5 portrait named pages with cover, contents, and recipe reference pages.
- Default dependency behavior is reference-only to avoid duplicating sub-recipes.
- A recipe page shows name, public ID where available, status, yield, ingredients, method, operational notes, and component references.
- `costBasisText` and other food-cost data must never appear.
- Missing method/yield renders as a neutral `รอเติม` block; it is not an error.
- Browser/Acrobat handles physical booklet imposition after the reading-order PDF is created.

## Safety and compatibility

- Do not alter Stock V1/V2, auth, Supabase, production, deployment, MAW, or CROO.
- Do not mutate V4, V5, or V6 documents while rendering or testing.
- Do not create a real draft file during tests.
- Preserve removed-dependency filtering.
- Preserve exact raw operational notes and serving notes.
- Preserve the existing no-cost-basis regression.
- Print media hides the product shell and Print Center controls.
- Mobile may stack controls and preview; desktop is the primary authoring/print setup surface.
- No new dependency.
- No commit without a separate explicit request.

## Acceptance

1. Normal Print Center uses the approved left-sidebar/right-preview layout.
2. Output intent controls are named A4 full recipe, A5 station sheet, and booklet.
3. Search filters recipes by name or public code.
4. Recipes appear in collapsible category groups using data category or safe kind fallback.
5. Selected recipes remain name-first and are summarized visibly.
6. Dependency behavior is explicit; booklet reference-only does not append child recipe pages.
7. A5 and A4 outputs retain all existing planner behavior and physical CSS page sizes.
8. Booklet renders cover, contents, and recipe pages in normal reading order.
9. Missing values show `รอเติม` without blocking draft print.
10. Cost basis remains absent from every kitchen document.
11. Existing Print Center unit tests remain green after intentional accessible-name updates.
12. New tests cover grouping, search, output switching, selected summary, dependency policy, booklet structure, and missing-data rendering.
13. Browser/export/E2E gates remain green or any environment-only browser gap is reported without claiming a browser PASS.

