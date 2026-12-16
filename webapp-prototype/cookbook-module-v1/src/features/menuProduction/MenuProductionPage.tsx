import { useLayoutEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  evaluateMenuApprovalReadiness,
  type MenuApprovalIssueCode,
  type PublishedMenuSnapshot,
  type MenuVersionState,
} from "../../domain/menuProduction/menuVersion.ts";
import {
  buildMenuOutputManifest,
  type MenuOutputKind,
  type MenuOutputState,
} from "../../domain/menuProduction/menuOutputManifest.ts";
import {
  completeManualMenuRolloutTask,
  createManualMenuRollout,
  summarizeManualMenuRollout,
  type ManualMenuRollout,
} from "../../domain/menuProduction/manualMenuRollout.ts";
import {
  createMenuLayoutTemplate,
  planCustomerMenuLayout,
  supportedMenuColumnCounts,
  type CustomerMenuLayoutPlan,
  type MenuLayoutTemplate,
} from "../../domain/menuProduction/menuLayoutTemplate.ts";
import { useLocalMenuVersion } from "./LocalMenuVersionProvider.tsx";
import {
  parseMenuLayoutUrlState,
  serializeMenuLayoutUrlState,
} from "./menuLayoutUrlState.ts";
import "./menu-production.css";

const STATE_LABELS: Record<MenuVersionState, string> = {
  draft: "แบบร่าง",
  review: "รอตรวจ",
  approved: "อนุมัติแล้ว",
  scheduled: "ตั้งเวลาแล้ว",
  published: "เผยแพร่แล้ว",
  retired: "เลิกใช้แล้ว",
};

const ISSUE_LABELS: Record<MenuApprovalIssueCode, string> = {
  EMPTY_MENU: "ยังไม่มีรายการขายในเมนู",
  MISSING_SALES_ITEM_ID: "รายการยังไม่มี Sales Item ID",
  DUPLICATE_SALES_ITEM: "มีรายการขายซ้ำ",
  MISSING_CUSTOMER_NAME: "ยังไม่มีชื่อที่ลูกค้าจะเห็น",
  MISSING_CATEGORY: "ยังไม่มีหมวดเมนู",
  INVALID_DISPLAY_ORDER: "ลำดับแสดงผลไม่ถูกต้อง",
  INVALID_CUSTOMER_PRICE: "ราคาขายจริงไม่ถูกต้อง",
  MISSING_RECIPE_REVISION_ID: "ยังไม่ผูก Recipe Revision",
  MISSING_PRICE_SET_ID: "ยังไม่ผูก Price Set",
  MISSING_SALES_ITEM_PRICE_ID: "ยังไม่ผูกราคาของ Sales Item",
  RECIPE_REVISION_NOT_APPROVED: "Recipe Revision ยังไม่อนุมัติ",
  FOOD_COST_COVERAGE_MISSING: "Food Cost ยังไม่ครบหรือยังไม่กำหนดขอบเขต",
  SALES_CONFIGURATION_NOT_APPROVED: "Sales Item configuration ยังไม่อนุมัติ",
  PRICE_NOT_APPROVED: "ราคาขายจริงยังไม่อนุมัติ",
  KITCHEN_SOP_INCOMPLETE: "SOP ครัวยังไม่ครบ",
  ALLERGEN_REVIEW_INCOMPLETE: "ยังไม่ตรวจสารก่อภูมิแพ้",
  STORAGE_REVIEW_INCOMPLETE: "ยังไม่ตรวจการจัดเก็บ",
  SHELF_LIFE_REVIEW_INCOMPLETE: "ยังไม่ตรวจอายุการเก็บ",
  CUSTOMER_COPY_MISSING: "ข้อความสำหรับลูกค้ายังไม่พร้อม",
  CUSTOMER_IMAGE_MISSING: "รูปสำหรับลูกค้ายังไม่พร้อม",
};

const OUTPUT_LABELS: Record<MenuOutputKind, string> = {
  customer_web: "เมนูเว็บ",
  customer_print: "ใบเมนู A4/A3",
  pdf_export: "PDF จากหน้าพิมพ์",
  share_image: "รูปแชร์",
  qr_web: "QR ไปหน้าเมนู",
  front_counter: "เมนูหน้าร้าน",
  manual_channel_rollout: "เช็กลิสต์ช่องทางขาย",
};

const OUTPUT_STATE_LABELS: Record<MenuOutputState, string> = {
  ready_to_generate: "พร้อมสร้าง",
  requires_configuration: "รอคอนฟิก",
  manual_action: "ทำต่อโดยผู้ใช้",
};

const LOCAL_ROLLOUT_TARGETS = [
  {
    targetId: "local-delivery-a",
    branchId: "branch-local-evaluation",
    channelId: "delivery-a-local-evaluation",
    label: "สาขาตัวอย่าง · เดลิเวอรี A",
  },
  {
    targetId: "local-pos-a",
    branchId: "branch-local-evaluation",
    channelId: "pos-a-local-evaluation",
    label: "สาขาตัวอย่าง · POS A",
  },
] as const;

function nextCanonicalTimestamp(previousTimestamp: string): string {
  const nextMillisecond = new Date(previousTimestamp).getTime() + 1;
  return new Date(Math.max(Date.now(), nextMillisecond)).toISOString();
}

function createLocalRollout(snapshot: PublishedMenuSnapshot): ManualMenuRollout {
  return createManualMenuRollout(snapshot, {
    rolloutId: `local-rollout-${snapshot.menuVersionId}-${snapshot.versionNumber}`,
    targets: LOCAL_ROLLOUT_TARGETS,
    actorId: "owner-local-evaluation",
    occurredAt: nextCanonicalTimestamp(snapshot.publishedAt),
  });
}

function ManualMenuRolloutPanel({ snapshot }: { readonly snapshot: PublishedMenuSnapshot }) {
  const [rollout, setRollout] = useState(() => createLocalRollout(snapshot));
  const [externalSkus, setExternalSkus] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const progress = summarizeManualMenuRollout(rollout);

  function completeTask(taskId: string): void {
    const externalSku = externalSkus[taskId]?.trim() ?? "";
    try {
      setRollout(completeManualMenuRolloutTask(rollout, {
        taskId,
        externalSku,
        screenshotAssetId: null,
        authority: "owner",
        actorId: "owner-local-evaluation",
        occurredAt: nextCanonicalTimestamp(rollout.auditTrail.at(-1)!.occurredAt),
      }));
      setErrorMessage(null);
    } catch {
      setErrorMessage("ยืนยันไม่ได้ กรุณาตรวจ External SKU แล้วลองอีกครั้ง");
    }
  }

  return <section className="menu-production__rollout" aria-labelledby="menu-production-rollout-title">
    <div className="section-heading">
      <div>
        <h2 id="menu-production-rollout-title">กระจายเมนูไปช่องทางขาย</h2>
        <p>ยืนยันทีละสาขาและช่องทาง หลังนำเมนูเวอร์ชันนี้ไปสร้างเป็นรายการขายจริงแล้ว</p>
      </div>
      <strong className="menu-production__rollout-progress">เสร็จ {progress.completed} จาก {progress.total}</strong>
    </div>
    <p className="menu-production__rollout-note">ตัวอย่าง local เท่านั้น รายการยืนยันนี้ยังไม่บันทึกลงระบบจริง</p>
    {errorMessage !== null && <p className="menu-production__rollout-error" role="alert">{errorMessage}</p>}
    <ul>
      {rollout.tasks.map((task) => <li key={task.taskId}>
        <div className="menu-production__rollout-identity">
          <strong>{task.label}</strong>
          <small>{task.branchId} · {task.channelId}</small>
        </div>
        {task.state === "completed" ? <div className="menu-production__rollout-complete">
          <strong>ยืนยันแล้ว</strong>
          <span>{task.externalSku}</span>
          <small>{task.completedBy} · {task.completedAt}</small>
        </div> : <div className="menu-production__rollout-form">
          <label htmlFor={`external-sku-${task.targetId}`}>External SKU สำหรับ {task.label}</label>
          <div>
            <input
              id={`external-sku-${task.targetId}`}
              value={externalSkus[task.taskId] ?? ""}
              onChange={(event) => setExternalSkus((current) => ({
                ...current,
                [task.taskId]: event.target.value,
              }))}
            />
            <button
              type="button"
              disabled={(externalSkus[task.taskId]?.trim() ?? "") === ""}
              onClick={() => completeTask(task.taskId)}
            >
              ยืนยันเสร็จ
            </button>
          </div>
        </div>}
      </li>)}
    </ul>
  </section>;
}

function WorkflowActions() {
  const { version, persistenceStatus, submitForReview, schedule, publish, reset } = useLocalMenuVersion();
  if (persistenceStatus === "rejected") return <button type="button" className="menu-production__secondary" onClick={reset}>ล้างข้อมูล local ที่อ่านไม่ได้</button>;
  if (version.state === "draft") {
    const ready = evaluateMenuApprovalReadiness(version).ready;
    return <button type="button" disabled={!ready} onClick={submitForReview}>{ready ? "ส่งตรวจเมนู" : "ต้องมีราคาที่อนุมัติก่อน"}</button>;
  }
  if (version.state === "review") return null;
  if (version.state === "approved") return <button type="button" onClick={schedule}>ตั้งเวลาเผยแพร่</button>;
  if (version.state === "scheduled") return <button type="button" onClick={publish}>เผยแพร่เมนู</button>;
  if (version.state === "published") return <><Link className="button-link button-link--primary" to={`/menus/${encodeURIComponent(version.menuVersionId)}/print`}>เปิดเมนูลูกค้า</Link><button type="button" className="menu-production__secondary" onClick={reset}>เริ่มตัวอย่างใหม่</button></>;
  return null;
}

function LocalMenuApprovalQueue() {
  const { version, approve, withdrawReview } = useLocalMenuVersion();
  const pending = version.state === "review";
  return <section className="menu-production__approval" aria-labelledby="local-menu-approval-title">
    <div className="section-heading">
      <div><h2 id="local-menu-approval-title">คิวรอเจ้าของอนุมัติเมนู</h2><p>Menu Version ที่ส่งตรวจถูกล็อก จนกว่าเจ้าของจะอนุมัติหรือถอนกลับไปแก้แบบร่าง</p></div>
      <strong>{pending ? 1 : 0} เวอร์ชันรอตรวจ</strong>
    </div>
    {pending ? <article>
      <div><strong>{version.title}</strong><small>รุ่น {version.versionNumber} · {version.items.length} รายการขาย</small></div>
      <div><button type="button" onClick={approve}>อนุมัติเมนู</button><button type="button" className="menu-production__secondary" onClick={withdrawReview}>ถอนส่งตรวจ</button></div>
    </article> : <div className="module-empty"><h3>ไม่มี Menu Version ที่รอตรวจ</h3><p>แบบร่างจะเข้าคิวนี้หลังผู้จัดเตรียมกดส่งตรวจ</p></div>}
    <p>ตัวอย่าง Local นี้จำลองคิวในเบราว์เซอร์เดียว ยังไม่ส่งแจ้งเตือนหรือเปิดบัญชีเจ้าของจริง</p>
  </section>;
}

function CustomerPrintDestination({ snapshot }: {
  readonly snapshot: PublishedMenuSnapshot | null;
}) {
  return <section className="menu-production__print-destination" aria-labelledby="customer-print-destination-title">
    <div className="section-heading">
      <div><h2 id="customer-print-destination-title">เมนูลูกค้าและงานพิมพ์</h2><p>หน้าพิมพ์ใช้ frozen snapshot หลังเผยแพร่ จึงไม่ดึงต้นทุนหรือราคาสดระหว่างพิมพ์</p></div>
      <strong>{snapshot === null ? "รอเผยแพร่" : "พร้อมพิมพ์"}</strong>
    </div>
    {snapshot === null
      ? <div className="module-empty"><h3>ยังพิมพ์เมนูลูกค้าไม่ได้</h3><p>ส่งตรวจ อนุมัติ ตั้งเวลา และเผยแพร่ Menu Version ก่อน</p></div>
      : <div className="menu-production__print-ready"><div><strong>{snapshot.title}</strong><small>รุ่น {snapshot.versionNumber} · frozen {snapshot.publishedAt}</small></div><Link className="button-link button-link--primary" to={`/menus/${encodeURIComponent(snapshot.menuVersionId)}/print`}>ดูและพิมพ์</Link></div>}
  </section>;
}

function OwnerWorkspace() {
  const { version, snapshot, persistenceStatus } = useLocalMenuVersion();
  const readiness = evaluateMenuApprovalReadiness(version);
  const outputManifest = snapshot === null ? null : buildMenuOutputManifest(snapshot, {
    publicMenuUrl: null,
    shareImageTemplateId: null,
    frontCounterTargetId: null,
    channelTargets: LOCAL_ROLLOUT_TARGETS.map(({ targetId, label }) => ({ targetId, label })),
  });
  return <section className="menu-production" aria-labelledby="menu-production-title">
    <header className="page-heading">
      <div><h1 id="menu-production-title">ผลิตเมนูขาย</h1><p>จากสูตรและราคาที่อนุมัติ ไปเป็นเมนูลูกค้าเวอร์ชันที่แก้ย้อนหลังไม่ได้</p></div>
      <span className={`menu-production__state menu-production__state--${version.state}`}>{STATE_LABELS[version.state]}</span>
    </header>
    <p className="menu-production__evaluation" role="note"><strong>พื้นที่ทดสอบ local เท่านั้น</strong> ชื่อและราคาในหน้านี้ใช้ทดสอบ framework ไม่ใช่เมนูหรือราคาขายจริง</p>
    <p className={`menu-production__persistence menu-production__persistence--${persistenceStatus}`}><strong>Local persistence:</strong> {persistenceStatus === "rejected" ? "ข้อมูลเดิมไม่ผ่าน validation จึงไม่ถูกนำมาใช้" : persistenceStatus === "restored" ? "กู้สถานะที่ตรวจแล้วจากเครื่องนี้" : persistenceStatus === "saved" ? "บันทึกสถานะที่ตรวจแล้วในเครื่องนี้" : persistenceStatus === "memory" ? "ทดสอบในหน่วยความจำเท่านั้น" : "ยังไม่มีสถานะเดิมในเครื่อง"}</p>
    <section className="menu-production__summary" aria-label="สรุป Menu Version">
      <div><span>Menu Version</span><strong>{version.title}</strong><small>รุ่น {version.versionNumber}</small></div>
      <div><span>รายการขาย</span><strong>{version.items.length}</strong><small>รายการ</small></div>
      <div><span>ความพร้อม</span><strong>{readiness.ready ? "พร้อมอนุมัติ" : `ขาด ${readiness.issues.length} จุด`}</strong><small>ตรวจแบบ fail-closed</small></div>
    </section>
    <LocalMenuApprovalQueue />
    <CustomerPrintDestination snapshot={snapshot} />
    {!readiness.ready && <section className="menu-production__issues" aria-labelledby="menu-production-issues-title"><h2 id="menu-production-issues-title">สิ่งที่ยังขาด</h2><ul>{readiness.issues.map((issue, index) => <li key={`${issue.salesItemId ?? "menu"}-${issue.code}-${index}`}>{ISSUE_LABELS[issue.code]}{issue.salesItemId !== null && <small>{issue.salesItemId}</small>}</li>)}</ul></section>}
    <section className="menu-production__items" aria-labelledby="menu-production-items-title">
      <div className="section-heading"><div><h2 id="menu-production-items-title">รายการที่จะเห็นบนเมนู</h2><p>แสดงราคาจริงที่อนุมัติแล้ว โดยไม่ปนต้นทุน ค่าธรรมเนียม หรือ overhead</p></div></div>
      <ul>{version.items.map((item) => <li key={item.salesItemId}><div><span>{item.categoryId}</span><strong>{item.customerName}</strong><small>{item.customerDescription}</small></div><b>฿{item.customerPriceText}</b></li>)}</ul>
    </section>
    {outputManifest !== null && <section className="menu-production__outputs" aria-labelledby="menu-production-outputs-title">
      <div className="section-heading"><div><h2 id="menu-production-outputs-title">ผลลัพธ์จากเมนูเวอร์ชันนี้</h2><p>ทุกช่องทางอ้างอิง frozen snapshot เดียวกัน สิ่งที่ยังไม่คอนฟิกจะไม่ถูกสมมติว่าพร้อม</p></div></div>
      <ul>{outputManifest.entries.map((entry) => <li key={entry.kind}><strong>{OUTPUT_LABELS[entry.kind]}</strong><span className={`menu-production__output-state menu-production__output-state--${entry.state}`}>{OUTPUT_STATE_LABELS[entry.state]}</span></li>)}</ul>
    </section>}
    {snapshot !== null && <ManualMenuRolloutPanel snapshot={snapshot} />}
    <footer className="menu-production__actions"><WorkflowActions /></footer>
  </section>;
}

function menuLayoutClassName(template: MenuLayoutTemplate): string {
  return [
    "customer-menu__sheet",
    `customer-menu__sheet--${template.paperSize}`,
    `customer-menu__sheet--${template.orientation}`,
    `customer-menu__sheet--columns-${template.columnCount}`,
    `customer-menu__sheet--panels-${template.panelsPerSheet}`,
    `customer-menu__sheet--${template.density}`,
  ].join(" ");
}

function CustomerMenuPanel({
  menu,
  panelNumber,
  idPrefix,
}: {
  readonly menu: CustomerMenuLayoutPlan["panels"][number];
  readonly panelNumber: number;
  readonly idPrefix: string;
}) {
  return <article className="customer-menu__panel" aria-label={`เมนูชุดที่ ${panelNumber}`}>
    <header><p>NNTN</p><h1>{menu.title}</h1><small>ตัวอย่าง local — ไม่ใช่ราคาขายจริง</small></header>
    <div className="customer-menu__columns">{menu.categories.map((category) => <section key={category.categoryId} aria-labelledby={`${idPrefix}-category-${panelNumber}-${category.categoryId}`}><h2 id={`${idPrefix}-category-${panelNumber}-${category.categoryId}`}>{category.categoryId}</h2><ul>{category.items.map((item) => <li key={item.salesItemId}><div><strong>{item.customerName}</strong>{item.customerDescription !== null && <small>{item.customerDescription}</small>}</div><b>{item.customerPriceText}</b></li>)}</ul></section>)}</div>
  </article>;
}

function CustomerMenuSheet({
  plan,
  template,
  measurementRef,
  measurement = false,
}: {
  readonly plan: CustomerMenuLayoutPlan;
  readonly template: MenuLayoutTemplate;
  readonly measurementRef?: React.RefObject<HTMLDivElement | null>;
  readonly measurement?: boolean;
}) {
  return <div
    ref={measurementRef}
    className={`${menuLayoutClassName(template)}${measurement ? " customer-menu__sheet--measurement" : ""}`}
    data-layout-paper={template.paperSize}
    data-layout-orientation={template.orientation}
    data-layout-columns={template.columnCount}
    data-layout-panels={template.panelsPerSheet}
    aria-hidden={measurement || undefined}
  >{plan.panels.map((menu, index) => <CustomerMenuPanel
    key={`${menu.menuVersionId}-${index}`}
    menu={menu}
    panelNumber={index + 1}
    idPrefix={measurement ? "measurement" : "preview"}
  />)}</div>;
}

function ReadyCustomerMenuLayoutPrint({
  snapshot,
  template,
  onTemplateChange,
}: {
  readonly snapshot: PublishedMenuSnapshot;
  readonly template: MenuLayoutTemplate;
  readonly onTemplateChange: (template: MenuLayoutTemplate) => void;
}) {
  const measurementRef = useRef<HTMLDivElement>(null);
  const [overflowState, setOverflowState] = useState<
    "checking" | "clear" | "overflow" | "font_error"
  >("checking");
  const plan = planCustomerMenuLayout(snapshot, template);
  const supportedColumns = supportedMenuColumnCounts(template);

  useLayoutEffect(() => {
    let cancelled = false;
    let animationFrame = 0;
    let fontReady = document.fonts === undefined;
    const measure = () => {
      if (cancelled) return;
      const sheet = measurementRef.current;
      if (sheet === null) return;
      const panels = Array.from(
        sheet.querySelectorAll<HTMLElement>(".customer-menu__panel"),
      );
      const hasOverflow = sheet.scrollHeight > sheet.clientHeight + 1
        || sheet.scrollWidth > sheet.clientWidth + 1
        || panels.some((panel) => panel.scrollHeight > panel.clientHeight + 1
          || panel.scrollWidth > panel.clientWidth + 1);
      setOverflowState(hasOverflow ? "overflow" : "clear");
    };
    const scheduleMeasurement = () => {
      if (!fontReady) return;
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(measure);
    };
    if (document.fonts === undefined) {
      scheduleMeasurement();
    } else {
      void Promise.all([
        document.fonts.ready,
        document.fonts.load('11pt "NNTN Noto Sans Thai"'),
      ]).then(([, loadedFonts]) => {
        if (loadedFonts.length === 0) throw new Error("CUSTOMER_MENU_FONT_NOT_LOADED");
        fontReady = true;
        scheduleMeasurement();
      }).catch(() => {
        if (!cancelled) setOverflowState("font_error");
      });
    }
    window.addEventListener("resize", scheduleMeasurement);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", scheduleMeasurement);
    };
  }, [plan.menuVersionId, template.templateId]);

  function updateTemplate(changes: Partial<Pick<
    MenuLayoutTemplate,
    "paperSize" | "orientation" | "columnCount" | "panelsPerSheet" | "density"
  >>): void {
    const nextFacts = { ...template, ...changes };
    const allowedColumns = supportedMenuColumnCounts(nextFacts);
    const columnCount = allowedColumns.includes(nextFacts.columnCount)
      ? nextFacts.columnCount
      : allowedColumns.at(-1)!;
    const next = createMenuLayoutTemplate({
      ...nextFacts,
      templateId: `menu-${nextFacts.paperSize}-${nextFacts.orientation}-c${columnCount}-p${nextFacts.panelsPerSheet}-${nextFacts.density}`,
      columnCount,
    });
    onTemplateChange(next);
  }

  return <section className="customer-menu" aria-labelledby="customer-menu-title">
    <header className="page-heading customer-menu__heading"><div><h1 id="customer-menu-title">จัดรูปแบบเมนูลูกค้า</h1><p>{plan.panels[0]?.title} · จัดหน้า frozen Menu Version โดยไม่เปลี่ยนชื่อ ลำดับ หรือราคาที่อนุมัติแล้ว</p></div></header>
    <form className="customer-menu__controls" aria-label="ตั้งค่ารูปแบบเมนู" onSubmit={(event) => event.preventDefault()}>
      <label><span>กระดาษ</span><select aria-label="ขนาดกระดาษ" value={template.paperSize} onChange={(event) => updateTemplate({ paperSize: event.target.value as MenuLayoutTemplate["paperSize"] })}><option value="A4">A4</option><option value="A3">A3</option></select></label>
      <label><span>แนวกระดาษ</span><select aria-label="แนวกระดาษ" value={template.orientation} onChange={(event) => updateTemplate({ orientation: event.target.value as MenuLayoutTemplate["orientation"] })}><option value="portrait">แนวตั้ง</option><option value="landscape">แนวนอน</option></select></label>
      <label><span>คอลัมน์ต่อชุด</span><select aria-label="จำนวนคอลัมน์" value={template.columnCount} onChange={(event) => updateTemplate({ columnCount: Number(event.target.value) })}>{supportedColumns.map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
      <label><span>ชุดต่อกระดาษ</span><select aria-label="จำนวนชุดต่อกระดาษ" value={template.panelsPerSheet} onChange={(event) => updateTemplate({ panelsPerSheet: Number(event.target.value) as 1 | 2 })}><option value={1}>เต็มหน้า 1 ชุด</option><option value={2}>แบ่ง 2 ชุด</option></select></label>
      <label><span>ความหนาแน่น</span><select aria-label="ความหนาแน่น" value={template.density} onChange={(event) => updateTemplate({ density: event.target.value as MenuLayoutTemplate["density"] })}><option value="comfortable">อ่านสบาย</option><option value="compact">กระชับ</option></select></label>
    </form>
    <p
      className={`customer-menu__overflow customer-menu__overflow--${overflowState}`}
      role={overflowState === "overflow" || overflowState === "font_error" ? "alert" : "status"}
    >{overflowState === "checking"
        ? "กำลังโหลดฟอนต์และตรวจพื้นที่พิมพ์"
        : overflowState === "font_error"
          ? "โหลดฟอนต์ไทยสำหรับพิมพ์ไม่สำเร็จ — ยังไม่เปิดให้พิมพ์เพื่อป้องกันรูปแบบคลาดเคลื่อน"
          : overflowState === "overflow"
            ? "เนื้อหาเกินพื้นที่พิมพ์ — ลดจำนวนคอลัมน์/ชุด หรือเปลี่ยนกระดาษก่อนพิมพ์"
            : "ตรวจพื้นที่พิมพ์แล้ว — ไม่พบการตัดเนื้อหาในแม่แบบนี้"}</p>
    <div className="customer-menu__preview"><CustomerMenuSheet plan={plan} template={template} /></div>
    <CustomerMenuSheet plan={plan} template={template} measurement measurementRef={measurementRef} />
    <footer className="customer-menu__footer"><Link to={`/menus/${encodeURIComponent(plan.menuVersionId)}`}>กลับไป Menu Version</Link><button type="button" disabled={overflowState !== "clear"} onClick={() => window.print()}>พิมพ์</button></footer>
  </section>;
}

function CustomerMenuLayoutPrint({
  snapshot,
  menuVersionId,
}: {
  readonly snapshot: PublishedMenuSnapshot;
  readonly menuVersionId: string;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const layoutState = parseMenuLayoutUrlState(searchParams);
  if (layoutState.state === "invalid") {
    return <section className="module-empty"><h1>รูปแบบจัดหน้าไม่ถูกต้อง</h1><p>ลิงก์นี้ระบุขนาดกระดาษ แนว คอลัมน์ หรือจำนวนชุดที่ระบบไม่รองรับ</p><Link className="button-link" to={`/menus/${encodeURIComponent(menuVersionId)}/print`}>เปิดรูปแบบมาตรฐาน A4</Link></section>;
  }
  return <ReadyCustomerMenuLayoutPrint
    key={layoutState.template.templateId}
    snapshot={snapshot}
    template={layoutState.template}
    onTemplateChange={(template) => setSearchParams(
      serializeMenuLayoutUrlState(template),
      { replace: true },
    )}
  />;
}

function CustomerMenuPrint() {
  const { version, snapshot } = useLocalMenuVersion();
  if (snapshot === null) return <section className="module-empty"><h1>เมนูนี้ยังไม่เผยแพร่</h1><p>ต้องผ่าน Review, Approval และ Schedule ก่อน จึงสร้างเอกสารลูกค้าจาก frozen snapshot ได้</p><Link className="button-link" to={`/menus/${encodeURIComponent(version.menuVersionId)}`}>กลับไปผลิตเมนู</Link></section>;
  return <CustomerMenuLayoutPrint snapshot={snapshot} menuVersionId={version.menuVersionId} />;
}

export function MenuProductionPage({ print = false }: { print?: boolean }) {
  const { menuVersionId } = useParams<{ menuVersionId: string }>();
  const { version } = useLocalMenuVersion();
  if (menuVersionId !== version.menuVersionId) {
    return <section className="module-empty"><h1>ไม่พบ Menu Version นี้</h1><p>รหัสในลิงก์ไม่ตรงกับข้อมูลเมนูที่เปิดอยู่</p><Link className="button-link" to={`/menus/${encodeURIComponent(version.menuVersionId)}`}>เปิด Menu Version ปัจจุบัน</Link></section>;
  }
  return print ? <CustomerMenuPrint /> : <OwnerWorkspace />;
}

export function MenuProductionUnavailablePage() {
  return <section className="module-empty"><h1>ยังไม่เชื่อมข้อมูลผลิตเมนู</h1><p>Domain framework พร้อมทดสอบใน local runtime แต่ยังไม่ผูก managed persistence หรือข้อมูลขายจริง</p><Link className="button-link" to="/food-cost">เปิดต้นทุนสูตร</Link></section>;
}
