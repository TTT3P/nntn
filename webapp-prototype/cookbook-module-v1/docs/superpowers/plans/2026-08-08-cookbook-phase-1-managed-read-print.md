# Cookbook Phase 1 Managed Read/Print Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ย้าย Cookbook จาก local filesystem pilot ไปยัง managed document gateway ที่ TINE แก้ได้คนเดียว และเปิด kitchen view สำหรับอ่าน/พิมพ์โดยไม่มี write path พร้อมพิสูจน์ความครบของสูตร มือถือ และ A5 จากเครื่องพิมพ์จริง

**Architecture:** local pilot รักษา portable `KitchenSotGateway`/filesystem seam เดิม; managed production ตาม D14 ใช้ V6 Cookbook, Ingredient Master และ Recipe Revision Ledger เป็น current document set บน dedicated Vercel Functions + Private Blob. Owner surface และ kitchen view surface เป็น fixed deployment capabilities ไม่ใช่ role model: owner ใช้ document-specific GET/conditional PUT; kitchen ใช้ signed exact-path GET เท่านั้น. D13 กำหนด 7-day access + rotating/revocable 90-day device refresh แล้ว

**Tech Stack:** React 19, TypeScript 6, Vite 8, Vitest 4, Playwright 1.62, private GitHub repository, Vercel static deployment, Vercel Functions, Vercel Private Blob, Vercel Authentication for the single TINE project member where plan/tier permits, D13-approved kitchen-notebook access, SHA-256, iPhone 15 Pro Max, notebook browser, physical A5 printer

## Global Constraints

- Scope คือ Cookbook Phase 1 เท่านั้น: TINE แก้; ครัวอ่านและพิมพ์; พนักงานแก้ไม่ได้
- ห้ามสร้าง role table, permission editor, user administration หรือ generic authorization framework
- ห้ามรวม revision, audit history, structural edit ops, automatic merge หรือ normalized recipe schema
- project, domain, repository, pipeline, credentials และ data store ต้องแยกจาก Stock V1/V2 โดยเด็ดขาด
- ห้ามแตะ Stock V1/V2, production Supabase เดิม, auth เดิม, production data, deployment เดิม, MAW หรือ CROO
- V4 ต้องเก็บ exact bytes และ frozen SHA `09e5d64dc54fcd2103769088310d9028fe8317b11243c70341574465ed246f1d`; runtime ไม่มี V4 write/delete operation
- real V5 baseline ก่อนเพิ่ม RCP-026 คือ `2a715ce11bbc9cc58ce46bd89afc2b2d01dfaa7d91d92ced52beb9b605a7ce05`; owner-approved append ได้ current SHA `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`. migration rehearsal ต้องยืนยัน SHA นี้หรือ SHA ที่ TINE บันทึกต่อจาก Recipe Studio อย่างชัดเจน. test ทุกชุดต้องใช้ isolated copy/store และห้าม mutate real V5
- managed V4/V5 เป็น frozen baseline; current V6 และ Recipe Revision Ledger คง whole-document optimistic concurrency ด้วย body revision + `If-Match` + Blob ETag `ifMatch`; D8 รับ no-merge contract นี้แล้วสำหรับ TINE editor คนเดียว
- Production configuration ต้อง fail closed; ห้าม fallback ไป fixture/session-only โดยเงียบ
- Kitchen surface ต้องไม่มี Recipe Studio/Food Cost/management route และต้องไม่มี current-document PUT authority ที่ backend ไม่ใช่แค่ซ่อนปุ่ม
- ห้ามใช้ provider default session lifetime เป็น D13; ต้องบันทึกตัวเลข lifetime, renewal mechanism และผู้รับผิดชอบให้ชัด
- `cost_basis_text` ห้ามปรากฏในเอกสารครัว
- ใช้ `/opt/homebrew/bin/git`; ห้าม commit, push หรือ deploy จน TINE สั่งแต่ละการกระทำโดยตรง
- ก่อน implementation ให้ใช้ `superpowers:using-git-worktrees` เพื่อสร้าง isolated worktree ใน dedicated Cookbook repository
- dependent gates รัน sequential และหยุดที่ failure แรก

## Accepted Planning Baseline and Remaining Gate

แผนนี้ไม่อนุมัติการสร้าง resource หรือ deployment เอง. D8–D10, D13, D14 และ device class ของ D12 ได้รับคำตอบแล้ว; exact notebook/printer inventory และ provider resource gates ยังต้องปิดก่อน kitchen GO:

| Decision | Recommended Phase-1 value used by this plan | Stop condition |
|---|---|---|
| D8 concurrency | คง whole-document stale guard; TINE เป็น editor คนเดียว; ไม่มี merge | ถ้า TINE ต้องการ merge ให้หยุดและออกแบบ Phase 1 ใหม่ |
| D9 ownership/provider | private GitHub repository + dedicated Vercel project/domain/Functions/Private Blob owned by TINE; แยกจาก Stock | ห้ามสร้าง resource จนมี explicit resource/deploy approval |
| D10 outage | fail closed พร้อมข้อความภาษาไทย; ใช้ A5 printed set ล่าสุดเป็น operational fallback; ไม่มี offline editing/cache ใน Phase 1 | ถ้าต้องการ offline cache ให้ทำ design แยกก่อน |
| D12 devices | owner = iPhone 15 Pro Max; kitchen = โน้ตบุ๊กที่ร้านมีอยู่; ไม่มี tablet scope. บันทึก exact OS/browser/printer driver ก่อน test | ห้ามประกาศ GO ถ้ายังไม่มี inventory ที่เหลือและ physical print evidence |
| D13 kitchen session | signed read 7 วัน; renew เมื่อเหลือไม่เกิน 24 ชั่วโมงผ่าน rotating/revocable refresh อายุรวมสูงสุด 90 วัน; ไม่มี owner OTP; kitchen ไม่มี Blob token | local contract ปิดแล้ว; ห้ามประกาศ kitchen GO จน staging expiry/renewal/replay/revocation และ reprovision ผ่านบน notebook จริง |
| D14 current set | V6 Cookbook + Ingredient Master + Recipe Revision Ledger; V4/V5 frozen baseline | ห้าม bind production UI กับ legacy V5-current route |
| Phase-1 access | owner TINE คนเดียวผ่าน protected owner deployment; kitchen notebook ใช้ D13-approved read-only session; ไม่มี anonymous internet read | ก่อนสร้าง resource ต้องยืนยัน Vercel plan/protection รองรับ production hostname ที่เลือก; ห้ามถือ account OTP เป็น kitchen auth |

## Definition of Phase-1 Complete

Phase 1 เป็น **GO** ได้เมื่อครบทุกข้อพร้อมหลักฐาน:

> D14 note: ตัวเลข 19 recipes / 128 items ด้านล่างเป็น legacy first-set migration gate ไม่ใช่จำนวนทั้ง V6 catalog. ก่อน CP7 ต้องออก accepted V6 readiness manifest แยกและห้ามใช้ legacy count เพื่อประกาศ current V6 complete

1. migration manifest และ V5 มี 19 recipes, 128 items (18 frozen-prefix recipes + owner-confirmed RCP-026), unresolved item decision 0, provenance gap 0 และ unresolved blocker 0
2. สูตรทั้ง 19 ให้ canonical readiness = READY; วิธีทำที่จำเป็นครบหรือมี explicit owner N/A; `yield_candidate_text` ทุกสูตรไม่ว่าง
3. Library, Detail, Work และ Print อ่าน managed current V6 + Ingredient Master + Recipe Revision Ledger เดียวกัน; origin ไม่ใช่ fixture/session-only
4. TINE ผ่าน email one-time PIN และ save/reload Recipe Studio ได้บน owner surface
5. Kitchen view แสดง Library/Detail/Work/Print แต่ไม่มี Recipe Studio route/nav และ PUT ถูก backend ปฏิเสธ
6. สอง save จาก current revision เดียวกัน: request แรกผ่าน; request ที่สองได้ document-specific `409` stale code; bytes แรกยัง authoritative
7. V4 managed bytes SHA ตรง frozen SHA และไม่มี runtime write/delete route
8. frozen V5 import และ current V6/Ingredient Master/Revision export/restore รักษา exact/canonical bytes และ SHA; ไม่มี reorder/normalize noise
9. iPhone 15 Pro Max และโน้ตบุ๊กครัวที่ D12 ระบุใช้งานผ่าน HTTPS ได้เมื่อเครื่อง TINE ปิด
10. อุปกรณ์ครัวยังอ่าน/พิมพ์ได้หลังผ่าน session expiry/renewal หนึ่งรอบตาม D13 โดยไม่ให้ TINE ออก OTP, remote-login หรือมาอยู่หน้าเครื่อง
11. A5 จากเครื่องพิมพ์จริงในร้านอ่านครบ ไม่มี clipping, blank tail หรือ app UI; A4/PDF automated gates ยังเขียว
12. Kitchen documents ไม่แสดง `cost_basis_text`; removed dependencies ไม่กลับมา; operational facts ตรง raw source
13. Network/security evidence ไม่มี request, credential หรือ dependency ไป Stock V1/V2 หรือ production Supabase เดิม
14. Backup restore และ rollback rehearsal ผ่าน; outage behavior ตรง D10
15. Independent verifier อนุมัติ artifact identity, security boundary, data hashes, session-expiry, actual-device และ physical-print evidence
16. TINE ดู staging demo แล้วอนุมัติ deployment แยกต่างหาก

## Proposed File Structure

หลัง Task 1 ให้ implementation อยู่ใน dedicated repository `/Users/trirongyinwichapoon/tt3p/product-hub/nntn-cookbook`:

```text
nntn-cookbook/
  src/
    app/
      App.tsx
      router.tsx
    config/
      cookbookRuntime.ts
    data/
      KitchenSotDraftClient.ts
    domain/sot/
      kitchenSotDocument.ts
      kitchenSotEdits.ts
      kitchenSotSerialization.ts
      kitchenSotValidation.ts
      KitchenSotGateway.ts
      KitchenSotDocumentStore.ts
    features/
  dev/
    FileKitchenSotDocumentStore.ts
    cookbookSotHttpHandler.ts
    cookbookSotPlugin.ts
  api/
    cookbook/
      [...route].ts
  src/server/
    access.ts
    VercelBlobKitchenSotDocumentStore.ts
    vercelCookbookHandler.ts
    __tests__/
      gateway.vercel.test.ts
      surfaces.vercel.test.ts
  scripts/
    import-cookbook-artifacts.mjs
    export-cookbook-artifacts.mjs
    check-phase1-readiness.mjs
  tests/
    cookbook-managed-owner.spec.ts
    cookbook-managed-kitchen.spec.ts
    cookbook-draft-persistence.spec.ts
    media-print.spec.ts
  vercel.json
```

`KitchenSotGateway` owns business/persistence orchestration. Stores own exact-byte persistence. HTTP handlers own routes/auth/body/status. React owns presentation only

---

### Task 0: Close the Remaining Decision Gate

**Files:**
- Modify: `docs/superpowers/specs/2026-08-08-managed-document-gateway-adr-draft.md`
- Modify: `docs/superpowers/specs/2026-08-08-kitchen-sot-validation-core-adapter-separation-design.md`
- Reference: `docs/superpowers/plans/2026-08-08-cookbook-phase-1-managed-read-print.md`

**Interfaces:**
- Consumes: TINE answers for D8, D9, D10, D12, D13 and Phase-1 access baseline
- Produces: ADR status `Accepted` plus exact owner/provider/outage/device values that all later tasks may rely on

- [ ] **Step 1: Record the accepted values verbatim**

Replace the four open-decision rows with TINE's actual answers. Do not infer account email, domain, device model or printer model from environment state

- [ ] **Step 2: Record the Phase-1 access decision**

The accepted text must say whether the proposed two fixed surfaces are accepted. If not accepted, stop; do not reinterpret “no roles” as permission to expose recipes anonymously

- [ ] **Step 3: Run the decision completeness check**

Run:

```bash
rg -n 'D8|D9|D10|D12|D13|Phase-1 access|Accepted' \
  docs/superpowers/specs/2026-08-08-managed-document-gateway-adr-draft.md
rg -n 'ยังรอ|pending|ห้ามเดา|Proposed Phase-1' \
  docs/superpowers/specs/2026-08-08-managed-document-gateway-adr-draft.md
```

Expected: every decision has an accepted value and the second command returns no unresolved marker in an executable section

- [ ] **Step 4: Obtain explicit mutation approvals**

Require separate TINE approval for repository creation, cloud resource creation, data import, commit, push and deployment. An approval for one does not authorize the others

- [ ] **Step 5: Checkpoint**

Report ADR SHA-256 and stop if any decision or approval is missing. Do not create resources

---

### Task 1: Create the Dedicated Cookbook Repository Without Touching Stock

**Files:**
- Source tree: `/Users/trirongyinwichapoon/tt3p/product-hub/nntn/.worktrees/kitchen-sot-prototype-v2/webapp-prototype/cookbook-module-v1`
- Create repository: `/Users/trirongyinwichapoon/tt3p/product-hub/nntn-cookbook`
- Create: `/Users/trirongyinwichapoon/tt3p/product-hub/nntn-cookbook/AGENTS.md`
- Create: `/Users/trirongyinwichapoon/tt3p/product-hub/nntn-cookbook/docs/PROVENANCE.md`

**Interfaces:**
- Consumes: clean, explicitly approved Cookbook commit containing the accepted ADR and this plan
- Produces: isolated Cookbook-only git repository and worktree; no Stock paths, remotes, secrets or pipelines

- [ ] **Step 1: Verify the source commit and scope**

Run with `/opt/homebrew/bin/git`:

```bash
/opt/homebrew/bin/git status --short
/opt/homebrew/bin/git rev-parse HEAD
/opt/homebrew/bin/git diff HEAD^ --name-only | rg -v '^webapp-prototype/cookbook-module-v1/'
```

Expected: clean tree; approved commit ID; final command produces no path. If it produces any Stock/auth/Supabase path, stop

- [ ] **Step 2: Write a source-tree integrity receipt**

Run:

```bash
/opt/homebrew/bin/git ls-tree -r HEAD webapp-prototype/cookbook-module-v1 \
  | shasum -a 256
```

Save commit ID and tree SHA in `docs/PROVENANCE.md` after extraction

- [ ] **Step 3: Extract only the Cookbook subtree**

After explicit repository-creation approval, use a temporary subtree branch and clone it into the exact dedicated path. Do not add a remote or push

```bash
/opt/homebrew/bin/git subtree split \
  --prefix=webapp-prototype/cookbook-module-v1 \
  -b cookbook-phase1-export
/opt/homebrew/bin/git clone --single-branch --branch cookbook-phase1-export \
  /Users/trirongyinwichapoon/tt3p/product-hub/nntn \
  /Users/trirongyinwichapoon/tt3p/product-hub/nntn-cookbook
```

- [ ] **Step 4: Add repository-local scope rules**

Create `AGENTS.md` that carries forward Cookbook verification and hard boundaries, removes obsolete “session-only” language, and explicitly forbids Stock/Supabase-production access

- [ ] **Step 5: Prove isolation before code work**

Run inside the new repository:

```bash
rg -n 'emjqulzikpxorvpaaiww|stock\.|supabaseUrl|service_role' . \
  -g '!node_modules' -g '!docs/PRD.html'
/opt/homebrew/bin/git remote -v
npm ci
npm test
npm run lint
npm run typecheck
npm run build
```

Expected: secret/project scan returns no active integration; no production remote; baseline gates pass

- [ ] **Step 6: Checkpoint**

Report new-repo tree SHA and gate counts. Do not commit or create a remote without separate approval

---

### Task 2: Lock Deterministic Bytes and the Store Interface

**Files:**
- Create: `src/domain/sot/kitchenSotSerialization.ts`
- Create: `src/domain/sot/kitchenSotSerialization.test.ts`
- Create: `src/domain/sot/KitchenSotDocumentStore.ts`
- Create: `src/domain/sot/KitchenSotGateway.test.ts`
- Create: `src/test/InMemoryKitchenSotDocumentStore.ts`
- Reference: `src/domain/sot/kitchenSotValidation.ts`

**Interfaces:**
- Consumes: `KitchenSotDocument`, `validateKitchenSotTransition()` and exact frozen V4 SHA
- Produces: `serializeKitchenSotDocument()`, `sha256Hex()`, `KitchenSotDocumentStore` and an in-memory contract target

- [ ] **Step 1: Write failing exact-byte tests**

Tests must assert:

```ts
expect(serializeKitchenSotDocument(document)).toEqual(
  new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`),
);
expect(await sha256Hex(bytes)).toMatch(/^[0-9a-f]{64}$/u);
```

Add a fixture assertion that optional item/blocker edit permutations serialize to byte-identical output

- [ ] **Step 2: Run the focused tests to prove RED**

```bash
npx vitest run src/domain/sot/kitchenSotSerialization.test.ts
```

Expected: FAIL because the serializer/hash functions do not exist

- [ ] **Step 3: Define the store seam**

Use the exact interface from the accepted separation design:

```ts
export interface StoredKitchenSotArtifact {
  bytes: Uint8Array;
  sha256: string;
}

export type CompareAndSwapResult =
  | { kind: "saved"; stored: StoredKitchenSotArtifact }
  | { kind: "stale" };

export interface KitchenSotDocumentStore {
  readFrozenSource(): Promise<StoredKitchenSotArtifact>;
  readCurrentDraft(): Promise<StoredKitchenSotArtifact | null>;
  compareAndSwapDraft(command: {
    expectedBaseSha256: string;
    nextBytes: Uint8Array;
    nextSha256: string;
  }): Promise<CompareAndSwapResult>;
}
```

- [ ] **Step 4: Implement the minimal runtime-neutral serializer/hash helper**

Use `TextEncoder` and Web Crypto. The function must hash bytes, never a parsed object. Do not add provider SDKs

- [ ] **Step 5: Implement the in-memory store only for tests**

It must atomically model first write from V4 SHA and subsequent compare-and-swap from current V5 SHA. Expose no source-write method

- [ ] **Step 6: Run focused and existing domain tests**

```bash
npx vitest run \
  src/domain/sot/kitchenSotSerialization.test.ts \
  src/domain/sot/kitchenSotDocument.test.ts \
  src/domain/sot/kitchenSotEdits.test.ts \
  src/domain/sot/kitchenSotValidation.test.ts
```

Expected: PASS; no expected value weakened

- [ ] **Step 7: Checkpoint**

Run `git diff --check`, report changed files, tests and byte fixture SHA. Do not commit without separate authorization

---

### Task 3: Extract the Portable KitchenSotGateway

**Files:**
- Create: `src/domain/sot/KitchenSotGateway.ts`
- Modify: `src/domain/sot/KitchenSotGateway.test.ts`
- Reference: `src/domain/sot/kitchenSotTransport.ts`
- Reference: `src/domain/sot/kitchenSotValidation.ts`

**Interfaces:**
- Consumes: `KitchenSotDocumentStore`, serializer/hash functions and transport types
- Produces: `KitchenSotGateway.readSource()`, `readCurrentDraft()` and `saveDraft()`

- [ ] **Step 1: Write the reusable gateway contract tests**

Cover these exact cases against the in-memory store:

```ts
test("reads verified V4 and reports a missing draft", async () => {});
test("rejects a frozen-source checksum mismatch", async () => {});
test("rejects a parseable but invalid existing V5", async () => {});
test("requires matching header and body preconditions", async () => {});
test("rejects an invalid transition without mutating current bytes", async () => {});
test("allows one of two saves from the same base and makes the other stale", async () => {});
test("returns the SHA of exact persisted bytes", async () => {});
test("does not expose a source write operation", async () => {});
```

- [ ] **Step 2: Run RED**

```bash
npx vitest run src/domain/sot/KitchenSotGateway.test.ts
```

Expected: FAIL because `KitchenSotGateway` is absent

- [ ] **Step 3: Implement the deep-module interface**

```ts
export interface SaveDraftIntent {
  ifMatchSha256: string | null;
  bodyBaseSha256: string | null;
  document: unknown;
}

export class KitchenSotGateway {
  constructor(store: KitchenSotDocumentStore, frozenSourceSha256: string);
  readSource(): Promise<SotReadResponse>;
  readCurrentDraft(): Promise<SotReadResponse>;
  saveDraft(intent: SaveDraftIntent): Promise<SotSaveResponse>;
}
```

Gateway must compute/verify every artifact SHA from `bytes`; never trust the adapter's metadata alone

- [ ] **Step 4: Preserve the named error vocabulary**

Implement typed core errors that map one-to-one to existing codes: `DRAFT_NOT_FOUND`, `SOURCE_CHECKSUM_MISMATCH`, `STALE_DRAFT`, `INVALID_DRAFT`, `PRECONDITION_REQUIRED`, `WRITE_FAILED`

- [ ] **Step 5: Run GREEN and mutation-safety assertions**

```bash
npx vitest run src/domain/sot/KitchenSotGateway.test.ts
```

Expected: PASS including byte equality before/after every rejected save

- [ ] **Step 6: Run all domain/client/provider tests**

```bash
npx vitest run src/domain/sot src/data/KitchenSotDraftClient.test.ts \
  src/features/review/KitchenSotDraftProvider.test.tsx
```

- [ ] **Step 7: Checkpoint**

Report gateway contract count and store state hashes. No commit without explicit instruction

---

### Task 4: Put the Existing Filesystem Behind the Store Seam

**Files:**
- Create: `dev/FileKitchenSotDocumentStore.ts`
- Create: `dev/FileKitchenSotDocumentStore.test.ts`
- Create: `dev/cookbookSotHttpHandler.ts`
- Modify: `dev/cookbookSotPlugin.ts`
- Modify: `dev/cookbookSotPlugin.test.ts`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: `KitchenSotDocumentStore`, `KitchenSotGateway`
- Produces: filesystem adapter with existing path/lock/atomic-write safety and thin Vite wiring

- [ ] **Step 1: Move tests before implementation**

Keep every filesystem attack/race test. Re-home only the tests whose subject becomes `FileKitchenSotDocumentStore`; do not delete or weaken expected failures

- [ ] **Step 2: Add the gateway contract suite against the filesystem adapter**

Run the same behavior cases from Task 3 using a temporary vault. Keep symlink/path/lock tests filesystem-only

- [ ] **Step 3: Run RED with a seam-only stub**

```bash
npx vitest run dev/FileKitchenSotDocumentStore.test.ts dev/cookbookSotPlugin.test.ts
```

Expected: FAIL until the adapter is implemented

- [ ] **Step 4: Move exact filesystem responsibilities**

Move only:

- path allowlist and realpath/symlink checks;
- manifest/source exact-byte reads;
- V5 exact-byte reads;
- lock ownership and serialization;
- exclusive temp write, sync and atomic rename;
- current-byte compare inside the lock;
- owned temp/lock cleanup

Do not duplicate transition validation or deterministic serialization in this adapter

- [ ] **Step 5: Reduce the Vite plugin to wiring**

`cookbookSotPlugin()` should instantiate the filesystem store, gateway and HTTP handler. `configureServer` remains dev-only

- [ ] **Step 6: Run adapter, plugin and local-draft E2E**

```bash
npx vitest run dev/FileKitchenSotDocumentStore.test.ts dev/cookbookSotPlugin.test.ts
npm run test:e2e:local-draft
```

Expected: all previous security/race cases plus 3/3 local-draft scenarios pass

- [ ] **Step 7: Prove byte compatibility**

Save the same isolated edit through pre-refactor baseline and new adapter. Assert SHA and bytes are identical

- [ ] **Step 8: Checkpoint**

Run full unit/lint/typecheck/build and report counts. Stop on any behavior difference

---

### Task 5: Add Explicit Owner and Kitchen Runtime Surfaces

**Files:**
- Create: `src/config/cookbookRuntime.ts`
- Create: `src/config/cookbookRuntime.test.ts`
- Modify: `src/app/App.tsx`
- Modify: `src/app/App.test.tsx`
- Modify: `src/app/router.tsx`
- Modify: `src/app/router.test.tsx`
- Modify: `src/features/recipe/RecipeDetailPage.tsx`
- Create: `playwright.managed-kitchen.config.ts`
- Test: `tests/cookbook-managed-kitchen.spec.ts`

**Interfaces:**
- Consumes: current V6 `CookbookDocumentClient` read projection and existing Work/Print routes
- Produces: explicit runtime mode `fixture-demo | local-filesystem | managed-owner | managed-kitchen`

- [x] **Step 1: Write runtime parsing tests**

```ts
expect(resolveCookbookRuntime("managed-owner")).toEqual({
  source: "managed",
  surface: "owner",
  writable: true,
});
expect(resolveCookbookRuntime("managed-kitchen")).toEqual({
  source: "managed",
  surface: "kitchen",
  writable: false,
});
expect(() => resolveCookbookRuntime(undefined)).toThrow("COOKBOOK_RUNTIME_REQUIRED");
```

Production build must not infer mode from `import.meta.env.DEV`

- [x] **Step 2: Write kitchen route tests**

Assert kitchen mode has `/recipes`, detail, `/work/:id`, `/print`; requesting `/source-review` redirects to `/recipes`; no Recipe Studio navigation or copy appears

- [x] **Step 3: Run RED**

```bash
npx vitest run src/config/cookbookRuntime.test.ts src/app/router.test.tsx src/app/App.test.tsx
```

- [x] **Step 4: Implement minimal fixed-surface configuration**

The product has since migrated to the V6 `CookbookDocumentProvider`; keep that provider as the single read source for Library/Detail/Work/Print. Pass one explicit runtime capability through `main → App → Router → Shell/Detail`. Kitchen mode exposes only the four read/print tasks and redirects every known management route to `/recipes`. Owner-only export and edit actions are absent rather than merely disabled

- [x] **Step 5: Add a backend-independent PUT tripwire test**

In kitchen E2E, intercept requests and fail the test if the app emits any non-GET request to `/__cookbook/*`

- [x] **Step 6: Run GREEN and full UI tests**

```bash
npx vitest run src/config/cookbookRuntime.test.ts src/app/App.test.tsx src/app/router.test.tsx
npx playwright test tests/cookbook-managed-kitchen.spec.ts
```

2026-08-14 final checkpoint: runtime/App/route/Shell tests are green `4 files / 56 tests`; the dedicated managed-kitchen build and CLI test pass `1/1`. After the narrow macOS appearance/font grants were loaded, both direct print/export browser harnesses passed and the final sequential Playwright matrix passed default `40/40`, isolated local-draft `3/3`, isolated V6 `10/10`, and managed-kitchen `1/1`. The final source also passes full serialized Vitest `85 files / 1,357 tests`, ESLint, TypeScript, explicit local-runtime Vite build and `git diff --check`. Browser acceptance for this local fixed-surface slice is closed; this does not authorize D13 configuration, provider dependencies, managed resources, auth, staging, migration, commit or deployment

- [x] **Step 7: Checkpoint**

Report route matrix and request log. No role model or permission data may appear in the diff

Checkpoint result: kitchen navigation contains exactly Library, prepared recipes, Work and Print; known management routes redirect to `/recipes`; the managed-kitchen request tripwire observed no non-GET `/__cookbook/*` request. The implementation adds fixed runtime capabilities only and introduces no role table, permission editor, user administration or authorization policy engine

---

### Task 6: Add the Managed Private Blob Stores, Owner Function and Kitchen Capability Issuer

**Files:**
- Create: `api/cookbook/[...route].ts`
- Create: `src/server/VercelBlobKitchenSotDocumentStore.ts`
- Create: `src/server/VercelBlobCurrentDocumentStore.ts`
- Create: `src/server/ManagedCurrentGateway.ts`
- Create: `src/server/BlobKitchenRefreshSessionStore.ts`
- Create: `src/server/vercelCookbookHandler.ts`
- Create: `src/server/access.ts`
- Create: `src/server/__tests__/gateway.vercel.test.ts`
- Create: `src/server/__tests__/surfaces.vercel.test.ts`
- Create: `vercel.json`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: `KitchenSotDocumentStore`, `KitchenSotGateway`, accepted D9 provider/account, accepted D13 kitchen session and fixed surface mode
- Produces: frozen V4/V5 lineage store; current V6/Ingredient Master/Recipe Revision CAS stores; owner Function surface; rotating kitchen-device refresh record; kitchen exact-path signed-GET capability issuer

Architecture correction after the 2026-08-14 provider check: there is no kitchen data Function holding a Blob token. The owner Function and the separately protected capability issuer may hold server-side Blob authority; the kitchen deployment and browser hold only signed exact-path GET URLs. The kitchen access endpoint rotates the HttpOnly device refresh cookie and never proxies PUT or returns a Blob read/write token

D14 correction accepted by TINE on 2026-08-14: V6 Cookbook, Ingredient Master and Recipe Revision Ledger are the only current managed documents. V4/V5 remain frozen lineage/import/rollback baselines. Task 7 must not connect the current UI to a V4/V5 current endpoint

- [ ] **Step 1: Re-check official provider docs**

Before adding SDK/config, verify current official Vercel documentation for Projects, Functions, Private Blob, `ifMatch` conditional writes, custom domains, deployment protection and authentication. Record documentation URLs and observed dates in `docs/PROVENANCE.md`. Confirm the selected plan protects the production hostname; Hobby preview protection alone is not sufficient evidence

2026-08-14 evidence checkpoint: the official contract was rechecked and recorded in [`2026-08-14-vercel-private-blob-access-session-contract.md`](../../research/2026-08-14-vercel-private-blob-access-session-contract.md). Private Blob supports exact private reads and conditional overwrite with `ifMatch`, but the direct Blob token remains read/write. Hobby does not protect a production custom domain; Pro requires Advanced Deployment Protection or Enterprise for all-deployment protection. Signed exact-path GET capabilities expire in at most seven days. TINE accepted D13 on 2026-08-14: 7-day read capability, auto-renew below 24 hours, rotating/revocable refresh capability with 90-day maximum lifetime, no owner OTP during renewal and no Blob read/write token in the kitchen surface. Step 1 remains open only for Vercel plan/protection-cost acceptance; no SDK, remote resource or deployment is authorized by D13 acceptance

- [x] **Step 2: Define the exact blob key and metadata contract**

Use six fixed private blob keys and server-owned metadata:

```text
cookbook/baseline/v4-source.json       immutable exact bytes + frozen sha256
cookbook/baseline/v5-import.json       immutable accepted import bytes + sha256
cookbook/current/v6.json                canonical bytes + sha256 + blob ETag
cookbook/current/ingredient-master.json canonical bytes + sha256 + blob ETag
cookbook/current/recipe-revisions.json  canonical bytes + sha256 + blob ETag
cookbook/access/kitchen-notebook.json  hashed rotating refresh state + generation + expiry + revocation
```

Runtime has no operation that overwrites/deletes either baseline. All six pathnames are constants. Do not use public blobs or derive a blob pathname from request/user input

- [x] **Step 3: Write failing Vercel Blob store contract tests**

Run Task 3's contract against a fake Blob SDK boundary and add:

- exact private-blob bytes round-trip;
- atomic first insert only when a current document is absent and its canonical/lineage contract passes;
- conditional update only when current revision and ETag match;
- concurrent same-base writes yield one saved and one stale;
- baseline update/delete operations are absent from the current owner/kitchen surfaces

- [x] **Step 4: Run RED**

```bash
npx vitest run src/server/__tests__/gateway.vercel.test.ts
```

RED was observed for the missing document adapter, access service, refresh store and surface handler before each implementation file existed

- [ ] **Step 5: Implement the Private Blob adapter**

Use `@vercel/blob` private reads and `put(..., { ifMatch: currentEtag })` for subsequent writes. Keep `base_sha256` validation in the gateway. Do not implement `read -> compare -> unconditional overwrite`; map ETag mismatch to `STALE_DRAFT`

2026-08-14 local checkpoint: the provider boundary and its document/refresh CAS implementations are complete against a fake Blob client, including `useCache: false`, atomic create, ETag overwrite, exact persisted-byte verification and one-winner concurrency. The concrete `@vercel/blob` binding remains intentionally absent until provider plan/protection cost and dependency authorization are closed

- [x] **Step 6: Write and implement local surface tests**

Tests must assert:

```text
owner current: GET/PUT V6, GET Ingredient Master, GET/PUT Recipe Revision Ledger
kitchen issuer: POST renewal = three fixed signed GET capabilities + rotated HttpOnly cookie
kitchen issuer: no baseline/current data Function route and no PUT authority
unknown path/method: no datastore access
```

Owner identity comes from a trusted verifier and must equal the configured TINE email before datastore access. The issuer accepts only the exact configured HTTPS kitchen origin and valid HttpOnly refresh cookie; it does not trust a query string or browser-provided mode header. Local tests cover exact owner identity, current V6/revision GET+PUT, Ingredient Master GET, frozen-baseline route absence, route/method rejection before datastore access, exact-origin CORS, missing-cookie rejection and absence of kitchen data routes

- [ ] **Step 7: Add owner and kitchen-notebook access verification**

Owner verifies the Vercel-protected deployment assertion and exact configured TINE account/email; first confirm this protection applies to the chosen production hostname and plan. Kitchen verifies only the D13-approved notebook credential/session and renewal contract. Do not create users, roles or permission tables. Reject missing/invalid identity before reading data

2026-08-14 local checkpoint: D13 domain behavior is implemented and tested: 7-day signed GET lifetime, renewal threshold at 24 hours, rotating one-use refresh token, 90-day fixed maximum, replay/expiry/revocation rejection, Secure + HttpOnly + SameSite=Strict cookie and private CAS-persisted token hash. The concrete Vercel deployment assertion verifier, signed-URL issuer binding, initial device provisioning command and remote expiry-cycle evidence remain open

- [x] **Step 8: Run local Function tests and secret scan**

```bash
npx vitest run src/server/__tests__
rg -n 'service_role|emjqulzikpxorvpaaiww|SUPABASE|stock\.' . \
  -g '!node_modules' -g '!docs/PRD.html'
```

Expected: Function/store tests pass; scan finds no active Stock/Supabase integration

2026-08-14 final local result: `src/server/__tests__` passes `6 files / 31 tests`. The managed-kitchen client adds `7/7` tests for capability validation, response-time TTL validation, bound browser fetch, exact canonical reads and write denial. ESLint and TypeScript pass for the server/client boundary. The active-code/config scan across `src/server`, `src/data/managedKitchen`, package manifests and Vite config finds no `service_role`, Stock Supabase project ID, `SUPABASE` or `stock.` integration

- [x] **Step 9: Checkpoint the authorized local slice**

Report blob-key contract hash, test-double contract counts and surface evidence. Do not create remote Vercel/Blob resources without separate approval

Final D14 local key-contract SHA-256 for the six sorted baseline/current/access keys is `54bfa40fd97f5d53a1d4339b47c11e81c948d7081e05ccd9d22bead4ce5821e2`. The full `src/server` source/test manifest SHA-256 is `398b94832a432fb52f413c45117ca4674de7ab645ba6d71d41aea838cbdd9d07`; the managed-kitchen client/test manifest is `7799638159ab292a80578780fac59eaff2a349aec6d1003d94d392e75ea3433b`. Full Vitest passes `92 files / 1,395 tests`; full ESLint, TypeScript, production Vite build and `/opt/homebrew/bin/git diff --check` pass. Direct print/export harnesses pass; the sequential Playwright matrix passes default `40/40`, isolated local-draft `3/3`, isolated V6 `10/10`, and managed-kitchen `1/1`. Frozen V4 remains `5/5 OK`; real V5 is `9da9f445d7757990af873eb89a47e103399cf5d81428423d02f4281d8ae637e7`; real V6 is `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`. No dependency, `api/` binding, `vercel.json`, credential, remote resource, commit or deployment was created

Task 6 is not provider-complete: Steps 1, 5 and 7 remain open for plan/protection-cost acceptance, concrete SDK/identity/signed-URL bindings, provisioning and staging expiry-cycle evidence. The prior current-document gate is closed by D14: V6, Ingredient Master and Recipe Revision Ledger replace V5 as managed current truth. The local V4/V5 adapter remains lineage evidence and must not be wired as Task 7 current transport

---

### Task 7: Build a Fail-Closed Managed Production Client

**Files:**
- Modify: `src/data/KitchenSotDraftClient.ts`
- Modify: `src/data/KitchenSotDraftClient.test.ts`
- Create: `src/data/managedKitchen/ManagedKitchenClients.ts`
- Create: `src/data/managedKitchen/ManagedKitchenClients.test.ts`
- Modify: `src/app/App.tsx`
- Modify: `vite.config.ts`
- Create: `tests/cookbook-managed-owner.spec.ts`
- Modify: `vercel.json`

**Interfaces:**
- Consumes: owner Function routes, kitchen capability issuer and runtime configuration from Task 6
- Produces: owner build using the same-origin managed gateway; kitchen build using renewed exact-path signed GET capabilities; neither may fall back to fixtures

- [ ] **Step 1: Write production-mode failure tests**

Assert missing runtime config or unreachable managed gateway renders a blocking Thai error and does not mount fixture recipes

- [ ] **Step 2: Write owner workflow E2E against local Vercel Function + fake Blob boundary**

Cover load V5, edit one isolated field, save, reload, stale second page and exact persisted SHA. Never use real V5

- [ ] **Step 3: Run RED**

```bash
npx vitest run src/data/KitchenSotDraftClient.test.ts src/app/App.test.tsx
npx playwright test tests/cookbook-managed-owner.spec.ts
```

- [ ] **Step 4: Implement explicit managed transports**

Remove production behavior that derives client availability only from `import.meta.env.DEV`. Preserve local-filesystem mode for the pilot and tests. Owner uses the same-origin managed gateway; kitchen renews through the configured issuer origin and reads the three signed exact private-Blob paths without possessing a Blob SDK token

2026-08-14 local checkpoint: the kitchen half is implemented fail closed. It renews one in-flight capability grant at a time, validates exact three-path scope and D13 lifetimes, binds native browser `fetch` correctly, reads canonical V6/Ingredient Master/Revision bytes and exposes no save/CAS method. Missing/invalid issuer origin returns unavailable clients instead of fixtures. The owner browser transport remains open; the server-side current owner handler is locally tested but has no provider entrypoint or trusted production identity binding

- [ ] **Step 5: Verify owner/kitchen build separation**

Build both modes and inspect emitted assets/config. Kitchen build must have no navigable Recipe Studio route, Blob read/write token or data PUT; owner calls its managed gateway and kitchen calls only the issuer plus signed GET URLs

2026-08-14 kitchen evidence: a production `managed-kitchen` build uses only the issuer plus signed current-document GET URLs; browser request capture saw no non-GET `/__cookbook/*`, and management/Food Cost/edit routes redirect to `/recipes`. The local test issuer is gated by `COOKBOOK_MANAGED_KITCHEN_TEST=1`, loopback Host and a dedicated safe test port; it is not compiled into or enabled by production runtime configuration

- [ ] **Step 6: Run GREEN**

```bash
npm run build
npx playwright test tests/cookbook-managed-owner.spec.ts tests/cookbook-managed-kitchen.spec.ts
```

Kitchen GREEN is closed at `1/1`; owner E2E is not yet implemented, so Step 6 remains open as a combined production-client gate

- [ ] **Step 7: Checkpoint**

Report build artifact hashes, endpoint request logs and absence of fixture fallback

---

### Task 8: Create Exact Import, Export and Restore Tools

**Files:**
- Create: `scripts/import-cookbook-artifacts.mjs`
- Create: `scripts/export-cookbook-artifacts.mjs`
- Create: `scripts/cookbook-artifact-tools.test.mjs`
- Modify: `package.json`
- Create: `docs/RUNBOOK-PHASE-1.md`

**Interfaces:**
- Consumes: explicit frozen V4/V5 and current V6/Ingredient Master/Recipe Revision file paths, expected SHA values and target Vercel environment
- Produces: idempotent baseline/current staging seed, exact three-current-document export receipts and verified restore/rollback procedure

- [ ] **Step 1: Write isolated tool tests**

Use temp files and a fake/in-memory Blob boundary. Assert wrong SHA aborts before write, neither baseline can be overwritten, each current document preserves canonical bytes, stale restore is rejected and an authorized restore returns the selected SHA

- [ ] **Step 2: Run RED**

```bash
node --test scripts/cookbook-artifact-tools.test.mjs
```

- [ ] **Step 3: Implement explicit-path, explicit-hash tools**

Do not default to `~/tt3p/vault/nntn`. Require explicit path + SHA for both frozen baselines and all three current documents plus the target environment. Refuse production unless an additional typed confirmation flag matches the target name

- [ ] **Step 4: Add a no-dual-write runbook**

Document: freeze editing window, export accepted V5 plus current V6/Ingredient Master/Revision set, import staging, compare every hash, rehearse three-document rollback, obtain deployment approval, switch one writer, verify, and only then retire local write path

- [ ] **Step 5: Run GREEN against isolated data**

```bash
node --test scripts/cookbook-artifact-tools.test.mjs
```

- [ ] **Step 6: Checkpoint**

Report isolated import/export SHA evidence. Do not point tools at real V5/current V6/Ingredient Master/Revision artifacts until TINE separately authorizes migration rehearsal

---

### Task 9: Add the Machine-Checkable Recipe Completeness Gate

2026-08-14 legacy SOP audit checkpoint: an authenticated rendered read-only
snapshot found 81 legacy recipes, all 81 matched V6 by exact recipe code. Of
those, 25 contain legacy method text while V6 is empty, 9 require manual
comparison because both sources contain methods, 2 have a V6 method only, and
45 have no method in either source. The rendered snapshot is intentionally not
accepted as a lossless migration artifact. `scripts/audit-legacy-sop-migration.mjs`
and its node:test coverage now produce the hashed crosswalk report; raw
Supabase export, stage decisions, proposed V6 diff and owner approval remain
required before any import.

**Files:**
- Create: `scripts/check-phase1-readiness.mjs`
- Create: `scripts/check-phase1-readiness.test.mjs`
- Modify: `package.json`
- Modify: `docs/RUNBOOK-PHASE-1.md`

**Interfaces:**
- Consumes: exported managed current V6 Cookbook plus Ingredient Master/Recipe Revision evidence when readiness depends on them
- Produces: exit 0 only when the recipe-data part of Phase 1 is complete

- [ ] **Step 1: Write failing fixture tests**

The checker must fail with named counts for:

- recipe count does not match the accepted migration manifest (current target 19);
- item count does not match the accepted migration manifest (current target 128);
- unresolved decision/provenance greater than 0;
- unresolved blocker greater than 0;
- canonical DRAFT recipe greater than 0;
- missing method without resolved owner N/A;
- empty `yield_candidate_text`

- [ ] **Step 2: Run RED**

```bash
node --test scripts/check-phase1-readiness.test.mjs
```

- [ ] **Step 3: Implement read-only derivation**

Reuse `parseKitchenSotDocument()` and `isKitchenSotRecipeDraft()`. Do not hardcode recipe IDs or rewrite the document

- [ ] **Step 4: Run GREEN on test fixtures**

```bash
node --test scripts/check-phase1-readiness.test.mjs
```

- [ ] **Step 5: Run read-only against a real V6 export**

Expected before TINE fills remaining methods/yields: non-zero exit with exact missing counts. Do not change V6 or either supporting current document from this script

- [ ] **Step 6: TINE completes recipe data through Recipe Studio**

TINE enters methods/yields and resolves blockers through the owner UI. After every save, verify frozen V4/V5 hashes, V6 SHA receipt and low-noise diff. The implementation agent does not invent kitchen facts

- [ ] **Step 7: Prove data completeness**

Run:

```bash
npm run check:phase1-readiness -- \
  --input node_modules/.cache/phase1-evidence/current-v6.json
```

Expected: exit 0 with `19 recipes`, `128 items`, `19 READY`, `0 unresolved decisions`, `0 unresolved blockers`, `0 missing yields`

- [ ] **Step 8: Checkpoint**

Save the checker output and export SHA in the acceptance evidence directory

---

### Task 10: Run Staging Security, Concurrency and Recovery Gates

**Files:**
- Create: `tests/cookbook-managed-security.spec.ts`
- Create: `tests/cookbook-managed-recovery.spec.ts`
- Modify: `docs/RUNBOOK-PHASE-1.md`
- Create runtime evidence outside git: `node_modules/.cache/phase1-evidence/`

**Interfaces:**
- Consumes: isolated staging resources explicitly authorized under D9
- Produces: security, CAS, restore, outage and isolation evidence

- [ ] **Step 1: Create staging only after explicit resource approval**

Use dedicated Cookbook names/account. Before migration, verify resource IDs contain no Stock project ID and bindings contain no Stock credentials

- [ ] **Step 2: Import verified copies**

Import exact frozen V4/V5 plus canonical current V6/Ingredient Master/Recipe Revision copies with the Task 8 tool. Compare downloaded bytes and every SHA immediately

- [ ] **Step 3: Test the two surfaces**

Owner: TINE identity may call only the document-specific current GET/PUT surface. Kitchen: D13-approved notebook session may use only the three signed GET capabilities; source-review route absent; every write path is absent/405. Unauthenticated/expired access follows accepted D13 behavior

- [ ] **Step 4: Test concurrency**

For each writable current document, open two owner contexts from one revision. Assert first success, second document-specific `409` stale response, and first stored bytes remain authoritative

- [ ] **Step 5: Test baseline immutability**

Attempt every exposed method/path variation against both V4/V5 baselines. Assert no write/delete route and exact SHAs unchanged

- [ ] **Step 6: Test backup/restore**

Export all three current documents at revision set A, save isolated changes producing set B, restore A through the authorized operator path, and verify every exact/canonical byte set. Never run this against production

- [ ] **Step 7: Test D10 outage behavior**

Disable gateway access in staging. Assert app fails closed with the accepted Thai message, does not show fixture data and does not allow edits. Verify printed fallback runbook is usable

- [ ] **Step 8: Scan network boundaries**

Capture browser and Vercel Function logs. Fail if any request reaches Stock V1/V2, production Supabase, analytics, CDN media or unapproved domains

- [ ] **Step 9: Checkpoint**

Save sanitized request/status/hash evidence. Do not include recipe document bodies in logs

---

### Task 11: Run Full Automated and Actual-App PDF Gates

**Files:**
- Modify only if a genuine product defect is found: existing source/tests in scope
- Evidence outside git: `node_modules/.cache/phase1-evidence/automated/`

**Interfaces:**
- Consumes: staging managed current V6 + Ingredient Master + Recipe Revision Ledger and complete Phase-1 data
- Produces: full regression evidence and exact PDF geometry evidence

- [ ] **Step 1: Run the sequential code gate**

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run test:browser
npm run test:browser:export
npm run test:e2e
npm run test:e2e:local-draft
npm run test:e2e:v6
npm run test:e2e:managed-kitchen
/opt/homebrew/bin/git diff --check
```

Expected: every command exit 0; record fresh counts

- [ ] **Step 2: Run managed owner/kitchen E2E**

```bash
npx playwright test \
  tests/cookbook-managed-owner.spec.ts \
  tests/cookbook-managed-kitchen.spec.ts \
  tests/cookbook-managed-security.spec.ts \
  tests/cookbook-managed-recovery.spec.ts
```

- [ ] **Step 3: Re-run actual-App Work/Print regressions**

Verify recipe 2 operational note, recipe 159 serving without cost basis, recipe 156 removed dependency exclusion, recipe 157 retained dependency and methodless/N/A DRAFT behavior until data gate passes

- [ ] **Step 4: Generate actual PDFs**

For A5 and A4, assert DOM sheet count equals PDF MediaBox count, every MediaBox has expected dimensions, no blank tail, no clipping and no app/session UI

- [ ] **Step 5: Re-check source artifacts**

Verify frozen V4/V5 SHAs and local V4 `5/5`. Verify staging V6/Ingredient Master/Recipe Revision SHAs equal the accepted migrated artifacts except for owner edits explicitly recorded during staging

- [ ] **Step 6: Checkpoint**

Independent verifier reviews raw logs and artifact hashes before physical device testing

---

### Task 12: Complete Actual Mobile and Physical A5 Acceptance

**Files:**
- Create after D12 is accepted: `docs/PHASE-1-ACTUAL-DEVICE-ACCEPTANCE.md`
- Evidence outside git: `node_modules/.cache/phase1-evidence/devices/`

**Interfaces:**
- Consumes: D12 inventory (iPhone 15 Pro Max + existing kitchen notebook + printer), accepted D13 lifetime/renewal, staging owner/kitchen URLs and complete data
- Produces: named-device and named-printer acceptance evidence

- [ ] **Step 1: Record exact inventory**

Record iPhone 15 Pro Max iOS/browser/version/viewport/orientation; kitchen notebook make/model, OS/browser/version; and printer make/model, driver/firmware, paper size and scaling setting. ไม่มี tablet scope. “Mobile passed” หรือ “notebook passed” โดยไม่มี inventory นี้ใช้ไม่ได้

- [ ] **Step 2: Provision the accepted kitchen-notebook session**

Provision only the D13-approved notebook session. Staff do not receive owner credentials. Record its configured lifetime, renewal trigger, renewal owner and revocation path

- [ ] **Step 3: Prove unattended expiry and renewal**

Force or wait for one staging expiry cycle using the same renewal mechanism accepted for production. With TINE unavailable and without owner OTP/remote login, verify the kitchen device regains or retains GET access and still cannot PUT. A test that runs only before expiry is insufficient

- [ ] **Step 4: Run the kitchen task script**

On the real device:

1. find a sellable menu;
2. open Work by stage;
3. inspect dependency documents;
4. select and print an A5 pack;
5. confirm no Recipe Studio navigation;
6. attempt the owner URL and confirm the accepted access result

- [ ] **Step 5: Print physical A5**

Print the accepted long/blocker-heavy, dependency-pack, single-sheet and odd-tail cases. Inspect every page for Thai glyphs, clipping, blank tail, order, margins and station usability

- [ ] **Step 6: Record operational sign-off**

TINE signs the exact printer/device matrix and any rejected cases. A screenshot or PDF alone does not substitute for physical print evidence

- [ ] **Step 7: Checkpoint**

If any case fails, return to the smallest owning task and rerun all dependent gates. Do not broaden into redesign unless TINE explicitly changes scope

---

### Task 13: Stage, Review and Request Separate Deployment Approval

**Files:**
- Modify: `docs/RUNBOOK-PHASE-1.md`
- Modify: `docs/PHASE-1-ACTUAL-DEVICE-ACCEPTANCE.md`
- Create: `docs/PHASE-1-RELEASE-EVIDENCE.md`
- Modify only after GO: `docs/HANDOFF.md`

**Interfaces:**
- Consumes: all automated, data, security, recovery, device and physical-print gates
- Produces: independent GO/NO-GO record and a separate deployment approval request

- [ ] **Step 1: Assemble the evidence index**

Include commit/tree IDs, provider resource IDs, build hashes, V4/V5 hashes, test counts, CAS evidence, restore evidence, D13 lifetime/expiry/renewal evidence, device inventory, printer evidence and known limitations. Link artifacts without copying recipe bodies into logs

- [ ] **Step 2: Run independent verification**

Verifier must have not authored the managed adapter. They rerun critical gates against the exact staging artifact and return APPROVED or CHANGES

- [ ] **Step 3: Demo both surfaces to TINE**

Show owner save/reload/stale behavior and kitchen read/print/no-write behavior. Show outage and rollback procedure

- [ ] **Step 4: Request deployment approval separately**

The request names exact build SHA, V5 SHA, target resources, rollback artifact and rollout time. Previous design/coding approval does not count

- [ ] **Step 5: Deploy only after explicit approval**

Use single-writer cutover from the runbook. No dual-write. Verify live hashes and routes immediately

- [ ] **Step 6: Phase-1 smoke and rollback decision**

Run owner load/save and kitchen read/print smoke on live. If any invariant fails, execute rollback immediately and mark NO-GO

- [ ] **Step 7: Update HANDOFF only after verified GO**

Record that Phase 1 permits kitchen read/print only. Explicitly list revision, edit ops and staff permissions as Phase 2 and not implemented

## Phase 2 Exclusion Ledger

The following are intentionally absent from every Phase-1 task:

- staff accounts or self-service login;
- role/permission schema;
- revision browser, restore-by-user or audit UI;
- add/remove/rename ingredient lines;
- add/remove recipes;
- dependency editor;
- per-recipe merge or offline editing;
- food-cost workflow

Any request for these items stops this plan and opens a separate Phase-2 design
