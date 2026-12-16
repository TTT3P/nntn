# Ingredient and Food Cost Knowledge Base

เอกสารนี้อธิบายว่า Cookbook ใช้ข้อมูลชุดใดตอบคำถามใด และเหตุใดระบบจึงห้ามแปลง
หน่วยเพื่อคิดต้นทุนแล้วเขียนกลับไปทับสูตรครัว จุดประสงค์คือให้ผู้พัฒนาและผู้ตรวจข้อมูล
ตัดสินจากหลักฐานเดียวกัน ไม่ใช่จำพฤติกรรมจากหน้าเว็บหรือไฟล์เก่า

## 1. ลำดับอำนาจข้อมูล

| คำถาม | แหล่งที่มีอำนาจ | สิ่งที่แหล่งอื่นทำได้ |
| --- | --- | --- |
| สูตรใช้วัตถุดิบเท่าไร ใช้หน่วยอะไร และทำอย่างไร | Cookbook V6 และคำยืนยันล่าสุดจากครัว | Cost อ่านไปคำนวณได้ แต่ห้ามเขียนกลับ |
| หนึ่งจานเสิร์ฟเท่าไร | Recipe/Menu configuration ที่เจ้าของยืนยัน | Cost อ้างเป็นตัวหารได้เมื่อมี revision ชัด |
| วัตถุดิบนี้คือ culinary identity ใด | Cookbook Ingredient + Ingredient Specification | Stock SKU เป็น mapping ไม่ใช่ตัวตนของสูตร |
| ซื้อมาเป็นแพ็กอะไร ราคาเท่าไร ณ วันใด | Cost Observation ที่มี purchase pack, effective time และ provenance | ไฟล์เก่าเป็นหลักฐานรอตรวจ ไม่ใช่ราคาปัจจุบัน |
| สูตร revision นี้มีต้นทุนเท่าไร | Food Cost projection จาก Recipe Revision + approved evidence ณ snapshot time | Pricing รับเฉพาะ snapshot ref และยอดที่ freeze แล้ว |
| สาขา/ช่องทางมีค่าใช้จ่ายอะไร | Branch Commercial และ Price Set | ห้ามบวกกลับเข้า Ingredient หรือ Recipe Cost |

หลักสำคัญ: **Cookbook ปัจจุบันชนะเรื่องสูตร หน่วย วิธีทำ และ portion**. Legacy Food Cost
มีสิทธิ์ช่วยระบุตัวตนและเสนอหลักฐานราคา แต่ไม่มีสิทธิ์แก้ kitchen facts.

## 2. ปริมาณสามชนิดต้องไม่ใช้ช่องเดียวกัน

1. `kitchenSourceQuantity` — ปริมาณและหน่วยตามสูตรที่ครัวทำจริง เช่น `1 ช้อนโต๊ะ`.
2. `servicePortion` — ปริมาณที่จัดเสิร์ฟ เช่น ข้าวสุก `180 กรัม` ต่อจาน.
3. `costBasis` — ปริมาณที่ใช้แปลงหลักฐานซื้อเป็นต้นทุน เช่น ข้าวสารดิบ `72 กรัม` ต่อจาน.

ตัวอย่างข้าวสารดิบ 72 กรัมต่อจานไม่ใช่หลักฐานว่าครัวต้องตักข้าวสุก 72 กรัม และไม่ใช่เหตุผล
ให้เปลี่ยนสูตรหุงข้าวที่ครัวยืนยันแล้ว การเชื่อมสามค่านี้ต้องผ่าน Recipe Revision, yield และ
Cost Snapshot ที่ระบุชัด ไม่ใช่การแก้เลขใน Recipe ให้ผลรวมต้นทุนดูถูกต้อง.

## 3. Purchase pack และหน่วย

หลักฐานซื้อหนึ่งรายการต้องแยกอย่างน้อย:

- ป้ายที่มนุษย์อ่าน เช่น `ลัง 12 ขวด`;
- จำนวนแพ็ก;
- net-content quantity ต่อแพ็ก;
- net-content unit;
- ราคาและสกุลเงิน;
- วันที่มีผลและวันที่บันทึก;
- แหล่งที่มาและสถานะอนุมัติ.

GS1 แยก `Net Content` เป็นคู่ของจำนวนกับหน่วย และมี `Net Content Statement` สำหรับข้อความ
บนบรรจุภัณฑ์หรือ multi-pack ที่จำนวนกับหน่วยคู่เดียวอธิบายไม่ครบ. ดังนั้น Cookbook ไม่ใช้
ช่อง free-text อย่าง `qty_per_pack` ช่องเดียวเป็นทั้งน้ำหนัก ปริมาตร และจำนวนชิ้น
([GS1 Global Data Model](https://www.gs1.org/standards/gs1-global-data-model-attribute-implementation-guideline/111),
[GS1 declared net content](https://www.gs1.org/1/gtinrules/en/rule/266/declared-net-content)).

หน่วย metric ที่แปลงได้แน่นอน เช่น `kg ↔ g` และ `L ↔ ml` ใช้กฎ exact conversion.
หน่วยครัว เช่น ช้อนโต๊ะ ช้อนชา ขวด กำ หรือชิ้น ต้องมี conversion evidence ของ Ingredient
Specification นั้นโดยเฉพาะ ห้ามอนุมาน density หรือขนาดช้อนจากชื่อ. แนวคิดนี้สอดคล้องกับ
UCUM ที่ออกแบบเพื่อสื่อปริมาณกับหน่วยอย่างไม่กำกวม และไม่รับรองว่าหน่วย arbitrary ทุกคู่
เปรียบเทียบหรือแปลงกันได้
([UCUM specification](https://ucum.org/ucum)).

## 4. Yield และการสูญเสีย

Yield คือหลักฐานการเปลี่ยนน้ำหนักหรือปริมาณระหว่างซื้อ เตรียม และปรุง ไม่ใช่ค่าคงที่ประจำชื่อ
วัตถุดิบทุกกรณี. USDA อธิบาย cooking yield ว่าเป็นการเปลี่ยนน้ำหนักจากความชื้นและไขมันที่
สูญเสียหรือเพิ่มระหว่างการปรุง และคำนวณจากน้ำหนักก่อนกับหลังทำ
([USDA Table of Cooking Yields for Meat and Poultry](https://www.ars.usda.gov/ARSUserFiles/80400525/data/retn/usda_cookingyields_meatpoultry.pdf)).

กติกาของระบบ:

- ไม่มีหลักฐาน yield = บรรทัดนั้น `incomplete`, ไม่ใช้ `1` เงียบ ๆ;
- `no_adjustment` ต้องเป็นการยืนยันโดยมนุษย์ ไม่ใช่ default;
- yield ผูกกับ Ingredient Specification หรือ Recipe Revision ที่ตรงกัน;
- source reference, actor/approval และ effective time ต้องตามไปกับหลักฐาน;
- ค่า yield จากระบบเก่าที่ provenance ไม่ชัดเป็น `pending evidence` เท่านั้น.

## 5. การคำนวณ Food Cost

Food Cost engine เป็น pure projection และห้ามเปลี่ยน Recipe หรือ Ingredient:

1. เลือก Recipe Revision ที่อนุมัติแล้ว;
2. resolve Ingredient Specification หรือ component Recipe Revision ของแต่ละบรรทัด;
3. เลือก Cost Observation ที่อนุมัติและมีผล ณ `snapshotAt`;
4. ใช้เฉพาะ exact metric conversion หรือ approved conversion evidence;
5. ใช้ approved usable-yield evidence;
6. คำนวณ component recipe แบบ recursive พร้อม cycle detection;
7. แสดง Known Cost Subtotal และ coverage แม้บางบรรทัดไม่ครบ;
8. แสดง complete batch/portion cost ต่อเมื่อทุก dependency พร้อม.

ห้ามทำ:

- เปลี่ยน `NULL` หรือ missing evidence เป็นศูนย์;
- เลือก field ราคาที่ขัดกันโดยเดา;
- ใช้ชื่อวัตถุดิบ join โดยไม่มี identity;
- แปลงน้ำหนักเป็นปริมาตรโดยไม่มี evidence;
- บวก overhead หรือค่าช่องทางเข้า Recipe Cost;
- อ้าง current cost จาก export เก่าโดยไม่มี effective time.

## 6. Cost Snapshot และ Pricing

ผลที่ Pricing รับต้องเป็น snapshot ที่ทำซ้ำได้ โดยอย่างน้อยเก็บ:

- `recipeRevisionRef`;
- `costSnapshotRef`;
- `snapshotAt`;
- exact ingredient/component evidence IDs;
- coverage และ incomplete reasons;
- complete portion cost เมื่อ coverage ครบ;
- provenance ของราคา conversion และ yield.

Pricing เก็บค่าธรรมเนียม, overhead, target Food Cost, rounding proposal, owner override และ
approved price แยกจาก Recipe Cost. การเปลี่ยนราคาซื้อใหม่สร้าง Cost Snapshot ใหม่ ไม่ย้อนแก้
Price Set หรือ Menu Version ที่เผยแพร่ไปแล้ว. ดู lifecycle ต่อที่
[`commercial-workflows.md`](./commercial-workflows.md).

## 7. Legacy reconciliation boundary

ต้องแยก Supabase สอง project ให้ชัด:

- `hvrwwlhgwzueuglyjoxz` คือ **COOKBOOK MASTER ใหม่**. Legacy `cookingbook` schema ใน project
  นี้ถูก drop เมื่อ 2026-08-18 และถูกแทนด้วย `cookbook_commercial` สำหรับ commercial stack.
- `emjqulzikpxorvpaaiww` คือ **production ระบบเดิม** ที่ยังมี
  `cookingbook.ingredients`, `recipes`, `bom_items`, `recipe_costs` และ `public.items`.
  ข้อมูลนี้เป็น production-current สำหรับระบบเดิม แต่เป็น `legacy-current-cost` สำหรับ
  Cookbook ใหม่: อ่านเพื่อสร้าง versioned Cost Snapshot ได้ แต่ห้ามเขียนกลับหรือถือเป็น
  Kitchen Recipe SOT.

หลักฐาน frozen สำหรับการตรวจย้อนหลังคือ backup `hvrww-full-20260818T013433Z.sql` และ
`CookingBook_NNTN_v9.0.xlsx`. การอ่าน live legacy project ต้องบันทึก project ref, as-of time,
source rows/hash และห้ามแทนที่ frozen evidence โดยไม่มี reconciliation.

Seam ที่นำกลับมาใช้ได้:

- `public.items.cb_ingredient_id` ↔ legacy `cookingbook.ingredients.id`;
- `public.items.sku` เป็น human/Stock code;
- legacy `recipes.rcp_code` เป็น source recipe code.

ข้อจำกัด:

- `items.unit`, `qty_per_pack` และ `bom_items.qty_g` มีหลาย dimension ปนกัน;
- `purchase_price_per_kg` อาจขัดกับ `cost_per_pack` และ provenance ไม่พอ;
- legacy `recipe_costs` คำนวณ recursive เพียงหนึ่งชั้นและอาจให้ศูนย์เงียบ;
- archive/backup tables, duplicate names และ stub records ห้ามย้ายอัตโนมัติ;
- legacy grams ใช้เป็น rough cost evidence เท่านั้น ห้ามทับช้อนโต๊ะ/ช้อนชาและวิธีทำล่าสุด.

เมื่อ managed schema/adapter พร้อม จะ reconcile รอบเดียวด้วยสอง artifact:

1. canonical JSON สำหรับ import rehearsal;
2. CSV สำหรับ owner review.

ทั้งสองต้องระบุ as-of date, source-verbatim units, rough-cost flag และ provenance. ไม่มี
dual-maintenance และไม่มีการ sync legacy units กลับเข้า Recipe.

## 8. สถานะ implementation ปัจจุบัน

| Capability | สถานะ |
| --- | --- |
| Ingredient identity/specification/reconciliation domain | มี local contract และ tests |
| Exact Food Cost engine | มี local pure engine และ fail-closed reasons |
| Ingredient Master managed read | มีผ่าน current-document gateway |
| Recipe V6 managed read/write | มี CAS gateway; deployment/runtime gate แยก |
| Recipe Revision ledger managed write | มี CAS gateway |
| Ingredient Master owner write | ยังไม่เปิด |
| Legacy ingredient import | ยังไม่เริ่มตาม policy ป้องกัน dual-maintenance |
| Production Cost Snapshot persistence | ยังไม่มี |
| Automatic Stock price refresh | ยังไม่มี และต้องเป็น read-only + provenance |

Stop condition ก่อนย้ายข้อมูลจริง: owner write contract, immutable snapshot identity, backup/
restore, optimistic concurrency และ rollback rehearsal ต้องผ่านบนข้อมูลจำลองก่อน แล้วจึงขอ
JSON/CSV จาก legacy source เพียงรอบเดียว.
