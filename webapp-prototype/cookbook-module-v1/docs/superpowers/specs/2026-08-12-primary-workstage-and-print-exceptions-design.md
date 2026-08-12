# Primary Workstage and Print Exceptions Design

**Status:** Approved visual direction; implementation correction pending written-spec review  
**Date:** 2026-08-12  
**Sources:** `docs/DESIGN.md`, `docs/ENGINEERING-BASELINE.md`, Devbook baseline, the approved visual mock, and the 2026-08-12 Debug Mantra trace

## 1. Problem

The current Recipe Editor exposes Prep, Cook, and Service membership on every ingredient row. The data path works, but the interaction is at the wrong level for normal users. It makes an ingredient such as oyster sauce appear to be a workstage even though the stored meaning is only “print this ingredient line on this work document.” A mistaken selection can create an unexpected Service document or duplicate the line across documents.

The correction must make the common decision recipe-level and keep line-level membership as an advanced exception.

## 2. Product vocabulary

Two independent concepts remain:

- **ชุดสูตร / เล่ม** answers “Which collection or book contains this recipe?” Examples: เมนูอาหาร, ซอสและน้ำจิ้ม, เตรียมเนื้อ.
- **ใช้ที่จุดงาน** answers “At which kitchen workstage is this recipe normally used?” Values: เตรียม, ปรุง, จัดเสิร์ฟ.

Exact helper copy:

- ชุดสูตร / เล่ม: `ใช้จัดกลุ่มสูตรและสั่งพิมพ์เป็นชุด`
- ใช้ที่จุดงาน: `กำหนดว่าใบงานหลักของสูตรนี้ใช้ในช่วงเตรียม ปรุง หรือจัดเสิร์ฟ`

The UI must not call a recipe collection “หมวดหมู่” on the editor because that wording is too easily confused with workstage grouping.

## 3. Common-path interaction

The Recipe Editor shows one prominent section after basic recipe data:

### ใช้ที่จุดงาน

It offers three single-choice controls:

- เตรียม — ทำล่วงหน้าเป็นหม้อหรือเป็นชุด
- ปรุง — ทำเมื่อรับออเดอร์หรือหน้าเตา
- จัดเสิร์ฟ — ตัก ประกอบ และจัดจาน

The current choice is the recipe’s primary workstage. Choosing or changing it applies to every active ingredient and method step that currently inherits the prior primary workstage. Existing exceptions remain exceptions.

The section always shows a live outcome summary derived from the effective draft:

`จะได้ใบเตรียม 1 ใบ · ใบปรุง 0 ใบ · ใบจัดเสิร์ฟ 0 ใบ`

It also explains the common behavior using the selected label, for example:

`น้ำมันหอยและรายการอื่นในสูตรจะพิมพ์ในใบ “เตรียม” โดยอัตโนมัติ`

When no primary workstage is known, show:

`ยังไม่ได้กำหนดจุดงานหลัก · รายการเดิมจะไม่ถูกย้าย`

Saving unrelated recipe fields remains allowed. The system does not invent a workstage.

## 4. Print exceptions

Per-ingredient and per-step controls move into a collapsed native `details` section:

`ข้อยกเว้นการพิมพ์ · N รายการ`

Helper:

`ใช้เฉพาะเมื่อบางรายการต้องไปอยู่คนละใบงาน ปกติไม่ต้องเปิด`

Normal rows show a compact read-only badge such as:

`ตามสูตร · เตรียม`

An exception shows its effective stage and an explicit label:

`ข้อยกเว้น · จัดเสิร์ฟ`

When the details section is expanded, the existing multi-stage ingredient checkboxes and single-stage method controls remain available. Their semantics do not change. The section must visually distinguish inherited values from overrides and must retain the exact warning for no print membership.

## 5. Data contract

Add one optional field to a Cookbook V6 recipe:

```ts
primaryWorkStage?: "prep" | "cook" | "service";
```

This is not a duplicate of `workDocuments`:

- `primaryWorkStage` is the user’s default policy for the recipe.
- `workDocuments` is the effective, materialized print projection, including exceptions.

The field is optional so every existing V6 document remains valid. The parser rejects any present value outside the three workstage values.

No new print-planner state, ingredient field, method field, readiness field, or database dependency is added.

## 6. Legacy inference and migration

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

## 7. Primary-stage transition rules

When setting a primary stage for a recipe that previously had no primary:

- If it had no work documents, assign all active ingredients and method steps to the selected stage.
- If it had existing work documents, preserve their current effective memberships. Items already on the selected stage become inherited; other memberships become exceptions.

When changing an existing primary from stage A to stage B:

- Ingredients whose membership is exactly `[A]` move to `[B]`.
- Ingredients with empty, multiple, or different memberships remain unchanged as exceptions.
- Method steps at A move to B.
- Method steps at another stage remain unchanged as exceptions.
- New ingredients and new method steps default to B.

Changing `ชุดสูตร / เล่ม` never changes workstage membership.

## 8. Persistence and source of truth

Use one atomic recipe-primary-workstage domain edit. The edit updates `primaryWorkStage` and applies the transition rules to `workDocuments` and method stages in one parsed V6 transaction. Recipe Editor must not duplicate the transition logic.

Line-level exception edits continue to use the existing `ingredient-work-stages-update` and method edit operations.

Save, stale-write protection, atomic file replacement, and isolated-vault behavior remain unchanged.

## 9. Responsive and accessible behavior

- Use a native labeled radio group or equivalent single-choice controls for the primary workstage.
- Keep every target at least 44 × 44 CSS pixels.
- Use native `details/summary` for the advanced exceptions section.
- At desktop, 1280px notebook, and 430px mobile widths, the stage choices wrap or stack without horizontal overflow.
- The live print outcome uses `aria-live="polite"`.
- Do not add animation libraries, gradients, fonts, or a new token layer.

## 10. Acceptance criteria

1. Recipe Editor labels collection as `ชุดสูตร / เล่ม` with the approved helper.
2. Users select one `ใช้ที่จุดงาน` value at recipe level.
3. Oyster sauce in RCP-015 displays `ตามสูตร · เตรียม`; it is not presented as a workstage itself.
4. Per-line/per-step controls are collapsed under `ข้อยกเว้นการพิมพ์` by default.
5. Changing Prep to Cook moves inherited ingredients and steps, while preserving exceptions.
6. A legacy single-stage recipe displays an inferred primary without mutating on open.
7. A zero-stage or mixed-stage recipe is not guessed.
8. RCP-021 retains its Cook and Service documents until the user explicitly chooses a primary.
9. The live summary matches effective Work/Print output.
10. Save → reload → Work → Print uses the same persisted result.
11. Existing category collections and print-set behavior remain unchanged.
12. Desktop, 1280px, and 430px layouts have no horizontal overflow and use 44px targets.
13. V4 remains 5/5; real V5/V6 hashes do not change during tests.
14. Stock V1/V2, auth, Supabase, production, deployment, MAW, and CROO remain untouched.

## 11. Explicitly deferred

- Station Master configuration
- Role and permission expansion
- Automatic quantity calculation from the production multiplier
- Revision history
- Redesign of Work or printed A5/A4 templates

