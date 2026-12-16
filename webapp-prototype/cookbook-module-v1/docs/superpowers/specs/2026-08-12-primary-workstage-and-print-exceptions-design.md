# Primary Recipe Work Sheet and Routing Design

**Status:** Approved visual and domain-language direction; implementation pending written-spec review
**Date:** 2026-08-12  
**Sources:** `docs/DESIGN.md`, `docs/ENGINEERING-BASELINE.md`, Devbook baseline, the approved visual mock, and the 2026-08-12 Debug Mantra trace

## 1. Problem

The current Recipe Editor exposes Prep, Cook, and Service membership on every ingredient row. The data path works, but the interaction is at the wrong level for normal users. It makes an ingredient such as oyster sauce appear to be a workstage even though the stored meaning is only “print this ingredient line on this work document.” A mistaken selection can create an unexpected Service document or duplicate the line across documents.

The correction must make the common decision recipe-level and keep line-level membership as an advanced exception.

## 2. Product vocabulary and relationships

The UI uses four separate concepts:

- **ชุดสูตร** groups recipes for browsing and batch printing. Examples: เมนูอาหาร, ซอสและน้ำจิ้ม, เตรียมเนื้อ.
- **สูตร** owns ingredients, method steps and work sheets.
- **สูตรเตรียม** is a reusable recipe referenced by another recipe. It retains its own ingredients, method and work sheets.
- **วัตถุดิบที่ใช้ตรง** is a line inside a recipe. It never becomes a work sheet or kitchen phase.

Exact helper copy:

- ชุดสูตร: `ใช้รวมสูตรประเภทเดียวกันในคลังและศูนย์พิมพ์`
- ใบงานหลักของสูตร: `เลือกใบที่สูตรนี้ควรพิมพ์อยู่ตามปกติ`

The editor must not use `หมวดหมู่`, `จุดงาน`, `จุดงานหลัก`, or `ข้อยกเว้นการพิมพ์` as primary user-facing labels. `เล่ม` remains an output format in Print Center and must not name the recipe collection.

Relationship invariants:

1. A Recipe Set contains recipes; it never contains ingredient lines.
2. A recipe may reference Component Recipes and Direct Ingredients.
3. A Component Recipe retains its own Primary Work Sheet and routing; the parent menu does not overwrite them.
4. A Direct Ingredient has no work sheet of its own. Its line can only inherit or be routed within the recipe that owns it.
5. Selecting a sellable menu for a complete print pack may include its Component Recipes, but each recipe is printed as its own work sheet and deduplicated by the existing dependency policy.

Concrete example:

- `ข้าวขยำเนื้อแดดเดียว` belongs to the `เมนูอาหาร` Recipe Set.
- It references `ข้าวหอมมะลิหุงสุก` and `เนื้อแดดเดียว`; both are Component Recipes with their own work sheets.
- Onion, chilli, coriander and dressing used directly by the menu remain ingredient lines on the menu's own work sheet.
- Oyster sauce is an ingredient line inside `ซอสอเนกประสงค์`; it is not a kitchen phase or a separate work sheet.

## 3. Common-path interaction

The Recipe Editor shows one prominent section after basic recipe data:

### ใบงานหลักของสูตร

It offers three single-choice controls:

- เตรียมล่วงหน้า — ทำเป็นหม้อหรือเป็นชุดก่อนเปิดขาย
- ปรุงหน้าเตา — ทำเมื่อมีออเดอร์
- จัดเสิร์ฟ — ตัก ประกอบ หรือจัดจาน

The current choice is the recipe’s primary workstage. Choosing or changing it applies to every active ingredient and method step that currently inherits the prior primary workstage. Existing exceptions remain exceptions.

The section always shows a live outcome summary derived from the effective draft:

`ได้ใบเตรียม 1 ใบ`

It also explains the common behavior using the selected label, for example:

`วัตถุดิบและขั้นตอนของสูตรนี้จะอยู่ในใบเตรียมโดยอัตโนมัติ`

When no primary workstage is known, show:

`ยังไม่ได้เลือกใบงานหลัก · รายการเดิมจะไม่ถูกย้าย`

Saving unrelated recipe fields remains allowed. The system does not invent a workstage.

## 4. Routing selected lines to another work sheet

Per-ingredient and per-step controls move into a collapsed native `details` section:

`แยกบางรายการไปใบงานอื่น · N รายการ`

Helper:

`ส่วนใหญ่ไม่ต้องใช้ เปิดเมื่อวัตถุดิบหรือขั้นตอนบางรายการต้องพิมพ์คนละใบ`

Normal rows show a compact read-only badge such as:

`อยู่ในใบเตรียมตามสูตร`

An exception shows its effective stage and an explicit label:

`แยกไปใบจัดเสิร์ฟ`

When the details section is expanded, the existing multi-stage ingredient checkboxes and single-stage method controls remain available. Their semantics do not change. The section must visually distinguish inherited values from overrides and must retain the exact warning for no print membership.

## 5. Cross-surface language

Recipe Editor, Work and Print must use the same user-facing language even though internal code can retain `WorkStage`, `workDocuments`, `prep`, `cook`, and `service`:

- `หมวดหมู่` becomes `ชุดสูตร` in recipe-facing controls.
- `จุดงานและการพิมพ์` becomes `ใบงานของสูตร`.
- `ทุกจุดงาน` becomes `ทุกใบงาน`.
- `จุดงานที่จะพิมพ์` becomes `เลือกใบงานที่จะพิมพ์`.
- Stage labels are `เตรียมล่วงหน้า`, `ปรุงหน้าเตา`, and `จัดเสิร์ฟ`.
- An empty-state message names the missing leaf in plain language, for example `สูตรนี้ยังไม่มีรายการในใบปรุงหน้าเตา`.

The label `ใบงานครัว` remains the navigation name because it describes the product surface. The label `พิมพ์เป็นเล่ม` remains a print-output choice. Neither is a synonym for Recipe Set.

## 6. Data contract

Add one optional field to a Cookbook V6 recipe:

```ts
primaryWorkStage?: "prep" | "cook" | "service";
```

This is not a duplicate of `workDocuments`:

- `primaryWorkStage` is the user’s default policy for the recipe.
- `workDocuments` is the effective, materialized print projection, including exceptions.

The field is optional so every existing V6 document remains valid. The parser rejects any present value outside the three workstage values.

No new print-planner state, ingredient field, method field, readiness field, or database dependency is added.

## 7. Legacy inference and migration

Current real V6 evidence:

- 18 recipes have exactly one work-document stage and can be inferred safely.
- 1 recipe (`RCP-021`, ข้าวขยำเนื้อแดดเดียว) has Cook and Service documents.
- 68 recipes have no work documents.

Rules:

1. An explicit `primaryWorkStage` always wins.
2. If the field is absent and the recipe has exactly one work-document key, the editor displays that stage as an inferred primary value.
3. If there are zero or multiple work-document keys, the editor leaves the primary choice unset.
4. Inference never mutates the source document merely by opening the page.
5. The inferred value is persisted only when the user saves an edited recipe.
6. Existing `workDocuments` remain byte-for-byte semantically unchanged until the user selects or changes the primary workstage.

For the mixed legacy recipe, selecting Service makes existing Service items inherit and retains Cook items as exceptions. No current print membership is discarded.

## 8. Primary-stage transition rules

When setting a primary stage for a recipe that previously had no primary:

- If it had no work documents, assign all active ingredients and method steps to the selected stage.
- If it had existing work documents, preserve their current effective memberships. Items already on the selected stage become inherited; other memberships become exceptions.

When changing an existing primary from stage A to stage B:

- Ingredients whose membership is exactly `[A]` move to `[B]`.
- Ingredients with empty, multiple, or different memberships remain unchanged as exceptions.
- Method steps at A move to B.
- Method steps at another stage remain unchanged as exceptions.
- New ingredients and new method steps default to B.

Changing `ชุดสูตร` never changes work-sheet membership.

## 9. Persistence and source of truth

Use one atomic recipe-primary-workstage domain edit. The edit updates `primaryWorkStage` and applies the transition rules to `workDocuments` and method stages in one parsed V6 transaction. Recipe Editor must not duplicate the transition logic.

Line-level exception edits continue to use the existing `ingredient-work-stages-update` and method edit operations.

Save, stale-write protection, atomic file replacement, and isolated-vault behavior remain unchanged.

## 10. Responsive and accessible behavior

- Use a native labeled radio group or equivalent single-choice controls for the primary workstage.
- Keep every target at least 44 × 44 CSS pixels.
- Use native `details/summary` for the advanced exceptions section.
- At desktop, 1280px notebook, and 430px mobile widths, the stage choices wrap or stack without horizontal overflow.
- The live print outcome uses `aria-live="polite"`.
- Do not add animation libraries, gradients, fonts, or a new token layer.

## 11. Acceptance criteria

1. Recipe Editor labels the collection as `ชุดสูตร` with the approved helper.
2. Users select one `ใบงานหลักของสูตร` value at recipe level.
3. Options read `เตรียมล่วงหน้า`, `ปรุงหน้าเตา`, and `จัดเสิร์ฟ` with their approved explanations.
4. Oyster sauce in RCP-015 displays `อยู่ในใบเตรียมตามสูตร`; it is not presented as a work sheet or kitchen phase itself.
5. Per-line/per-step controls are collapsed under `แยกบางรายการไปใบงานอื่น` by default.
6. Changing Prep to Cook moves inherited ingredients and steps, while preserving routed lines.
7. A legacy single-stage recipe displays an inferred primary without mutating on open.
8. A zero-stage or mixed-stage recipe is not guessed.
9. RCP-021 retains its Cook and Service documents until the user explicitly chooses a primary.
10. Component Recipes retain their own work-sheet routing when a parent menu changes.
11. The live summary matches effective Work/Print output.
12. Save → reload → Work → Print uses the same persisted result.
13. Existing Recipe Sets and print-set behavior remain unchanged.
14. Recipe Editor, Work and Print use the cross-surface labels in section 5 and do not expose `จุดงาน` as the primary concept.
15. Desktop, 1280px, and 430px layouts have no horizontal overflow and use 44px targets.
16. V4 remains 5/5; real V5/V6 hashes do not change during tests.
17. Stock V1/V2, auth, Supabase, production, deployment, MAW, and CROO remain untouched.

## 12. Explicitly deferred

- Station Master configuration
- Role and permission expansion
- Automatic quantity calculation from the production multiplier
- Revision history
- Redesign of Work or printed A5/A4 templates
