# Cookbook ERP Product Design v2

วันที่: 2026-08-10  
สถานะ: Approved by TINE for implementation

## Outcome

เปลี่ยน NNTN Cookbook จากหน้าจอที่ดูเหมือนเครื่องมือเตรียมข้อมูลให้เป็นเว็บแอป ERP สำหรับงานสูตรอาหารจริง โดยรักษา domain logic, V5/V6 persistence, readiness, dependency และการพิมพ์ที่ผ่านการตรวจแล้วทั้งหมด

## Evidence and visual baseline

- Product contract: `docs/DESIGN.md`, `webapp-prototype/docs/PRD-MVP.md`, `webapp-prototype/docs/ARCHITECTURE.md`
- ERP concepts: `webapp-prototype/docs/2026-08-03-recipe-variants-design.md`
- Approved visual baseline at 1440px: `webapp-prototype/preview-branch-menu.png`, `preview-desktop.png`, `preview-print-center.png`
- Supporting pattern: `preview-food-cost-knowledge.png`
- Current behavior: React routes and tests in `src/app`, `src/features`, and `tests`

## Product structure

### Persistent navigation

Desktop uses a 256px left sidebar with the NNTN Cookbook identity, grouped task navigation, current-page marker, and a compact data-export utility. Mobile uses a top bar and modal drawer with the same ordering and labels.

Primary routes:

1. `/home` ภาพรวม
2. `/recipes` สูตรอาหาร
3. `/recipes?kind=prepared_recipe` สูตรเตรียม
4. `/recipes?mode=work` ใบงานครัว
5. `/print` ศูนย์พิมพ์
6. `/branches` สาขาและเมนู
7. `/knowledge` Measurement Knowledge
8. `/settings` ตั้งค่า

`/` redirects to `/home`. Existing recipe, editor, Work and Print URLs remain valid.

### Role Center home

The home page is an operational launch surface, not a KPI dashboard. It contains:

- a direct title and short explanation;
- high-priority actions for opening recipes, kitchen work, Print Center, and recipe management;
- a compact inventory summary derived from the current document: total recipes, sellable menus, prepared/sub recipes, ready and waiting;
- two work lists: recipe work and operations/configuration;
- no fabricated activity, charts, percentages, trends, dates, or staff metrics.

### Standard page templates

- Library: page header, search-first toolbar, filter disclosure, view switch, readable data list.
- Detail: title/action header, facts strip, ingredients table, method sequence, notes and dependencies.
- Editor: title/action header, one-column form sections, standard ingredient rows, sticky save action.
- Work: operational title, stage control, document stack, no cost-basis leakage.
- Print: selector sidebar/drawer, output configuration, preview canvas, sticky print action.
- Branch/Knowledge/Settings: complete page shell and honest empty state; no fake data and no live backend.

## Visual system

- Main ink `#17211a`, green `#173d20`, green active `#20522c`, brass `#c9962c`.
- Cool canvas near `#f2f5f2`, white surfaces, ivory only for compact highlighted actions.
- Serif display fallback for page/recipe titles; Thai-capable system sans for interface text.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64px.
- Radius: 4, 8, 16px. Use borders sparingly and a single restrained elevation system.
- No nested cards, decorative metrics, side stripes, gradient text, glass blur, tiny labels, repeated eyebrows, or fake dashboards.

## Responsive behavior

- 1440px: persistent sidebar, spacious main workspace, Print two-pane layout.
- 1280px notebook: same sidebar with tighter content width.
- Below 900px: sidebar becomes drawer; header actions wrap without horizontal overflow.
- Around 393px: one-column content, full-width controls, minimum 44px hit target, tables become readable stacked rows where already supported.

## Safety and non-goals

- Do not mutate V4, real V5, real V6, Stock V1/V2, auth, Supabase, production, deployment, MAW, or CROO.
- Do not redesign print sheets that already passed A5/A4 gates; redesign only the Print Center workspace around the preview.
- Do not add a real Food Cost engine, branch backend, fake notifications, fake analytics, or new dependencies.
- Do not expose internal terms such as schema, provenance, blocker, candidate, V5, or V6 in normal product UI.

## Acceptance

1. `/` opens the Role Center and all existing deep links continue to work.
2. Desktop has a persistent sidebar; mobile has an accessible drawer.
3. All primary routes share the same visual grammar and page hierarchy.
4. Home counts are derived from the current document and fail closed while data is loading.
5. Recipe Library, Detail, Editor, Work, and Print behavior remains covered by existing tests.
6. Branch, Knowledge, and Settings pages contain no invented business data.
7. No horizontal overflow at 393px, 1280px, and 1440px.
8. Unit, lint, typecheck, build, browser print/export, and E2E gates remain green or any environment-only browser gap is reported explicitly.
9. Static design audit checks the Impeccable anti-slop rules; final visual comparison uses the approved mock files.

