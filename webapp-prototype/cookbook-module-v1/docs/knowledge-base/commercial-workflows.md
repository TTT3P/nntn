# Commercial Workflow Knowledge Base

สำหรับลำดับอำนาจของสูตร วัตถุดิบ หน่วย purchase pack, yield และ Cost Snapshot ดู
[`ingredient-food-cost-provenance.md`](./ingredient-food-cost-provenance.md). Commercial
workflow ต้องรับ Food Cost เป็น snapshot และไม่มีสิทธิ์เขียนกลับไปแก้ Recipe/Ingredient.

สถานะ: อธิบาย contract ที่ระบบใช้จริง ณ 2026-08-19 ไม่ใช่ข้อมูลสูตรอาหาร และไม่ใช่
คู่มือบัญชีหรือคำรับรองว่าระบบถูก deploy แล้ว

## 1. ลำดับอำนาจของข้อมูล

1. ข้อเท็จจริงที่เจ้าของ/ครัวยืนยันและหลักฐานต้นฉบับ เป็น authority ของสูตร ปริมาณ หน่วย
   วิธีทำ และผลผลิต
2. Domain contract กำหนดว่า identity, revision, approval และการคำนวณเดินอย่างไร
3. แหล่งความรู้ภายนอกใช้ตรวจความสมเหตุสมผลของวิธีคิดเท่านั้น ห้ามเปลี่ยนข้อมูลร้านหรือ
   ตั้งค่าร้านแทนเจ้าของ

ดังนั้น framework ต้องรับข้อมูลตาม contract; ข้อมูลไม่ต้องถูกดัดให้เข้ากับ framework และ AI
ห้ามทำรายการ owner-only หรือเติมหลักฐานที่ไม่มีจริง

## 2. แผนที่จากสูตรถึงเมนูลูกค้า

| ขั้น | หน้าที่ | สิ่งที่จงใจไม่ทำ |
| --- | --- | --- |
| Recipe / Recipe Revision | เก็บสูตรและ revision ของครัว | ไม่เก็บราคาขายหรือค่าช่องทาง |
| Food Cost / Cost Snapshot | คำนวณต้นทุนจากหลักฐาน ณ เวลาหนึ่ง | ไม่แก้สูตรเพื่อบังคับให้ต้นทุนสวย |
| Sales Item | ตัวตนกลางของรายการขาย อ้างสูตรแต่ไม่คัดลอกสูตร | ไม่ผูกสาขา ช่องทาง หรือราคา |
| Price Set | บริบทสาขา × ช่องทาง × วิธีปัดราคา | ไม่แก้ Recipe Cost |
| Sales Item Price | ราคาเสนอ/override/ราคาอนุมัติของหนึ่ง Sales Item | ไม่เผยแพร่เมนู |
| Branch Assignment / Commercial Configuration | สาขาเลือกว่าจะขายอะไร และกำหนด fee/overhead | ไม่สร้างสูตรสาขาใหม่ |
| Menu Version | ตรึงรายการ ข้อความ รูป ลำดับ และราคาที่ลูกค้าเห็น | ไม่คำนวณราคาสดตอนพิมพ์ |
| Publication / Customer Print | frozen snapshot สำหรับดู/พิมพ์เมนูลูกค้า | ไม่เปิด draft/review ให้ลูกค้า |
| Manual Rollout | checklist นำเมนูไปลงแต่ละสาขา/ช่องทาง | ไม่อ้างว่าส่งเข้า Grab/POS อัตโนมัติ |

## 3. Recipe Cost, fee และ overhead

- `Recipe Cost` เป็นข้อเท็จจริงกลางจาก Cost Snapshot และอ่านอย่างเดียวใน Pricing
- ค่าใช้จ่ายที่เป็นสัดส่วนยอดขายต้องแก้สมการย้อนกลับ ไม่ใช่บวกเปอร์เซ็นต์ทับต้นทุน:
  `ราคาคืนทุน = (Recipe Cost + ค่าใช้จ่ายคงที่ต่อรายการ) / (1 - อัตราค่าใช้จ่ายต่อยอดขาย)`
- overhead รองรับหลายแบบเพราะธุรกิจจริงไม่ได้มีคำตอบเดียว:
  - บาทต่อรายการ
  - เปอร์เซ็นต์ยอดขาย
  - pool รายเดือน ÷ จำนวนรายการคาดการณ์
- target Food Cost เช่น 25% หรือเพดาน 35% เป็น policy ที่ตั้งค่าได้ ไม่ใช่ค่าคงที่ของระบบ
  และต้องเทียบกับ concept, labor, rent, channel fee, portion และราคาตลาด

หลักเทียบภายนอก: Toast นิยาม Food Cost % เป็น COGS ÷ Food Sales และเสนอสูตรตั้งราคา
พื้นฐานจากต้นทุนต่อจาน ÷ target percentage แต่เตือนให้รวม labor, rent, overhead และตลาดด้วย:
[Food cost percentage](https://pos.toasttab.com/blog/on-the-line/how-to-calculate-food-cost-percentage/),
[menu pricing](https://pos.toasttab.com/blog/on-the-line/how-to-price-food-to-sell),
[overhead per dish](https://pos.toasttab.com/blog/on-the-line/how-to-price-restaurant-food).

## 4. การปัดราคา

Price Set เป็นเจ้าของ rounding policy เพราะกติกาการขายเป็นของบริบทสาขา/ช่องทาง ไม่ใช่
ของสูตร ระบบรองรับราคาตรง, ปัดขึ้นตามช่วง และปัดขึ้นให้ลงท้าย 0/5/9. ทุกวิธีต้องไม่เสนอราคา
ต่ำกว่าราคาขั้นต่ำโดยเงียบ ๆ. เจ้าของยัง override ต่ำกว่าข้อเสนอได้เมื่อบันทึกราคา เหตุผล ผู้ทำ
และเวลาเป็นคนละ fact.

## 5. ส่งตรวจ, คิวอนุมัติ และถอนกลับ

### Pricing

1. ผู้เตรียมแก้ราคาใน `draft`
2. กด `ส่งตรวจราคา` → `review`; แก้ราคาไม่ได้
3. รายการปรากฏใน `คิวรอเจ้าของอนุมัติ` ของหน้า Pricing
4. เจ้าของกดอนุมัติ → `approved`
5. ถ้าต้องแก้ก่อนอนุมัติ member ที่เชื่อถือได้กด `ถอนส่งตรวจ` → draft revision ใหม่

### Menu Version

ใช้รูปแบบเดียวกัน: `draft → review → approved`; รายการ review อยู่ในคิวหน้า Menu
Production และถอนกลับ draft ได้. หลังอนุมัติจึง `scheduled → published`.

เหตุผลที่ต้องมีคิว: ระบบอนุมัติที่ใช้งานจริงมี worklist/pending center ไม่ควรบังคับให้เจ้าของ
จำ deep link เอง. Microsoft Power Automate มี pending approvals ใน Approvals center และรองรับ
การยกเลิก approval ที่กำลังค้าง; SAP workflow ก็แยก Approve, Decline, Withdraw และ Send Back:
[Power Automate approval center](https://learn.microsoft.com/en-us/power-automate/approve-reject-requests),
[cancel a pending approval](https://learn.microsoft.com/en-us/power-automate/approvals-howto),
[SAP supported workflow actions](https://help.sap.com/docs/successfactors-platform/implementing-metadata-framework-mdf/supported-workflow-actions).

ขอบเขตปัจจุบัน: คิวอยู่ในหน้าของ workflow นั้น ยังไม่มี inbox รวมทุกชนิดและยังไม่มีอีเมล/
push notification. UI ต้องบอกข้อจำกัดนี้ตรง ๆ.

## 6. เมนูพิมพ์อยู่ที่ไหน

ระบบมีงานพิมพ์สองประเภทซึ่งห้ามสับสน:

- `ศูนย์พิมพ์` (`/print`) พิมพ์ใบงานครัว/สูตร/ชุดเตรียม
- `เมนูลูกค้าและงานพิมพ์` อยู่ในหน้า `ผลิตเมนูขาย` และพิมพ์ Menu Version สำหรับลูกค้า

หน้า Menu Production แสดงจุดหมายงานพิมพ์เสมอ แต่ถ้ายังไม่มี publication จะแสดงว่า
`ยังพิมพ์เมนูลูกค้าไม่ได้` พร้อมลำดับที่ต้องทำ. เมื่อ Menu Version เป็น `published` แล้วจึงมี
ลิงก์ `ดูและพิมพ์`; หน้า print อ่าน frozen publication snapshot เท่านั้น จึงไม่เปลี่ยนตาม
Recipe Cost หรือราคาที่ถูกแก้ภายหลัง.

## 7. สาขาและช่องทาง

Recipe และ Sales Item เป็นข้อมูลกลาง branch-agnostic. สาขาเลือก Sales Item ไปขายผ่าน
assignment และกำหนด fee/overhead ต่อสาขา × ช่องทางผ่าน configuration. วิธีนี้ทำให้ Glass,
Central หรือสาขาใหม่ใช้สูตรเดียวกันแต่เลือกจำนวนเมนูและเงื่อนไขราคาได้ต่างกัน โดยไม่ fork สูตร.

## 8. Security และ audit

- browser ใช้ publishable/anon key กับ JWT ของ Supabase Auth; service role ห้ามอยู่ใน browser
- table ใช้ RLS และ browser ไม่มี direct INSERT/UPDATE/DELETE grant
- mutation ผ่าน fixed `SECURITY DEFINER` RPC allowlist
- actor มาจาก `auth.uid()` และเวลาเกิดจาก server; browser ส่งไม่ได้
- ทุก transition ใช้ expected revision เพื่อกัน lost update และเพิ่ม append-only audit
- owner-only action ถูกบังคับฝั่ง database ไม่ใช่แค่ซ่อนปุ่ม

หลักเทียบภายนอก: Supabase แนะนำ RLS บน exposed schema, จำกัด function execution และกำหนด
`search_path` อย่างปลอดภัยสำหรับ security-definer functions:
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[database functions](https://supabase.com/docs/guides/database/functions),
[API security](https://supabase.com/docs/guides/api/securing-your-api).
การแยกผู้เตรียมงานกับผู้อนุมัติสอดคล้องหลัก separation of duties ของ RBAC:
[NIST RBAC](https://csrc.nist.gov/CSRC/media/Presentations/Role-Based-Access-Control-%28RBAC%29-Presentation/images-media/rbac-slides-doe.pdf).

## 9. สถานะ implementation

| Capability | Local preview | Managed web code | Production database | Web deployed |
| --- | --- | --- | --- | --- |
| Recipe/Print Center | มี | มี document gateway | document persistence เป็น lane แยก | ยังไม่ใช่ cutover รอบนี้ |
| Sales Catalog | ไม่มี fixture เต็ม | มี | M4 live | ยังไม่ deploy รุ่นใหม่ |
| Pricing | มี tracer | มี | M5 live; review-withdraw migration รอ release gate | ยังไม่ deploy รุ่นใหม่ |
| Branch Commercial | มี tracer | มี | M6 live | ยังไม่ deploy รุ่นใหม่ |
| Menu Version/Customer Print | มี tracer | มี | M7 live; review-withdraw migration รอ release gate | ยังไม่ deploy รุ่นใหม่ |
| Menu R&D/Pilot | มี tracer | ยังไม่มี managed persistence | ยังไม่มี tables/RPC | ไม่พร้อม production |
| Promotions/Campaigns | ยังไม่มี | ยังไม่มี | ยังไม่มี | ยังไม่มี |
| Notification inbox/email | มีเฉพาะคิวในแต่ละหน้า | คิวในแต่ละหน้ามีแล้ว | ไม่มี notification service | ยังไม่มี |

คำว่า `มี` ในตารางหมายถึง code/contract มีตามแถวนั้น ไม่ได้แปลว่าผู้ใช้ production เห็นแล้ว.
การ deploy เว็บและ apply migration ใหม่ต้องผ่าน release gate แยกเสมอ.
