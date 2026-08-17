# Origin scan visual review — 2026-08-14

## Scope and boundary

This is an evidence ledger, not a Recipe/V6 import and not an approval record.
It records a manual visual comparison of the 21 PDF sources represented in
`scan-ocr-candidates.json` (23 pages total). Raw source wording and units are
retained. No unit conversion, ingredient identity inference, database write,
V6 mutation, or recipe assignment was performed.

The review used one-page-at-a-time embedded-image extraction with
`pdfimages -f N -l N -all`. It did not rerun OCR, rasterize every page, start
the dev server, or hold multiple source pages in memory. This is the preferred
low-RAM review path for the remaining owner decisions.

Input OCR candidate artifact SHA-256:
`c8a676f64335539528ec83e4a23a438c3b4e7a97d011387fbe19740220ed25e0`.

## Page review result

All 23/23 pages were visually opened and compared with their OCR candidates.
OCR remains candidate text only: spelling recovered by visual inspection does
not convert a page into an approved recipe.

| # | Source | Pages | Visual result |
|---:|---|---:|---|
| 1 | `source-06a970de09753ce9aa15` — ข้าวผัดเนื้อพิคานย่า | 1 | Printed values and method legible; no page-level ambiguity found. |
| 2 | `source-1bad03be7fb71e6bdd4d` — ข้าวเนื้อแม็กกี้ไข่ดาว | 1 | Printed values and method legible; retain source term `เบนลี่`. |
| 3 | `source-29defbb4420d174b25be` — ข้าวเนื้อตุ๋นรวนกระเทียม | 1 | Printed values and method legible. |
| 4 | `source-346fc1c6e4b841021aca` — SRCP-ผงข้าวผัด | 1 | Printed batch legible: 10/20/20/40/60 กรัม in source order. |
| 5 | `source-363a63fb3d0f9ccdde64` — SRCP ซอสกระเพรา | 2 | Pages are duplicate views of the same marked-up formula. Owner resolved the overwritten values below. |
| 6 | `source-57cf27c73d7d7bf623d6` — SRCP น้ำจิ้มเนื้อสะเต๊ะ รอคัด | 2 | Two distinct formulas, both legible. Owner selected page 1; page 2 remains lineage evidence. |
| 7 | `source-58e7680190e488415295` — เนื้อสะเต๊ะ | 1 | Printed marinade and อาจาด values legible. |
| 8 | `source-5efada064023e9d496d0` — SRCP ผัดผัก (ข้าวหน้าเนื้อยากินิกุ) | 1 | Printed values and method legible. |
| 9 | `source-6eacc3c068d16786914b` — ข้าวน้ำตกเสือแซ่บ | 1 | Printed ingredient list legible. |
| 10 | `source-75353d554dc217365396` — ข้าวขยำเนื้อแดดเดียว | 1 | PDF has internal lime-unit conflict; separate kitchen-handwriting origin resolves service quantity to 1 ช้อนชา. |
| 11 | `source-7b1fc407de8b80e3e58f` — ซุปไข่สดชื่น | 1 | Printed values legible; chilli is an explicit heat-level rule: 0 / +1 / +2. |
| 12 | `source-85e0dbf6972c05b37860` — ข้าวเนื้อตุ๋นคั่วพริกเกลือ | 1 | Printed seasoning batch and service values legible. |
| 13 | `source-af62ef77ec2c8a2f7adf` — SRCP ซอสอเนกประสงค์ | 1 | Printed ingredients, method, 0–5°C storage, and approximately one-month life legible. |
| 14 | `source-b6a1f96581daaee35a30` — SRCP ไส้เกี๊ยว | 1 | Printed ingredients, method, and storage text legible. |
| 15 | `source-bae817cb56b20441b721` — น้ำพริกข่า | 1 | Printed formula plus handwritten scale-up values legible. |
| 16 | `source-c2e0a8b69d38d7b4a43d` — ข้าวคลุกกระเพราเนื้อพิคานย่า | 1 | Printed page title is `ข้าวผัดซอสกะเพรา`; meat is described in preparation/serving but has no quantity on this page. |
| 17 | `source-ca47c0d38cba10a9504d` — ข้าวกระเพราเนื้อ | 1 | Three service variants legible; the page does not state a meat quantity. |
| 18 | `source-d749983df75cda601473` — ข้าวหน้าเนื้อกิวด้ง | 1 | Owner confirmed `ขิงไทย 2 กรัม` for stir-fry and `ขิงดองแดง 20 กรัม` as garnish/side. |
| 19 | `source-e5a48a8c0cfc2c0d33ed` — SRCP ซอสกระเพรา (เผ็ดน้อย) | 1 | Handwritten finals legible: ซีอิ๊วหวาน 30 กรัม and รสดี 15 กรัม. |
| 20 | `source-ea74aac9f7cea4bd3fdd` — SRCP น้ำจิ้มเกี๊ยว | 1 | Printed values and method legible. |
| 21 | `source-ff4a7874d4a1f8ada807` — ข้าวหน้าเนื้อยากินิกุ | 1 | Both printed sauce blocks legible. Missing printed chilli/garlic quantities in the lower seafood sauce are present in the separate kitchen-handwriting origin. |

## Exact marked-up evidence

### SRCP ซอสกระเพรา (`source-363a63fb3d0f9ccdde64`)

Legible handwritten final values:

- พริกแห้ง: 35 กรัม (printed 40);
- น้ำมันพืช: 50 กรัม (printed 60);
- ซอสหอย: 80 กรัม (printed 100);
- ซีอิ๊วหวาน: 25 กรัม after crossed intermediate values (printed 40);
- น้ำเปล่า: 300 กรัม (printed 250);
- รสดี: 15 กรัม (printed 20).

The handwritten marks beside น้ำปลา (printed 40 กรัม) and ซีอิ๊วขาว
(printed 40 กรัม) contain crossed/overwritten numerals with no unambiguous
final value. They must not be guessed from the mild formula or database.

### น้ำจิ้มเนื้อสะเต๊ะ รอคัด (`source-57cf27c73d7d7bf623d6`)

| Ingredient | Page 1 | Page 2 |
|---|---:|---:|
| ถั่วลิสง | 80 กรัม | 40 กรัม |
| ถั่วทอง | 50 กรัม | 20 กรัม |
| หอมแดงปอกเปลือก | 160 กรัม | 80 กรัม |
| กระเทียม | 60 กรัม | 30 กรัม |
| น้ำตาล | 120 กรัม | 70 กรัม |
| น้ำเปล่า | 500 กรัม | 400 กรัม |
| กะทิ | 150 กรัม | 60 กรัม |
| เกลือ | 5 กรัม | 7 กรัม |
| พริกแกง | 300 กรัม | 150 กรัม |
| ผงชูรส | 5 กรัม | 5 กรัม |

The two pages are not an exact scale transform, so the system must not infer
that one is merely a half batch.

### น้ำพริกข่า (`source-bae817cb56b20441b721`)

Handwritten values observed beside the printed formula:

- พริกแห้ง 100 กรัม;
- กระเทียมจีน 300 กรัม;
- ข่า 500 กรัม;
- น้ำปลาร้า 5 ทัพพี;
- ผงชูรส 2 ทัพพี;
- น้ำปลาคนแบกกุ้ง 5 ทัพพี;
- น้ำตาลทราย 2 ทัพพี;
- น้ำมะขามเปียก 5 ทัพพี.

These remain raw source values. No spoon/gram conversion is implied.

## Conflicts already resolved by separate origin evidence

- ข้าวขยำเนื้อแดดเดียว: the PDF ingredient list says น้ำมะนาว 1 ช้อนโต๊ะ,
  while its method says 1 ช้อนชา. The separate kitchen-handwriting origin
  records the service quantity as 1 ช้อนชา. Preserve both PDF readings in
  lineage and use the handwriting value only after its page-level review is
  accepted.
- น้ำจิ้มซีฟู้ด on the ข้าวหน้าเนื้อยากินิกุ page omits quantities for
  พริกแดงจินดา, พริกเขียวจินดา, and กระเทียมจีน. The separate handwriting
  origin supplies 160 กรัม, 160 กรัม, and 250 กรัม respectively. This is an
  origin-to-origin completion, not a database backfill.

## Owner decisions — 2026-08-14

The owner resolved all three visual-review questions in the same session:

1. **SRCP ซอสกระเพรา**
   - น้ำปลา: retain 40 กรัม;
   - ซีอิ๊วขาว: retain 40 กรัม;
   - ซีอิ๊วหวาน: use the legible handwritten final 25 กรัม.
2. **น้ำจิ้มเนื้อสะเต๊ะ รอคัด**
   - page 1 is the selected formula;
   - page 2 remains losing source evidence and must not be silently deleted.
3. **ข้าวหน้าเนื้อกิวด้ง**
   - ขิงไทย 2 กรัม is an ingredient used in the stir-fry;
   - ขิงดองแดง 20 กรัม is a separate garnish/side.

These are owner-confirmed evidence decisions, not authorization to mutate V6
or the database. The losing values and original page conflicts remain in
lineage.

## Owner recipe-supersession decision — 2026-08-15

The owner confirmed that `RCP-011 ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น` no longer
uses its old per-serving fish-sauce, sugar, dark-soy, and MSG lines as four
independent seasonings. The current kitchen process combines those seasonings
as the separate 30-serving prepared recipe already cataloged as
`SRCP-020 เครื่องปรุงข้าวเนื้อสับคั่วน้ำปลา (30 เสิร์ฟ)`.

The owner further confirmed the current operating yield and usage: one
`SRCP-020` batch produces 30 servings, and `RCP-011` uses 2 teaspoons
(`10 ml`) per serving.

For the same menu, the owner confirmed that each serving uses `ไข่ไก่ 2 ฟอง`
specifically to make the soft scrambled egg (`ไข่ข้น`), not as a fried egg or
side item.

The owner also approved the exact current batch formula on 2026-08-15:

- fish sauce 150 grams;
- white granulated sugar 60 grams;
- dark soy sauce 30 grams;
- MSG 120 grams;
- add water until the final combined volume reaches exactly 300 ml.

This is an owner-approved updated prepared-recipe formula. The source record
must retain that it supersedes the old four direct per-serving seasoning
lines; approval of this evidence does not authorize a V6 or database write.

Therefore the handwriting annotations against the old `RCP-011` sugar, MSG,
and fish-sauce lines remain superseded lineage evidence. They must not be
published as current direct menu-line edits or used to derive a universal
gram-to-spoon conversion.

## Owner method update — RCP-026 / RCP-011 — 2026-08-15

The owner clarified that `ไข่ข้น` is its own recipe component (`RCP-026`), and
`RCP-011 ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น` consumes one portion of that component.
The current owner-provided operating formula for one portion of `RCP-026` is:

- chicken eggs: 2 eggs;
- RosDee concentrated noodle seasoning (`รสดีก๋วยเตี๋ยวเข้มข้น`): 1/2
  teaspoon at the station, with 2 grams retained for Food Cost/control;
- cooking oil: 1/2 tablespoon.

This current owner statement supersedes the older conflicting 1-gram and
2.5-gram RosDee evidence. The owner subsequently confirmed the exact ingredient
identity as `รสดีก๋วยเตี๋ยวเข้มข้น`; use 2 grams per portion. This is an owner
selection, not an identity inferred from the framework or legacy database.

The owner's rough kitchen notes were normalized into the following sequence
without adding missing quantities:

### A. Make the soft scrambled egg (`RCP-026`)

1. Crack 2 eggs into a container, add 1/2 teaspoon of RosDee concentrated
   noodle seasoning, and mix.
2. Heat a pan over low heat and add 1/2 tablespoon of cooking oil.
3. Pour in the egg. Use a fork to stir and gather the cooked egg together as it
   sets.
4. When the egg reaches the required doneness, turn off the heat and place it
   on the plain rice.

### B. Make the fish-sauce minced beef (`RCP-011`)

1. Heat the pan. Add 1 teaspoon of blended garlic (`กระเทียมปั่น`), fry until
   cooked and brown, then remove it and set it aside.
2. Add the minced beef and stir-fry until cooked.
3. Return the reserved garlic to the pan and stir it through the beef.
4. Add the approved `SRCP-020` seasoning mix and stir-fry until evenly coated.
5. Add 1/2 teaspoon of red bird's-eye chili (`พริกแดงจินดา`) and 1/2 teaspoon
   of green bird's-eye chili (`พริกเขียวจินดา`), stir-fry until combined, then
   finish the dish.

The owner explicitly confirmed that the garlic entering the pan is blended
garlic (`กระเทียมปั่น`), not prepared `SRCP-005 กระเทียมเจียว`. The legacy
prepared-garlic component is therefore losing lineage evidence for this menu;
its old 5-gram quantity must not be silently transferred to the replacement
ingredient. The owner approved `1 ช้อนชา` of blended garlic per serving as the
station-facing measure. No gram equivalent is inferred. The owner also
confirmed that the rough phrase `พริกผัด` refers to the two direct ingredients
`พริกแดงจินดา` and `พริกเขียวจินดา`, not a separate prepared-chili recipe. The
origin candidates retain 2.5 grams of each for Food Cost evidence; the
owner-approved station-facing measures are 1/2 teaspoon of each chili, or 1
teaspoon combined per serving. This is an operational serving instruction, not
a universal assertion that 2.5 grams always equals 1/2 teaspoon.

## Owner reopening — RCP-029 beef stock — 2026-08-15

The owner reopened `RCP-029 น้ำสต๊อกเนื้อ (Beef Stock)` while reviewing
`RCP-027` and corrected the product identity. The current product is **ซุปรส
เนื้อ ตราคนอร์ 1.5 กิโลกรัม / KNORR Beef Flavoured Broth-Base 1.5 kg**, the
food-service tub priced in the 400-baht range, not RosDee and not a retail stock
cube. The official product identifiers are product code `68556265` and CU
`8850144068105`.

The owner approved the restaurant's full-flavoured preparation ratio:

- KNORR Beef Flavoured Broth-Base: 1 heaped tablespoon (`1 ช้อนโต๊ะพูน ๆ`),
  product-specific operating weight 20 grams;
- boiling water: 1 litre;
- dissolve to produce the prepared beef stock.

The 20-gram equivalence applies only to this product and this approved heaped
spoon instruction; it is not a universal tablespoon conversion. This matches
the manufacturer's full-flavoured 20-grams-per-litre preparation rather than
the 15-grams-per-litre mild preparation.

The service usage is final: `RCP-027 ข้าวน้ำตกเสือแซ่บ` uses 4 tablespoons of
prepared beef stock per serving. This is 60 ml for Food Cost/batch validation;
the cook-facing SOP must show 4 tablespoons. The losing 45 ml method text stays
in lineage and must not override the owner-confirmed serving measure.

## Owner ingredient replacement — RCP-027 — 2026-08-15

For `RCP-027 ข้าวน้ำตกเสือแซ่บ`, the owner confirmed the kitchen-handwriting
amendment replacing `หอมแขก 10 กรัม` with `หอมแดง 1 หัว`. Preserve the source
unit exactly as `1 หัว`; no gram conversion is approved or implied.

The owner also approved the remaining station-facing measures:

- `ผงลาบรสดี 1 ช้อนชา`;
- `น้ำปลา 1 ช้อนชา`;
- `ผงชูรส 1/2 ช้อนชา`;
- `RCP-020 น้ำยำ 1 ช้อนชา`;
- `น้ำมะนาวสด 1 ช้อนชา`;
- prepared beef stock 4 tablespoons.

## Owner prepared-recipe relationships — RCP-039 — 2026-08-15

The owner confirmed that the current `RCP-039 ข้าวเนื้อแม็กกี้ไข่ดาว`
operation uses two distinct prepared recipes at different stages:

- `RCP-035 เนื้อแม็กกี้ (หมัก)` prepares the beef. Its current source formula
  is beef 1,000 grams, Maggi green-cap sauce 10 ml, and Bentley powder 1
  tablespoon; `RCP-039` uses 75 grams of the marinated beef per serving.
- `SRCP-021 ซอสข้าวเนื้อแม็กกี้ (30 เสิร์ฟ)` is the finishing sauce. One batch
  yields 600 ml / 30 servings, and `RCP-039` uses 20 ml (1 tablespoon + 1
  teaspoon) after frying the beef, over very low heat.

The owner clarified the presentation boundary: Kitchen Work/SOP must show the
operational measure `1 ช้อนโต๊ะ + 1 ช้อนชา` per serving. The equivalent
`20 ml` is retained for Food Cost, batch control, and validation; it is not the
primary instruction shown to the cook.

## Owner measurement policy — preparation versus service — 2026-08-15

The owner confirmed the normal kitchen operating split:

- batch preparation, marination, and advance prep normally use weighed or
  measured quantities (`กรัม`, `ml`, and other exact source units);
- live service, frying, and wok cooking normally instruct the cook with the
  actual utensils used at the station (`ช้อนโต๊ะ`, `ช้อนชา`, and explicit
  combinations such as `1 ช้อนโต๊ะ + 1 ช้อนชา`);
- the exact mass/volume equivalent remains available behind the operational
  instruction for Food Cost, yield control, and validation.

This is a presentation and work-stage policy, not a universal conversion
table. Spoon equivalents may be used only when the exact recipe/ingredient
evidence supplies them; density or gram-to-volume values must not be inferred
across ingredients.

## Owner yield decision — SRCP-019 — 2026-08-15

The owner confirmed that one preparation run of `SRCP-019 เนื้อตุ๋น (ราดข้าว)`
produces five packed serving portions. The operational yield is therefore
`5 ถุง / 5 เสิร์ฟ`; `RCP-071 ข้าวหน้าเนื้อตุ๋น` uses one packed portion per
serving. This confirms the owner DOCX statement that 375 grams of braised beef
is prepared for five servings; it does not invent a final total gram yield for
the sauce and solids combined.

For the same five-serving preparation, the owner selected the handwriting
value `ผงชูรส 1 ช้อนโต๊ะ`. This supersedes the conflicting owner-DOCX value of
`1 ช้อนชา`; retain the DOCX value only as losing lineage evidence. Because this
is a batch preparation, any future back-end gram equivalent must come from
ingredient-specific evidence or a real weighing, not a generic spoon
conversion.

The owner also resolved the starch slurry for the same five-serving batch:

- Hong Kong tapioca starch (`แป้งมันฮ่องกง`): 1 tablespoon;
- cornstarch (`แป้งข้าวโพด`): 1 tablespoon;
- water: 120 ml.

Mix both starches with the 120 ml water before gradually adding the slurry to
the boiling pot while stirring continuously. This replaces the ambiguous
evidence that could be read as 2 tablespoons of each or 2 tablespoons of only
cornstarch.

The seasoning written as `ผงมักกี้ Seasoning` is not a powder and is not the
Thai green-cap sauce. The owner identified it as the Hong Kong-market liquid
`MAGGI® Seasoning` (`美極®鮮醬油`). Use 1 tablespoon in the five-serving batch
and keep it as a distinct Ingredient Master identity from Thai MAGGI products.

The owner confirmed the liquid base for this five-serving preparation despite
its large ratio relative to the meat:

- broth retained from the rice-cooker braise (`น้ำซุปจากหม้อหุงข้าว`): 1 litre;
- water: 1 litre;
- braised beef: 375 grams.

The two litres are intentional source quantities and must not be reduced by a
framework-derived yield assumption.

Before the second-stage braise, cut the prepared braised beef into pieces of
approximately 10 grams each. The owner confirmed this current portioning target
for the five-serving preparation.

The owner approved the complete production sequence:

1. Cut 375 grams of prepared braised beef into approximately 10-gram pieces.
2. Add 1 litre of retained rice-cooker broth and 1 litre of water to the pot.
3. Add the beef and continue braising for 45 minutes.
4. Add 1 tablespoon each of Amoy light soy sauce, Hong Kong MAGGI Seasoning,
   unrefined sugar, and MSG; stir to combine.
5. Raise the heat until boiling, then add 1 tablespoon of Chinese cooking wine.
6. Mix 1 tablespoon Hong Kong tapioca starch and 1 tablespoon cornstarch with
   120 ml water.
7. While the pot is boiling, gradually add the slurry and stir continuously.
8. Once thickened, reduce to medium-low heat and braise for another 5 minutes.
9. Divide into 5 bags / 5 serving portions.

This sequence is owner-approved as a whole; the rough handwriting and DOCX
fragments remain lineage rather than competing executable methods.

The owner clarified the channel-specific service boundary for `RCP-071`:

- delivery: place the beef on the rice and pack the braising liquid separately
  in a sauce cup;
- dine-in/front-of-house: place the beef on the rice and pour the braising
  liquid directly over the rice.

Both presentations retain the coriander garnish and seafood dipping sauce.
Do not collapse the delivery and dine-in liquid presentation into one generic
instruction.

Reheating also varies by operating location:

- branch/store: open the prepared bag and empty it into the braising/stew pot
  (`หม้อตุ๋น`) for reheating/holding before service;
- central kitchen: reheat one prepared bag/portion in the microwave on high for
  2 minutes.

The legacy wording that instructs every service path to microwave the bag is
not current; the two-minute microwave instruction applies only at the central
kitchen.

## Owner service-measure decision — RCP-018 — 2026-08-15

For `RCP-018 เนื้อตุ๋นรวนกระเทียม`, the owner approved the station-facing SOP
measures supplied by the handwriting evidence:

- `กระเทียมปั่น 1 ช้อนโต๊ะ` for wok cooking (owner correction; not `กระเทียมป่น`);
- `น้ำมันพืช 1 ช้อนโต๊ะ` for wok cooking;
- `กระเทียมเจียว 1/2 ช้อนชา` for garnish/service.

Kitchen Work/SOP must present these spoon measures. The equivalent 15 grams,
15 ml, and 3 grams remain behind the operational text for Food Cost and recipe
validation only.

## Owner service-measure decision — RCP-070 — 2026-08-15

For `RCP-070 เนื้อตุ๋นคั่วพริกเกลือ`, the owner approved the station-facing
SOP measures with one ingredient-name correction:

- `พริกแดงจินดา 1 ช้อนชา`;
- `ต้นหอมซอย 1 ช้อนชา`;
- `กระเทียมปั่น 1 ช้อนชา` — not `กระเทียมป่น`;
- `SRCP-018 ผงคั่วพริกเกลือ 1 ช้อนโต๊ะ`.

The source mass/volume equivalents remain Food Cost and validation evidence;
the cook-facing instruction uses the spoon measures above.

The old direct per-serving oyster-sauce, Maggi, sugar, and MSG annotations are
superseded lineage evidence. They must not be published as current direct menu
lines or treated as a universal spoon-conversion table.

The owner also approved the cleaned second operational step for `RCP-039` as
`นำเนื้อที่ทอดไว้ใส่กระทะ`. The illegible crossed-out words remain raw lineage
evidence and are not reconstructed. The next step adds `SRCP-021` and tosses
the beef over very low heat.
