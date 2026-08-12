# Production Cookbook: 87-Recipe Library and Standard Recipe Editor

**Date:** 2026-08-10  
**Status:** Approved direction; written specification awaiting final review  
**Owner:** TINE  
**Scope:** Cookbook application only

## 1. Product outcome

The application opens as a usable recipe website. It does not open as a source-review worksheet, interview flow, schema inspector, or engineering prototype.

The V1 source index contains 85 active recipes from `Operations/CookBook/true-originals/00-INDEX.md`:

- 51 sellable menus;
- 33 prepared recipes;
- 1 sub-recipe.

The current V5 adds two prepared recipes that have no safe identity match in that V1 index: `ข้าวญี่ปุ่นหุงสุก` and `ข้าวหอมมะลิหุงสุก`. They must not be forced onto `RCP-068 ข้าวหอมมะลิ M (200g สุก)`. The non-duplicated product catalog is therefore 87 recipes: 51 sellable menus, 35 prepared recipes and 1 sub-recipe.

Nineteen entries receive their known recipe content from the current V5 document. The other 68 entries are real catalog records with their known identity fields and blank operational content. Staff can complete those records later through the same Recipe Editor.

## 2. User-facing language contract

Normal screens must not contain engineering or migration language, including:

- AI;
- prototype or mock;
- V4, V5, V6 or schema version;
- source review;
- blocker, provenance, candidate or decision status;
- Supabase, gateway, snapshot, local session or export fixture.

Allowed product language is plain kitchen language:

- `สูตรอาหาร`;
- `ส่วนผสม`;
- `วิธีทำ`;
- `ผลผลิต`;
- `พร้อมใช้`;
- `รอข้อมูล`;
- `บันทึกแล้ว`;
- `บันทึกไม่สำเร็จ`;
- `ทีมครัวเติมภายหลัง`.

Technical evidence remains preserved internally but is not part of the primary workflow.

## 3. Information architecture

### Primary navigation

1. `สูตรอาหาร` — default route and 87-recipe library;
2. `ใบงานครัว` — Work documents by station;
3. `พิมพ์` — Print Center;
4. `จัดการสูตร` — owner editing entry point.

On mobile, primary navigation remains reachable with thumb-sized controls. No horizontal page scrolling is permitted at an iPhone 15 Pro Max viewport.

### Default route

Opening the application routes to the recipe library. Recipe editing is an action from a recipe, not the product landing page.

### Advanced evidence

Original-source evidence may be shown behind an owner-only secondary disclosure named `ข้อมูลต้นฉบับ`. It must never dominate the page or block ordinary recipe editing.

## 4. Recipe Library

The library displays all 87 recipes and derives every count from the loaded document.

Required controls:

- search by recipe name or code;
- filter by `เมนูขาย`, `สูตรเตรียม`, or `สูตรย่อย`;
- filter by `พร้อมใช้` or `รอข้อมูล`;
- optional station filter when work-stage metadata exists;
- clear-filter action.

Each row or card shows only:

- recipe name;
- recipe code;
- recipe type;
- completion state;
- a concise count such as `ส่วนผสม 7 รายการ`.

No technical identifiers, source vocabulary, or migration state appears in the default card.

## 5. Recipe Detail

Recipe Detail is read-first and contains:

1. recipe name, code, type and status;
2. yield when present;
3. ingredient table;
4. ordered method steps;
5. operational notes;
6. prepared-recipe dependencies;
7. actions: `แก้ไขสูตร`, `เปิดใบงาน`, `พิมพ์`.

Missing sections stay visible but quiet:

- an empty ingredient section says `ยังไม่มีรายการส่วนผสม`;
- an empty method section says `ยังไม่มีวิธีทำ`;
- helper copy says `ทีมครัวเติมภายหลัง`;
- no red alert is shown merely because data is incomplete.

Print output may retain a clear `ข้อมูลยังไม่ครบ` mark when operational information is missing. Missing data in one recipe never blocks reading or editing another recipe.

## 6. Standard Recipe Editor

Editing is a conventional form, not a questionnaire.

### Recipe fields

- recipe name;
- recipe code;
- type;
- category;
- yield text;
- operational notes;
- active/inactive catalog state.

### Ingredient rows

Every row contains:

1. ingredient or prepared-recipe name;
2. quantity as a string-preserving input;
3. unit selector;
4. row menu or remove action.

The editor supports:

- add ingredient;
- remove ingredient;
- rename ingredient;
- reorder ingredients;
- choose direct ingredient or prepared recipe;
- leave quantity or unit blank;
- restore a removed row before saving;
- save all changed rows in one guarded operation.

### Units

The standard unit selector includes:

- กรัม;
- กิโลกรัม;
- มิลลิลิตร;
- ลิตร;
- ช้อนชา;
- ช้อนโต๊ะ;
- ถ้วย;
- ทัพพี;
- ฟอง;
- ชิ้น;
- กลีบ;
- กำ;
- ขวด;
- ซอง;
- กระป๋อง;
- ถุง;
- หม้อ;
- จาน;
- ชุด.

`หน่วยอื่น` opens a free-text unit input. The application stores the entered unit verbatim and never converts it automatically.

### Method steps

Method editing supports:

- add step;
- edit instruction;
- choose Prep, Cook or Service;
- reorder steps;
- remove a step;
- leave all steps empty and complete later.

### Save behavior

- one primary `บันทึกสูตร` action;
- save is enabled as soon as the form differs from the loaded document;
- successful save confirms `บันทึกแล้ว`;
- stale writes fail without losing the current form;
- leaving with unsaved changes requires confirmation;
- validation points to the exact row and uses plain Thai;
- blank optional fields are valid.

## 7. Visual design

The accepted NNTN visual language remains:

- dark green brand header;
- restrained brass accent;
- white and cool gray-green surfaces;
- system font with strong Thai readability;
- spacing scale 4, 8, 12, 16, 24, 32;
- radius 8 and 16;
- minimum 48px interactive control height;
- no glass, gradient text, decorative numbering, nested dashboard cards, or cream page background.

The static mock and `preview-kitchen-sot-desktop.png` are interaction references for the ingredient editor, but mock-only Food Cost, routing, branch and sales controls are excluded.

## 8. V6 working document

V4 and V5 remain untouched source artifacts. The application writes a new V6 working document.

### Migration inputs

- current V5 SHA at implementation start;
- `Operations/CookBook/true-originals/00-INDEX.md`;
- the 85 skeleton identity files;
- an explicit identity crosswalk between V5 recipe identities and catalog codes.

Numeric recipe IDs must not be assumed to equal `RCP-*` or `SRCP-*` codes. Migration stops if a V5 recipe maps to zero or more than one catalog record.

### V6 recipe shape

Each recipe stores:

- stable recipe identity and catalog code;
- name, type, category and active state;
- ordered ingredient lines with stable line IDs;
- quantity text and unit text as separate verbatim fields;
- optional ingredient ID or component recipe ID;
- ordered method steps with stable step IDs and stage;
- yield and operational notes;
- completeness derived from content;
- lineage back to the source artifact.

The document must support add, remove, rename and reorder operations without rewriting unrelated recipes. Writes use compare-and-swap concurrency and atomic persistence in local development. Tests use isolated stores and never touch the real V4, V5 or V6 files.

## 9. Completeness rules

`พร้อมใช้` requires the minimum operational content needed for the recipe's work documents. `รอข้อมูล` is informational and editable, not a global error state.

The UI derives status from the current V6 record. It does not expose historical blocker vocabulary. Original evidence remains available internally for audit and migration verification.

No missing field is fabricated. Empty means empty.

## 10. Existing behavior that must survive

- dependency traversal and deduplication;
- removed dependency exclusion;
- Work-stage projections;
- operational notes, yield, serving notes and method notes;
- exact kitchen quantity text;
- cost-basis exclusion from kitchen documents;
- A5 landscape and A4 two-up output;
- no clipping, blank tail pages or application controls in PDF;
- methodless recipes render as incomplete documents, not errors;
- source files remain checksum-stable.

## 11. Out of scope for this milestone

- Food Cost calculations;
- Stock V1/V2 changes;
- production Supabase changes;
- staff role hierarchy;
- revision history UI;
- deployment or domain cutover;
- POS, delivery, purchasing or sales routing.

The code should remain adapter-ready for the separately approved managed document gateway and Vercel deployment.

## 12. Acceptance

1. Opening the application shows a clean 87-recipe library.
2. The library count derives to 51 menus, 35 prepared recipes and 1 sub-recipe.
3. Nineteen matched recipes retain their known V5 content.
4. Sixty-eight recipes open normally with blank editable content.
5. A user can add, rename, reorder and remove an ingredient.
6. A user can enter quantity, choose a standard unit or enter a custom unit.
7. A user can add, reorder and remove method steps.
8. Save, reload and stale-write rejection preserve user work.
9. No normal screen contains forbidden engineering or migration language.
10. Recipe Detail, Work and Print use the same current recipe content.
11. Incomplete recipes remain editable and printable with a clear incomplete mark.
12. Existing browser, export, E2E and isolated-draft gates remain green.
13. Desktop and iPhone 15 Pro Max layouts have no unintended overflow.
14. V4 and V5 hashes remain unchanged after tests and implementation verification.

## 13. Delivery slices

1. V6 schema, identity crosswalk and isolated migration tests;
2. 87-recipe union catalog adapter;
3. production App Shell and Recipe Library;
4. read-first Recipe Detail;
5. standard Recipe Editor and guarded persistence;
6. Work/Print projection from V6;
7. responsive and accessibility pass;
8. full regression and local user acceptance.
