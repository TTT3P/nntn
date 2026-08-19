# NNTN Cookbook — Design

วันที่ปรับล่าสุด: 2026-08-18
สถานะ: Active — production-use direction approved by TINE

## Source of truth

- Primary product surfaces: ERP Role Center, Recipe Library, Recipe Detail, Recipe Editor, Work documents, Print Center, Branch & Menu, Measurement Knowledge and Settings
- Active implementation specification: `docs/superpowers/specs/2026-08-10-production-cookbook-85-recipe-editor-design.md`
- Product Design v2 specification: `docs/superpowers/specs/2026-08-10-cookbook-erp-product-design-v2.md`
- Food Cost calculation contract: `docs/superpowers/specs/2026-08-13-food-cost-calculation-contract-design.md`
- Sales catalog, pricing, Menu R&D and publishing contract: `docs/superpowers/specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`
- Visual references: `webapp-prototype/preview-branch-menu.png`, `webapp-prototype/preview-desktop.png`, `webapp-prototype/preview-food-cost-knowledge.png`, `webapp-prototype/preview-print-center.png`, `webapp-prototype/preview-kitchen-sot-desktop.png` and `webapp-prototype/preview-kitchen-sot-mobile.png`
- Data evidence: V5 current document plus the 85-recipe original-source index; their identity union is 87 because V5 adds two cooked-rice prepared recipes
- Older source-review and operator-worksheet sections below are retained only as historical constraints for source fidelity; they do not define the default product workflow

## 1. Summary

สร้าง Cookbook เป็นเว็บแอปแยกสำหรับงานครัวของ NNTN โดยไม่แก้หรือพึ่งพา frontend ของ Stock V1/V2 แอปใช้ React, TypeScript และ Vite และยึดข้อมูลสูตรที่ตรวจจากต้นฉบับเป็นหลัก

หน้าหลักของผลิตภัณฑ์คือคลังสูตรอาหาร ไม่ใช่หน้าตรวจข้อมูล ผู้ใช้เปิดสูตร อ่านส่วนผสมและวิธีทำ แก้ไขรายการวัตถุดิบ เลือกหน่วยหน้างาน และพิมพ์ใบงานได้จากเส้นทางเดียว ข้อมูลที่มีแล้วต้องแสดงทันที ข้อมูลที่ยังขาดให้เว้นว่างและเติมภายหลังโดยไม่ขวางการใช้สูตรอื่น

ทะเบียน V1 มี 85 สูตร และ V5 เพิ่มสูตรเตรียมข้าวหุงสุกใหม่อีก 2 สูตร ผลรวมแบบไม่ซ้ำจึงเป็น 87 สูตร: 51 เมนูขาย, 35 สูตรเตรียม และ 1 สูตรย่อย ข้อมูล 19 สูตรที่ยืนยันแล้วมาจาก V5; อีก 68 สูตรเริ่มจากชื่อ รหัส และประเภทที่มีในทะเบียนต้นฉบับ แล้วให้ทีมเติมเนื้อหาภายหลัง

## 2. Product Position

Cookbook เป็นแอปที่ทำงานได้ด้วยตัวเอง ไม่ใช่การ rewrite NNTN ทั้งระบบ

```text
NNTN frontend ปัจจุบัน
└── ใช้งานต่อ โดย CookingBook V1 ไม่ import โค้ดหรือ CSS จากระบบนี้

NNTN Cookbook
├── คลังสูตร 87 สูตร
├── หน้าดูและแก้ไขสูตร
├── ใบงานตามจุดครัว
├── รูปประกอบขั้นตอน
├── ต้นทุนสูตรแบบอิงหลักฐาน
├── ศูนย์พิมพ์
└── ผลิต Menu Version จากราคาขายจริงที่อนุมัติแล้ว

Managed document gateway — deployment phase
└── V6 current document and guarded writes
```

การเชื่อมต่อระหว่างระบบจำกัดอยู่ที่ data contract เช่น `ingredient_id`, recipe identity, user identity และสิทธิ์ใน Supabase ไม่แชร์ component, global CSS, browser globals, `auth.js` หรือสูตรคำนวณจาก frontend เดิม

## 3. Goals

1. เก็บสูตรหน้าครัวโดยรักษาค่าและหน่วยจากแหล่งต้นฉบับ ห้ามแปลงช้อนชา ช้อนโต๊ะ กรัม หรือมิลลิลิตรโดยไม่มีหลักฐาน
2. แยก sellable menu, prepared recipe และ direct ingredient ออกจากกัน
3. แสดง dependency ของเมนูลงไปถึงซอส น้ำซุป เครื่องปรุง และของเตรียม โดยไม่พิมพ์สูตรประกอบซ้ำโดยไม่จำเป็น
4. สร้างเอกสารเฉพาะจุดงาน: ผลิตซอสและของเตรียม, ครัวปรุง/BOM และจัดเสิร์ฟหน้าร้าน
5. รองรับรูปหลายรูปเรียงตามขั้นตอน รวมถึงขนาดหั่น สี ความสุก ความข้น และตำแหน่งจัดเสิร์ฟ
6. ทยอยเติมรูปได้ สูตรที่ยังไม่มีรูปยังดูและพิมพ์ได้
7. พิมพ์ A5 แนวนอนเป็นค่าเริ่มต้น และจัดสองใบลง A4 ได้
8. แสดงสถานะด้วยคำที่คนใช้งานเข้าใจ: `พร้อมใช้` และ `รอข้อมูล`
9. ให้ผู้ใช้เพิ่ม ลบ เปลี่ยนชื่อวัตถุดิบ และเลือกหน่วยหน้างานได้
10. แยกข้อมูลต้นฉบับและข้อมูลเชิงเทคนิคออกจากเส้นทางใช้งานหลัก

## 4. Non-goals for V1

- ไม่ rewrite หรือ refactor frontend NNTN ที่ใช้งานอยู่
- ไม่ทำ stock, purchasing, production dispense, sales, POS หรือ delivery routing
- ไม่ทำบัญชีต้นทุน การลงบัญชี หรือการดึงราคาซื้อจาก production ใน Cookbook
- ยังไม่ประกาศราคาขายจริงออก production; CP8 local tracer ทำ lifecycle, customer-safe projection, output manifest และ validated local restore จากราคาที่ระบุว่าอนุมัติแล้ว โดยข้อมูลทดสอบต้องติดป้ายชัดและห้ามใช้เป็นราคาจริง
- Pricing bridge แยก Recipe Cost, fixed/percentage commercial adjustments,
  calculated minimum, rounding proposal, manual override และ owner-approved price
  เป็นคนละ fact; มีเพียง approved-price projection เท่านั้นที่สร้าง Menu Draft ได้
- ไม่ทำ Supabase production migration, bucket หรือ RLS ใน prototype phase
- ไม่ทำ Google Sheet เป็น operational source of truth
- ไม่ทำ multi-tenant, subscription, billing หรือ marketplace
- ไม่เดาปริมาณ แปลงหน่วย วิธีทำ หรือผลผลิตเมื่อไม่มีข้อมูลยืนยัน
- ไม่ทำ direct printer hardware integration

## 5. Technology and Isolation

### 5.1 Frontend target

- React
- TypeScript
- Vite
- Production build deployable บน Vercel จาก GitHub repository แยก
- Route และ asset path ต้องทำงานตรงกันทั้ง local preview และ hosted build
- `fixture-demo` เป็นพรีวิวอ่านอย่างเดียว ต้องแสดงสถานะนี้บนทุกหน้าและห้ามเปิด action แก้ไขหรือบันทึกสูตร; พรีวิวอาจโหลด owner-reviewed V6 candidate ปัจจุบันเพื่อให้ข้อมูลที่สาธิตไม่ย้อนกลับไปใช้ fixture เก่า แต่การแก้ไขจริงต้องผ่าน `local-filesystem` หรือ managed owner gateway เท่านั้น

### 5.2 Repository boundary

แอปจริงควรเริ่มใน repository แยกชื่อ `nntn-cookbook` เพื่อไม่ให้ build pipeline หรือ dependency ของแอปใหม่กระทบ NNTN ที่ใช้งานอยู่ Prototype ปัจจุบันใน worktree เป็น behavioral reference และ source-data staging area ไม่ใช่ตำแหน่งถาวรของ production application

### 5.3 Internal-first, product-ready boundary

V1 ใช้ organization เดียวคือ NNTN แต่:

- branding อยู่ใน configuration ไม่ฝังใน domain logic;
- recipe, work stage, media และ print model ใช้ชื่อทั่วไป;
- Supabase access อยู่หลัง repository interface;
- business rules เขียนเป็น pure functions ที่ทดสอบแยกจาก UI ได้;
- ไม่มี tenant abstraction ที่ยังไม่ได้ใช้งาน

## 6. Domain Model

ลำดับอำนาจของข้อมูลและกฎแยก `kitchenSourceQuantity`, `servicePortion`, `costBasis`,
purchase pack, conversion, yield และ Cost Snapshot อยู่ใน
[`knowledge-base/ingredient-food-cost-provenance.md`](./knowledge-base/ingredient-food-cost-provenance.md).
Recipe/SOP/portion ที่ครัวยืนยันล่าสุดเป็น source of truth; ข้อมูลต้นทุนเก่าห้ามเขียนทับ.

### `IngredientRef`

อ้างวัตถุดิบ canonical ด้วย `ingredient_id` และชื่อสำหรับแสดงผล Prototype ใช้ fixture ID เดิม เมื่อเชื่อม Supabase ต้องชี้ไปยัง ingredient master เดียวกับ NNTN ห้ามสร้างรายการซ้ำเพราะชื่อสะกดต่างกัน

### `Recipe`

ตัวตนถาวรของเมนูหรือสูตรเตรียม มีชนิด `sellable_menu` หรือ `prepared_recipe`

### `RecipeVersion`

snapshot ของสูตร ณ revision หนึ่ง เก็บ:

- source locators;
- ingredient/component lines;
- source quantity text และ unit;
- method steps;
- yield เมื่อมีหลักฐาน;
- blockers;
- review and approval state.

### `RecipeComponentLine`

หนึ่งบรรทัดต้องอ้างอย่างใดอย่างหนึ่ง:

- direct ingredient ผ่าน `ingredient_id`; หรือ
- prepared recipe ผ่าน `component_recipe_id`.

ค่าหน้าครัวเก็บเป็น source value/text/unit แยกจาก derived normalized value สำหรับ costing ในอนาคต Derived value ห้ามเขียนทับค่าหน้าครัว

### `WorkDocument`

projection ของ RecipeVersion สำหรับจุดงานหนึ่ง:

- `prep` — ผลิตซอสและของเตรียม;
- `cook` — ครัวปรุง/BOM;
- `service` — จัดเสิร์ฟหน้าร้าน.

WorkDocument อ้าง step และ ingredient line เดิม ไม่ทำสำเนาสูตรอีกชุด

### `WorkStep`

ขั้นตอนเรียงลำดับที่มี `step_id` คงที่ภายในสาย revision และมี:

- instruction text;
- stage;
- optional visual checkpoint description;
- optional serving variant or vessel;
- ordered media links.

### `MediaAsset`

รายการรูปกลาง ประกอบด้วย:

- media identity and file URL/path;
- caption and alt text;
- source, capture date and optional author;
- review state;
- crop/focal-point metadata;
- optional measurement annotation.

### `StepMedia`

ความสัมพันธ์ระหว่างรูปกับขั้นตอน ระบุ:

- `step_id`;
- display order;
- role: `before`, `during`, `checkpoint`, `final`;
- optional vessel: `plate`, `delivery_box`, `cup_1oz` หรือค่าที่กำหนด;
- review-needed flag เมื่อความหมายของขั้นตอนเปลี่ยน

รูปหนึ่งใบเชื่อมได้หลายขั้นตอนโดยไม่ต้องเก็บไฟล์ซ้ำ

## 7. Image Workflow

### 7.1 Authoring flow

```text
เลือกรูป
→ ครอปหรือหมุน
→ ใส่คำอธิบาย ขนาด หรือจุดตรวจ
→ เลือกจุดงานและขั้นตอน
→ เลือกชนิดรูปและภาชนะเมื่อเกี่ยวข้อง
→ เรียงลำดับ
→ ดูตัวอย่างเอกสาร
```

### 7.2 Progressive completion

รูปเป็น optional ใน V1 เพราะต้องทยอยถ่ายจากหน้างาน:

- หน้า editor แสดง `เพิ่มรูปภายหลัง`;
- หน้า print ไม่แสดงกรอบว่าง;
- การไม่มีรูปไม่เปลี่ยนสูตรเป็น draft และไม่ขวางการพิมพ์;
- ระบบกรองรายการ `ยังไม่มีรูป` และ `รูปควรตรวจใหม่` ได้;
- รูปที่มีอยู่แสดงคู่กับขั้นตอนตามลำดับ.

### 7.3 Visual checkpoints by stage

- Prep: ขนาดหั่น รูปร่างก่อน/หลังเตรียม ความข้น สี และผลลัพธ์ batch
- Cook: สี ระดับความสุก เนื้อสัมผัส หรือสภาพปลายทางเฉพาะขั้นที่ข้อความอธิบายยาก
- Service: ภาพพร้อมเสิร์ฟแยกตามจาน กล่องเดลิเวอรี และภาชนะเสริม

### 7.4 Revision behavior

ถ้า instruction เปลี่ยนข้อความแต่ความหมายเดิมและ `step_id` เดิม รูปยังตาม revision ได้ ถ้าขั้นตอนเปลี่ยนความหมาย แยก รวม หรือลำดับที่ทำให้ภาพอาจไม่ตรง ระบบเก็บรูปไว้แต่ขึ้น `รูปควรตรวจใหม่` และไม่รับรองอัตโนมัติ

## 8. Workflows and Screens

### ERP Role Center and application shell — active product workflow

Cookbook เปิดที่ `ภาพรวม` ซึ่งเป็นศูนย์งาน ไม่เปิดเข้ารายการสูตรโดยตรง โครงนำทางต้องคงที่ทั้งระบบเพื่อให้ผู้ใช้รู้ว่ากำลังทำงานส่วนใดและกลับไปงานหลักได้ในคลิกเดียว

- desktop ใช้ sidebar กว้างประมาณ 256px และ content canvas แบบ fluid ตาม mock เดิม;
- mobile ใช้ top bar และ drawer ที่ปิดได้ พื้นที่กดไม่น้อยกว่า 44px;
- เมนูหลักเรียงตามงาน: ภาพรวม, สูตรอาหาร, สูตรเตรียม, ใบงานครัว, ศูนย์พิมพ์, สาขาและเมนู, Measurement Knowledge และตั้งค่า;
- `จัดการสูตร` เป็น action ของคลังสูตร ไม่เป็นระบบคู่ขนานกับสูตรอาหาร;
- หน้าแรกแสดง quick actions และตัวเลขที่ derive จาก document ปัจจุบันเท่านั้น ห้ามสร้างยอดสมมติ กราฟปลอม หรือ recent activity ที่ไม่มี timestamp;
- หน้า Branch & Menu, Measurement Knowledge และ Settings ใช้ production page template และ honest empty state จนกว่าจะต่อข้อมูลจริง ห้ามเติม mock business data;
- shell, page header, toolbar, data list, form section, empty state, status badge และ action bar เป็น component/pattern กลาง ไม่สร้างหน้าตาใหม่รายหน้า;
- ข้อมูล V4/V5/V6, readiness, persistence, dependency และ print planning เป็น domain behavior เดิม ห้ามให้การเปลี่ยน presentation เขียนหรือ normalize ข้อมูล.

### Brand and visual language

- บุคลิก: สุขุม, เป็นเครื่องมือปฏิบัติงานจริง, อ่านง่าย และมีเอกลักษณ์ร้าน;
- สีหลัก: deep kitchen green, white/cool neutral surfaces และ brass accent เฉพาะ action หรือเส้นแบ่งสำคัญ;
- พื้นหลังหลักใช้ neutral ที่ไม่อ่านเป็น cream/sand template; สี ivory ใช้เฉพาะปุ่มหรือจุดเน้นขนาดเล็ก;
- heading ใช้ Thai-capable serif fallback เมื่อเป็นชื่อหน้า/ชื่อสูตร และ body ใช้ Thai-capable system sans; ห้ามบังคับ Inter;
- hierarchy ต้องอ่านได้ใน grayscale ก่อนใช้สี: ชื่อหน้า > งานหลัก > ข้อมูลสนับสนุน;
- radius ใช้ 4px, 8px และ 16px; spacing ใช้ 4, 8, 12, 16, 24, 32, 48 และ 64px;
- ห้าม nested cards, side-stripe accent, gradient text, glassmorphism, metric-card grid ซ้ำ ๆ, decorative 01/02/03 และตัวอักษรต่ำกว่า 12px;
- icon ใช้เพื่อช่วยจำงานและต้องมี label ภาษาไทยเสมอ ไม่ใช้ icon เป็นความหมายเพียงอย่างเดียว.

### Accessibility and interaction states

- เป้าหมาย WCAG 2.2 AA: contrast body text 4.5:1, keyboard navigation, visible focus และ semantic landmarks;
- loading แสดง skeleton หรือข้อความงานที่กำลังเปิดโดยรักษา layout;
- empty state อธิบายว่าพื้นที่นี้ใช้ทำอะไรและมี next action ที่ทำได้จริง;
- error บอกสิ่งที่ผู้ใช้ทำต่อได้ ไม่แสดงศัพท์ schema, adapter หรือ source internals;
- success ใช้ status region ที่ไม่บังงานและไม่พึ่งสี;
- motion ใช้เฉพาะ drawer/overlay, transform หรือ opacity และรองรับ `prefers-reduced-motion`;
- desktop target 1440px ตาม mock, notebook target 1280px, mobile target 393px และ touch target อย่างน้อย 44px.

### Recipe Library

ค้นด้วยชื่อเมนู ไม่บังคับให้จำรหัส กรองตามชนิด จุดงาน blocker วิธีทำ และความครบของรูป

#### Friendly view modes — active product workflow

หน้า `สูตรอาหาร` ต้องเปิดด้วยโหมดอ่านง่าย ไม่ใช่ dashboard และไม่ใช่ตารางจัดการ ผู้ใช้เห็นช่องค้นหา รายการสูตร และข้อมูลจำเป็นต่อการเลือกสูตรเท่านั้น

- ค่าเริ่มต้นคือ `ดูง่าย`: สูตรหนึ่งรายการต่อหนึ่งแถว กดได้ทั้งแถว แสดงชื่อ รหัส ประเภท สถานะ และจำนวนวัตถุดิบ
- `รายการย่อ` เป็นมุมมองเสริมสำหรับกวาดดู 87 สูตรเร็วขึ้น โดยใช้ข้อมูลชุดเดียวกันและไม่เพิ่ม action แก้ไข
- หน้า `จัดการสูตร` ใช้ตารางเฉพาะบนจอที่กว้างพอ พร้อมปุ่ม `แก้ไข`; บนมือถือกลับเป็นรายการเต็มความกว้าง
- ตัด summary-card grid ออกจากเส้นทางอ่านสูตร แสดงจำนวนผลลัพธ์เป็นข้อความสั้นแทน
- แสดงช่องค้นหาเป็น control หลัก ตัวกรองประเภท สถานะ และจุดงานอยู่หลัง disclosure `ตัวกรอง`
- view mode อยู่ใน query string (`view=read|compact`) เพื่อให้ Back, Forward, bookmark และการส่งลิงก์ทำงานคาดเดาได้
- งานอ่านและงานแก้ต้องไม่ปะปน: หน้าอ่านไม่มีปุ่มแก้ไขซ้ำทุกแถว; ผู้ใช้เข้าหน้าแก้ผ่าน `จัดการสูตร` หรือ action ใน Recipe Detail
- ทุกแถวสูงอย่างน้อย 48px, ใช้งานด้วยแป้นพิมพ์ได้, มี focus state ชัด และสถานะไม่พึ่งสีอย่างเดียว

### Recipe Detail and Graph

แสดงเมนูหลัก สูตรประกอบ และวัตถุดิบเป็นต้นไม้ ผู้ใช้เปิดลงไปดูซอส น้ำซุป หรือของเตรียมได้โดยไม่หลงว่าเป็น ingredient ธรรมดา

### Menu R&D and Pilot — active local tracer workflow

พื้นที่ `พัฒนาเมนู` ใช้สำหรับเจ้าของร้านหรือผู้พัฒนาสูตรที่ต้องทดลองสูตรหลายรอบก่อนส่งเข้าระบบสูตรจริง ผู้ใช้หลักต้องตอบคำถามสามข้อได้จากหน้าเดียว: กำลังทดลองอะไร, รอบล่าสุดเรียนรู้อะไร และขั้นถัดไปที่มนุษย์ต้องตัดสินใจคืออะไร

#### Product boundary

- Menu Development Project และ Experiment Revision เป็นพื้นที่ทดลองแยกจาก Recipe Revision ที่ครัวใช้งานจริง;
- การยอมรับผลทดลองสร้างเพียงคำขอส่งต่อไปสร้าง approved Recipe Revision ตามกระบวนการปกติ ห้ามเขียนทับสูตรต้นทางโดยตรง;
- experiment ที่เป็น draft, tasting, paused, cancelled หรือ rejected ห้ามปรากฏใน Recipe Library ฝั่งครัว, ใบงาน หรือศูนย์พิมพ์;
- AI อาจสรุป feedback, ชี้ความเห็นที่ขัดกัน หรือร่าง next experiment ได้ แต่ผู้ใช้มนุษย์ต้องเป็นผู้ใช้ผลสรุปและตัดสิน transition;
- Pilot KPI เป็นข้อมูลช่วยตัดสินใจ ไม่ใช่ trigger เผยแพร่อัตโนมัติ เจ้าของร้านต้องเลือก `เผยแพร่`, `ทดลองต่อ`, `พัก` หรือ `ยกเลิก` เอง;
- local tracer ใช้ข้อมูลประเมินที่ติดป้าย `Prototype · ข้อมูลจำลอง/เฉพาะเครื่อง` เท่านั้น ไม่มี database, managed-provider, production recipe หรือ channel write.

#### Information architecture and primary actions

- route หลักคือ `/menu-development/:projectId`; reload, Back, Forward และ bookmark ต้องกลับมาที่ project เดิม;
- header แสดงชื่อ project, state ปัจจุบัน, สูตรตั้งต้น และ revision ที่กำลังเลือก โดย state ใช้ทั้งข้อความและรูปทรง ไม่พึ่งสีอย่างเดียว;
- desktop 1440px ใช้ project summary ด้านบน ตามด้วย revision selector และพื้นที่เปรียบเทียบสองคอลัมน์: `สิ่งที่เปลี่ยน/สมมติฐาน` กับ `ผลชิม/การตัดสินใจ`; ไม่ใช้ metric-card grid ซ้ำ ๆ;
- mobile 393px เรียงข้อมูลเป็นคอลัมน์เดียว โดยรักษา state, hypothesis, overall liking และ next action ไว้ก่อนข้อมูลรอง ห้ามบังคับเลื่อนแนวนอน;
- primary action มีเพียงหนึ่งรายการตาม state เช่น `ส่งรอบทดลองไปชิม`, `บันทึกผลชิม`, `อนุมัติสูตร`, `เริ่ม Pilot` หรือ `บันทึกผลตัดสิน Pilot`; action รอง เช่นพักหรือยกเลิกมีน้ำหนักภาพต่ำกว่า;
- revision history แสดงผู้บันทึกและเวลาแบบตรวจสอบได้ ไม่ซ่อนความเปลี่ยนแปลงไว้ในข้อความสรุปรวม.

#### Experiment and tasting facts

- Experiment Revision ต้องเก็บ starting recipe reference, ingredient diff, method diff, สมมติฐานหนึ่งบรรทัด, batch facts, ผู้บันทึก/เวลา, รูป, cost observation, observation, problem และ next action เป็นคนละ fact;
- ค่าว่างยังคงเป็นค่าว่างและแสดง blocker ที่ตั้งชื่อได้ ห้ามแปลงเป็นศูนย์หรือแต่งข้อมูลให้ดูครบ;
- tasting ballot ขั้นต่ำประกอบด้วย overall liking 1–10, สถานะ `พร้อม`, `ทดลองต่อ` หรือ `พัก`, สิ่งที่ได้ผล และสิ่งที่ควรเปลี่ยน;
- attribute score 1–5, purchase intent และ blind sample code เป็นข้อมูลเสริม ไม่บังคับถ้าไม่ได้ใช้ในการทดลองนั้น;
- กลุ่มผู้ชิม `เจ้าของ`, `ครัว` และ `ลูกค้าทดลอง` ต้องแสดงแยกกัน ระบบอาจแสดงค่าเฉลี่ยต่อกลุ่ม แต่ห้ามรวมเป็นคะแนนเดียวจนซ่อนความเห็นต่าง;
- ตารางคะแนนจัดตัวเลขชิดแนวเดียวและใช้ tabular figures; บนมือถือแสดง group, overall liking และ ready state ก่อน attribute รอง.

#### Pilot readiness and decision surface

- การเริ่ม Pilot fail-closed จนมี approved recipe reference, bounded Food Cost, approved Sales Item/price, SOP, safety/allergen/storage review, customer content และ owner approval ตามที่เกี่ยวข้อง;
- blocker แสดงเป็นรายการ `ขาดอะไร` และ `ต้องทำที่ไหน` โดยไม่เปิดเผยชื่อ schema หรือ adapter;
- pilot setup เก็บสาขา, channel, ช่วงวันที่ และ success measures แบบ explicit; ไม่มีค่าเริ่มต้นสมมติว่าพร้อม;
- review แสดงยอดขาย, feedback, cost/fee observation และ operating problems แยกหมวด เจ้าของเห็นหลักฐานก่อน action;
- `ส่งต่อผลิตเมนู` ต้องเป็น owner-only checkpoint ส่วน `ทดลองต่อ`, `พัก` และ `ยกเลิก` ต้องบันทึก actor และ timestamp;
- การตัดสินใจผ่าน Pilot เปลี่ยนสถานะเป็น `พร้อมส่งต่อผลิตเมนู` และสร้างคำขอ Menu Version เท่านั้น ห้ามเรียกว่าเผยแพร่แล้วจนกว่า Menu Production lifecycle จะ publish สำเร็จ.

#### States, accessibility and verification

- loading รักษาโครงหน้าและบอกว่ากำลังเปิด project ใด; empty state อธิบายวิธีเริ่ม experiment แรก; error บอกสิ่งที่เกิด สาเหตุที่คนเข้าใจ และวิธีลองใหม่;
- disabled action ต้องมี blocker ที่มองเห็นได้ใกล้ action; success ใช้ `role=status` และไม่บัง revision ที่กำลังอ่าน;
- form control หลักสูงอย่างน้อย 48px, touch target อย่างน้อย 44px, label/helper/error อยู่ติดกับ field ของตน และ focus-visible ชัดเจน;
- revision selector ที่มีรายการสั้นใช้ control ที่เห็นตัวเลือก ส่วนรายการยาวใช้ select/list; keyboard ต้องผ่านหัวข้อ, revision, ballot และ action ตามลำดับงาน;
- ก่อนรับ UI ต้องตรวจ desktop 1440×900 และ mobile 393×844 ด้วยข้อความไทยยาว, ไม่มีข้อมูล, blocker หลายรายการ และ feedback ต่างกลุ่ม โดยไม่มี horizontal overflow;
- visual acceptance ต้องผ่าน first-glance, empty-state, mobile readability, color-independence และ navigation-learnability tests; browser evidence อาจรอ lane ภายนอกได้แต่ต้องระบุ gap ตรง ๆ ห้ามอ้างว่าผ่านจาก unit test.

### Branch Commercial Configuration — active local tracer workflow

หน้า `สาขาและเมนู` เป็นชั้นหลัง Sales Item กลาง ไม่ใช่ที่สร้างสูตรของสาขา
ผู้ใช้เลือก Sales Item ID ให้แต่ละสาขา แล้วกำหนด commercial configuration แยก
ตามคู่ `สาขา × ช่องทาง` โดยไม่แก้ Recipe Master, Recipe Revision หรือ Recipe Cost.

- assignment เก็บ Sales Item ID เท่านั้น รายการซ้ำและชุดว่าง fail-closed;
- ช่องทางต้องมีทั้ง branch identity และ channel identity ห้ามใช้ชื่อ platform
  ลอย ๆ เป็นตัวตน;
- overhead รองรับบาทต่อรายการ, เปอร์เซ็นต์ยอดขาย และ pool รายเดือนหารด้วย
  forecast volume ที่ระบุชัด; pool/driver เดิมต้องยังตรวจสอบย้อนหลังได้;
- monthly-pool projection ใช้ exact fraction เข้าสูตรราคา ไม่ปัดทิ้งเงียบ ๆ;
- automation สร้างหรือแก้ draft ได้แต่อนุมัติไม่ได้; approved configuration
  แก้ในที่เดิมไม่ได้;
- assignment และ configuration ทุกฉบับมี `effectiveFrom` และ revision ของตนเอง;
  รายการที่มีผล ณ เวลาหนึ่งเลือกจากฉบับอนุมัติที่มี effective date ล่าสุดซึ่งไม่เกิน
  เวลานั้น และ effective date ซ้ำใน scope เดียวกันต้อง fail-closed แทนการเดา;
- managed persistence เก็บ assignment item เป็น FK ไป Sales Item กลาง และเก็บ audit
  actor/authority/time/revision จาก server; browser ส่งเฉพาะ business input กับ expected
  revision;
- M6 production persistence และ PostgREST ผ่าน release gate แล้ว; `managed-owner` เปิด
  `/branches` เมื่อ Auth, Commercial Foundation, Sales Catalog และ Branch Commercial
  snapshot โหลดครบ. หน้านี้สร้าง assignment จาก Sales Item ที่อนุมัติแล้วก่อน แล้วจึงสร้าง
  configuration จาก assignment ที่อนุมัติแล้ว พร้อมตรวจ effective date และ revision ก่อน
  owner approval;
- managed page เก็บ last-good snapshot ไว้เพื่อการวินิจฉัย แต่ปิดทุก mutation จนกว่า
  Foundation, Catalog และ Branch Commercial จะ refresh สำเร็จครบ. ห้าม retry write อัตโนมัติ
  และห้ามส่ง actor, authority หรือ timestamp จาก browser;
- หน้า local แสดงข้อมูลตัวอย่างพร้อมป้ายชัด และ runtime อื่นซ่อน navigation พร้อม
  route unavailable เพื่อไม่สร้าง dead-end หรืออ้างว่าต่อข้อมูลสาขาจริงแล้ว;
- desktop ใช้ branch cards สองคอลัมน์เมื่อพื้นที่พอ และ mobile เรียงหนึ่งคอลัมน์;
  controls สูงอย่างน้อย 44px, label อยู่กับ field, error/status มองเห็นได้.

### Sales Catalog — managed foundation contract

Sales Item เป็นตัวตนของสิ่งที่ขายจริงซึ่งอยู่ระหว่าง Recipe กับ Pricing โดยเป็น
ข้อมูลกลางของร้านและไม่ผูกกับสาขา สาขาเพียงเลือก Sales Item ไปขายภายหลัง ส่วนราคา
ค่าธรรมเนียม overhead และ external SKU อยู่ใน workflow ของตนเอง.

- Sales Item อ้าง Recipe Master และ Recipe Configuration ด้วย stable ID; ไม่คัดลอก
  BOM, วิธีทำ หรือ Recipe Cost เข้ามาเก็บซ้ำ;
- สถานะคือ `ฉบับร่าง`, `อนุมัติแล้ว` และ `เลิกใช้`; คำว่า `เผยแพร่` สงวนไว้ให้
  Menu Version เท่านั้น;
- แก้ชื่อ คำอธิบาย หรือ Recipe reference ได้เฉพาะฉบับร่าง; รายการอนุมัติแล้วหรือ
  เลิกใช้ต้องเปิดกลับเป็นฉบับร่างและขออนุมัติใหม่;
- internal code ไม่เปลี่ยนหลังสร้างและไม่ใช่รหัส Grab, FoodStory หรือ LINE MAN;
- automation ช่วยสร้างหรือแก้ฉบับร่างได้ แต่การอนุมัติ เปิดกลับ หรือเลิกใช้เป็น
  owner-only action พร้อม actor, timestamp และ revision;
- ก่อนอนุมัติ ระบบต้อง resolve Recipe Master และ Configuration จากเอกสารสูตรจริง;
  ถ้าสูตรต้องเลือก configuration แต่ยังไม่มีค่า หรือ reference หาไม่พบ ให้แสดง
  blocker และ fail-closed;
- Sales Item ไม่ pin Recipe Revision; Sales Item Price ต้อง pin Recipe Revision และ
  Cost Snapshot ที่ใช้คำนวณ ส่วน Menu Version freeze revision และราคาที่ลูกค้าเห็น;
- Recipe ที่หายหรือ reference เก่าไม่ทำลาย frozen Menu Version เดิม แต่ห้ามนำ
  Sales Item นั้นไปตั้งราคาใหม่หรือสร้าง Menu Version ใหม่จนกว่าจะ reconcile;
- managed route จะเปิดได้ต่อเมื่อมี Sales Catalog provider จริงและผ่าน release
  gate; M4–M7 ถูก apply และตรวจ read-back บน production main แล้ว แต่ web route/deploy
  ยังเป็น release step แยก;
- managed provider อาจแสดงจำนวนรายการกลางในหน้าตั้งค่าได้โดยไม่เปิด Pricing,
  Menu Production หรือ Branch Commercial; การมี dependency ภายในไม่เท่ากับ
  workflow พร้อมใช้งาน.
- เมื่อ refresh Sales Catalog ล้มเหลวหลังมี last-good list หน้าอาจคงรายการเดิมไว้เพื่อ
  วินิจฉัย แต่ต้องแสดง stale warning, ปิด create/approve/reopen/retire ทุกคำสั่ง และให้
  ผู้ใช้โหลดใหม่เอง. ห้าม retry write หรือใช้รายการเก่าต่อเหมือนเป็นข้อมูลปัจจุบัน.
- production ใช้ SECURITY DEFINER RPC ที่ owner เป็น Supabase `postgres` แบบ
  non-superuser ซึ่งมีสิทธิ์ resolve `auth.uid()`; table เปิด RLS, browser ไม่มี DML grant
  และเขียนได้ผ่าน fixed RPC เท่านั้น. `cookbook_commercial` ถูก expose ผ่าน PostgREST
  แล้วและเก็บเฉพาะ membership จริง ไม่มี synthetic user บน production.

### Price Set and Sales Item Price — corrected local contract

`Price Set` เป็นชุดบริบทของราคาในหนึ่งคู่สาขา/ช่องทาง ไม่ใช่ราคาเดี่ยวของหนึ่ง
Sales Item. ราคาต่อรายการใช้ตัวตน `Sales Item Price` แยกต่างหาก เพื่อไม่ให้
branch/channel metadata ถูกทำซ้ำและเพื่อให้ Menu Version อ้างราคาที่อนุมัติแล้วได้ตรงตัว.

- Price Set ถือ code, name, branch, channel, currency, rounding policy และ lifecycle
  `draft → active → retired`; activation เป็น owner-only และต้องมี Sales Item Price
  ที่อนุมัติแล้วอย่างน้อยหนึ่งรายการ;
- Sales Item Price อ้าง Price Set และ Sales Item อย่างละหนึ่งตัว พร้อม pin Recipe
  Revision และ Cost Snapshot ก่อนส่งตรวจ; proposal, manual override และราคาที่เจ้าของ
  อนุมัติเป็นคนละ fact;
- rounding policy เป็นกติกาของ Price Set และ entry ทุกตัวที่ใช้ activate ชุดนั้นต้อง
  ใช้ policy เดียวกัน; การเปลี่ยน policy ใน draft ต้อง reprice entry อย่าง explicit;
- ราคาที่อนุมัติแล้วแก้ในที่เดิมไม่ได้; การเปลี่ยนราคาจริงต้องสร้าง revision/entry ใหม่
  และเก็บ history เดิม;
- Menu Version รับเฉพาะ approved-price projection ที่มี `priceSetId`,
  `salesItemPriceId`, `salesItemId`, Recipe Revision reference และราคาลูกค้าที่เก็บไว้;
  ห้าม live-recalculate หรือรับ Cost Snapshot, fee, overhead, margin และ override evidence;
- managed persistence ใช้ deep gateway เพียง `load()` และ `execute(command)`;
  command เป็น discriminated union ที่ map ไป fixed RPC allowlist และห้ามรับ actor,
  authority หรือ timestamp จาก client;
- ส่งตรวจและอนุมัติราคาต้องแนบ `PricingCalculationEvidence` จาก calculation kernel
  เวอร์ชันเดียวกับหน้าเว็บ โดย pin Recipe Revision, Cost Snapshot, scenario, rounding
  policy, proposal และ manual override ให้ครบ; DB ตรวจความสอดคล้องกับ row และเก็บ
  evidence ใน audit ส่วน adapter คำนวณซ้ำทุกครั้งที่อ่าน ห้ามเขียน pricing math ซ้ำ
  เป็น SQL อีกชุด;
- ราคาในสถานะ `review` ต้องปรากฏในคิว `รอเจ้าของอนุมัติ` บนหน้า Pricing เดียวกัน
  เพื่อให้ผู้ตรวจเห็นรายการค้างและหลักฐานราคาโดยไม่ต้องจำ deep link. เจ้าของอนุมัติได้
  จากคิว ส่วน member ที่เชื่อถือได้ถอนรายการกลับ `draft` ได้เมื่อต้องแก้ไข; การถอนต้อง
  เพิ่ม revision และ audit ผ่าน server โดยห้ามปลดล็อกแถวเดิมเงียบ ๆ;
- คิวต้องมี empty, loading, error, stale และ disabled state ที่ซื่อสัตย์. การส่งตรวจในรุ่นแรก
  ไม่ได้หมายถึงส่งอีเมลหรือ push notification; UI ห้ามอ้างว่ามีการแจ้งเตือนจนกว่าจะมี
  notification integration จริง;
- adapter อ่าน `price_set`, `price_set_audit`, `sales_item_price` และ
  `sales_item_price_audit` แบบ exact/fail-closed, ตรวจ canonical text, millisecond
  timestamp, revision, lifecycle, latest-audit/current-row coherence และคู่
  `(priceSet, Sales Item)` ที่ยังใช้งานไม่ให้ซ้ำ;
- managed provider เก็บ last-good snapshot เมื่อโหลดหรือ mutation ล้มเหลว, กัน command
  ซ้อน และ reload จาก server หลัง mutation; provider ถูก mount ได้เฉพาะ
  `managed-owner` ที่ composition root ส่ง gateway จริงเข้ามา;
- M5 production persistence และ PostgREST ผ่าน release gate แล้ว; `managed-owner`
  เปิด Pricing ที่ `/pricing/managed` เมื่อ Auth, Commercial Foundation, Sales Catalog
  และ Pricing snapshot โหลดครบเท่านั้น. หน้านี้สร้าง Price Set ตามสาขาและช่องทาง,
  สร้าง Sales Item Price จาก Recipe Cost ที่ผู้ใช้ pin กับ Cost Snapshot ที่อนุมัติ โดย Pricing
  ไม่คำนวณหรือแก้ต้นทุนสูตร, แยก channel fee
  และ Food Cost target ออกจากต้นทุนสูตร และส่ง calculation evidence เดิมผ่าน lifecycle
  `draft → review → approved` ก่อนเจ้าของเปิดใช้ Price Set. การเปิดใช้พิจารณาเฉพาะราคา
  ที่ยังไม่ retired: ต้องมีอย่างน้อยหนึ่งราคา, ทุกอัน approved และใช้ rounding policy เดียวกับ set;
- managed Pricing ห้ามใช้ Local Tracer fixture และห้ามส่ง actor, authority หรือเวลา
  จาก browser. เมื่อ dependency ใดโหลดล้ม หน้าต้อง fail-closed พร้อม retry ทุก source
  ที่ต้องใช้, ห้ามแสดงฟอร์มจาก snapshot ที่ยังไม่ครบ และห้าม mutation เมื่อกำลังแสดง
  last-good snapshot ที่ refresh ล่าสุดล้มเหลว;
- managed commercial UI ต้องใช้ token `--cb-*` จาก `product.css` เท่านั้น, คง touch target
  อย่างน้อย 44px, แสดง disabled/error/stale state ด้วยข้อความ และยุบฟอร์มเป็นหนึ่งคอลัมน์
  ที่ viewport ไม่เกิน 48rem.

### Menu Version — managed persistence contract

Menu Version เป็น publication identity แยกจาก Recipe, Sales Item, Price Set,
Branch Assignment และ Campaign. หนึ่ง version อาจถูก rollout ให้หลายสาขาได้เมื่อ
เนื้อหาและราคาที่ลูกค้าเห็นเหมือนกัน แต่ห้ามคำนวณราคาใหม่ระหว่าง publish.

- item ทุกตัว pin `salesItemId`, `recipeRevisionId`, `priceSetId` และ
  `salesItemPriceId` ที่อนุมัติแล้ว พร้อมคัดลอกเฉพาะชื่อ คำอธิบาย รูป หมวด ลำดับ
  และราคาที่ลูกค้าเห็นเข้าสู่ snapshot;
- Price Set และ branch assignment ที่ใช้ยืนยัน item ต้องอยู่สาขาเดียวกัน; assignment
  ของสาขาอื่นห้ามทำให้ item ผ่าน readiness แม้มี Sales Item เดียวกัน;
- Menu Version ใช้ lifecycle `draft → review → approved → scheduled → published → retired`;
  draft write ทำได้โดย member แต่ approve/schedule/publish/retire เป็น owner-only;
- Menu Version ในสถานะ `review` ต้องรวมอยู่ในคิวรอเจ้าของอนุมัติของหน้า Menu Production.
  เจ้าของอนุมัติจากคิวได้ และ member ถอนกลับ `draft` เพื่อแก้ไขได้โดยเพิ่ม revision/audit;
  ห้ามทำให้รายการ review หายไปจากทั้งคิวและรายการทั่วไปจนผู้ใช้หาไม่พบ;
- browser ส่ง business input กับ expected revision เท่านั้น; actor, authority และเวลา
  มาจาก server และทุก transition เพิ่ม revision พร้อม audit ใน transaction เดียวกัน;
- publication สร้าง frozen snapshot แบบ append-only. การ retire ไม่แก้ snapshot เดิม
  และ customer projection ห้ามมี Recipe Cost, Cost Snapshot, fee, overhead, margin,
  readiness evidence หรือ manual override;
- PostgreSQL ใช้ FK เฉพาะ identity กลางที่มีจริงใน `cookbook_commercial`; Recipe
  Revision และ asset/category reference ที่ยังอยู่ภายนอก schema เป็น validated text;
- managed adapter ต้อง replay lifecycle/audit, ตรวจ current-row/item/snapshot coherence
  และ fail-closed ต่อ response ที่ไม่ canonical;
- M7 production persistence และ PostgREST ผ่าน release gate แล้ว. managed-owner เปิด
  `/menus/managed` เมื่อ Menu Version, Pricing, Sales Catalog, Branch Commercial และ
  Commercial Foundation โหลดครบ โดยหน้าอนุมัติ/เผยแพร่ต้องตรวจ dependency ปัจจุบันซ้ำ
  และห้ามเชื่อ readiness attestation เก่าหากราคา ชุดเมนู หรือคอนฟิกเปลี่ยนแล้ว;
- สิ่งที่ระบบพิสูจน์ไม่ได้จาก relational data เช่น Recipe Revision approval, Food Cost
  coverage, SOP และ safety reviews ต้องเริ่มเป็น `missing` และให้เจ้าของยืนยันอย่างชัดเจน
  ใน draft. ห้ามตั้งค่าให้ผ่านอัตโนมัติเพียงเพื่อให้ workflow เดินต่อ.
- หน้า Menu Production ต้องแสดงส่วน `เมนูลูกค้าและงานพิมพ์` เสมอ แม้ยังไม่มี publication
  เพื่อบอกขั้นที่ขาด. ลิงก์พิมพ์เปิดได้เฉพาะ frozen publication snapshot หลัง `published`;
  draft/review/approved/scheduled ห้ามถูกพิมพ์เป็นเมนูลูกค้าจริง.

### Customer Menu Layout Template — active local print tracer workflow

หน้าพิมพ์เมนูลูกค้าใช้ `MenuLayoutTemplate` แยกจาก frozen Menu Version.
เปลี่ยนขนาดกระดาษ แนว คอลัมน์ จำนวนชุด หรือ density ได้โดยชื่อ คำอธิบาย ลำดับ
และราคาที่อนุมัติแล้วต้อง byte-equivalent กับ snapshot เดิม.

- รองรับ A4/A3, portrait/landscape, จำนวนคอลัมน์ที่ bounded ตามพื้นที่ และ
  หนึ่ง/สอง panel ต่อแผ่น; query string เก็บทุก fact เพื่อ refresh/bookmark ได้;
- unsupported combination และ deep link ที่ระบุไม่ครบ fail-closed;
- menu item ใช้ `break-inside: avoid`; ระบบไม่ตัดหรือย่อขนาดอักษรเงียบ ๆ;
- density ใช้ token `comfortable` หรือ `compact` เท่านั้น ไม่รับ arbitrary CSS;
- preview ต้องพอดีกับ viewport โดยไม่บังคับเลื่อนแนวนอน ส่วน hidden measurement
  ใช้ขนาด mm จริงเพื่อตรวจ overflow ก่อนเปิดปุ่มพิมพ์;
- bundle `NNTN Noto Sans Thai` และรอ `document.fonts.ready` ก่อนวัด เพื่อให้
  metric ไทยคงที่ข้าม macOS, Windows และ CI;
- UI controls, status และปุ่มย้อนกลับไม่พิมพ์ออกกระดาษ; `@page size` เป็นผู้กำหนด
  ขนาดและแนวจริงของ output;
- unit test พิสูจน์ identity/content isolation เท่านั้น การรับงานต้องมี browser/PDF
  matrix สำหรับข้อความไทยยาวและเมนู 10 รายการก่อนประกาศว่า template ผ่านจริง.

### Manual Menu Rollout — active local tracer workflow

หลัง Menu Version อยู่สถานะ `เผยแพร่แล้ว` เจ้าของหรือผู้ปฏิบัติงานต้องเห็นงาน
manual แยกตามคู่ `สาขา × ช่องทาง` และยืนยันได้ว่ารายการภายนอกถูกจัดการแล้ว
โดยไม่ทำให้ระบบอ้างว่าได้ส่งข้อมูลออกไปเอง

#### Product boundary

- rollout อ้างอิง frozen published snapshot เดิมและห้ามแก้ชื่อ ราคา หมวด หรือ
  Menu Version ผ่าน checklist;
- หนึ่ง task ต้องมี branch identity และ channel identity ชัดเจน ห้ามใช้ label
  อย่างเดียวแทนตัวตน;
- การยืนยัน task เก็บ external SKU, ผู้ยืนยัน, เวลา และ screenshot reference
  แบบ optional เป็นคนละ fact;
- AI/automation อาจเตรียมรายการ task แต่ห้ามกดยืนยันแทนเจ้าของหรือ operator;
- local tracer ใช้เป้าหมายจำลองที่ติดป้ายชัด ไม่มี external API, database,
  managed provider หรือ production write.

#### Interaction and states

- checklist แสดงหลัง publication เท่านั้น; ก่อนหน้านั้น output lane คงสถานะ
  รอ publication/configuration ตามจริง;
- task ที่รอทำแสดงสาขา ช่องทาง ช่องกรอก external SKU และ primary action
  `ยืนยันเสร็จ`; ค่า SKU ว่างต้องไม่เปิด action;
- task ที่เสร็จแล้วแสดงสถานะ ผู้ยืนยัน เวลา และ SKU โดยใช้ข้อความ/โครงสร้าง
  ไม่พึ่งสีอย่างเดียว และแก้ซ้ำจากหน้าจอนี้ไม่ได้;
- progress แสดง `เสร็จ x จาก y` และห้ามซ่อน task ที่ยังค้าง;
- form control และปุ่มสูงอย่างน้อย 44px, label อยู่ติด input, focus-visible ชัด,
  mobile 393px ต้องเรียงเป็นคอลัมน์เดียวโดยไม่เลื่อนแนวนอน;
- error บอกให้ตรวจ SKU/สถานะแล้วลองใหม่ ไม่แสดงชื่อ adapter, schema หรือ stack.

### Food Cost recipe URLs — active product workflow

- หน้า `ต้นทุนสูตร` ใช้ route สูตร `#/food-cost/:recipeId` เป็นที่อยู่ถาวรของรายละเอียดแต่ละ Recipe Master;
- การเลือกสูตรต้องเปลี่ยน URL เพื่อให้ Refresh, Back, Forward, bookmark และการส่งลิงก์กลับมาสูตรเดิม;
- route ฐาน `#/food-cost` เลือกสูตรแรกด้วย history replacement ไม่สร้างรายการ Back ที่ไม่มีความหมาย;
- recipe ID ที่ไม่มีจริงต้องแสดง not-found ที่คนเข้าใจ ห้ามแอบเปิดสูตรอื่น;
- route เป็น presentation state เท่านั้น ไม่สร้างข้อมูลต้นทุนหรือ persistence ชุดใหม่.

### Runtime capability and Production Integration status

เมนูนำทาง route guard และหน้า `ตั้งค่า` ต้องอ่าน capability จาก contract เดียวกัน
เพื่อไม่ให้ผู้ใช้เห็นลิงก์ที่เปิดแล้วพบ dead end และไม่ให้ UI อ้างว่าระบบจริงพร้อมเพียง
เพราะ domain/local tracer ทำงานแล้ว

- capability ขั้น owner แยกเป็น `จัดการสูตร`, `ต้นทุนสูตร`, `พัฒนาเมนู`, `ตั้งราคา`,
  `ผลิตเมนู` และ `สาขา/ช่องทาง`;
- `local-filesystem` เปิด workflow เหล่านี้เพื่อทดสอบ framework โดยต้องติดป้ายว่าเป็น
  Local Tracer และไม่ใช่ข้อมูลจริง;
- `managed-owner` เปิดเฉพาะ workflow ที่มี transport และหน้าจอจริง ปัจจุบัน Sales Catalog,
  Pricing, Branch Commercial และ Menu Production เปิดแล้ว ส่วน Menu R&D ยังอยู่สถานะ
  `รอเชื่อมระบบจริง` จนมี provider กับ route ที่ผ่าน release gate;
- การเปิด product workflow ใน `managed-owner` ต้องมาจาก integration object ที่มีทั้ง
  Provider boundary, route element จริง และ entry path ที่อยู่ใต้ namespace ของ workflow;
  ห้ามเปิดด้วย boolean readiness แยกจาก route;
- navigation target ต้องอ่านจาก integration object เดียวกับ route element; entry path ว่าง
  หรืออยู่นอก namespace ต้องถูกปฏิเสธและคงสถานะ `รอเชื่อมระบบจริง`;
- Local Tracer providers ต้อง mount เฉพาะ `local-filesystem` และห้ามถูก mount เป็น fallback
  ใน `managed-owner`;
- `fixture-demo` และ `managed-kitchen` ไม่เปิด owner-only capability;
- หน้า `ตั้งค่า` แสดง runtime ปัจจุบัน รายการ capability และเหตุผล แต่ห้ามใช้คำว่า
  พร้อมขึ้น production;
- identity, provider resources/secrets, branch/channel records, backup/restore,
  staging evidence, actual-device print และ deploy/cutover เป็น release gate แยกเสมอ.

### Commercial foundation — accepted local contract

- Product workflow persistence ใช้ schema `cookbook_commercial`; ห้ามปน owner-authored
  lifecycle truth กับ `sales_ops` ซึ่งเป็น POS import/analytics.
- Branch และ Channel เป็น canonical identity คนละ entity กับชื่อแสดงผลหรือค่าที่สังเกตจาก
  POS summary; workflow foreign key ต้องรอ identity เหล่านี้.
- สิทธิ์ owner มาจาก trusted membership ที่ผูก `auth.uid()` เท่านั้น. `displayName`, email
  label และ user-editable metadata ใช้แสดงผลได้แต่ห้าม authorize transition.
- contract local ต้อง parse exact shape, reject duplicate/invalid identity และรายงาน
  `MISSING_ACTIVE_OWNER`, `MISSING_ACTIVE_BRANCH`, `MISSING_ACTIVE_CHANNEL` แบบ fail-closed.
- role ที่มีสิทธิ์ใน foundation แรกมีเพียง `owner`; operator/kitchen role ต้องมี decision
  และ permission matrix แยกก่อนเพิ่ม.
- local contract หรือ ADR ไม่ทำให้ managed capability พร้อม. Route เปิดได้ต่อเมื่อมี provider
  จริงตาม composition contract และ release gates ผ่านครบ.
- เจ้าของระบบตรวจ foundation ที่หน้า `ตั้งค่า`; แสดงเฉพาะจำนวนสาขา จำนวนช่องทาง และ
  รายการที่ยังขาด ห้ามแสดง user ID, database schema, RPC, adapter หรือรายละเอียด error ภายใน.
- เมื่อ production foundation ผ่าน release gate แล้ว หน้า `ตั้งค่า` เป็น addressable owner surface
  สำหรับสร้าง Branch/Channel canonical และแก้เฉพาะชื่อแสดงผล. code เป็น business identity ที่
  ล็อกหลังสร้าง, ทุก update ส่ง expected revision, ไม่มี delete/deactivate จนกว่า schema จะรองรับ
  lifecycle นั้นอย่าง explicit และห้ามสมมติสถานะเพิ่มจาก row existence;
- create/edit ต้องปิดทั้งหมดเมื่อกำลัง save หรือเมื่อหน้าแสดง last-good snapshot หลัง refresh ล้มเหลว.
  revision conflict แสดงข้อความทั่วไปและบังคับ refresh ก่อนแก้ต่อ ห้าม retry mutation อัตโนมัติ;
- สถานะต้องครอบคลุม loading, ready, stale-with-warning และ error พร้อมปุ่มลองใหม่ไม่น้อยกว่า
  44px; แสดงส่วนนี้เฉพาะเมื่อ composition root ผูก managed provider จริง.
- การผูก foundation ไม่เปิด Menu R&D, Pricing, Menu Production หรือ Branch Commercial.
  แต่ละ workflow ต้องมี persistence contract และ provider route ของตนเองก่อน.
- `managed-owner` ต้องตรวจ Supabase Auth session ก่อน mount managed data provider;
  anonymous/error state แสดงหน้าเข้าสู่ระบบแบบ fail-closed และห้ามยิง workflow query ล่วงหน้า;
- composition root ต้องสร้าง commercial session/foundation/catalog/pricing/branch/menu gateways
  จาก Supabase client เดียว เพื่อให้ทุก workflow ใช้ session เดียวกันและไม่เกิด auth state แยก;
- การ bind managed gateway เพื่ออ่านสถานะใน Settings ยังไม่เปิด navigation ของ workflow;
  route เปิดเมื่อมี managed page ที่ใช้ managed context จริงเท่านั้น ห้ามนำ Local Tracer page
  ซึ่งมี fixture/actor/time จำลองมาใช้กับ production data.
- surface นี้เป็นทั้งสถานะความพร้อมและ owner editor ของ canonical identity เท่านั้น ไม่ใช่พื้นที่
  ตั้งค่าราคา ค่าธรรมเนียม เมนูประจำสาขา หรือคำยืนยันว่า production พร้อมใช้งาน; layout ต้องไม่
  เลื่อนแนวนอนที่ 393px, 1280px และ 1440px, control สูงอย่างน้อย 44px และใช้ token `--cb-*`.

กติกา URL ทั้งระบบอยู่ใน [`2026-08-13-app-wide-routing-deep-link-contract.md`](./superpowers/specs/2026-08-13-app-wide-routing-deep-link-contract.md). ทุก resource หรือมุมมองที่ควรกลับมาเปิดซ้ำ ส่งต่อ คั่นหน้า รีเฟรช หรือใช้ Back/Forward ต้องเป็น Addressable UI; modal, toast, hover และ input ที่ยังไม่บันทึกไม่ต้องมี deep link.

### Recipe Editor — active product workflow

ผู้ใช้เปิดสูตรจากคลังแล้วกด `แก้ไขสูตร` เพื่อแก้ข้อมูลทั่วไป เพิ่ม ลบ เปลี่ยนชื่อ และเรียงวัตถุดิบ กรอกปริมาณ เลือกหน่วยหน้างาน และจัดลำดับวิธีทำ ช่องที่ยังไม่มีข้อมูลปล่อยว่างได้และแสดง `ทีมครัวเติมภายหลัง` โดยไม่เปลี่ยนทั้งแอปให้เป็นหน้าตรวจข้อมูล

- Recipe Detail เป็น read-first; editor เป็น action ที่ตั้งใจเปิด
- รายการวัตถุดิบใช้คอลัมน์ชื่อ ปริมาณ หน่วย และการจัดการแถวแบบฟอร์มมาตรฐาน
- หน่วยมาตรฐานเลือกจากรายการ และมี `หน่วยอื่น` สำหรับเก็บข้อความตามหน้างานแบบ verbatim
- primary action คือ `บันทึกสูตร`
- คำศัพท์เชิงระบบและการย้ายข้อมูลไม่ปรากฏบนหน้าจอปกติ
- Library แสดงครบ 87 สูตร; สูตรที่ยังไม่มีรายละเอียดเปิดและแก้ไขได้ตามปกติ

### Historical source-fill workflow — not the default product UI

เทียบลายมือ, DOCX, V2 และรายการจากเว็บเดิม โดยค่าจากลายมือใหม่เป็นหลักเมื่อมีการแก้ ผู้ใช้เห็น provenance และ unresolved items เป็นชื่อเมนู ไม่ต้องไล่หารหัส

ข้อกำหนดในส่วนนี้รักษาไว้เพื่อความถูกต้องของข้อมูลเดิมและเครื่องมือขั้นสูงเท่านั้น Active product workflow และข้อความบนจอให้ยึด Recipe Editor specification ลงวันที่ 2026-08-10 เมื่อข้อความขัดกัน

#### Operator fill-surface contract

ผู้ใช้หลักคือเจ้าของร้านที่ถามข้อมูลจากทีมครัวแล้วกรอกคำตอบ ไม่ใช่นักบัญชีหรือผู้ดูแล schema หน้าหลักจึงต้องสื่อสารด้วยคำถามจากงานจริงและไม่แสดงชื่อ field ภายใน เช่น `owner_confirmation`, `serving_note`, `cost_basis_text`, provenance หรือ decision status เป็นภาษาหลัก

- ต่อวัตถุดิบมีคำถามหลักเดียว: `ทีมครัวใช้เท่าไร?`
- แสดงตัวอย่างคำตอบที่รักษาหน่วยครัว เช่น `30 กรัมต่อจาน`, `1 ทัพพี`, `ครึ่งช้อนโต๊ะ`
- แสดงค่าปัจจุบันแบบอ่านง่ายว่า `ตอนนี้ใช้: …` แทน `candidate_text` หรือ `ค่าที่ใช้แสดง`
- ข้อมูลต้นทาง สถานะเชิงเทคนิค ปริมาณตอนเสิร์ฟ และปริมาณสำหรับคิดต้นทุนอยู่ใน `ตัวเลือกเพิ่มเติม` ซึ่งปิดเป็นค่าเริ่มต้น
- ช่องเพิ่มเติมต้องระบุว่าไม่บังคับและอธิบายว่าใช้เมื่อใด ห้ามให้ผู้ใช้เข้าใจว่าต้องกรอกครบทุกช่อง
- ข้อความผิดพลาดบอกสิ่งที่ต้องทำต่อ เช่น `กรอกปริมาณที่ทีมครัวใช้ก่อน` ไม่ใช้ศัพท์ provenance หรือ validation
- การซ่อนข้อมูลเป็น presentation เท่านั้น V5 raw-document mapping, readiness, blocker history และ validation contract ต้องคงเดิม

หลักวัดความสำเร็จ: ผู้ใช้ที่ไม่รู้จัก schema ต้องสามารถเลือกสูตร เห็นวัตถุดิบ และกรอกปริมาณหลักได้โดยไม่ต้องอ่านคู่มือหรือถามความหมายของชื่อช่อง

#### Operator worksheet visual contract

หน้า Recipe Studio เป็นสมุดกรอกสูตรสำหรับเจ้าของร้านที่นั่งกรอกข้อมูลจากคำตอบของทีมครัว งานหลักมีลำดับเดียว: เลือกสูตร → กรอกปริมาณหรือวิธีทำที่ขาด → บันทึกฉบับร่าง V5

- หัวหน้ากระชับและสรุปตัวเลขจากไฟล์ในบรรทัดเดียว ห้ามใช้ metric-card grid หรือ hero-stat layout
- desktop ใช้รายชื่อสูตรกว้าง 256px และ editor แบบ fluid ซึ่งจำกัดความยาวเนื้อหาไว้ประมาณ 768px; ห้ามยืดช่องกรอกตามความกว้างจอ
- ใช้ surface หลักเพียงชั้นเดียว แบ่งรายการด้วย spacing และเส้นคั่น ห้ามทำ card ซ้อน card
- ไม่ใช้ eyebrow ตัวพิมพ์ใหญ่, หมายเลข `01/02` เชิงตกแต่ง, แถบสีด้านข้างรายการที่เลือก, glass blur หรือสีครีมเป็นพื้นหลัง
- ลำดับสายตาต่อวัตถุดิบคือชื่อวัตถุดิบ → ค่าปัจจุบัน → คำถามและช่องกรอก → ตัวเลือกเพิ่มเติม
- รายการที่เลือกใช้ full border/background state; สถานะต้องมีข้อความกำกับและไม่พึ่งสีอย่างเดียว
- ใช้ spacing scale `4, 8, 12, 16, 24, 32`, radius `8, 16`, input สูงอย่างน้อย 48px และสีเทาอมเย็นแทน neutral สีครีม
- mobile ประมาณ 400px วางรายชื่อสูตรเหนือ editor, รักษาช่องกรอกและปุ่มหลักเต็มความกว้าง และเลื่อนข้อมูลเทคนิคไปหลัง disclosure
- มี primary action เดียวคือ `บันทึกฉบับร่าง V5`; action อื่นต้องเบากว่าและไม่แข่งขันกับปุ่มบันทึก

การจัดวางนี้เป็น presentation contract เท่านั้น ห้ามเปลี่ยน raw-document persistence, edit payload, readiness predicate, blocker history, optimistic concurrency หรือ V4 checksum gate

#### NNTN Kitchen Ledger aesthetic contract

ชั้นภาพของ Recipe Studio ใช้แนว “แฟ้มสูตรครัว NNTN” เพื่อให้หน้ากรอกข้อมูลมีเอกลักษณ์ของร้านโดยไม่เปลี่ยนกลับเป็น dashboard หรือเพิ่มองค์ประกอบที่แข่งขันกับงานกรอก

- เก็บ layout และลำดับงานของ operator worksheet เดิมทั้งหมด
- ใช้หัวสูตรสีเขียวเข้มแบบปกแฟ้มเป็น visual signature เพียงจุดเดียว พร้อมเส้นทองเหลืองแบบจำกัด
- ชื่อสูตรเป็นจุดเด่นที่สุดใน editor; ประเภทสูตร revision และสถานะเป็น metadata รอง
- รายชื่อสูตรใช้พื้นเทาอมเขียว และรายการที่เลือกใช้พื้นเขียวอ่อนพร้อมกรอบเต็ม ไม่ใช้แถบสีด้านข้าง
- section heading ใช้เส้นคั่นแบบ ledger และช่องกรอกใช้กรอบคมชัดขึ้น แต่ไม่เพิ่ม card ต่อวัตถุดิบ
- สีทองเหลืองใช้เฉพาะเส้นหัวแฟ้ม focus detail หรือ metadata สำคัญ ไม่ใช้เป็นพื้นหลักหรือกระจายทั่วหน้า
- ใช้ฟอนต์ระบบที่รองรับภาษาไทยเป็นหลัก ห้ามเพิ่ม web-font dependency ใน local pilot
- motion, gradient text, glass effect, metric cards, nested cards และพื้นครีมยังเป็นข้อห้ามเดิม

ความสวยงามรอบนี้เป็น presentation-only เช่นกัน ห้ามเปลี่ยน V5 persistence/readiness/validation หรือข้อมูลต้นทาง

### Work-stage Editor

แก้และดู projection แยก Prep, Cook และ Service โดยข้อมูลยังมาจาก RecipeVersion เดียว

### Step Media Editor

แนบ เลือก เรียง และระบุชนิดรูปต่อขั้นตอน มี preview อัตราส่วนที่ใกล้การพิมพ์จริง

### Print Center

เลือกเมนู จุดงาน template batch multiplier และ revision status แล้วดู preview ก่อนพิมพ์

## 9. Printing Rules

### Default template

A5 landscape เป็นเอกสารหลักของจุดงาน A4 portrait two-up วาง A5 สองใบพร้อมเส้นตัด

### Step-photo layout

ใช้ layout ที่ผู้ใช้เลือกแบบ A:

- รูปอยู่คู่กับ instruction ของขั้นตอน;
- หนึ่งหน้าแสดงประมาณ 3–4 visual steps ตามความยาวจริง;
- เรียงซ้ายไปขวา บนลงล่างตามลำดับทำงาน;
- รูปมีเลขขั้น ชนิดรูป คำอธิบาย และ measurement annotation เมื่อมี;
- content เกินพื้นที่สร้าง continuation page ห้ามตัดหรือย่อจนอ่านไม่ได้;
- เมื่อขั้นใดไม่มีรูป layout คืนพื้นที่ให้ข้อความ;
- service image แยกตาม vessel และระบุให้ชัดว่าเป็นจานหรือกล่องใด.

### Shared dependency rule

การพิมพ์ complete pack เรียง Prep → Cook → Service และพิมพ์ prepared dependency เดียวเพียงครั้งเดียว เว้นแต่ผู้ใช้เลือกพิมพ์ซ้ำอย่างชัดเจน

### Draft rule

Blocker ของสูตรและวิธีทำยังคงสร้าง `DRAFT — ข้อมูลไม่ครบ` ตามกฎเดิม แต่การขาดรูปเพียงอย่างเดียวไม่สร้าง draft

## 10. Prototype Data and Persistence

Prototype ใช้ข้อมูล versioned ใน repository และ local sample assets เพื่อพิสูจน์ UI, graph, media ordering และ print layout:

- ไม่มี Supabase write;
- ไม่มี production upload;
- file picker อาจใช้ preview เพื่อทดสอบ interaction แต่ไม่อ้างว่าบันทึกข้ามอุปกรณ์;
- reload คืนสู่ fixture ที่ versioned ไว้;
- UI ต้องแสดง `Prototype · ข้อมูลจำลอง/เฉพาะเครื่อง` อย่างชัดเจน;
- source recipe fixtures และ sample media manifest ต้อง export/import ได้เป็นไฟล์มาตรฐานที่ส่งต่อให้ Supabase migration ภายหลังได้

เมื่อเปิด persistence phase ให้แทนที่ prototype repository adapter ด้วย Supabase adapter โดยไม่เปลี่ยน domain model หรือ print functions

## 11. Future Supabase Contract

Production NNTN และ CookingBook ใช้ Supabase project เดียวกันได้ แต่ frontend แยกกัน

แนว schema เป้าหมาย:

```text
cookingbook.ingredients       shared canonical ingredient master
cookingbook.recipes           costing/BOM identity where already canonical
kitchen.recipe_versions       kitchen source and revision records
kitchen.recipe_lines          kitchen quantities and component links
kitchen.work_steps            ordered stage steps
kitchen.media                 media metadata
kitchen.step_media            step/media relationships
storage bucket: kitchen-media image binaries
```

การสร้าง schema, migration, RLS และ bucket ไม่อยู่ใน prototype scope ต้อง review กับ owner ของ Supabase ก่อน production mutation

## 12. Intelligent Behavior in V1

คำว่า intelligent ใน V1 หมายถึง rule-based assistance ที่ตรวจสอบได้:

- สร้าง dependency-first print pack;
- แยก projection ตามจุดงานอัตโนมัติ;
- แนะนำ A5 template;
- pagination โดยไม่ตัดเนื้อหา;
- ตรวจ missing method, quantity/unit, source conflict และ photo coverage;
- เตือนรูปที่อาจไม่ตรงหลัง revision;
- รักษา no-guess conversion rule.

V1 ไม่มี generative AI ที่แก้สูตรหรือสร้าง conversion เอง Future AI อาจช่วยร่าง caption, tag รูป หรือสรุป gap ได้ แต่ผลลัพธ์ต้องผ่านคนก่อนเป็น SOT

## 13. Error and Safety Behavior

- Missing image: render text-only and record a non-blocking media gap
- Broken image path: show a clear placeholder in preview; print omits the broken image and retains caption/error marker in draft mode
- Missing recipe dependency: block approved printing and name the missing recipe
- Dependency cycle: block bundle generation and show the cycle by recipe name
- Missing source quantity/unit: never infer; show unresolved state
- Supabase unavailable in future phase: preserve unsaved local form state and do not claim save success
- Upload failure in future phase: keep selected file locally until retry or explicit discard

## 14. Testing and Acceptance

### Unit tests

- ingredient/component distinction;
- dependency ordering and deduplication;
- work-stage projection;
- step media ordering and reuse;
- optional missing media behavior;
- revision media review flag;
- A5 and two-up page planning;
- pagination with mixed photo and text steps;
- no unit conversion side effects.

### Browser tests

- recipe search and graph navigation;
- stage switching;
- media attachment preview and reordering;
- no blank image space when media is missing;
- plate/delivery/cup variants;
- A5 and A4 two-up print preview at desktop and narrow widths;
- clean console and local-only network boundary in prototype.

### Acceptance scenarios

1. ผู้ใช้เปิดเมนูข้าวหน้าเนื้อตุ๋นและเห็น prepared dependencies โดยชื่อ
2. Service document แสดงข้าวหอมมะลิหุงสุก 180 กรัม และไม่แสดง raw cost basis 72 กรัม
3. ขั้นตอนที่มีสามรูปแสดงตามลำดับพร้อม caption บน A5
4. ขั้นตอนที่ไม่มีรูปยังพิมพ์ได้โดยไม่มีกรอบว่าง
5. ภาพจัดเสิร์ฟจานและกล่องเดลิเวอรีแยกกันได้
6. complete pack เรียง Prep → Cook → Service และไม่พิมพ์สูตรเตรียมซ้ำ
7. สูตรที่ขาดวิธีทำยังเป็น draft แต่สูตรที่ขาดเฉพาะรูปไม่เป็น draft
8. ไม่มี request ไป production Supabase จาก prototype

## 15. Delivery Sequence

1. Preserve the current static prototype as reference and fixture source
2. Scaffold isolated React/TypeScript/Vite application
3. Port domain models and existing tested pure transformations
4. Build Recipe Library and Recipe Graph
5. Build work-stage views
6. Add step-linked sample media and media editor interaction
7. Port Print Center with photo-aware pagination
8. Add tests and browser verification
9. Prepare a separate Supabase implementation brief and migration plan

## 16. Success Condition

CookingBook Module V1 succeeds when NNTN can review the first recipe set, understand every prepared dependency, see source kitchen units without conversion, attach or preview ordered step images, and print practical A5 documents for Prep, Cook and Service — while the current operational NNTN frontend and production Supabase remain untouched.
