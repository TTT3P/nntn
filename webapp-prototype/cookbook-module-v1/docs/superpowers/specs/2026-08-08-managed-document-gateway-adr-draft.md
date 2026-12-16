# ADR Draft — Managed Document Gateway สำหรับ Cookbook Production

สถานะ: **Partially accepted / D5–D10, D13 และ D14 ปิดแล้ว; D12 inventory และ resource gates ยังรอ**
วันที่: 2026-08-08  
ผู้ตัดสิน: TINE  
ความเสี่ยง: **R2 / สูง**  
ขอบเขต: Cookbook เท่านั้น  
เอกสารต้นทาง: [M6-PREP production backend options](./2026-08-08-cookbook-production-data-backend-options-proposal.md)

## 1. Decision summary

TINE เลือก **ทาง B — managed document gateway** สำหรับ Cookbook ที่จะขึ้นใช้จริง โดยมีผลตัดสินแล้วดังนี้:

1. ระบบต้องใช้ได้เมื่อเครื่องหรืออินเทอร์เน็ตส่วนตัวของ TINE ปิด;
2. ผู้ใช้เข้าแอปผ่าน HTTPS ไม่จำกัดเฉพาะ LAN;
3. project, domain, repository, deployment pipeline, credentials และข้อมูลต้องแยกจาก Stock V1/V2 โดยเด็ดขาด;
4. local pilot เดิมเก็บ V4/V5 เป็นเอกสารทั้งฉบับ; สำหรับ managed production ตาม D14 ใช้ V6 Cookbook, Ingredient Master และ Recipe Revision Ledger เป็น current set;
5. Recipe Revision Ledger เป็นหนึ่งใน current documents ตาม D14; แต่ generic audit UI, automatic merge และการ normalize สูตรยังเป็นงานภายหลัง ไม่รวมใน decision นี้;
6. ช่วงพัฒนาและตรวจรับ ผู้ดูและผู้แก้คือ **TINE คนเดียว**;
7. owner identity เป็น single-account gate ด้วยวิธีที่ง่ายที่สุดและยังปลอดภัย เช่น email one-time code;
8. **ห้ามสร้าง role/permission model ตอนนี้**; ออกแบบ seam ให้เพิ่มภายหลังได้ แต่ห้ามสร้าง role table, role editor หรือ policy engine รอไว้ก่อน;
9. การปล่อยใช้แบ่งเป็นสองจังหวะ: จังหวะ 1 ครัวอ่าน/พิมพ์เท่านั้น และจังหวะ 2 จึงเปิดให้พนักงานแก้เมื่อมี revision, structural edit ops และระบบสิทธิ์จริง
10. D8 รับ whole-document stale guard เดิมสำหรับ TINE ซึ่งเป็น editor คนเดียว; Phase 1 ไม่มี merge;
11. D9 ใช้ private GitHub repository และ dedicated Vercel project/domain/data resources ที่แยกจาก Stock โดย TINE เป็น owner;
12. D10 fail closed พร้อมข้อความภาษาไทยเมื่อ managed gateway ใช้ไม่ได้ และใช้ชุด A5 ที่พิมพ์ล่าสุดเป็น operational fallback; ไม่มี offline edit/cache;
13. D12 ระบุ owner test device เป็น iPhone 15 Pro Max และ kitchen read/print device เป็นโน้ตบุ๊กที่ร้านมีอยู่; ไม่มี tablet scope. รุ่น/OS/browser ของโน้ตบุ๊กและ printer/driver ยังต้องบันทึกตอน actual-device gate;
14. D13 รับแล้วเมื่อ 2026-08-14: kitchen read capability มีอายุ 7 วัน, ต่ออายุอัตโนมัติเมื่อเหลือน้อยกว่า 24 ชั่วโมงด้วย rotating refresh capability อายุสูงสุด 90 วัน และเพิกถอนได้; kitchen surface ห้ามได้รับ `BLOB_READ_WRITE_TOKEN`
15. D14 รับแล้วเมื่อ 2026-08-14: managed current truth คือ V6 Cookbook, Ingredient Master และ Recipe Revision Ledger; V4/V5 เป็น frozen lineage/import/rollback baseline เท่านั้น ไม่ใช่เอกสารที่ production UI อ่านหรือเขียนเป็น current state

Decision นี้เลือก **รูปแบบสถาปัตยกรรม, provider, single-owner access และ kitchen-device lifetime/renewal contract** แล้ว แต่ยังไม่อนุญาตให้สร้าง cloud resource หรือ deploy จนมีคำสั่งแยก. D12 inventory ยังไม่ครบ และ provider plan/protection cost ยังต้องปิดก่อนสร้าง production resource

### Artifact baseline ตอนรับ decision

- branch HEAD: `f1a8fa089a1fd1dfb6cd7ffb8d6775ffb9b77c20`
- tracked M4+M5 diff SHA-256: `84a83af50dc15937b59e3800ad1c2435e3c219dad8f3a000886dce05a5fd8e49`
- frozen V4 source SHA-256: `09e5d64dc54fcd2103769088310d9028fe8317b11243c70341574465ed246f1d`
- real V5 initial baseline SHA-256: `2a715ce11bbc9cc58ce46bd89afc2b2d01dfaa7d91d92ced52beb9b605a7ce05`
- real V5 accepted import SHA-256 after the owner-approved RCP-026 append: `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`
- real V6 current SHA-256: `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`

ค่าเหล่านี้เป็น read-only baseline สำหรับตรวจว่าเอกสารรอบนี้ไม่เปลี่ยน source หรือ draft จริง ไม่ใช่ migration approval

## 2. Context

Local pilot ปัจจุบันอ่านและเขียนข้อมูลผ่านเส้นทางนี้:

```text
React UI
  -> KitchenSotDraftProvider
  -> KitchenSotDraftClient.load()/save()
  -> /__cookbook/v4 และ /__cookbook/v5-draft
  -> Vite configureServer middleware
  -> V4/V5 files ใน vault ของเครื่อง TINE
```

เส้นทางนี้ใช้จริงเฉพาะ Vite dev server. Production build ปัจจุบันปิด `HttpKitchenSotDraftClient` ด้วย `import.meta.env.DEV` และกลับไปใช้ fixture/session-only ดังนั้น static deployment อย่างเดียวจะไม่มีข้อมูลจริงและบันทึก V5 ไม่ได้

## 3. Accepted architecture direction

รูปแบบเป้าหมายระดับสูง:

```text
มือถือ/โน้ตบุ๊ก/คอม
  -> HTTPS + single-account identity gate ของ TINE
  -> Cookbook owner surface + document gateway ใน environment แยก
       -> GET/conditional PUT current V6
       -> GET current Ingredient Master
       -> GET/conditional PUT Recipe Revision Ledger
       -> managed document store
            baseline/v4-source: exact immutable bytes + frozen SHA
            baseline/v5-import: exact immutable accepted-import bytes + SHA
            current/v6: canonical bytes + SHA + Blob ETag
            current/ingredient-master: canonical bytes + SHA + Blob ETag
            current/recipe-revisions: canonical bytes + SHA + Blob ETag
```

Provider ที่เลือกคือ dedicated Vercel project แยกจาก Stock: static build บน Vercel, same-origin Vercel Functions เป็น gateway และ Vercel Private Blob เก็บ exact document bytes. Source อยู่ใน private GitHub repository แยก. Managed current set มีสามเอกสาร: V6 Cookbook, Ingredient Master และ Recipe Revision Ledger. V4/V5 เก็บเป็น frozen lineage/import/rollback baseline เท่านั้น. Managed store ต้องใช้ blob ETag conditional write (`ifMatch`) ร่วมกับ application revision; ห้าม read-compare แล้วเขียนทับแบบ unconditional

### Accepted Phase-1 access shape

ไม่แนะนำ anonymous internet surface เพราะเป็นการเปิดสูตรร้านสู่สาธารณะโดยไม่จำเป็น. รูปแบบที่เสนอสำหรับจังหวะ 1 คือ:

```text
owner surface
  -> TINE email one-time-code session
  -> Library / Work / Print / Recipe Studio / Ingredient Master workflow
  -> GET current V6 + Ingredient Master + Recipe Revision Ledger
  -> conditional PUT only for owner-authorized current-document transitions

kitchen view surface
  -> managed device session ตาม D13
  -> Library / Work / Print เท่านั้น
  -> GET only; ไม่มี Recipe Studio และ backend ปฏิเสธ PUT ทุกกรณี
```

สอง surface เป็น fixed deployment capabilities ไม่ใช่ระบบ role. ไม่มี role table, user administration หรือ permission editor. Kitchen staff ไม่มี account ในจังหวะ 1. Owner และ kitchen surface ต้องแยกด้วย trusted deployment route/hostname policy ไม่ใช่ซ่อนปุ่มหรือเชื่อ `Origin` จาก browser อย่างเดียว

Kitchen-device contract ที่รับแล้ว:

- short-lived read capability อายุ 7 วันและจำกัดเฉพาะ exact private-Blob path + GET ของ V6 Cookbook, Ingredient Master และ Recipe Revision Ledger;
- client เริ่ม renewal เมื่อ capability เหลือน้อยกว่า 24 ชั่วโมง;
- renewal ใช้ device refresh capability ที่ provision ครั้งแรกบน notebook, เก็บแบบ Secure + HttpOnly + SameSite=Strict, หมุนทุกครั้งที่ใช้, อายุรวมสูงสุด 90 วัน และเพิกถอนได้;
- renewal ต้องทำงานได้เมื่อ TINE ไม่อยู่และห้ามพึ่ง owner OTP หรือ remote login;
- kitchen deployment และ browser ห้ามได้รับ `BLOB_READ_WRITE_TOKEN`; การอ่านใช้ signed exact-path GET capability เท่านั้น;
- เมื่อ refresh capability หมดอายุ 90 วันหรือถูกเพิกถอน ต้อง provision notebook ใหม่โดย TINE; ห้าม fallback เป็น anonymous read;
- implementation ต้อง reject missing/expired/replayed capability ก่อนอ่าน recipe bytes และห้ามสร้าง users, roles หรือ permission tables

หาก TINE ต้องการ anonymous read, อายุอื่น หรือให้พนักงาน login เอง ต้องแก้ ADR ก่อน execution

## 4. Invariants ที่ decision นี้รับไว้

### 4.1 V4 frozen

- นำเข้า V4 ด้วย exact bytes ห้าม parse แล้ว reserialize ก่อนเก็บ
- SHA-256 ต้องตรง frozen source ก่อน serve และก่อน validate V5
- ไม่มี V4 update/delete route
- application role ทุกชนิดไม่มีสิทธิ์แก้ V4
- ห้ามแก้ chmod, manifest หรือไฟล์ V4 ต้นทางเพื่อรองรับ migration

### 4.2 Managed current-document write semantics

- V4/V5 managed copies เป็น frozen baseline; production runtime ไม่มี V5-current write route
- V6 Cookbook และ Recipe Revision Ledger ใช้ canonical exact bytes และ whole-document conditional write; Ingredient Master จะเปิด write surface เฉพาะเมื่อ owner workflow/transition contract ของมันปิดแล้ว
- save ต้องส่งทั้ง `If-Match` และ body revision; สองค่าต้องตรงกัน
- backend ตรวจ canonical form, lineage และ document-specific transition ก่อน persist
- write ต้องเป็น atomic compare-and-swap จาก current SHA
- ถ้า revision เก่า ให้ตอบ `409` ตาม stable stale code ของเอกสารนั้น; ห้าม last-write-wins
- SHA ที่ตอบกลับต้องคำนวณจาก exact bytes ที่ persist จริง
- ยังไม่มี automatic merge; editor ที่แพ้ stale race ต้อง reload

### 4.3 Frontend seam

รักษา interface เดิม:

```ts
interface KitchenSotDraftClient {
  load(): Promise<LoadedKitchenSotDraft>;
  save(document: KitchenSotDocument, baseSha256: string): Promise<SotSaveResponse>;
}
```

Production ต้องเลือก adapter ด้วย explicit configuration และ fail closed. ห้าม production กลับไป fixture/session-only โดยเงียบ

### 4.4 Isolation จาก Stock

- ไม่ใช้ Supabase project, schema, keys, Auth, domain หรือ CI/CD ของ Stock V1/V2
- ไม่แก้ shared auth/nav/cookie ของ Stock เพื่อให้ Cookbook ใช้งานได้
- Cookbook environment ไม่มี production credential ของ Stock
- staging และ automated tests ใช้ข้อมูลแยก ห้ามชี้ real V5

## 5. Access and release decisions

### 5.1 Closed decisions

| ID | Decision |
|---|---|
| D5 | ก่อนปล่อยใช้ ผู้ดูคือ TINE คนเดียว; จังหวะ 1 ครัวดูได้ผ่าน controlled kitchen view surface |
| D6 | ผู้แก้คือ TINE คนเดียว; พนักงานแก้ไม่ได้ในจังหวะ 1 |
| D7 | single-account identity gate; ใช้วิธีง่ายที่สุดที่ยังปลอดภัย เช่น email one-time code |
| D8 | whole-document stale guard เพียงพอสำหรับ TINE ซึ่งเป็น editor คนเดียว; ไม่มี automatic merge ใน Phase 1 |
| D9 | private GitHub repository + dedicated Vercel project/domain/Functions/Private Blob; TINE เป็น owner ของ account, secrets, backup และ recovery; แยกจาก Stock |
| D10 | fail closed พร้อมข้อความไทย; ใช้ชุด A5 ที่พิมพ์ล่าสุดเป็น fallback; ไม่มี offline edit/cache |
| D12 | owner: iPhone 15 Pro Max; kitchen: โน้ตบุ๊กที่ร้านมีอยู่; ไม่มี tablet. Exact OS/browser/printer inventory เก็บก่อน final GO |
| D13 | kitchen read capability 7 วัน; auto-renew เมื่อเหลือน้อยกว่า 24 ชั่วโมงด้วย rotating/revocable device refresh capability อายุสูงสุด 90 วัน; ไม่มี owner OTP ตอน renewal และ kitchen ไม่มี Blob read/write token |
| D14 | current managed truth = V6 Cookbook + Ingredient Master + Recipe Revision Ledger; V4/V5 เป็น frozen lineage/import/rollback baseline และไม่ใช่ production current state |

### 5.2 Two-stage release

#### จังหวะ 1 — ครัวดูและพิมพ์ได้ แต่แก้ไม่ได้

ปล่อยได้เมื่อครบทุกข้อ:

1. สูตรทั้งหมดใน migration manifest (ปัจจุบัน 19 สูตรหลังเพิ่มไข่ข้น RCP-026) แสดงข้อมูลปฏิบัติครบและไม่มี unresolved blocker/decision ที่ทำให้เอกสารใดเป็น DRAFT; owner N/A ใช้ได้เฉพาะเมื่อบันทึกตามกฎเดิม;
2. managed gateway เปิดจากมือถือหน้าเตาได้จริงโดยไม่พึ่งเครื่อง TINE;
3. kitchen view surface ไม่มี Recipe Studio/Food Cost/management และไม่มี current-document PUT authority ทุกเส้นทาง;
4. A5 จากเครื่องพิมพ์จริงในร้านผ่าน ไม่มีข้อความตัด หน้าเปล่า หรือ app UI;
5. อุปกรณ์ครัวอ่าน/พิมพ์ต่อได้หลัง session expiry/renewal หนึ่งรอบโดยไม่ต้องให้ TINE ออก OTP หรือมาอยู่หน้าเครื่อง;
6. TINE อนุมัติ staging และ deployment แยกหลังเห็นหลักฐานครบ

#### จังหวะ 2 — พนักงานแก้ได้

ถูกเลื่อนออกจาก M6 และต้องมีอย่างน้อย:

- revision/audit ที่ย้อนกลับได้และระบุผู้แก้;
- structural edit ops สำหรับเพิ่ม/ลบ/เปลี่ยนชื่อวัตถุดิบและ dependency;
- role/permission model และ user lifecycle;
- migration/rollback และ acceptance ชุดใหม่

เหตุผล: ทันทีที่คนอื่นแก้ได้ ระบบต้องตอบว่าใครแก้อะไรและย้อนกลับอย่างไร. จังหวะ 1 ทำให้ได้ feedback หน้าเตาเร็วโดยไม่เปิด write risk ให้พนักงาน

### 5.3 Remaining decisions — ห้ามเดาแทน TINE

| ID | Decision ที่ยังค้าง | ทำไมยังบล็อก |
|---|---|---|
| D12 remainder | รุ่น/OS/browser ของโน้ตบุ๊กครัว และรุ่น/driver/settings ของเครื่องพิมพ์จริง | บล็อก final actual-device GO แต่ไม่บล็อก portable core หรือ local adapter work |

D5–D10, D13 และ D14 ไม่ใช่ decision blockers แล้ว แต่การติดตั้ง provider dependency, สร้าง Vercel/GitHub resource, รับ plan/protection cost, ตั้ง secrets และ deploy ยังต้องมีคำสั่งตรงแยกต่างหาก. D12 remainder ยังเป็น hard blocker ก่อน final actual-device GO. Vercel deployment protection หรือ Vercel account OTP ไม่ใช่ end-user kitchen-session solution

## 6. Consequences

### Positive

- ครัวใช้ผ่านมือถือได้โดยไม่ขึ้นกับเครื่อง TINE
- รักษา local pilot semantics และ low-noise V5 ได้
- แยกความเสี่ยงจาก Stock V1/V2
- เลื่อน revision/normalized schema ออกไปจนมีข้อมูลการใช้งานจริง

### Negative

- ต้องมี cloud account owner, identity, authorization, backup และ incident ownership
- whole-document stale guard ป้องกันข้อมูลทับกัน แต่ไม่รวมการแก้ของสองคนให้อัตโนมัติ
- อินเทอร์เน็ตหรือ provider ล่มจะกระทบการเข้าถึง เว้นแต่ TINE เลือก read-only outage mode
- validator และ persistence logic ที่รวมอยู่ใน Vite plugin ต้องแยกก่อนสร้าง managed adapter

## 7. Rejected or deferred alternatives

- **Static GitHub Pages อย่างเดียว:** ไม่มี write backend และ production build ปัจจุบันไม่โหลด V4/V5 จริง
- **Vite dev server เป็น production:** lifecycle, security และ filesystem assumptions ไม่เหมาะกับ production
- **เครื่อง TINE เป็น host:** ขัดกับเหตุผลหลักที่ต้องใช้ได้เมื่อ TINE ไม่อยู่
- **ใช้ Stock production Supabase เดิม:** ขัด isolation decision และเพิ่ม blast radius ต่อระบบที่มีผู้ใช้จริง
- **browser เขียน database ตรง:** ข้าม server-side transition validator และเสี่ยงเปิด V4/V5 เกินสิทธิ์
- **normalize ทุก recipe/item ตอนนี้:** เพิ่ม migration/order/identity/readiness risk โดยยังไม่มีประโยชน์ที่ first draft ต้องใช้

## 8. Work classification ณ ตอนนี้

### ทำได้ในรอบเอกสารนี้

- บันทึก ADR จาก decision ที่เคาะแล้ว
- ออกแบบ seam ระหว่าง portable validation core กับ persistence adapters
- ระบุ regression tests ที่ต้องล็อก behavior
- ระบุ implementation tasks ที่ไม่ขึ้นกับ identity และ tasks ที่ถูก block

### ปลดล็อกและได้รับอนุมัติให้ทำ local implementation แล้ว

- แยก pure parsing/transition validation/deterministic serialization ออกจาก Vite handler
- สร้าง in-memory adapter และ reusable contract tests
- ให้ filesystem adapter เดิมผ่าน contract suite โดย behavior ไม่เปลี่ยน
- ออกแบบ single-account identity adapter โดยไม่มี role model
- แยก owner surface กับ kitchen GET-only surface เป็น fixed capabilities
- เขียน implementation plan จังหวะ 1 ที่ไม่รวม revision/edit-ops/roles

รายการเหล่านี้มี regression baseline แล้ว และ TINE อนุมัติให้เดิน local implementation ต่อเมื่อ 2026-08-14

### ยัง blocked จริง

- remote GitHub/Vercel resource creation, secrets และ staging: รอคำสั่งสร้าง resource/deploy แยกแม้ D9 ปิดแล้ว
- **D12 remainder:** exact notebook OS/browser และ printer/driver/settings พร้อม final evidence
- **D13 remote evidence:** local implementation พิสูจน์ lifetime/renewal/replay/revocation แล้ว; staging ยังต้องผ่าน expiry/renewal/reprovision หนึ่งรอบบน notebook จริงตอน TINE ไม่อยู่

ไม่มีข้อใดอนุญาต cloud/backend/deploy ในรอบเอกสารนี้

## 9. Rollback principle

ก่อน cutover ต้อง export exact local V5 accepted-import bytes + SHA และ current V6/Ingredient Master/Recipe Revision bytes + SHA พร้อมเก็บ local pilot ให้เปิดกลับได้. ห้าม dual-write. ถ้า staging/cutover fail ให้ rollback app configuration กลับ local pilot และ restore current three-document set จาก artifacts ที่ตรวจ SHA แล้ว โดยไม่แตะ frozen V4/V5 baselines

## 10. Done when

ADR ฉบับนี้พร้อมเปลี่ยนจาก `Partially accepted` เป็น `Accepted` เมื่อ:

1. TINE รับหรือแก้ proposed owner/kitchen surface ใน implementation plan;
2. D12 inventory ที่เหลือถูกบันทึก และ D13 implementation ผ่าน expiry/renewal/replay/revocation evidence;
3. Vercel/GitHub resource identities และ account owner ถูกบันทึกหลังได้รับคำสั่งสร้าง resource;
4. independent reviewer ยืนยันว่า decision ไม่เปิดเส้นทางแตะ Stock V1/V2, ไม่ทำให้ frozen V4/V5 เขียนได้ และ kitchen surface ไม่มี current-document write authority;
5. TINE อนุมัติ ADR ฉบับสมบูรณ์ก่อนสร้าง resource และ deployment

## 11. Non-authorization

ADR ฉบับนี้อนุมัติ local backend/access implementation และ test doubles ตาม contract แต่ไม่อนุมัติ commit, provider dependency, cloud resource, Supabase change, production data access, deployment หรือการแก้ V4/V5

## 12. Official provider references checked for this decision

- GitHub private repositories: https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories
- Vercel Projects and Git repository connection: https://vercel.com/docs/projects
- Vercel Functions: https://vercel.com/docs/functions
- Vercel Blob, private storage and conditional `ifMatch`: https://vercel.com/docs/vercel-blob
- Vercel custom domains: https://vercel.com/docs/domains/set-up-custom-domain
- Vercel deployment protection and plan limitations: https://vercel.com/docs/deployment-protection
- Vercel Authentication scope: https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication

ตรวจเมื่อ 2026-08-09. Implementation ต้อง re-check docs และ selected plan ก่อนสร้าง resource เพราะ protection ของ production domain ต่างจาก preview defaults และอาจขึ้นกับ plan/add-on
