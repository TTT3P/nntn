# Origin source identity review — 2026-08-14

## Boundary

This ledger records owner-confirmed source-section → catalog-code relationships
for eight owner DOCX files. The exact machine-readable decisions are pinned in
`src/migration/cookbookOrigin/owner-decisions/2026-08-14-source-identities.json`.
It does not infer ingredient identity, approve quantities, convert units,
mutate V6, or write to the database.

The relationships come only from exact source headings, owner-confirmed
section boundaries, and the immutable 85-code catalog. The pipeline validates
the pinned source SHA and boundary locators before accepting all 64 section
decisions; drift fails closed.

## Direct owner-confirmed sections

### `source-02836e13da15b06087d3`

`true-originals/_inbox/สูตรอาหาร ครัวเนื้อในตำนาน.docx`

| Source locator | Source heading | Proposed catalog code(s) | State |
|---|---|---|---|
| `paragraph:1` | ข้าวผัดเนื้อพิคานย่า | `RCP-022` | owner-confirmed identity |
| `paragraph:54` | ซอสกะเพรา | `SRCP-009` ซอสกะเพรา (เผ็ดปกติ) | owner-confirmed identity |
| `paragraph:96` | ผงข้าวผัด | `RCP-016` | owner-confirmed identity |
| `paragraph:111` | เนื้อตุ๋นรวนกระเทียม | `RCP-018` | owner-confirmed identity |
| `paragraph:126` | ข้าวคลุกกะเพราเนื้อพิคานย่า | `RCP-023` | owner-confirmed identity |
| `paragraph:147` | น้ำจิ้มเกี๊ยว | `RCP-024A` | owner-confirmed identity |
| `paragraph:178` | ซอสอเนกประสงค์ | `RCP-015` | owner-confirmed identity |
| `paragraph:193` | กิวด้ง (ข้าวหน้าเนื้อ) | `RCP-019` | owner-confirmed identity |
| `paragraph:228` | ข้าวขยำเนื้อแดดเดียว | `RCP-021` | owner-confirmed identity |
| `paragraph:239` | ส่วนผสมน้ำยำ | `RCP-020` | owner-confirmed identity |
| `paragraph:265` | ซอสกะเพรา (เผ็ดน้อย) | `SRCP-008` | owner-confirmed identity |
| `paragraph:300` | ซุปไข่สดชื่น | `RCP-025` | owner-confirmed identity |
| `paragraph:437` | น้ำเก๊กฮวย | `RCP-030` น้ำเก็กฮวย | owner-confirmed identity; spelling differs |
| `paragraph:450` | น้ำกระเจี๊ยบ | `RCP-031` | owner-confirmed identity |
| `paragraph:464` | น้ำตะไคร้ | `RCP-032` | owner-confirmed identity |
| `paragraph:476` | น้ำมะตูม | `RCP-033` | owner-confirmed identity |
| `paragraph:493` | พริกน้ำปลา | `RCP-014` | owner-confirmed identity |

Mirror `[GLASS]` codes are intentionally excluded. A base section must not be
copied to `RCP-022-M`, `RCP-023-M`, or other mirrors without a separate mirror
policy decision.

### `source-314773d2752a4c16c55f`

`true-originals/_inbox/เนื้อตุ๋นคั่วพริกเกลือ.docx`

| Source locator | Source heading | Proposed catalog code | State |
|---|---|---|---|
| `paragraph:3` | ผงคั่วพริกเกลือ | `SRCP-018` | owner-confirmed identity |
| `paragraph:12` | วิธีการทำเนื้อตุ๋นคั่วพริกเกลือ | `RCP-070` | owner-confirmed identity |

### `source-4f9c3050723f7f7da789`

`true-originals/_inbox/ข้าวหน้าเนื้อยากินิกุ.docx`

| Source locator | Source heading | Proposed catalog code | State |
|---|---|---|---|
| `paragraph:3` | ซอสยากินิกุ | `SRCP-014` | owner-confirmed identity |
| `paragraph:28` | น้ำจิ้มซีฟู๊ด | `SRCP-016` | owner-confirmed identity |
| `paragraph:46` | วิธีการทำผัดผักและจัดเสิร์ฟ | `SRCP-015` | owner-confirmed identity |
| `paragraph:60` | วิธีการทำข้าวหน้าเนื้อยากินิกุ | `RCP-069` | owner-confirmed identity |

### `source-d453caf88ded24b1e6e2`

`true-originals/_inbox/ข้าวขยำเนื้อแดดเดียว.docx`

| Source locator | Source heading | Proposed catalog code | State |
|---|---|---|---|
| `paragraph:1` | ข้าวขยำเนื้อแดดเดียว | `RCP-021` | owner-confirmed identity |
| `paragraph:13` | ส่วนผสมน้ำยำ | `RCP-020` | owner-confirmed identity |

### `source-da5b7ef6124b4b21b889`

`true-originals/_inbox/ข้าวหน้าเนื้อตุ๋น.docx`

The file title proposes `RCP-071`, while paragraphs 3–23 describe the
five-serving prepared component that the catalog calls `SRCP-019 เนื้อตุ๋น
(ราดข้าว)`. Proposed split:

| Source locator | Proposed catalog code | State |
|---|---|---|
| `paragraph:3`–`paragraph:23` | `SRCP-019` | owner-confirmed identity |
| `paragraph:24`–`paragraph:26` | `RCP-071` | owner-confirmed identity |

## Owner-confirmed compound section scopes

### Generic กะเพรา SOP in the master DOCX

The section at `source-02836e13da15b06087d3:paragraph:72` contains shared
methods for three protein classes, but the catalog separates rice menus and
side-dish menus:

| Source subsection | Potential rice-menu codes | Potential side-dish code |
|---|---|---|
| เนื้อบด (`paragraph:80`) | `RCP-017A` | `RCP-052` |
| เนื้อสดหมักนุ่ม (`paragraph:85`) | `RCP-017B` | `RCP-054` |
| เนื้อตุ๋น (`paragraph:75`) | `RCP-017C`, `RCP-017D` | `RCP-053` |

The owner confirmed minced → `RCP-017A` + `RCP-052`, marinated tender beef →
`RCP-017B` + `RCP-054`, and braised → `RCP-017C` + `RCP-017D` + `RCP-053`.
The source contains no เสือร้องไห้ออสเตรเลีย subsection and must not be
attached to `RCP-017E` by similarity.

### เกี๊ยว compound section

The master DOCX section beginning `paragraph:146` has both น้ำจิ้มเกี๊ยว and
ไส้เกี๊ยว. The sauce maps directly to `RCP-024A`; the filling has no standalone
catalog code. The owner later confirmed `RCP-058` as the canonical sellable menu,
`RCP-024` as its legacy identity, and a single candidate prepared component for
the filling. The approved filling batch and per-order assembly now live in
`owner-2026-08-17-rcp-058-dumpling-system`; do not duplicate that formula into
both sellable identities. Compilation remains deferred until V6 can create the
missing prepared Recipe Master.

### เนื้อสะเต๊ะ compound section

The master DOCX section beginning `paragraph:335` contains four boundaries:

- meat marinade → owner-confirmed `RCP-037`;
- อาจาด → owner-confirmed `RCP-038`;
- น้ำจิ้มเนื้อสะเต๊ะ page-1 formula → owner-confirmed `RCP-040`;
- sellable set/serving context → owner-confirmed `RCP-041`.

The owner selected page 1 of the separate `รอคัด` scan on 2026-08-14. Page 2
remains losing evidence.

### เนื้อแม็กกี้ compound section

The master DOCX section beginning `paragraph:404` contains a 1 kg marinade and
a 75 g service portion:

- marinade → owner-confirmed `RCP-035`;
- plated menu with egg → owner-confirmed `RCP-039`.

It does not claim to be the separate 30-serving catalog preparation
`SRCP-021`; that relationship remains unproposed.

## Noodle-production sources

### `source-37008549a3d60cf69417`

`เครื่องเทศ+เครื่องปรุง-ห้ามแก้ไข.docx` contains distinct production sections:

- spice bag (ข่า/อบเชย/โป๊ยกั๊ก/พริกไทยดำ plus garlic/coriander root) →
  owner-confirmed lineage evidence for `RCP-007B`; the dated V3 block below is
  the updated formula;
- พริกน้ำส้ม → owner-confirmed `SRCP-004`;
- กระเทียมเจียว → owner-confirmed `SRCP-005`;
- พริกผัด → owner-confirmed `SRCP-006`;
- the frying oil is mentioned operationally, but a complete standalone
  `SRCP-007 น้ำมันกระเทียมเจียว` yield formula is not explicit.

### `source-49beb2cffb9f4a29830a`

`สูตรก๋วยเตี๋ยววัดหนัง-ห้ามแก้ไข.docx` contains pot production, meat washing,
fresh-meat marinade, seasoning, cutting, storage, and noodle cooking. Proposed
scope:

- soup/pot production → owner-confirmed `RCP-002` lineage evidence;
- fresh marinated beef → owner-confirmed `RCP-003` current candidate;
- second-round seasoning → owner-confirmed `SRCP-017` lineage evidence behind
  the dated V3 file;
- no direct mapping to sellable `RCP-043`–`RCP-048` until portion composition
  is supplied.

### `source-856c9313cb8a5e8eba40`

`ซุปก๋วยเตี๋ยว V3.docx` states `อัพเดท 4 สิงหาคม 2569` and has four explicit
blocks:

- สูตรผสมซอสลับ → owner-confirmed `SRCP-001V2` current candidate;
- วิธีปรุงซุป → owner-confirmed `RCP-002` current candidate;
- ชุดเครื่องเทศ → owner-confirmed `RCP-007B` current candidate; its values
  match the 70g legacy row set exactly while the current soup uses `RCP-007B`;
- ชุดปรุงรอบ 2 → owner-confirmed `SRCP-017` current candidate.

The owner confirmed that this dated V3 quantity sheet is the current quantity
authority over the two older noodle DOCX files; the older files remain
method/lineage evidence.

## Owner spice identity decision — 2026-08-15

The owner clarified that the dated V3 spice block is the updated formula.
Exact values in that block match `RCP-007B กระปุกเครื่องเทศ [70g]`, and the
current 50-litre soup formula consumes `RCP-007B`. Therefore:

- `source-856c9313cb8a5e8eba40:paragraph:20`–`paragraph:31` is the current
  candidate for `RCP-007B`;
- `source-37008549a3d60cf69417:paragraph:1`–`paragraph:17` remains lineage-only
  evidence for `RCP-007B`;
- no owner DOCX identity remains unassigned;
- `RCP-007 [20g]` is not backfilled from V3 or inferred by scaling.

## Owner production relationship decision — 2026-08-15

The owner confirmed that garlic frying is one Preparation Run with two
separately used Co-products:

- `SRCP-005` — กระเทียมเจียว;
- `SRCP-007` — น้ำมันกระเทียมเจียว.

The source at `source-37008549a3d60cf69417:paragraph:31`–`paragraph:37`
describes the shared frying process, and `paragraph:43`–`paragraph:50` confirms
that the retained garlic oil is used separately in พริกผัด. The migration must
not duplicate the garlic and palm-oil inputs as two independent production
batches. Output yields and any cost allocation between the two Co-products
remain explicit later decisions; neither may be invented from the framework or
legacy database.

## Catalog items with no direct origin formula

The three catalog identities still reported as `not_found` are promotional
compositions rather than newly discovered food formulas:

- `RCP-064` เซ็ตเนื้อสะเต๊ะ ฟรีน้ำสมุนไพร;
- `RCP-065` ดีลเด็ดข้าว + ฟรีน้ำสมุนไพร (ข);
- `RCP-066` ดีลเด็ดข้าว + ฟรีน้ำสมุนไพร (ข2).

They should remain composition/offer decisions. Ingredient formulas must come
from their component recipes rather than inventing new origin quantities.
