# App-wide Routing & Deep-Link Contract

วันที่: 2026-08-13
สถานะ: Owner approved — product-wide contract

## 1. คำเรียก

มาตรฐานนี้เรียกว่า **App-wide Routing & Deep-Link Contract** หรือ **Addressable UI** ไม่ใช่ Metadata

- **Routing**: URL ใดเปิดหน้าใด
- **Deep link**: URL ที่เปิด resource หรือมุมมองเฉพาะโดยตรง
- **URL state**: สถานะสำคัญของงานที่เก็บใน path หรือ query string
- **Metadata**: ข้อมูลประกอบ เช่น title, description หรือผู้แก้ล่าสุด เป็นคนละเรื่อง

## 2. หลักการกลาง

ทุก resource หรือมุมมองที่ผู้ใช้ควรกลับมาเปิดซ้ำ ส่งต่อ คั่นหน้า รีเฟรช หรือใช้ Back/Forward ต้องมี stable URL ของตัวเอง

ไม่บังคับ deep link สำหรับ transient UI ที่ไม่ควรถูกเปิดเดี่ยว เช่น confirmation dialog, toast, hover, focus, validation bubble หรือ draft input ที่ยังไม่บันทึก

URL เป็น source of truth ของ navigation state แต่ไม่ใช่ source of truth ของข้อมูลธุรกิจ สูตร ราคา หรือ revision

## 3. URL design rules

1. ใช้ durable domain identity ใน path เช่น `recipeId`, `ingredientSpecificationId`, `salesItemId` หรือ `menuVersionId`; ห้ามใช้ array index หรือชื่อที่แก้ภายหลังได้
2. ใช้ path สำหรับ resource/หน้าหลัก และ query string สำหรับ view state ที่แชร์หรือย้อนกลับได้
3. ค่า default ไม่จำเป็นต้องเขียนใน query string แต่ URL เดียวกันต้องให้ผล deterministic
4. การเลือก resource ใหม่ใช้ history push; canonicalization หรือการปรับ default ใช้ history replace
5. URL ไม่ถูกต้องต้อง fail closed ด้วย not-found ที่เป็นภาษามนุษย์ ห้ามแอบเปิด resource อื่น
6. Refresh, Back และ Forward ต้องคืน resource และ view state เดิม
7. ทุกค่าจาก URL ต้อง validate กับ allowlist/domain parser ก่อนใช้
8. URL ห้ามบรรจุ secret, token, raw cost evidence, owner note ที่เป็นความลับ หรือข้อมูล form ที่ยังไม่บันทึก
9. route ใหม่ต้องมี unit/router test และ actual-browser navigation test
10. HashRouter เป็น transport ของ local pilot; path/query contract หลัง `#` ต้องย้ายไป hosted router ได้โดยไม่เปลี่ยน domain semantics

## 4. Canonical route registry

### ใช้งานแล้ว

| งาน | Canonical route | URL state |
| --- | --- | --- |
| ภาพรวม | `#/home` | ไม่มี |
| คลัง/จัดการสูตร | `#/recipes` | `q`, `kind`, `status`, `stage`, `collection`, `view`, `mode` |
| ดูสูตร | `#/recipes/:recipeId` | resource identity ใน path |
| แก้สูตร | `#/recipes/:recipeId/edit` | resource identity ใน path; unsaved input ไม่ลง URL |
| ใบงานครัว | `#/work/:recipeId` | `stage=prep|cook|service|all` |
| ต้นทุนสูตร | `#/food-cost/:recipeId` | resource identity ใน path; `q`, `status` ใน query |
| ศูนย์พิมพ์ | `#/print` | `recipe`, `selection`, `set`, `collection`, `output`, `stage`, `template`, `multiplier`, `status`, `dependencies` |
| เปลี่ยนวัตถุดิบ | `#/ingredients/replace` | `from`, `to`; สูตรที่เลือกและการยืนยันไม่ลง URL |
| สาขาและเมนู | `#/branches` | module route ปัจจุบัน |
| Measurement Knowledge | `#/knowledge` | module route ปัจจุบัน |
| ตั้งค่า | `#/settings` | module route ปัจจุบัน |

### Entity ที่ต้องใช้ contract นี้เมื่อเปิดใช้งาน

| Resource | Planned canonical route |
| --- | --- |
| Ingredient Specification | `#/ingredients/:ingredientSpecificationId` |
| Measurement Knowledge record | `#/knowledge/:knowledgeId` |
| Branch | `#/branches/:branchId` |
| Sales Item | `#/sales-items/:salesItemId` |
| Price Set | `#/price-sets/:priceSetId` |
| Menu Version | `#/menus/:menuVersionId` |
| Menu print preview | `#/menus/:menuVersionId/print` |

รหัส planned routes อาจเปลี่ยนได้ก่อน entity นั้นมี approved domain design แต่ข้อบังคับเรื่อง durable identity, refresh และ not-found เปลี่ยนไม่ได้

## 5. Known gaps and execution slices

### Slice A — Food Cost resource route

สถานะ: implemented locally

- `#/food-cost/:recipeId`
- direct link, refresh, selection history และ not-found
- `q` และ `status` persist ใน URL; การพิมพ์คำค้นใช้ history replace

### Slice B — Print workspace URL state

สถานะ: implemented locally

ศูนย์พิมพ์ต้อง serialize เฉพาะ state ที่ทำให้สร้างชุดเดิมได้อีกครั้ง:

- print set mode: manual / collection / daily
- selected recipe IDs หรือ collection key
- output: A4 master / A5 station / booklet
- kitchen phase
- template
- production multiplier
- draft/ready inclusion
- dependency policy

ต้องกำหนด deterministic encoding และ URL length guard; ชุดใหญ่ควรอ้าง saved Print Set identity ในอนาคตแทนการยัดรายการยาวลง URL

การทำงานปัจจุบันใช้ repeated `recipe` สำหรับชุด manual/daily และใช้ `collection` เป็น durable collection identity พร้อมค่าตั้งพิมพ์ที่ validate ด้วย allowlist การเปิดลิงก์ไม่สั่งพิมพ์อัตโนมัติและไม่แก้ข้อมูล Cookbook ส่วน URL length guard และ saved Print Set identity ยังคงเป็นงานอนาคตก่อนชุด manual ขนาดใหญ่มาก

### Slice C — Food Cost search/filter URL state

สถานะ: implemented locally

เก็บ `q` และ `status` ใน query string โดยไม่เปลี่ยน recipe identity ใน path และไม่สร้าง history entry ทุก keystroke

### Slice D — Ingredient replacement workflow URL state

สถานะ: implemented locally

พิจารณาเก็บเฉพาะ old/new specification identity เพื่อส่งต่องานตรวจผลกระทบได้ แต่ selected recipes และ confirmation stateต้องไม่ auto-submit หลังเปิดลิงก์

การทำงานปัจจุบันเก็บเฉพาะ `from` และ `to` ที่ตรวจสอบกับ Ingredient Master แล้ว สูตรที่ได้รับผลกระทบเริ่มต้นเป็นไม่เลือกทั้งหมดเสมอ และ URL ไม่สามารถ submit หรือสร้าง revision ได้เอง

### Slice E — Future resource routes

สถานะ: blocked by each entity design

Ingredient, Knowledge, Branch, Sales Item, Price Set และ Menu Version ต้องเพิ่ม detail/not-found/browser tests พร้อม vertical slice แรกของ entity นั้น ห้ามสร้าง placeholder route ที่อ้าง resource ปลอม

## 6. Browser behavior

- Copy URL แล้วเปิดใน tab ใหม่ต้องได้ resource เดิม
- Refresh ไม่กลับไป resource แรก
- Back/Forward เปลี่ยน resource หรือ view stateตาม history
- query typing ใช้ replace/debounce เพื่อลด history noise; explicit selection/filter commit ใช้ push เมื่อมีคุณค่าต่อ Back
- navigation item ของ module ต้องยัง active บน descendant routes
- page title/heading ต้องตรงกับ resource ใน URL; Metadata/SEO เป็น enhancement แยก

## 7. Accessibility and language

- current navigation ใช้ `aria-current="page"`
- selected row ใช้ semantic selected/pressed state และไม่พึ่งสี
- not-found มี heading, คำอธิบาย และทางกลับที่ชัด
- UI ใช้คำของมนุษย์ เช่น `ไม่พบสูตรต้นทุนนี้`; ไม่แสดง router, param, schema หรือ system code

## 8. Verification contract

แต่ละ route slice ต้องพิสูจน์อย่างน้อย:

1. direct navigation
2. refresh persistence
3. Back/Forward
4. invalid identity/state fail closed
5. active navigation and responsive layout
6. no business-data mutation from navigation tests
7. V4/V5/V6 safety checks เมื่อ test harness แตะ Cookbook providers

## 9. Out of scope

- SEO/Open Graph metadata
- production auth/session tokens in URL
- persistence ของ unsaved form fields
- universal deep link สำหรับ modal/toast/hover
- hosted-router migration หรือ deployment
