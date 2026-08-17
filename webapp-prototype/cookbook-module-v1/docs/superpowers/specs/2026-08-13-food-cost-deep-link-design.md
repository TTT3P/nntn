# Food Cost Recipe Deep-Link Design

วันที่: 2026-08-13
สถานะ: Owner approved for local implementation

## เป้าหมาย

ทำให้รายละเอียดต้นทุนของแต่ละสูตรมีที่อยู่ของตัวเอง ผู้ใช้จึงส่งลิงก์ คั่นหน้า รีเฟรช และใช้ Back/Forward แล้วกลับมาสูตรเดิมได้ โดยไม่เปลี่ยนข้อมูลสูตร หลักฐานต้นทุน หรือ persistence ใด ๆ

## Route contract

- route หลักของพื้นที่ยังเป็น `#/food-cost`
- route สูตรคือ `#/food-cost/:recipeId`
- เมื่อเปิด `#/food-cost` และมีสูตร ระบบเลือกสูตรแรกที่มองเห็นและแทน URL ด้วย route สูตรโดยไม่เพิ่ม history entry
- เมื่อผู้ใช้เลือกรายการสูตร ระบบนำทางไป route ของสูตรนั้นและเพิ่ม history entry
- `recipeId` ต้อง encode เป็น URL segment และเป็น identity เดียวกับ Recipe Master
- เมื่อค้นหาหรือกรองแล้วสูตรที่เปิดอยู่ไม่อยู่ในผลลัพธ์ ระบบเลือกผลลัพธ์แรกและแทน URL โดยไม่สร้าง history noise
- เมื่อค้นหาไม่พบ ระบบคง URL ปัจจุบันและแสดง empty state ของผลค้นหา
- เมื่อ URL อ้าง recipe ID ที่ไม่มีจริง ระบบแสดง `ไม่พบสูตรต้นทุนนี้` และทางกลับไปหน้าต้นทุนสูตร ห้ามเปิดสูตรอื่นเงียบ ๆ

## Interaction contract

1. ผู้ใช้เปิดลิงก์สูตรต้นทุนโดยตรงได้
2. Refresh แล้วยังเห็นสูตรเดิม
3. Back/Forward ย้อนการเลือกระหว่างสูตรได้
4. รายการที่เลือกมี `aria-pressed=true` และ detail heading ตรงกับ recipe ID ใน URL
5. route ใหม่ต้องใช้ provider และ calculator เดิม ไม่มี state ต้นทุนชุดที่สอง

## ขอบเขตข้อมูลและความปลอดภัย

- read-only เหมือน Food Cost workflow ปัจจุบัน
- ไม่เขียน Cookbook V6, V5, V4, Ingredient Master หรือ Cost Observation
- ไม่เพิ่ม database, auth, Supabase, Stock integration หรือ deployment
- Missing Cost Evidence ยังไม่บล็อก Recipe, Work, Print หรือ navigation

## Acceptance

- [ ] เปิด `#/food-cost/RCP-011` แล้วรายละเอียด RCP-011 ปรากฏ
- [ ] คลิกสูตรอื่นแล้ว URL เปลี่ยนเป็น ID ของสูตรนั้น
- [ ] Refresh, Back และ Forward รักษาสูตรตาม URL
- [ ] `#/food-cost` canonicalize ไปสูตรแรกด้วย replace
- [ ] recipe ID ที่ไม่มีจริงแสดง not-found ที่เป็นภาษามนุษย์
- [ ] search/filter และ responsive layout เดิมยังทำงาน
- [ ] focused unit/router/browser tests, lint, typecheck และ build ผ่าน

## Out of scope

- query-string persistence ของคำค้นและตัวกรอง
- share sheet, clipboard API หรือ notification
- การแก้ข้อมูลต้นทุนจาก URL
- production hosting หรือ external data write
