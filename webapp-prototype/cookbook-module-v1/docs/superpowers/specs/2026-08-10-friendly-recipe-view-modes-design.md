# Friendly Recipe View Modes — Design

วันที่: 2026-08-10  
สถานะ: Approved direction; implementation pending  
ขอบเขต: Recipe Library และ Manage entry mode เท่านั้น

## 1. Problem

Recipe Library ปัจจุบันแสดง summary cards, ตัวกรองหลายช่อง และ card grid พร้อมกัน แม้ข้อมูลครบ 87 สูตร แต่ผู้ใช้ต้องตัดสินใจกับองค์ประกอบจำนวนมากก่อนทำงานพื้นฐานคือค้นหาและเปิดสูตร หน้า `สูตรอาหาร`, `ใบงานครัว` และ `จัดการสูตร` ยังใช้โครงเดียวกันจนแยกงานอ่านออกจากงานจัดการได้ไม่ชัด

เป้าหมายคือให้ผู้ใช้เปิดเว็บแล้วค้นหรือเปิดสูตรได้ทันที โดยไม่ต้องเข้าใจสถานะระบบ โครงข้อมูล หรือ workflow การกรอกข้อมูล

## 2. Goals

1. ทำให้หน้าอ่านสูตรเป็นค่าเริ่มต้นที่เบาและคาดเดาได้
2. ลดจำนวน control ที่มองเห็นพร้อมกัน
3. แยกการอ่าน การเปิดใบงาน และการแก้ไขสูตรออกจากกัน
4. รองรับ 87 สูตรโดยยังค้นหาและกวาดรายการได้เร็ว
5. ใช้งานได้บน notebook และมือถือกว้างประมาณ iPhone 15 Pro Max

## 3. Non-goals

- ไม่เปลี่ยน V6 schema, migration, persistence, readiness หรือ dependency rules
- ไม่เปลี่ยน Recipe Detail, Recipe Editor, Work หรือ Print data contract
- ไม่เพิ่ม dashboard, analytics, bulk edit หรือ role/permission
- ไม่แตะ Stock V1/V2, Supabase, production หรือ deployment
- ไม่สร้าง view preference ในฐานข้อมูลหรือ local storage

## 4. Information architecture

Primary navigation คงสี่รายการ:

1. `สูตรอาหาร` — อ่านและค้นหา
2. `ใบงานครัว` — เลือกสูตรเพื่อเปิดใบงาน
3. `จัดการสูตร` — เลือกสูตรเพื่อแก้ไข
4. `ศูนย์พิมพ์` — จัดชุดพิมพ์

แต่ละ entry mode ใช้ข้อมูลสูตรชุดเดียวกัน แต่แสดง action และความหนาแน่นต่างกัน ห้ามใช้หน้าเดียวแล้วเปลี่ยนเพียงหัวเรื่องโดยไม่เปลี่ยน interaction hierarchy

## 5. สูตรอาหาร: default read mode

### Header

- ชื่อหน้า `สูตรอาหาร`
- คำอธิบายหนึ่งบรรทัด
- จำนวนผลลัพธ์สั้น เช่น `87 สูตร`
- ไม่มี summary-card grid

### Search and filters

- ช่อง `ค้นหาชื่อหรือรหัสสูตร` เป็น control หลักและกินพื้นที่มากที่สุด
- ปุ่ม `ตัวกรอง` เปิด/ปิดชนิดสูตร สถานะ และจุดงาน
- เมื่อมีตัวกรอง แสดง filter chips ที่ลบทีละรายการได้
- ปุ่ม `ล้างตัวกรอง` แสดงเมื่อมีเงื่อนไขเท่านั้น
- ค้นหาและกรองทันทีโดยไม่ต้องกด Submit

### View switch

สวิตช์สองค่าอยู่ถัดจากจำนวนผลลัพธ์:

- `ดูง่าย` — ค่าเริ่มต้น
- `รายการย่อ` — มุมมองหนาแน่น

สถานะอยู่ใน query string:

```text
/recipes?view=read
/recipes?view=compact
```

ค่าที่หายหรือไม่ถูกต้อง fallback เป็น `read` ห้ามเกิด error

URL state ใช้ชื่อคงที่และละค่าที่เป็น default ออกจาก URL:

- `q` — ข้อความค้นหา
- `kind` — `sellable_menu`, `prepared_recipe` หรือ `sub_recipe`
- `status` — `ready` หรือ `waiting`
- `stage` — `prep`, `cook` หรือ `service`
- `view` — `read` หรือ `compact`
- `mode` — `work` หรือ `manage`; ถ้าไม่มีคือหน้าอ่านสูตร

ค่าที่ไม่อยู่ใน allowlist ต้องถูกละทิ้งและแสดง default โดยไม่ส่งผลต่อข้อมูลหรือทำให้หน้า error การเปลี่ยน parameter หนึ่งตัวต้องรักษา parameter อื่นที่ยังใช้ได้

## 6. View variants

### 6.1 ดูง่าย

สูตรหนึ่งรายการเป็นแถวเต็มความกว้าง กดได้ทั้งแถวและเปิด Recipe Detail แถวประกอบด้วย:

- ชื่อสูตรเป็นข้อมูลเด่น
- รหัสสูตรเป็นข้อมูลรองเมื่อมี public code
- ประเภท: เมนูขาย, สูตรเตรียม หรือสูตรย่อย
- สถานะข้อความ: พร้อมใช้ หรือรอข้อมูล
- จำนวนวัตถุดิบ

ไม่มีปุ่ม `แก้ไข` ในแถว และไม่มี decorative card grid หลายคอลัมน์

### 6.2 รายการย่อ

ใช้แถวเตี้ยลงแต่ยังสูงอย่างน้อย 48px แสดงชื่อ รหัส ประเภท สถานะ และจำนวนวัตถุดิบในบรรทัดเดียวบน desktop บนมือถือข้อมูลรองตัดเป็นสองบรรทัดได้

มุมมองนี้เป็นการอ่านเหมือนเดิม กดแถวแล้วเปิด Recipe Detail และไม่มี action แก้ไข

### 6.3 จัดการสูตร

Route `recipes?mode=manage` ใช้ตารางบน desktop:

- รหัส
- ชื่อสูตร
- ประเภท
- สถานะ
- จำนวนวัตถุดิบ
- action `แก้ไข`

บนมือถือเปลี่ยนเป็นรายการเต็มความกว้างพร้อมปุ่ม `แก้ไขสูตร` ห้ามบังคับ horizontal scroll

### 6.4 ใบงานครัว

Route `recipes?mode=work` ใช้รายการอ่านง่ายเหมือน default แต่ primary action ของแต่ละรายการคือ `เปิดใบงาน` ไม่แสดง action แก้ไข

## 7. Interaction rules

- กดชื่อหรือพื้นที่แถวใน read/compact เปิด Recipe Detail
- เปลี่ยน view และ filter ต้องไม่ทำ query text หาย
- Back/Forward ต้องคืน view, query และ filter จาก URL
- keyboard focus ต้องเห็นชัดและ Enter เปิดรายการได้
- ไม่ใช้ hover เป็นวิธีเดียวในการพบ action
- ข้อมูลที่ยังว่างแสดง `รอข้อมูล`; ห้าม alert สีแดงเพราะสูตรยังกรอกไม่ครบ
- loading, empty และ error ใช้ประโยคสั้นและมี next action

## 8. Responsive behavior

### Desktop / notebook

- content width ใช้ token เดิม
- search, filter disclosure และ view switch อยู่บรรทัดเดียวเมื่อพื้นที่พอ
- read/compact เป็นรายการหนึ่งคอลัมน์
- manage เป็นตาราง

### Mobile

- search เต็มความกว้าง
- filter และ view switch อยู่บรรทัดถัดไป
- ทุก mode ใช้รายการหนึ่งคอลัมน์
- manage table เปลี่ยนเป็นรายการ ไม่เกิด horizontal page overflow
- touch target อย่างน้อย 48px

## 9. Accessibility

- view switch ใช้กลุ่มปุ่มที่มีชื่อ accessible และ `aria-pressed`
- filter disclosure ใช้ `aria-expanded`
- filter chips มีปุ่มลบที่ระบุชื่อเงื่อนไข
- แถว clickable ต้องมี semantic link เดียว ไม่ทำ nested interactive controls
- สถานะมีข้อความ ไม่ใช้สีอย่างเดียว
- focus order เรียง search → filters → view → results

## 10. Acceptance criteria

1. เปิด `/recipes` เห็น search และรายการทันที ไม่มี summary-card grid
2. ค่าเริ่มต้นคือ `ดูง่าย`
3. เปลี่ยน `รายการย่อ` แล้ว URL เป็น `view=compact`
4. reload และ Back/Forward รักษา view, search และ filters
5. read/compact กดทั้งแถวเพื่อเปิด Recipe Detail และไม่มีปุ่มแก้ไขในรายการ
6. manage desktop เป็นตารางและ mobile เป็นรายการโดยไม่มี horizontal overflow
7. work mode แสดง action `เปิดใบงาน` และไม่มี action แก้ไข
8. ค้นได้ด้วยชื่อและรหัส สูตรทั้ง 87 รายการยังเข้าถึงได้
9. loading, no-results และ error state ใช้งานได้ด้วย keyboard และ screen reader
10. copy ปกติไม่มี AI, Prototype, Mock, V4/V5/V6, schema, blocker, provenance, candidate, Supabase, gateway, snapshot หรือ local-session
11. V4 checksum, real V5 SHA และ real V6 absence/persistence safety ไม่เปลี่ยนจาก UI tests
12. Unit, lint, typecheck, build, desktop/mobile E2E และ no-overflow checks ผ่าน

## 11. Testing strategy

- Unit: URL parsing, default/fallback view, filter persistence, mode-specific actions
- Component: read rows, compact rows, manage table/mobile cards, filter disclosure and chips
- Accessibility: roles, names, `aria-pressed`, `aria-expanded`, focusable single-link rows
- E2E: search → switch view → reload → Back/Forward → open recipe
- Responsive: notebook width and 430px width without horizontal overflow

## 12. Open questions

ไม่มีคำถามที่บล็อก implementation ภายใต้ขอบเขตนี้
