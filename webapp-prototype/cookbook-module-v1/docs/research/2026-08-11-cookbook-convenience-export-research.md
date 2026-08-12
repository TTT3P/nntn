# Cookbook Convenience and Export Research

Date: 2026-08-11
Scope: product behavior and official reference research; no implementation

## Result

The first release should make the main work faster and clearer: search, filter, open, print, share, and export. It should not add browser capabilities merely because they exist.

## V1 recommendation

1. Library search with a compact filter disclosure, removable filter chips, and shareable URL state.
2. Print Center sidebar with expandable recipe categories, a selected set, and a preview pane.
3. Explicit `กำลังบันทึก`, `บันทึกแล้ว`, `กำลังสร้างใบพิมพ์`, and recoverable error states that preserve typed work.
4. `ดาวน์โหลดข้อมูลสูตร (.json)` as the exact structured backup/export.
5. `ดาวน์โหลดรายการสูตร (.csv)` as one derived table for Excel or Google Sheets.
6. `คัดลอกลิงก์สูตร` as the universal share action; Web Share may enhance it on supported iPhones.
7. Small motion only for drawer, disclosure, selection, and preview transitions, with reduced-motion support.

## JSON and CSV in plain Thai

- JSON is the whole structured recipe file. It can preserve recipes, ingredient lines, steps, components, evidence, revision metadata, and relationships. It is the correct first backup/export format.
- CSV is one flat table. It is convenient for review in Excel or Google Sheets, but it cannot preserve a recipe graph or nested steps without splitting knowledge across several files.

The first tracer bullet should export one exact JSON document and one recipe-list CSV. Ingredient-line CSV waits until the Ingredient Master identity policy is approved.

## V2 or later

- import/restore with schema, version, and SHA validation;
- revision comparison and conflict recovery;
- saved views after identity and persistence exist;
- ingredient-line and cost-observation CSVs after their contracts are stable.

Do not add notification permission, geolocation, or WebSocket infrastructure until a real background or location-dependent workflow exists. They currently increase attack surface and operating complexity without helping the core kitchen task.

## Interaction and accessibility contract

- Errors remain visible, explain the recovery action, and do not erase pending input.
- Success uses a non-disruptive status region; critical errors use an alert without stealing focus.
- Drawer/dialog focus returns to the control that opened it.
- Animation uses opacity/transform, communicates state change, and respects `prefers-reduced-motion`.
- Download UI shows the filename, revision/SHA when available, and whether generation started or failed. Download never mutates the current Cookbook document.

## Devbook contract applied

- Plain text supports durable, inspectable JSON and CSV.
- ETC and DRY require one export generator, one CSV escaping policy, and one save/error state model.
- Small-step feedback supports explicit progress and retry rather than transient decorative toast messages.
- Defensive programming keeps restore/import out of V1 and validates before any later write.
- A tracer bullet proves `open recipe -> print -> exact JSON -> recipe-list CSV` before expanding the export surface.
- Delight means reduced friction and clear feedback, not animation or permission prompts for their own sake.

## Official references

- [RFC 8259 — JSON](https://www.rfc-editor.org/info/rfc8259/)
- [RFC 4180 — CSV](https://datatracker.ietf.org/doc/rfc4180/)
- [Odoo search, filters, group and favorites](https://www.odoo.com/documentation/18.0/applications/essentials/search.html)
- [Odoo import and export data](https://www.odoo.com/documentation/17.0/applications/essentials/export_import_data.html)
- [Mealie features](https://docs.mealie.io/documentation/getting-started/features/)
- [Mealie backup and restore](https://docs.mealie.io/documentation/getting-started/usage/backups-and-restoring/)
- [WAI-ARIA alert pattern](https://www.w3.org/WAI/ARIA/apg/patterns/alert/)
- [WAI-ARIA modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- [MDN Clipboard API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API)
- [MDN Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API)
