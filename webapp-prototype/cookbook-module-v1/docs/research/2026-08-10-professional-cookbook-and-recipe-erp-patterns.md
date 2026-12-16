# วิจัยรูปแบบ Professional Cookbook, Kitchen Manual และ Recipe ERP

วันที่ค้นคว้า: 10 สิงหาคม 2026  
ประเภท: **comprehensive pattern research** — ใช้เอกสารมาตรฐาน/คู่มือผลิตภัณฑ์/คู่มือการพิมพ์ของเจ้าของแหล่งข้อมูลเป็นหลัก  
ขอบเขต: ใช้เพื่อปรับ mock Print Center v2 เท่านั้น ไม่ใช่ข้อกำหนดความปลอดภัยอาหารหรือข้อกำหนดกฎหมายไทย

## ข้อสรุปตรงไปตรงมา

Print Center ที่ดีไม่ใช่ “เลือกหน้ากระดาษแล้วพิมพ์สูตร” แต่เป็นจุดแปลง **สูตรเดียวกัน** ไปเป็นเอกสารสามงานที่ต่างกันอย่างชัดเจน:

1. **Cookbook booklet** — เอกสารอ่าน/ค้นหา/ฝึก: มีปก สารบัญ หมวด และเรื่องราวหรือภาพตามความเหมาะสม
2. **Kitchen manual หรือ station card** — เอกสารทำงาน: ทำให้คนหนึ่งทำซ้ำได้ตาม batch, yield, อุปกรณ์, ลำดับงาน และจุดตรวจที่อนุมัติแล้ว
3. **Recipe ERP / production sheet** — เอกสารวางแผน: ประกอบจาก recipe master + component, จำนวนที่จะผลิต, สถานี/ผู้รับผิดชอบ, สต็อก และวันที่

ดังนั้น NNTN ควรรักษา visual language ที่อนุมัติแล้ว (พื้นเขียวเข้ม, ตัวอักษรขาว, accent ทอง, card มุมโค้ง, แผงควบคุมซ้าย และ preview ใหญ่) แต่เปลี่ยน logic ใน mock v2 ให้เริ่มจาก **"กำลังพิมพ์เพื่ออะไร"** แล้วตามด้วย **"เลือกชุดสูตรใด"** ไม่ใช่เริ่มจากกระดาษหรือรายการ checkbox ที่แบนราบ. แบบนี้สอดคล้องกับทั้ง meez ที่แยก recipe book/recipe/sub-recipe/print และ Apicbase ที่แยก finished/semi-finished recipe, menu plan และ production plan.

## Pattern matrix แบบย่อ

| Archetype | คนใช้/จุดประสงค์ | โครงข้อมูลและ page anatomy | การนำทาง/เลือกชุด | รูปแบบส่งออกที่เหมาะ | สิ่งที่ไม่ควรปะปน |
|---|---|---|---|---|---|
| Consumer / editorial cookbook | ผู้อ่านหรือ home cook; อ่านเพลินและค้นพบเมนู | ปก → สารบัญ → chapter opener → recipe spread → tips/index/credits; ชื่ออาหาร ภาพ และเรื่องเล่าเด่นกว่าข้อมูลควบคุม | เล่ม → chapter ตามมื้อ/ฤดูกาล/อาหาร → สูตร; TOC, เลขหน้า และ index | PDF/ebook หรือเล่มพิมพ์แบบอ่านตามลำดับ | log, actual temperature, work assignment, supplier cost, status `DRAFT` ที่รบกวนการอ่าน |
| Operational kitchen manual | chef/staff ณ จุดทำงาน; ทำให้ซ้ำได้และปลอดภัย | header คงที่: ชื่อ/ID/revision/สถานี → yield/portion/time/equipment → ingredient table → numbered method → control/quality check → footer page/revision | สถานี/งาน/หมวด → สูตร; search ด้วยชื่อ/ID; one card = one job | A4 master reference, A5/half-letter station card, laminated quick card | cover/ภาพใหญ่จนบดบัง qty, เรื่องเล่ายาว, ต้นทุนหรือสูตรย่อยถูกคัดลอกซ้ำ |
| Recipe ERP / production system | culinary lead, planner, finance/operations; ทำให้ menu เป็น BOM และงานผลิต | recipe master + ingredient/component graph + yield/cost/allergen/availability; production plan แยกจากสูตร; มี owner/scope/permission | Search/filter → recipe book/category/menu/station → selected set; menu calendar → plan; dependency drill-down | single recipe, selected set/book, parent+children, daily production sheet, order/BOM | treat production plan as recipe revision, flatten component intoทุกเมนู, export ที่ลืมบอก scope/revision |

**ที่มาของ matrix:** มาตรฐาน ICN อธิบาย standardized recipe ว่าต้องทำซ้ำแล้วได้คุณภาพและ yield เดิม; Apicbase ระบุ finished/semi-finished recipe, sub-recipe และ production plan; meez ระบุ plated recipe, recipe book, sub-recipe และตัวเลือกพิมพ์; Adobe ยืนยันโครงสื่อสิ่งพิมพ์/TOC/PDF/booklet. รายละเอียดและลิงก์อยู่ท้ายรายงาน.

---

## 1) Consumer / editorial cookbook: โครงอ่านง่ายและมีบุคลิก

### Information architecture ที่พบร่วมกัน

โครงที่เป็นธรรมชาติสำหรับเล่มผู้อ่านคือ **cover → introduction/how to use → contents → chapters → recipes → back matter**. Adobe แนะนำให้จัด cookbook ตาม meal type/cuisine/occasion, ใช้ section divider และ TOC; ตัวอย่าง TOC ของ cookbook จัด Breakfast, Lunch, Dinner, Desserts, Extras & Tips พร้อม page number และช่วยด้วย icon/สีประจำ section ([Adobe Express: recipe-book guidance](https://www.adobe.com/express/discover/how-to/book/recipe/make), [Adobe Express: TOC example](https://www.adobe.com/uk/express/discover/examples/table-of-contents)).

ตัวอย่างเชิงบรรณาธิการจากผู้จัดพิมพ์:

- [Penguin Random House: *Martha: The Cookbook*](https://www.penguinrandomhouse.com/books/635861/martha-the-cookbook-by-martha-stewart/) ระบุหมวดตั้งแต่ breakfast/brunch ถึง dessert และ framing แบบ scrapbook/เรื่องราวชีวิต; เป็นหลักฐานว่า cookbook เชิงบริโภคมักเรียงเพื่อ “โอกาสกิน” ไม่ใช่ routing ของครัว.
- [Penguin Random House: *Gather Around My Table*](https://www.penguinrandomhouse.com/books/727415/gather-around-my-table-by-kay-chun/) ระบุ section ของ rice/pickles และ chapter ขนม แสดงการใช้กลุ่ม technique/side component เป็น chapter ที่อ่านได้.
- [Penguin Random House: *The A.O.C. Cookbook*](https://www.penguinrandomhouse.com/books/216433/the-aoc-cookbook-by-suzanne-goin/) อธิบาย chapter ตามฤดูกาล, note จับคู่ไวน์, anecdote ก่อนสูตร, glossary ท้ายเล่ม และภาพสีจำนวนมาก. นี่คือ **product-description evidence** ของหนังสือเชิงบรรณาธิการ ไม่ใช่มาตรฐานบังคับ.

### Page anatomy ที่ควรใช้เมื่อเลือก mode “Cookbook Booklet”

1. **ปก**: collection/volume, ชื่อเล่ม, edition/revision ที่อ่านง่าย, ช่วงวันที่ใช้ได้, ภาพ/graphic เดียวที่จำได้
2. **หน้าควบคุมเอกสาร**: owner, approved date, revision note, legend สัญลักษณ์; อยู่หลังปก ไม่แทรกทุกหน้า
3. **สารบัญ**: chapter/category + page number; เพิ่ม index recipe ID ท้ายเล่มถ้าพนักงานค้นจากรหัส
4. **chapter opener**: ชื่อหมวด, คำเกริ่นสั้น, ภาพ/สี; อย่าใส่ข้อมูลปฏิบัติการละเอียด
5. **recipe spread**: ชื่อ, yield/serves, เวลาโดยประมาณ, ingredients และ directions ที่เรียงตามลำดับใช้; ภาพ final dish เป็น optional hierarchy รองจากข้อความทำอาหาร
6. **back matter**: glossary, conversion/legend ที่อนุมัติแล้ว, index และ revision log แบบย่อ

สิ่งนี้เหมาะสำหรับ “เล่มความรู้” และใช้ visual อนุมัติของ NNTN ได้ดีที่สุด: ปกสีเขียวเข้ม + wordmark เล็กสีขาว + เส้น/วงกลมทองเป็น recognisable volume cover; ด้านในให้ใช้พื้นขาว/ครีมและ accent เขียว-ทองที่เบากว่าเพื่ออ่านได้นาน. Adobe เน้น hierarchy ที่เป็นระเบียบ, layout คงที่, white space และ TOC เพื่อการค้นหา ([Adobe Express](https://www.adobe.com/express/discover/how-to/book/recipe/make)).

### ขอบเขตสำคัญ

Consumer cookbook **ไม่ใช่** ใบงานครัว: เรื่องเล่าและภาพช่วยให้สวย แต่ทำให้ไม่เหมาะเป็น source เดียวของผลผลิต/CCP/ผู้รับผิดชอบ. อย่าบังคับใช้ page-spread ที่ภาพเด่นกับ A5 station card.

---

## 2) Operational kitchen manual: สูตรมาตรฐาน + เอกสารทำงาน

### สิ่งที่มาตรฐานยืนยัน

Institute of Child Nutrition (ICN) ให้นิยาม standardized recipe ว่าเป็นสูตรที่ทดลอง ปรับ และทดลองซ้ำจนให้คุณภาพและ yield เดิมทุกครั้ง; ส่วนพื้นฐานคือชื่อ, ingredient และปริมาณ, วิธีทำ, serving size/crediting ([ICN: Standardized Recipes](https://theicn.org/memo-may-2023/)). คู่มือ ICN ที่ละเอียดขึ้นระบุ recipe title/description, category, recipe ID, ingredients, servings/yield, weight & measure, directions, equipment, time-temperature, CCP, portioning utensil และ serving information ([ICN: *How to Read a Standardized Recipe* PDF](https://theicn.org/cicn/resources/159/basic-food-prep-skills/109844/how-to-read-a-standardized-recipe.pdf)).

คู่มือ recipe-standardization ของ ICN ยังระบุว่า recipe ควรบอก prep/cook time, final internal temperature, holding temperature, serving weight/volume และ utensil; รวมทั้งต้องคำนึงถึง capacity ของอุปกรณ์และการแบ่ง batch เมื่อเครื่องมีขนาดต่างกัน ([ICN: *Step-by-Step Recipe Standardization Guide for CACFP* PDF](https://theicn.org/resources/2539/step-by-step-recipe-standardization-guide-for-the-cacfp/127246/step-by-step-recipe-standardization-guide-for-the-cacfp.pdf)).

### Anatomy ของ A4 master recipe

**Header ที่อ่านได้ใน 2 วินาที**

`Recipe name` · `recipe ID` · `type` · `approved revision` · `effective date` · `station`  
ตามด้วย fact strip: `target yield`, `batch / portions`, `portion size`, `prep/cook/hold time`, `equipment`, `allergen/critical notes`.

**Body ที่ทำตามได้โดยไม่เดา**

- ingredient table: ชื่อ + form/cut + quantity (weight เป็นหลัก) + unit + sequence; ลำดับ ingredient ควรตรงกับ method
- numbered directions ที่หนึ่ง step มีหนึ่ง action/observable result; ใส่ภาพเฉพาะเมื่อช่วยตัดสินจุดสุก/ขนาด/หน้าตา
- component/dependency block แยกจาก ingredient โดยตรง: `component ID · revision · required qty · make/buy · source card`
- equipment/pan/portioning tool และ yield/portion acceptance
- control/quality block เฉพาะที่มีค่าจริงซึ่งอนุมัติแล้ว: จุดวัด, limit, วิธีวัด, corrective action link—not a speculative HACCP plan
- footer: `page x/y`, revision/date, print timestamp; ใช้เป็น traceability ของเอกสาร ไม่ใช่เป็นที่แก้ข้อความด้วยลายมือ

**A5 station card** เป็น projection ที่สั้นกว่า ไม่ใช่ย่อทุก field ให้ตัวเล็ก: เก็บ title/revision, batch/portion, ingredients/quantities ที่ station นั้นใช้, ลำดับงาน, equipment, critical/visual checks และ QR/ID ที่กลับไป master. ให้หนึ่งใบมีหนึ่ง station หรือหนึ่ง operation; ลบเรื่องเล่า, supplier-price, P&L และ detail ที่ไม่ต้องใช้ทันที.

### Food-safety cue: ใช้เป็น structure ไม่ใช่กฎหมายไทย

FDA Food Code 2022 เป็น **model code ของสหรัฐฯ**. เหมาะเป็นหลักฐานว่าการ์ดงานต้องมีพื้นที่สำหรับ time/temperature/holding/date-control เมื่อกระบวนการนั้นใช้ แต่ไม่ควรนำตัวเลขไปประกาศเป็นค่าของร้านในไทยโดยไม่อนุมัติ. ตัวอย่าง: hot holding 57°C/135°F ขึ้นไป, cold holding 5°C/41°F หรือต่ำกว่า และ food ที่จัดเตรียม/เก็บเกิน 24 ชั่วโมงต้อง date mark ภายใต้เงื่อนไขของ code ([FDA Food Code 2022, §§3-501.16–3-501.17](https://www.fda.gov/media/184685/download)).

ผลต่อ print design คือ **แสดง control ที่เกี่ยวข้องติดกับ step** และมี `actual / operator / corrective action` ในใบผลิตเมื่อจำเป็น; อย่าใส่ตาราง log เปล่าขนาดใหญ่ใน cookbook reader ทุกหน้า.

---

## 3) Recipe ERP / production system: object เดียว แต่หลาย view

### หลักการ component ที่หลีกเลี่ยงการคัดลอก

ซอส, น้ำซุป, cooked rice, marinade, dough หรือ prep ที่ทำเองควรเป็น **component/sub-recipe ที่มี identity ของตัวเอง**. เมนูปลายทางเก็บเพียง reference + amount ที่ใช้ ไม่คัดลอก ingredient/method ของ component ลงทุกเมนู. เมื่อปรับ yield, allergen, cost หรือ method ของ component จึงมีจุดเดียวที่ตรวจผลกระทบได้.

มีหลักฐานผลิตภัณฑ์โดยตรงสองชุด:

- Apicbase ให้ตั้ง product type เป็น `Semi-finished` เพื่อใช้เป็น sub-recipe, ยกตัวอย่าง mayonnaise และเพิ่มเข้า egg salad เสมือน ingredient; ให้ตั้ง net measurement เพื่อ scale ได้ถูกต้อง. ถ้า main recipe ใช้ 400 g จาก component 800 g ระบบ scale ingredient ต้นทางครึ่งหนึ่ง ([Apicbase: *How to use sub-recipes?*](https://support.apicbase.com/help/how-to-use-sub-recipes)).
- meez ระบุว่า recipe ที่ใช้ใน recipe อื่นเรียก sub-recipe, สิ่งที่ทำในร้านควรสร้างเป็น sub-recipe และจานประกอบสามารถมี pastry/filling/sauce เป็น component ได้เพื่อคง hierarchy, cost และ workflow ([meez: *Adding ingredients and sub recipes*](https://intercom.help/getmeez/en/articles/5761292-adding-ingredients-and-sub-recipes-to-recipes)).

**ผลสำหรับ NNTN:** `cooked rice`, `น้ำซุป`, `ซอส`, `เนื้อหมัก` ต้องเป็น item ที่ re-use ได้; menu/assembly เช่น “ก๋วยเตี๋ยวเนื้อตุ๋น 1 ชาม” อ้าง component เหล่านั้นตาม quantity และ revision ที่อนุมัติ. ถ้า component ไม่มี stock พร้อม ให้ production plan ช่วยเพิ่มงานผลิต; ถ้ามีพร้อม ให้เลือก consume existing stock แทนการสั่งทำซ้ำ. Apicbase มีพฤติกรรมเดียวกัน: เมื่อเลือก main recipe ระบบเพิ่ม sub-recipes ในปริมาณที่ถูกต้องและให้ uncheck ได้หากมีของในสต็อก ([Apicbase: *How can I make a production plan?*](https://support.apicbase.com/help/how-can-i-make-a-production-plan)).

### ความหมายของ recipe type ที่ควรแสดงใน NNTN

| Object ที่แนะนำ | หน้าที่ | เทียบหลักฐานผลิตภัณฑ์ | การพิมพ์ที่เหมาะ |
|---|---|---|---|
| **Recipe master (canonical)** | owner ของชื่อ, method, yield, ingredients, dependency, status/revision; เป็น source of truth | ICN standardized recipe; Apicbase recipe module มี ingredients, category, inventory, portioning, allergen/nutrition, production, finance, outlets และ images ([Apicbase](https://support.apicbase.com/help/create-a-new-recipe)) | A4 Master Recipe; ไม่ต้องใส่เข้าทุก booklet เสมอไป |
| **Component / prep recipe** | output ที่ใช้ซ้ำ เช่น broth/sauce/rice/marinade; มี output yield, storage และ dependency | Apicbase `Semi-finished`; meez sub-recipe | A4 component master หรือ A5 prep card; เลือก include child ได้ |
| **Menu / assembly recipe** | จานขายหรือการประกอบสุดท้าย; ระบุ portion, plate/bowl, order, garnish และ component qty | Apicbase `Finished product` ต้อง portion; meez เริ่มจาก “plated recipe or menu item” ที่มี sub-recipes ([Apicbase](https://support.apicbase.com/help/create-a-new-recipe), [meez: Getting started](https://intercom.help/getmeez/en/articles/5761352-getting-started-on-meez)) | A4 master สำหรับ training; A5 service/assembly card; chapter ใน booklet |
| **Daily production sheet / work order** | instance ตามวันที่/ร้าน/สถานี/ผู้รับผิดชอบ/จำนวนที่จะทำและสถานะงาน; ไม่ใช่สูตรใหม่ | Apicbase production plan รับ recipes/menus, portions, assignee, workstation และ auto-add sub-recipes; Craftable คำนวณ prep จาก on-hand + forecast + shelf life ([Apicbase](https://support.apicbase.com/help/how-can-i-make-a-production-plan), [Craftable](https://help.craftable.com/learning/production-preps)) | ใบงานรายวัน/ตาม station; ไม่รวมกับ cookbook booklet |

คำว่า **master recipe, routing, work order, revision/audit** ไม่ใช่ taxonomy สากลที่แหล่งเดียวรับรองทั้งหมด; ตารางนี้เป็น normalized model ที่สังเคราะห์จากหลักฐานข้างต้นเพื่อ NNTN. เอกสารที่ตรวจได้แสดง recipe type, sub-recipe, production plan, station และสิทธิ์ระดับ outlet/book แต่ยังไม่ยืนยันว่า Apicbase หรือ meez ให้ immutable version history/audit trail แบบเดียวกันทุกแผนราคา.

### BOM, routing และ impact

Apicbase แสดงเส้นทางที่ควรแยกจาก recipe document: เลือก menu cycle/วันที่/outlet/course/category แล้วระบบ aggregate planned portions, คำนวณ ingredient quantity เป็น BOM, พิจารณา current stock/outstanding order และสร้าง supplier order; อีก action สร้าง production plan ที่รวม quantity ข้ามช่วงวันที่ ([Apicbase: *Ordering, Selling and Planning Production from a Menu Plan*](https://support.apicbase.com/help/ordering-and-production-planning-from-a-menu-plan)).

จึงควรมี three levels ใน UI/data แม้ mock v2 ยังไม่ต้องสร้าง ERP จริง:

`recipe/component master` → `menu/assembly dependency graph` → `dated production plan`.

อย่าให้ “พิมพ์เล่ม” แก้ BOM, และอย่าให้ “ทำใบผลิตวันนี้” กลายเป็นการแก้ revision สูตร. `impact analysis` ที่ต้องการในอนาคตเกิดจาก graph นี้: เปลี่ยน sauce หนึ่งตัว → เห็นทุก menu/production plan ที่อ้างมันก่อน approve.

### สิทธิ์และ scope ที่ระบบจริงมักทำ

meez ให้ recipe อยู่หลาย recipe books ได้โดยไม่ลบ recipe ต้นฉบับ, จัด sort เป็น last viewed/date/name/custom order, จำกัด recipe book ด้วย Concept/Location และมี view-only access ([meez: *Using Recipe Books*](https://intercom.help/getmeez/en/articles/4487908-using-recipe-books)). Apicbase มี outlet tab ที่จำกัดว่า outlet user เห็น recipe ใด ([Apicbase: *Create a new recipe*](https://support.apicbase.com/help/create-a-new-recipe)).

สิ่งนี้สนับสนุน pattern **collection ไม่ใช่การคัดลอก recipe**: NNTN “เล่มอาหารเช้า”, “คู่มือ prep”, “คู่มือสาขา A” เป็น selection/visibility layer เหนือ canonical recipe เดียว. การให้ owner/approver/revision ใน NNTN เป็นข้อเสนอด้าน governance; ไม่ได้อ้างว่า product page เหล่านี้พิสูจน์ audit policy ของทุกระบบ.

---

## 4) Print/export และ navigation patterns ที่มีหลักฐาน

### รูปแบบ export ที่ควรมี

| Mode | ต้นทางเลือก | ผู้ใช้ควบคุมอะไร | ผลลัพธ์ | หลักฐาน |
|---|---|---|---|---|
| **Single master** | สูตรหนึ่ง | revision ที่อนุมัติ, unit, batch multiplier | A4 recipe reference | โครง standardized recipe ของ ICN |
| **Station card** | สูตร + station/step | batch, station, include only needed controls/media | A5/half-letter งานเดียว | Apicbase มี workstation/assignee ใน production plan |
| **Selected set** | search/filter + multi-select | scope และ include component option | PDF ตามรายการที่เลือก | meez พิมพ์จาก individual recipe, Recipe tab ที่เลือกหลายรายการ, หรือ recipe book ได้ ([meez: PDF printing](https://intercom.help/getmeez/en/articles/4487871-print-recipes-to-pdfs)) |
| **Book / volume** | recipe book/collection → chapters/custom order | cover, TOC, order, include selected chapters/recipes | PDF เล่มเดียว; regular reading order | meez ให้ recipe อยู่หลาย books และพิมพ์หลาย books; custom ordering ได้ ([meez](https://intercom.help/getmeez/en/articles/4487908-using-recipe-books)) |
| **Parent + child** | menu/master recipe | “parent only” หรือ “include selected/required components” | PDF packet สำหรับ prep/training | meez ให้เลือก parent only หรือ parent+sub-recipes ตอน print แต่ใน recipe-book printing sub-recipes จะออกเฉพาะเมื่อใส่ไว้ใน book ([meez](https://intercom.help/getmeez/en/articles/4487871-print-recipes-to-pdfs), [meez](https://intercom.help/getmeez/en/articles/4487908-using-recipe-books)) |
| **Daily production sheet** | date/menu plan/station | outlet, date range, portions, assignee, status | daily work list + quantities, ไม่ใช่ cookbook | Apicbase menu plan/production plan; Craftable forecast/on-hand/shelf life |

meez ยังบอกข้อจำกัดสำคัญของ output ปัจจุบัน: print มี cover image และ note image แต่ **prep method images ไม่ออก**. นี่ไม่ใช่ข้อเสนอให้ NNTN ตัดภาพ แต่เป็นหลักฐานว่า preview ต้องตรวจว่า media ใดจะปรากฏจริงใน PDF และสื่อสาร limitation ต่อ operator ก่อนกดพิมพ์ ([meez: PDF printing](https://intercom.help/getmeez/en/articles/4487871-print-recipes-to-pdfs)).

### Navigation ที่ดู polished และทำงานเร็ว

1. **เลือก intent ก่อน**: cards มีชื่อที่เป็นผลลัพธ์ (`A4 สูตรเต็ม`, `A5 ใบงานสถานี`, `เล่มคู่มือ`) พร้อม subtitle ว่าใครใช้/ได้อะไร; ไม่ใช้คำว่า template อย่างเดียว
2. **collection tree + search + selected set**: ซ้ายสุดเป็น `เล่ม/volume` → `chapter/category` → recipe; มี search by name/ID และ filter `type`, `station`, `status`. รายการที่เลือกเห็นจำนวน, page count และ revision ครบในที่เดียว
3. **dependency choice ที่ชัด**: ในทุก mode ที่มี component ให้ toggle `อ้างอิง component` / `แนบใบ component ที่ต้องทำ` / `แนบเฉพาะที่เลือก`; ไม่ auto-expand โดยไม่แจ้ง
4. **scope ที่ตรวจได้ก่อนออก PDF**: แสดง `X สูตร · Y components · Z หน้า · revision/status scope · output type`; สรุป selected item เป็น queue ทางซ้าย และ thumbnail/preview ทางขวา
5. **preview ตาม output จริง**: booklet ต้อง preview cover → document control → TOC → chapter → recipe page; station mode ต้อง preview กระดาษ A5 ที่อ่านได้จากระยะยืน ไม่ใช่ miniature ของ A4
6. **แยก "PDF สำหรับอ่าน" จาก "การเข้าเล่ม"**: ส่งออกหน้าเรียงตามลำดับอ่านปกติก่อน; เวลาใช้ booklet printing ให้ browser/printer/Acrobat ทำ imposition. Adobe ยืนยันว่า document/book/selected documents export เป็น PDF เดียวได้ และ Print Booklet จัด printer spreads โดยไม่เปลี่ยน layout เดิม ([Adobe: Export PDFs for printing](https://helpx.adobe.com/indesign/desktop/save-export-and-publish/save-and-export/export-pdfs-for-printing.html), [Adobe: Print booklets](https://helpx.adobe.com/in/indesign/using/printing-booklets.html)).

สำหรับ booklet แบบ saddle stitch หน้าเป็น multiple of four; InDesign เติม blank page ตอนจำเป็น และมี 2-up saddle stitch, perfect bound, consecutive เป็นคนละ imposition type ([Adobe: Print booklets](https://helpx.adobe.com/in/indesign/using/printing-booklets.html)). อย่าบังคับ NNTN ให้ user มอง printer spread หรือ rearrange recipe pages เอง.

---

## 5) สิ่งที่ทำให้ดูดีและใช้งานง่าย / anti-pattern

| ทำ | เหตุผล | หลีกเลี่ยง |
|---|---|---|
| ให้ title, type, revision, yield อยู่ใน header เดียวกันแบบ scan ได้ | ครัวตัดสินว่าการ์ดถูกฉบับก่อนทำงาน | ซ่อน revision ในเมนูสามจุด หรือปน `DRAFT` กับ approved โดยไม่ใช้ visual warning |
| ใช้ canonical component + reference | ป้องกันซอส/ข้าว/น้ำซุปถูกคัดลอกคนละฉบับ; scale/impact ถูกต้อง | paste ingredient/method ของ sub-recipe ลงทุกเมนู |
| ให้ book เป็น collection membership และ custom order | สูตรเดียวใช้หลายเล่ม/สถานีได้ โดยไม่เกิด duplicate data | clone recipe เพื่อย้ายเข้าหมวด หรือ delete สูตรจริงเมื่อเอาออกจากเล่ม |
| ทำ selected set เป็น queue ที่มองเห็น | user รู้ว่า PDF จะมีอะไรและกี่หน้า | checkbox list ยาวไม่มี search/category/page count/clear-all |
| มี parent-only / include-components option | งานอ่าน, training และ prep packet ต้องการ depth ไม่เท่ากัน | auto-print ทุก child โดยไม่บอก หรือซ่อน child ทั้งหมดจนผู้ใช้ลืมพิมพ์ |
| ทำ booklet เป็น reading order และใช้ cover/TOC | สวยและค้นง่าย; print system handle imposition | จัดหน้า 2-up manual ใน source PDF, ทำทุก card เหมือน spread หนังสือ |
| ให้ station card เป็น execution-first | qty, step, tool และ critical cue อ่านเร็วที่สุด | ลด font เพื่อยัด full cookbook ลง A5 หรือใส่ภาพแค่เพื่อความสวย |
| แยก recipe master จาก daily plan | สูตรที่ approve แล้วคงที่; work order เปลี่ยนตามวัน/ยอด | แก้ batch วันนี้แล้วกลายเป็น revision ของสูตร หรือใส่ log รายวันใน cookbook |

---

## 6) ข้อเสนอแบบ concrete สำหรับ NNTN Print Center mock v2

### สิ่งที่ควรรักษาไว้จากภาพ mock ที่อนุมัติ

- modal ใหญ่แบบ two-pane: control ซ้าย / preview ขวา
- ปก `NNTN · KITCHEN COLLECTION` พื้นเขียวเข้ม, title สีขาว, accent วงกลมทอง; ใช้เฉพาะ Booklet ให้มีความเป็น “เล่ม” จริง
- card selection มุมโค้งและเส้นเขียวเมื่อ active, typography กระชับ, CTA เขียวเต็มความกว้าง
- ภาษาไทยเป็นหลักและ English label เฉพาะที่ช่วยอธิบาย format (`A4`, `A5`, `PDF`)

### เปลี่ยน mock v2 ตามลำดับหน้าจอ

#### A. เปลี่ยน section 1 เป็น “1. พิมพ์เพื่อใช้อะไร”

คงสาม cards แต่เขียน outcome ชัดเจนและแสดง anatomy เล็ก ๆ:

| Card | คำอธิบายที่แนะนำ | Preview default |
|---|---|---|
| `A4 สูตรเต็ม` | “อ้างอิงมาตรฐาน: yield, ส่วนผสม, วิธีทำ, revision และ component ที่อ้างอิง” | หน้าสูตรเต็ม 1 หน้า |
| `A5 ใบงานสถานี` | “ทำงานหน้าเตา/เตรียมของ: เฉพาะขั้นตอนและจุดตรวจของสถานี” | card A5 ขนาดจริง |
| `Cookbook Booklet` | “เล่มอ่านและฝึก: ปก, สารบัญ, หมวด และสูตรที่เลือก” | ปก → TOC → page sample |

อย่าวาง `Cookbook Booklet` เป็นเพียง third paper-size. มันต่างทั้ง IA, selection, preview และ page-count.

#### B. แทน section 2 checkbox 4 สูตรด้วย “2. เลือกชุดสูตร”

โครงที่แนะนำ:

```text
[ค้นหาชื่อหรือรหัสสูตร…] [กรอง: ทุกประเภท] [สถานี] [สถานะ]

เล่ม/Collection
  ▾ คู่มือครัว NNTN
      ▾ เมนูเสิร์ฟ (12)
      ▸ สูตรประกอบ / Prep (18)
      ▸ ซอสและน้ำซุป (9)
      ▸ Service / Assembly (8)

เลือกแล้ว 4 สูตร · 3 component · ประมาณ 18 หน้า
[ล้างการเลือก]                         [ดูรายการที่เลือก]
```

- recipe row แสดง `name · type badge · approved revision/status · station` ไม่แสดง cost
- Booklet ใช้ collection/chapter order; A4/A5 เปิดใช้ search/filter และ multi-select ได้
- “ตัวคูณปริมาณ” ให้แสดงเฉพาะ A4/A5/production packet ที่ scale ได้ ไม่ควรเป็น default control ของ editorial booklet
- `สถานะเอกสาร` เปลี่ยนจาก select แยกโดด ๆ เป็น explicit filter/guard: default `Approved เท่านั้น`; ถ้าเลือก Draft ต้องมี warning และ watermark ใน preview/PDF

#### C. เพิ่ม “3. สูตรประกอบ” แบบเลือกได้เมื่อมี dependency

แสดงเฉพาะเมื่อ selection มี component:

- `อ้างอิงชื่อและ revision ในหน้าสูตร` — default สำหรับ booklet
- `แนบใบสูตรประกอบที่ต้องผลิต` — default ที่เหมาะกับ prep/training packet
- `เลือกเอง (3/7)` — มี drawer แสดง dependency tree และ quantity ที่ใช้

ข้อความมุมมองต้องบอกว่า `น้ำซุปเนื้อ R12 ถูกใช้ใน 3 สูตรที่เลือก` เพื่อทำให้ impact มองเห็นได้ โดยไม่ duplicate recipe text.

#### D. เปลี่ยน preview header ให้เป็น proof ก่อน export

แทน `ตัวอย่าง Cookbook Booklet · 6 หน้า` เพียงบรรทัดเดียว ให้มี:

`Cookbook Booklet · 4 สูตร · 3 สูตรประกอบ · 18 หน้า · Approved R12/R09 · A5 portrait`

ด้านขวาของ preview มี thumbnail rail หรือ pagination ขนาดเล็ก. หากเป็น booklet ให้ proof flow มี `ปก / เอกสารควบคุม / สารบัญ / chapter / สูตร`. หากเป็น A5 ให้แสดง physical crop-safe card และขยาย text เป็นหลัก. ก่อน CTA ชี้แจง: `PDF เรียงหน้าอ่านปกติ; เลือก Booklet ในหน้าพิมพ์หากต้องพับ/เย็บกลาง`.

#### E. CTA และชื่อผลลัพธ์

- เปลี่ยน `พิมพ์ / Save PDF` เป็น `สร้าง PDF ชุดที่เลือก` แล้วมี secondary action `เปิดหน้าพิมพ์`
- หลัง CTA สรุป filename ที่มี scope เช่น `NNTN-Kitchen-Collection-Approved-R12-2026-08-10.pdf`
- ลบข้อความที่ทำให้ดูเหมือน browser เป็น source of truth; ให้แสดง `PDF นี้เป็น snapshot ของ selection และ revision ที่แสดงด้านบน` แทน

### ลำดับการส่งมอบที่เล็กและปลอดภัย

1. **v2 visual/IA only:** rename cards, collection tree mock, selected queue, dependency switch, richer preview proof; ไม่เพิ่ม schema หรือ ERP behaviour
2. **data-ready later:** recipe type + component reference + stable revision/status + collection order; ยังไม่ต้องสร้าง cost/BOM/stock integration
3. **production later:** dated plan, station assignment, stock/forecast, work status, audit/permissions—ต้องออกแบบ/ยืนยันต่างหาก

นี่รักษาคำสั่งห้าม “ทำ V4/V5/V6/production” ในงานนี้: รายงานเสนอ *pattern และ mock content* เท่านั้น ไม่ได้อนุมัติให้เพิ่ม data model, auth, Supabase หรือ workflow ผลิตจริง.

---

## 7) หลักฐานอ้างอิงและบริบทเวอร์ชัน

### A. มาตรฐาน/หน่วยงานต้นทาง

- [Institute of Child Nutrition — Standardized Recipes](https://theicn.org/memo-may-2023/) — นิยามสูตรมาตรฐานและส่วนประกอบพื้นฐาน; เผยแพร่ พฤษภาคม 2023.
- [Institute of Child Nutrition — How to Read a Standardized Recipe (PDF)](https://theicn.org/cicn/resources/159/basic-food-prep-skills/109844/how-to-read-a-standardized-recipe.pdf) — field detail ของ recipe ID, yield, equipment, CCP และ portioning; ตรวจค้น 10 ส.ค. 2026.
- [Institute of Child Nutrition — Step-by-Step Recipe Standardization Guide for CACFP (PDF)](https://theicn.org/resources/2539/step-by-step-recipe-standardization-guide-for-the-cacfp/127246/step-by-step-recipe-standardization-guide-for-the-cacfp.pdf) — time/temperature, serving/yield และ capacity equipment; ตรวจค้น 10 ส.ค. 2026.
- [USDA FNS — Team Nutrition Recipes](https://www.fns.usda.gov/tn/recipes?menuID=8&prgID=8&statusID=4) — ชี้ไปยัง official recipe-standardization guides; หน้าระบุ update 18 พ.ย. 2025.
- [FDA — Food Code 2022 (PDF)](https://www.fda.gov/media/184685/download) — model code, ใช้เป็น pattern/control reference ไม่ใช่กฎหมายไทย; ดู §§3-501.16–3-501.17 สำหรับ holding/date marking.

### B. เอกสารผลิตภัณฑ์ต้นทาง (pattern evidence ไม่ใช่มาตรฐาน)

- [Apicbase — Create a new recipe](https://support.apicbase.com/help/create-a-new-recipe) — recipe tabs, `Finished product`/`Semi-finished`, portioning, product metadata, allergen และ outlet scope; หน้าที่ตรวจได้ 10 ส.ค. 2026.
- [Apicbase — How to use sub-recipes?](https://support.apicbase.com/help/how-to-use-sub-recipes) — component reuse, net measurement และ scaling.
- [Apicbase — How can I make a production plan?](https://support.apicbase.com/help/how-can-i-make-a-production-plan) — recipes/menus → portions, assignee, workstation, auto-added sub-recipes.
- [Apicbase — Ordering, Selling and Planning Production from a Menu Plan](https://support.apicbase.com/help/ordering-and-production-planning-from-a-menu-plan) — scheduled menu → aggregated BOM/orders/production plan.
- [meez — Adding ingredients and sub recipes to recipes](https://intercom.help/getmeez/en/articles/5761292-adding-ingredients-and-sub-recipes-to-recipes) — in-house recipe component และ composed dish hierarchy; อัปเดตมากกว่าหนึ่งสัปดาห์ก่อน retrieval.
- [meez — Using Recipe Books](https://intercom.help/getmeez/en/articles/4487908-using-recipe-books) — many-books membership, permissions, sorting/custom order, book print; อัปเดตสัปดาห์ของ retrieval.
- [meez — Print recipes to PDFs](https://intercom.help/getmeez/en/articles/4487871-print-recipes-to-pdfs) — single/multiple/book print, parent/sub-recipe option, preview/PDF limitation; อัปเดตมากกว่าหนึ่งสัปดาห์ก่อน retrieval.
- [Craftable — Production Preps](https://help.craftable.com/learning/production-preps) — daily prep need จาก on-hand, projected/historical sales และ shelf life; ตรวจค้น 10 ส.ค. 2026.

### C. Publishing/print guidance และ editorial examples

- [Adobe Express — How to make a recipe book](https://www.adobe.com/express/discover/how-to/book/recipe/make) และ [Adobe Express — Cookbook TOC example](https://www.adobe.com/uk/express/discover/examples/table-of-contents) — category, TOC, readable layout, white space, hierarchy; เป็น vendor guidance ไม่ใช่ publishing standard.
- [Adobe InDesign — Export PDFs for printing](https://helpx.adobe.com/indesign/desktop/save-export-and-publish/save-and-export/export-pdfs-for-printing.html) — updated 2 มิ.ย. 2026; document/book/selected documents → PDF เดียว และ presets/custom settings.
- [Adobe InDesign — Print booklets](https://helpx.adobe.com/in/indesign/using/printing-booklets.html) — updated 20 พ.ค. 2025; imposition, 2-up saddle stitch/perfect bound/consecutive และ multiple-of-four constraint.
- [Penguin Random House — *Martha: The Cookbook*](https://www.penguinrandomhouse.com/books/635861/martha-the-cookbook-by-martha-stewart/), [*Gather Around My Table*](https://www.penguinrandomhouse.com/books/727415/gather-around-my-table-by-kay-chun/), [*The A.O.C. Cookbook*](https://www.penguinrandomhouse.com/books/216433/the-aoc-cookbook-by-suzanne-goin/) — first-party publisher product pages; ใช้เป็นตัวอย่าง editorial positioning/section/story/photo only, ไม่ใช่ source มาตรฐานของ recipe anatomy.

## 8) Caveats / สิ่งที่ยังยืนยันไม่ได้

1. **ไม่มี taxonomy สากลคำเดียว** สำหรับ `master`, `prep`, `menu`, `assembly`, `work order`: Apicbase ใช้ finished/semi-finished, meez ใช้ plated recipe/sub-recipe. NNTN ควรประกาศคำภายในของตนเองแล้ว map กับคำเหล่านี้ ไม่ควรอ้างว่าเป็นมาตรฐานอุตสาหกรรมเดียวกัน.
2. **Version/audit/impact-analysis แบบละเอียด** ไม่ได้รับการยืนยันจากคู่มือที่ตรวจในรอบนี้สำหรับทุก plan ของ Apicbase/meez/Craftable. หลักฐานยืนยันเพียง collection scope, recipe/component relationship, production planning และสิทธิ์บางระดับ. ห้ามสรุปว่ามี immutable audit หรือ permission model เท่ากัน.
3. **ภาพหน้าจอผลิตภัณฑ์และ marketing claim** เป็น evidence ของ UI pattern/feature ที่ vendor อธิบาย ณ วันที่ตรวจ ไม่ใช่ benchmark ของความง่ายหรือผลลัพธ์จริง และอาจเปลี่ยนได้ตาม plan/version.
4. **ข้อกำหนดไทย** (อุณหภูมิ, shelf life, allergen/label, HACCP) ไม่ได้ค้น/รับรองในรายงานนี้. FDA Food Code เป็น model code ของสหรัฐฯ เท่านั้น; NNTN ต้องให้ผู้รับผิดชอบ/หน่วยงานไทยอนุมัติค่าที่จะพิมพ์เป็น critical limit.
5. **การพับ/เย็บและขนาดกระดาษจริง** ยังไม่ทราบ. Adobe ยืนยัน rule ด้าน imposition แต่ไม่ได้ยืนยัน printer, binding, paper stock หรือ margin ของ NNTN; ต้องทดสอบ PDF กับเครื่องจริงก่อน lock final layout.

## Reusable takeaway

ให้ NNTN ใช้ **สูตร/component canonical เดียว** แล้ว render เป็น `A4 master`, `A5 station card`, `cookbook booklet` และ `daily production sheet` ตามงาน. Book/volume เป็น layer การจัดหมวดและสิทธิ์—not a copied recipe. Print Center v2 ควรให้ผู้ใช้เลือก intent → collection/search/selected set → component inclusion → preview ที่พิสูจน์ scope/revision/page count → PDF หน้าปกติ; คงปกสีเขียวเข้ม-ทองของ mock เพื่อให้ Booklet มีเอกลักษณ์ แต่ไม่บังคับความเป็นหนังสือไปทับเอกสารปฏิบัติการ.
