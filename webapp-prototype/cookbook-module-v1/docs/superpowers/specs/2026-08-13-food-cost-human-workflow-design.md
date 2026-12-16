# Food Cost Human Workflow Design

วันที่: 2026-08-13
สถานะ: Owner direction approved — เริ่ม CP5 หลัง CP4 ผ่านครบ

## 1. เป้าหมาย

เพิ่มพื้นที่ `ต้นทุนสูตร` ให้ TINE เห็นว่าต้นทุนส่วนใดคำนวณได้ หลักฐานใดขาด ราคาใดเก่า และสูตรใดพร้อมวิเคราะห์ราคาขาย โดยไม่ทำให้ Recipe, Work, SOP หรือ Print ใช้งานไม่ได้เมื่อข้อมูลต้นทุนยังไม่ครบ

## 2. หลักการที่ล็อกแล้ว

- ข้อมูลขาดไม่บล็อกงานครัว: บล็อกเฉพาะต้นทุนบรรทัดนั้นและยอดรวมที่อ้างว่าครบ
- ใช้ข้อมูลจริงจาก Cookbook V6 และ Ingredient Master เท่านั้น ห้ามเติม mock business data ใน runtime
- แสดง `ยอดต้นทุนที่รู้แล้ว` และ `ความครอบคลุม` ได้แม้สูตรยังไม่ครบ
- ราคาที่เก่ากว่า 30 วันยังคำนวณ แต่มีคำเตือนภาษาไทย
- สูตรอาหารและสูตรเตรียมใช้ engine เดียวกัน; สูตรประกอบคำนวณแบบ recursive จาก revision ปัจจุบัน
- ไม่แสดงรหัสภายใน เช่น `MISSING_CONVERSION` หรือ `STALE_COST_OBSERVATION` ให้ผู้ใช้
- ไม่มี cost data ใดหลุดเข้าใบงานครัวหรือเอกสารพิมพ์ SOP
- CP5 เป็น local read workflow ก่อน ยังไม่เขียนราคาใหม่ ไม่ publish Ingredient Master ไม่ deploy และไม่แตะ Stock V1/V2 หรือ Supabase

## 3. ทางเลือกและเหตุผล

### A. ฝังต้นทุนในหน้าแก้สูตร

ข้อดีคืออยู่ใกล้วัตถุดิบ แต่ทำให้ flow การเขียนสูตรปนกับการตรวจหลักฐานราคา และผู้ใช้เสี่ยงเข้าใจว่าต้นทุนที่ขาดทำให้สูตรบันทึกไม่ได้

### B. หน้า `ต้นทุนสูตร` แยก แต่เชื่อมจากสูตร — เลือกทางนี้

หน้าแยกรักษา nominal path ของ Recipe Editor ให้ชัด และรวมงานตรวจราคา/หน่วย/ผลผลิตไว้เป็น workflow เดียว ผู้ใช้กลับไปแก้สูตรหรือเปิด Measurement Knowledge ได้จาก action ที่ตรงกับสาเหตุ

### C. Dashboard ต้นทุนรวมทุกสูตรก่อน

เห็นภาพกว้างเร็ว แต่ยังไม่มี evidence coverage พอที่จะสรุปเป็น dashboard โดยไม่สร้างตัวเลขชวนเข้าใจผิด จึงเลื่อนไปหลัง first slice

## 4. Information Architecture

เพิ่มเมนู `ต้นทุนสูตร` ในกลุ่ม `จัดการระบบ` และ route `/food-cost` หน้าเปิดด้วยรายการสูตร ไม่ใช่ metric-card dashboard

```text
ต้นทุนสูตร
├── ค้นหาชื่อหรือรหัสสูตร
├── กรอง: ทั้งหมด / คำนวณครบ / ยังขาดข้อมูล / ราคาเก่า
├── รายการสูตร
│   ├── ชื่อและรหัส
│   ├── ยอดต้นทุนที่รู้แล้ว
│   ├── ความครอบคลุม x/y รายการ
│   ├── สถานะ: คำนวณครบ / ยังขาดข้อมูล / มีราคาเก่า
│   └── action: ดูรายละเอียด
└── รายละเอียดสูตร
    ├── ยอดต้นทุนที่รู้แล้ว + coverage
    ├── ต้นทุนรวม/ต่อที่/เปอร์เซ็นต์/กำไร เมื่อหลักฐานครบเท่านั้น
    ├── ตารางวัตถุดิบและสูตรประกอบ
    ├── คำอธิบายสิ่งที่ต้องเติมรายบรรทัด
    └── ทางไปแก้สูตรหรือเปิดมาตรฐานหน่วย
```

## 5. ภาษาในหน้าจอ

| Domain state | ข้อความผู้ใช้ |
| --- | --- |
| complete | คำนวณครบ |
| partial | ยังขาดข้อมูลต้นทุน |
| stale warning | ราคานี้เก่ากว่า 30 วัน แต่ยังใช้คำนวณอยู่ |
| MISSING_SPECIFICATION | เลือกวัตถุดิบให้ตรงรายการก่อน |
| MISSING_COST_OBSERVATION | ยังไม่มีราคาซื้อที่อนุมัติ |
| MISSING_CONVERSION | ยังไม่มีวิธีแปลงหน่วยนี้สำหรับวัตถุดิบ |
| MISSING_YIELD_EVIDENCE | ยังไม่มีสัดส่วนที่ใช้ได้หลังเตรียม |
| MISSING_COMPONENT_RECIPE | ไม่พบสูตรเตรียมที่อ้างถึง |
| MISSING_RECIPE_YIELD | สูตรเตรียมยังไม่มีผลผลิต |
| COMPONENT_UNIT_MISMATCH | หน่วยที่สูตรแม่ใช้ไม่ตรงกับผลผลิตของสูตรเตรียม |
| COMPONENT_INCOMPLETE / COMPONENT_CYCLE | สูตรเตรียมนี้ยังคำนวณต้นทุนไม่ครบ |

ข้อความทุกกรณีบอกสิ่งที่ทำต่อได้ แต่ไม่มี modal หรือ disabled navigation ที่ปิดกั้นการใช้ Cookbook ส่วนอื่น

## 6. Data Boundary

สร้าง adapter pure ระหว่าง `CookbookV6Document` + `IngredientMasterSnapshot` กับ `CalculateRecipeFoodCostInput`:

- recipe line ที่มี `componentRecipeId` เป็น component line;
- direct line ใช้ `ingredientSpecificationId` เท่านั้น ห้ามเดาจากชื่อ;
- `amountText` และ `unitText` ส่งตามต้นฉบับ;
- Cost Observation เดิมถูกแปลงเป็น Purchase Pack แบบรักษาหลักฐานที่มี: `purchaseQuantity` เป็นจำนวนหน่วยซื้อหนึ่ง pack; conversion/yield ใช้เฉพาะ approved evidence;
- ถ้าหลักฐานปัจจุบันไม่สามารถระบุ nested pack content ได้อย่างซื่อสัตย์ adapter คืน incomplete แทนการสมมติ;
- snapshot time มาจากเวลาที่ผู้ใช้เปิดมุมมองและแสดงในหน้าจอ ไม่เขียนกลับเอกสาร

เนื่องจาก Ingredient Master รุ่นปัจจุบันเก็บ `price + purchaseQuantity + purchaseUnit` แต่ CP4 contract แยก `packCount + netContentQuantity + netContentUnit`, first slice จะยอมรับเฉพาะกรณีที่ evidence map ได้แบบ one-pack โดยไม่เดา หาก map ไม่ได้จะขึ้น `ยังไม่มีข้อมูลขนาดบรรจุ` เฉพาะบรรทัด

## 7. States

- Loading: รักษาโครงรายการและบอก `กำลังเปิดข้อมูลต้นทุน…`
- Ingredient Master error/missing: หน้า Cookbook อื่นยังใช้ได้; หน้านี้บอกว่าเปิดหลักฐานราคาไม่ได้และมีปุ่มลองใหม่
- Empty: แสดงว่าทะเบียนยังไม่มีหลักฐานต้นทุน พร้อมทางไป Measurement Knowledge/สูตร
- Partial: แสดง subtotal และ coverage ก่อนรายการที่ขาด
- Complete: แสดง complete batch cost; portion/profitability แสดงเมื่อมี yield และราคาขาย
- Stale: warning อยู่ใกล้ราคา ไม่แทนสถานะ complete/partial

## 8. Visual Rules

- ใช้ shell, page heading, toolbar, table/list, badge, empty state และ tokens จาก `docs/DESIGN.md`
- หน้าเริ่มด้วยรายการอ่านง่าย ไม่ใช้ metric-card grid และไม่ซ้อน card หลายชั้น
- hierarchy อ่านได้ใน grayscale: ชื่อสูตร > ยอดที่รู้ > coverage > warning/action
- desktop รองรับ 1280/1440; mobile 393 เป็นหนึ่งคอลัมน์ touch target อย่างน้อย 44px
- motion จำกัด opacity/transform สำหรับ disclosure และรองรับ `prefers-reduced-motion`

## 9. Acceptance

1. เปิด `/food-cost` ได้แม้สูตรจำนวนมากยังขาดข้อมูล และ navigation อื่นไม่ disabled
2. สูตรที่คำนวณบางบรรทัดได้แสดงยอดต้นทุนที่รู้แล้วและ coverage โดยไม่แสดง complete total
3. สูตรที่ข้อมูลครบแสดง batch cost; portion metrics แสดงเฉพาะเมื่อมี yield และราคาขาย
4. ราคาอายุ 31 วันยังคำนวณและขึ้นคำเตือนภาษาไทย
5. เหตุผลที่ขาดใช้ข้อความไทยตามตารางและไม่เผย system code
6. ค้นหาและกรองใช้ข้อมูลจริงจาก providers ปัจจุบัน
7. loading/error/empty/partial/complete/stale มี automated coverage
8. Work และ Print exclusion tests ยังเขียว; cost data ไม่โผล่ใน SOP/A5/A4
9. Unit, lint, typecheck, build และ browser route smoke ผ่านก่อนประกาศ CP5 complete
10. V4 checksum, real V5 และ real V6 ไม่เปลี่ยนจากการทดสอบ

## 10. Out of Scope

- เขียนหรืออนุมัติราคา/pack/conversion/yield ผ่าน UI
- ดึงราคาจาก Stock, supplier หรือ invoice production
- publication, database migration, Supabase, auth, deploy
- accounting overhead, VAT, GP, channel fee หรือ menu price designer
- revision/rollback ของ cost evidence
- เปลี่ยน readiness ของสูตรหรือเอกสารครัว
