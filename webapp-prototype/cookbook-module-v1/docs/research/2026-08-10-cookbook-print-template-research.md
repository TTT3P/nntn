# วิจัยรูปแบบ Cookbook / Kitchen Print Template (NNTN)

วันที่ค้นคว้า: 10 สิงหาคม 2026  
ประเภท: เอกสารอ้างอิงเชิงปฏิบัติและความปลอดภัยอาหาร (primary sources เท่านั้น)

## ข้อสรุป

ให้แยกเอกสารเป็น “สูตรเมนูที่ใช้เสิร์ฟ” และ “สูตรฐานที่ผลิตซ้ำได้” ชัดเจน: เมนูอ้างอิงเนื้อหมัก/ซอสด้วย `component_id + revision` แทนการคัดลอกสูตรย่อยเข้าไปทุกหน้า. แนวนี้รักษา **รสชาติ, yield และ portion ที่ซ้ำได้** ตามแนวคิด standardized recipe ของ ICN และทำให้ revision ของสูตรฐานมีจุดควบคุมเดียว [ICN](https://theicn.org/memo-may-2023/). ใช้ booklet เป็นเอกสารอ้างอิงตามลำดับอ่านปกติ; ให้ PDF/Acrobat จัด imposition ตอนพิมพ์ ไม่ต้องจัดหน้าคู่สำหรับเครื่องพิมพ์เอง [Adobe](https://helpx.adobe.com/sg/acrobat/desktop/print-documents/booklets-posters-banners/print-booklets.html).

## ตารางแหล่งอ้างอิง

| แหล่งปฐมภูมิ | เวอร์ชัน/วันที่ | ใช้ยืนยัน |
|---|---:|---|
| [Institute of Child Nutrition: Standardized Recipes](https://theicn.org/memo-may-2023/) | พ.ค. 2023 | ความหมายของ standardized recipe และองค์ประกอบขั้นต่ำ: ชื่อ, ingredient+ปริมาณ, วิธีทำ, serving size/crediting |
| [ICN: School Meal Recipe Workshop training manual (PDF)](https://theicn.org/resources/2596/school-meal-recipe-workshop-from-concept-to-standardization/127996/school-meal-recipe-workshop-from-concept-to-standardization-training-manual.pdf) | เผยแพร่ 2026 | รายละเอียด field: ingredient form/cut, ลำดับการใช้, น้ำหนัก+ปริมาตร, prep/cook time-temperature |
| [ICN: Food Production and Operation Management workbook (PDF)](https://theicn.org/resources/1540/introduction-to-school-nutrition-leadership/122791/introduction-to-school-nutrition-participant-workbook.pdf) | เผยแพร่ 2026 | Recipe ID/category, yield, equipment, portion utensil, CCP, serving information |
| [FDA Food Code 2022 — print PDF](https://www.fda.gov/media/184685/download) | ฉบับ 18 ม.ค. 2023; เป็น model code | จุดควบคุม: raw/RTE separation §3-302.11, cook §3-401.11, cool §3-501.14, hold §3-501.16, date mark §3-501.17, hygiene/cleaning และองค์ประกอบ CCP/HACCP §8-201.14 |
| [FDA Food Code 2022 landing page](https://www.fda.gov/food/fda-food-code/food-code-2022) | ตรวจข้อมูลหน้า 10 ส.ค. 2026 | ยืนยันว่า Food Code เป็น model code ไม่ใช่กฎหมายท้องถิ่นโดยตรง |
| [Adobe Acrobat: Print booklets](https://helpx.adobe.com/sg/acrobat/desktop/print-documents/booklets-posters-banners/print-booklets.html) | อัปเดต 5 พ.ย. 2025 | PDF แบบ booklet จัดลำดับสำหรับพับ/เย็บ, duplex/manual duplex, binding และ auto-rotate |

**ความเพียงพอของหลักฐาน:** เพียงพอสำหรับ information architecture และช่องควบคุมมาตรฐาน. ไม่เพียงพอที่จะกำหนด critical limit จริงของร้านหรือข้อบังคับไทย; ต้องอนุมัติโดยผู้รับผิดชอบความปลอดภัยอาหาร/หน่วยงานท้องถิ่นก่อนแสดงเป็นค่าบังคับ.

## Taxonomy ที่แนะนำ และ field ที่ต้องมี

### 0) Header/metadata ร่วมทุก template

`document_type`, `title_th`, `recipe_id`, `revision`, `status (draft/approved/obsolete)`, `effective_date`, `owner/approver`, `station`, `photo/visual reference (optional)`, `yield`, `yield_unit`, `batch_or_serving_size`, `allergen_flags`, `equipment`, `PPE/utensil notes`, `revision note`, `page x of y`.

ชื่อ, ID, yield, ingredients, amounts, equipment, directions, time/temperature, CCP และ portioning เป็น field ที่สอดคล้องกับโครง standardized recipe ของ ICN. ปริมาณควรแสดง **weight เป็นหลัก** และ volume เป็นข้อมูลช่วยเมื่อมีประโยชน์; ระบุ form/cut เช่น “เนื้อหั่น 2 ซม.” และเรียง ingredient ตามจุดที่ใช้ [ICN manual](https://theicn.org/resources/2596/school-meal-recipe-workshop-from-concept-to-standardization/127996/school-meal-recipe-workshop-from-concept-to-standardization-training-manual.pdf).

### 1) Menu recipe — สูตรเมนู/เสิร์ฟ

วัตถุประสงค์: ให้ครัวผลิต 1 portion ที่เสมอต้นเสมอปลาย แล้ว scale ได้.

- `menu_name`, `menu_category`, `portion_size`, `portioning_tool`, `servings_per_batch`, `plated_yield`
- ตาราง **direct ingredients**: `ingredient/component`, `recipe_id/revision if made in-house`, `qty_per_portion`, `qty_per_batch`, `unit`, `form/cut`, `sequence`
- **BOM/dependencies**: `component_id`, `component_name`, `required_revision`, `qty`, `unit`, `make-or-ready status`; แยกเป็น section เฉพาะ ไม่ขยาย ingredient ของซอส/เนื้อหมักซ้ำ
- `method`: numbered steps, จุดตรวจภาพ/เนื้อสัมผัส, prep/cook/assembly time, equipment
- `service standard`: ภาชนะ, ลำดับลงจาน, garnish, final weight/volume, ภาพอ้างอิง
- `controls applicable to this menu`: CCP/limit/monitor/action only หากสูตรนี้เป็นจุดเสี่ยงจริง; ระบุ source recipe ที่เป็นเจ้าของ CCP ของ sauce/meat prep

### 2) Meat preparation — รับ-ตัดแต่ง-หมักเนื้อ

วัตถุประสงค์: เปลี่ยน raw meat เป็น component ที่ traceable สำหรับเมนูปลายทาง ไม่ใช่สูตรเสิร์ฟ.

- `prep_name`, `component_id`, `source meat/specification`, `supplier/lot field (operational)`, `input_weight`, `trim_loss_weight`, `marinade_input`, `output_yield`, `yield_%`, `pack_size`, `destination_menu/component list`
- ตาราง ingredient: raw meat form/cut, marinade ingredients, exact weight/unit, sequence
- `receiving/storage/thawing`, `trim/cut specification`, `marination method`, `marination start/end`, `container/cover`, `pack/label`, `storage location`, `use-by/discard rule`
- `raw-to-RTE segregation`, `dedicated/cleaned-and-sanitized tools`, `handwash/task-change`, `allergen/cross-contact flag`
- ช่อง **CCP/monitoring log**: actual temp/time, thermometer ID, operator, deviation/corrective action, verifier

FDA Food Code กำหนดให้แยก raw animal food จาก RTE และผักที่ยังไม่ล้างระหว่างเก็บ/เตรียม/ถือ/แสดง และแยกชนิด raw food ด้วยอุปกรณ์/เวลา/พื้นที่เมื่อยังไม่ผสมเป็น ingredient เดียวกัน [§3-302.11](https://www.fda.gov/media/184685/download). อุปกรณ์ต้องสะอาดก่อนเปลี่ยนชนิด raw food หรือเปลี่ยนจาก raw เป็น RTE [§4-602.11](https://www.fda.gov/media/184685/download).

### 3) Sauce preparation — สูตรซอส/การผลิตเป็น batch

วัตถุประสงค์: ทำซ้ำเป็น batch พร้อม yield, จุดควบคุม และการส่งต่อให้หลายเมนู.

- `sauce_name`, `component_id`, `batch_size`, `target_output_weight/volume`, `yield_actual`, `pack_count × pack_size`, `destination_menu/component list`
- ตาราง ingredient: name/form, net weight/volume, unit, sequence, allergen flag
- `mise en place`, `method` แบบ numbered, `blend/heat/strain` parameters, visual/texture/taste acceptance criteria, equipment
- `process timeline`: prep start, cook start/end, cooling start, temperature checkpoints, pack/label time
- `storage/holding`: container, location, target temperature, date/use-by/discard field, reheat instruction if used for hot hold
- CCP/monitor/action/verifier/record; label and allergen handoff

สำหรับ TCS food ที่ปรุงแล้ว FDA model code กำหนด cooling จาก 57°C → 21°C ภายใน 2 ชั่วโมง และถึง ≤5°C ภายในรวม 6 ชั่วโมง; hot/cold holding คือ ≥57°C หรือ ≤5°C [§§3-501.14, 3-501.16](https://www.fda.gov/media/184685/download). RTE TCS ที่เก็บเกิน 24 ชั่วโมงต้องมี date mark; day of preparation เป็น Day 1 และแบบ model code จำกัด 7 วันที่ ≤5°C [§3-501.17](https://www.fda.gov/media/184685/download). ช่องเหล่านี้เป็น **ช่องควบคุม/บันทึก** จนกว่าจะมี limits ที่ร้านอนุมัติ.

### 4) Plating / assembly — blank template (อนาคต)

ยังไม่ operationalize: ใส่หน้าว่างแบบมีโครงและ watermark `TBD — ต้องทดลองและอนุมัติ` แต่ไม่ invent วิธีทำ/เวลา/อุณหภูมิ.

- `menu/component`, `portion target`, `plate/bowl`, `required prepared components + revisions`, `assembly order` (1–n), `utensil`, `visual standard/photo`, `garnish`, `pass/fail`, `allergen/service note`, `owner`, `approval`, `revision`
- reserve fields: `assembly time`, `hot/cold hold`, `temperature at pass`, `quality check`, `waste/rework`.

## Food-safety / process controls ที่ควรมี (แต่ไม่ใช่ food-cost)

ใช้กล่อง “Control” แบบสั้นต่อขั้นตอนที่เกี่ยวข้อง: **hazard/CCP, critical limit ที่อนุมัติแล้ว, วิธีและความถี่การวัด, ผู้รับผิดชอบ, actual result, corrective action, verifier, record reference**. ชุดนี้ตรงกับโครง HACCP ที่ FDA ระบุ—flow, CCP, hazards, limits, monitoring, corrective action, verification และ records [§8-201.14](https://www.fda.gov/media/184685/download)—แต่ cookbook ไม่ควรอ้างว่าเป็น HACCP plan ที่ยื่นอนุมัติเอง.

- ใช้ step ที่สั่งให้ล้างมือก่อนเริ่มและเมื่อเปลี่ยนงานเพื่อป้องกัน cross-contamination [§2-301.14](https://www.fda.gov/media/184685/download).
- ระบุ raw/RTE zoning และ cleaning/sanitizing transition; ไม่ต้องพิมพ์ SOP ทำความสะอาดเต็มฉบับซ้ำในทุกสูตร.
- สำหรับเนื้อที่ต้องปรุง ให้แสดง **target internal temperature + hold time ที่อนุมัติ** และวิธีวัด. FDA model code มีตัวอย่าง 63°C/15 s สำหรับ intact meat/fish, 68°C/17 s สำหรับ non-intact/comminuted meats และ 74°C instant สำหรับ poultry [§3-401.11](https://www.fda.gov/media/184685/download); **อย่านำไปใช้แทนข้อกำหนดไทยหรือกระบวนการ NNTN โดยไม่ได้ยืนยัน**.
- label/hand-off: ชื่อ, วันที่/เวลา, use-by/discard, batch/lot เมื่อมี, storage; หากเป็น food ที่ packaged for sale ต้องตรวจข้อบังคับ label/allergen ที่ใช้บังคับ เพราะ Food Code model ต้องมี identity, ingredients, net quantity และ major allergens เป็นต้น [§3-602.11](https://www.fda.gov/media/184685/download).

### สิ่งที่ไม่ควรปรากฏใน print cookbook/การ์ดสถานี

`cost_basis`, ราคา/ต้นทุนต่อหน่วย, food cost %, margin, supplier price, purchase-price history, budget, revenue หรือสูตรคำนวณกำไร. ข้อมูลเหล่านี้ไม่ใช่ field ของ standardized recipe/CCP และเปลี่ยนบ่อย; อยู่ใน BOM/stock/admin ที่จำกัดสิทธิ์ได้. อนุญาตเฉพาะ **ปริมาณ, yield, loss เชิงกายภาพ และ dependency revision** ซึ่งจำเป็นต่อการทำซ้ำ ไม่ใช่ต้นทุน.

## โครง booklet และลำดับหน้า

เอกสารต้นฉบับควรเรียงเป็นหน้าปกติ ไม่ใช่ printer spread; Acrobat จัดหน้าเพื่อพับ/เย็บเอง และรองรับ duplex หรือการพิมพ์สองรอบ [Adobe](https://helpx.adobe.com/sg/acrobat/desktop/print-documents/booklets-posters-banners/print-booklets.html).

1. ปก: `NNTN · Kitchen Collection`, ชื่อเล่ม, revision/effective date, สถานะ
2. หน้าควบคุมเอกสาร: owner/approver, revision history, วิธีใช้, legend สัญลักษณ์ allergen/CCP
3. สารบัญ + index ตาม category/station + component ID index
4. **Menu recipes** เรียงตามหมวด/สถานี; แต่ละสูตรเริ่มหน้าใหม่ และอ้าง dependency แบบ compact
5. **Meat preparation** เรียงตาม component ID
6. **Sauce preparation** เรียงตาม component ID
7. **Plating / assembly — TBD** blank templates
8. ภาคผนวก: quick temperature/date-label legend ที่อนุมัติแล้ว, print/revision log; ปกหลัง

ให้เริ่ม section หลักที่หน้า right-hand/odd หาก binding แบบเย็บกลาง; เพิ่ม blank page เฉพาะเพื่อการอ่าน ไม่ใช่เพื่อทำ printer spread. ถ้าใช้ saddle-stitch PDF บวกหน้า blank จนจำนวนหน้าหาร 4 ลงตัวเป็นข้อจำกัดเชิงการพิมพ์ที่ควรทดสอบกับ printer/Acrobat ก่อนออกแบบ final; ถ้าหนามากให้แบ่งเล่มเป็น signature/หมวดหรือเปลี่ยนเป็น spiral/perfect binding.

## A5 station card เทียบกับ booklet

| คุณสมบัติ | Booklet | A5 station card |
|---|---|---|
| งานหลัก | reference/master ที่อ่านต่อเนื่องและมี index | execution ณ จุดทำงาน |
| เนื้อหา | metadata/revision, full method, dependency, food-safety cue | title+revision, yield/portion, ingredients, numbered steps, CCP/visual check เท่าที่ต้องใช้ |
| รูปแบบ | A4 พิมพ์เป็น booklet หรือ A5 portrait ตาม binding | A5 portrait, 1 สูตร/1 งานต่อด้านหรือ 2 ด้าน |
| ความสัมพันธ์ | source of truth ที่อ้างทุก revision | render ของ recipe/component revision เดียว; ห้ามแก้ข้อความด้วยมือ |

## Mapping กับ Print Center mock ที่ให้มา

- คงทางเลือก 3 แบบใน mock: **A4 Master Recipe** = สูตรเต็ม/metadata, **A5 Kitchen Guide** = station card, **Cookbook Booklet** = ลำดับเล่มข้างต้น.
- แผง “สูตรที่จะพิมพ์” ควรเปลี่ยนเป็น grouped selection: Menu / Meat Prep / Sauce Prep / Plating TBD พร้อมจำนวนหน้า/สถานะ revision; preserve multiplier, publication status, revision history, units.
- Cover ที่เป็นพื้นเขียวเข้ม ตัวอักษรขาว และวงกลมทองใน mock เหมาะใช้เป็นปก cookbook; ด้านในควรใช้ hierarchy ที่เบา อ่านง่าย และมี colored type badge (Menu/Meat/Sauce/TBD) แทนภาพตกแต่งมากขึ้น.
- หน้า preview ควรแสดง cover → control → contents → recipe sample ตามลำดับ; ปุ่ม `พิมพ์ / Save PDF` ต้องส่ง PDF หน้าอ่านปกติ แล้วให้ Acrobat/booklet-print เป็นผู้จัด imposition.

## ข้อสมมติ / คำถามเปิด

1. ยังไม่ทราบ binding และ paper size ที่จะส่งจริง: **ข้อเสนอเริ่มต้น** A4 landscape/portrait sheet → A5 folded saddle-stitch, left binding, duplex; ยืนยันก่อนล็อก margin/gutter/page count.
2. ยังไม่ยืนยันว่า menu ใดมีค่าปรุง, hold, cool, reheat หรือ marination limits ที่ทดลอง/อนุมัติแล้ว. จนกว่าจะพร้อม ให้พิมพ์ `TBD — ห้ามใช้เป็น critical limit` และเก็บ field ไว้เท่านั้น.
3. Food Code 2022 เป็นหลักฐานโครงสร้าง/แนวปฏิบัติของสหรัฐฯ ไม่ใช่การรับรองตามกฎหมายไทย. ต้องเทียบข้อกำหนดของหน่วยงานไทยและกระบวนการจริงของร้าน โดยเฉพาะ shelf life, date marking, packed-for-sale labels, sous-vide/ROP และผู้มีอาการป่วย.
4. ต้องตัดสินว่า `lot/supplier` จะอยู่ใน master recipe (reference เท่านั้น) หรือใบผลิตราย batch (แนะนำอย่างหลัง); cookbook ไม่ควรเป็นแทน production log.
5. ต้องกำหนด owner/approver, status transition, และว่า revision dependency ที่เปลี่ยนจะบังคับ reprint เมนูปลายทางเมื่อใด.

## Reusable takeaway

**Booklet คือ source-of-truth ที่ versioned; A5 คือ execution view.** แยก menu, meat prep และ sauce เป็น recipe types พร้อม dependency revision; รักษา yield/portion/method/controls ที่ทำซ้ำได้; กัน cost data ออกจากเอกสารครัว; และเก็บ plating เป็น template ว่างจนมีการทดลองและอนุมัติจริง.
