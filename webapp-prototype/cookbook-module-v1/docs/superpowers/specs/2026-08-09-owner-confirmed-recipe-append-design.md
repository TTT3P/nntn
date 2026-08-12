# Owner-confirmed Recipe Append — RCP-026 ไข่ข้น

สถานะ: **Accepted for local V5 append / no generic structural editor**  
วันที่: 2026-08-09  
ขอบเขต: Cookbook local pilot เท่านั้น

## Decision

TINE ยืนยันสูตร RCP-026 `ไข่ข้น` (`cookingbook.recipes id=18`) จากครัว:

- ไข่ไก่ `2 ฟอง`;
- รสดีก๋วยเตี๋ยวเข้มข้น `ครึ่งช้อนชา (2.5g)`;
- น้ำปลาทิพรสและผงชูรสถูกตัดออก;
- ยังไม่มีวิธีทำที่ครัวยืนยัน จึงห้ามแต่งขั้นตอนและต้องแสดง `DRAFT` พร้อม `missing_method`;
- ราคาเดลิเวอรี่ 19 บาทไม่อยู่ใน SOP รอบนี้ เพราะ food cost/commerce เป็นปลายทางคนละเฟส

## Persistence boundary

V4 frozen prefix 18 สูตรต้อง byte/shape-equivalent และเรียงเดิมทั้งหมด. V5 อนุญาตเฉพาะ append-only owner-confirmed recipe หลัง frozen prefix โดยใช้ schema `2.2.0-prototype-draft`:

1. ห้ามลบ สลับ หรือเปลี่ยน identity ของสูตรเดิม;
2. recipe/item/work-document keys ต้องอยู่ใน canonical order;
3. ทุก item ใหม่ต้องมี `source_values.owner_confirmation`, `candidate_text` ตรงกัน, `selected_source="owner_confirmation"`, `decision_status="confirmed_by_owner"` และ dated `decision_note`;
4. recipe ที่ method ว่างต้องมี unresolved `missing_method`, work steps ว่าง และ canonical readiness เป็น `DRAFT`;
5. save ภายหลังต้องรักษาสูตร append และ schema 2.2; ห้ามย้อนกลับ 2.1 หรือทำสูตรหาย;
6. กฎนี้เป็น migration seam สำหรับ owner-confirmed recipe addition ไม่ใช่ generic add/delete/reorder UI.

## Acceptance

1. Recipe Studio และคลังสูตร derive ยอด `19 สูตร = 4 เมนูขาย + 15 สูตรประกอบ`, แสดงไข่ข้น DRAFT และ `/recipes/18` เปิดรายละเอียดสูตรใหม่ได้;
2. `/work/18?stage=all` แสดงวัตถุดิบ 2 แถวตามข้อความข้างบน, ไม่มีขั้นตอน และไม่แสดงน้ำปลาทิพรส/ผงชูรสเป็น ingredient row;
3. Print Center มี 19 choices และพิมพ์ไข่ข้นเป็น A5 DRAFT ที่ไม่ว่าง โดยไม่มี invented step;
4. V5 append ผ่าน validator; duplicate identity, unconfirmed item, recipe reorder และ recipe deletion ถูกปฏิเสธ;
5. isolated plugin save/load และ owner edit รอบถัดไปยังรักษา recipe 18 และ schema 2.2;
6. V4 SHA256SUMS 5/5 ก่อนและหลัง; tests ไม่แตะ real V5;
7. ไม่มี Stock, Supabase, auth, production, deployment หรือ price mutation.

## Stop condition

ยังไม่ประกาศสูตรไข่ข้น `READY` จน TINE/ครัวกรอกวิธีทำหรือ explicit owner N/A ผ่านกฎเดิม. การเปิดขายและราคาเป็นงานนอก SOP milestone นี้
