import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import type {
  ManagedBranchCommercialSnapshot,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import type {
  ManagedMenuVersion,
  MenuVersionCommand,
} from "../../data/commercial/SupabaseMenuVersionClient.ts";
import type {
  ManagedPricingSnapshot,
  ManagedSalesItemPrice,
} from "../../data/commercial/SupabasePricingClient.ts";
import {
  evaluateMenuApprovalReadiness,
  projectCustomerMenu,
  type CustomerContentState,
  type EvidenceReviewState,
  type MenuApprovalIssueCode,
  type MenuItemPublicationReadiness,
  type MenuVersionItem,
  type PublishedMenuSnapshot,
} from "../../domain/menuProduction/menuVersion.ts";
import { areRoundingPoliciesEqual } from "../../domain/pricing/priceSet.ts";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import { useManagedBranchCommercial } from "../branches/ManagedBranchCommercialContext.ts";
import { useManagedCommercialFoundation } from "../branches/ManagedCommercialFoundationContext.ts";
import { useManagedPricing } from "../pricing/ManagedPricingContext.ts";
import { useManagedSalesCatalog } from "../salesCatalog/ManagedSalesCatalogContext.ts";
import { useManagedMenuVersion } from "./ManagedMenuVersionContext.ts";
import "./managed-menu-version.css";

const STATE_LABELS = {
  draft: "แบบร่าง",
  review: "รอตรวจ",
  approved: "อนุมัติแล้ว",
  scheduled: "ตั้งเวลาแล้ว",
  published: "เผยแพร่แล้ว",
  retired: "เลิกใช้แล้ว",
} as const;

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
  SALES_CONFIGURATION_NOT_APPROVED: "คอนฟิกการขายยังไม่อนุมัติ",
  PRICE_NOT_APPROVED: "ราคาขายจริงยังไม่อนุมัติ",
  KITCHEN_SOP_INCOMPLETE: "SOP ครัวยังไม่ครบ",
  ALLERGEN_REVIEW_INCOMPLETE: "ยังไม่ตรวจสารก่อภูมิแพ้",
  STORAGE_REVIEW_INCOMPLETE: "ยังไม่ตรวจการจัดเก็บ",
  SHELF_LIFE_REVIEW_INCOMPLETE: "ยังไม่ตรวจอายุการเก็บ",
  CUSTOMER_COPY_MISSING: "ข้อความสำหรับลูกค้ายังไม่พร้อม",
  CUSTOMER_IMAGE_MISSING: "รูปสำหรับลูกค้ายังไม่พร้อม",
};

interface EligibleMenuItem {
  readonly price: ManagedSalesItemPrice;
  readonly salesItem: SalesItem;
}

interface MenuCreationSelection {
  readonly assignmentId: string;
  readonly priceSetId: string;
  readonly categoryId: string;
  readonly selectedPriceIds: readonly string[];
}

interface MenuDependencySources {
  readonly catalogItems: readonly SalesItem[];
  readonly pricing: ManagedPricingSnapshot;
  readonly commercial: ManagedBranchCommercialSnapshot;
}

const MISSING_READINESS: MenuItemPublicationReadiness = {
  recipeRevision: "missing",
  foodCostCoverage: "missing",
  salesConfiguration: "approved",
  price: "approved",
  kitchenSop: "missing",
  allergenReview: "missing",
  storageReview: "missing",
  shelfLifeReview: "missing",
  customerCopy: "missing",
  customerImage: "missing",
};

function canonicalScheduleTimestamp(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

function isPriceEligible(price: ManagedSalesItemPrice, priceSetId: string): boolean {
  return price.priceSetId === priceSetId
    && price.state === "approved"
    && price.approvedPriceText !== null;
}

function eligibleItems(
  selection: MenuCreationSelection,
  catalogItems: readonly SalesItem[],
  prices: readonly ManagedSalesItemPrice[],
): readonly EligibleMenuItem[] {
  return prices.filter((price) => isPriceEligible(price, selection.priceSetId)).flatMap((price) => {
    const salesItem = catalogItems.find((item) => item.salesItemId === price.salesItemId);
    return salesItem?.state === "approved" ? [{ price, salesItem }] : [];
  });
}

function createVersionItems(
  options: readonly EligibleMenuItem[],
  selection: MenuCreationSelection,
): readonly MenuVersionItem[] {
  return options.filter(({ price }) => selection.selectedPriceIds.includes(price.salesItemPriceId))
    .map(({ price, salesItem }, displayOrder) => ({
      salesItemId: salesItem.salesItemId,
      recipeRevisionId: price.recipeRevisionRef,
      priceSetId: price.priceSetId,
      salesItemPriceId: price.salesItemPriceId,
      categoryId: selection.categoryId,
      displayOrder,
      customerName: salesItem.customerName,
      customerDescription: salesItem.description,
      imageAssetId: null,
      customerPriceText: price.approvedPriceText!,
      readiness: structuredClone(MISSING_READINESS),
    }));
}

function itemDependenciesReady(
  item: MenuVersionItem,
  sources: MenuDependencySources,
): boolean {
  const salesItem = sources.catalogItems.find(({ salesItemId }) => salesItemId === item.salesItemId);
  const priceSet = sources.pricing.priceSets.find(({ priceSetId }) => priceSetId === item.priceSetId);
  const price = sources.pricing.salesItemPrices.find(({ salesItemPriceId }) => salesItemPriceId === item.salesItemPriceId);
  if (salesItem?.state !== "approved" || priceSet?.state !== "active" || price?.state !== "approved") return false;
  if (price.priceSetId !== priceSet.priceSetId || price.salesItemId !== salesItem.salesItemId
    || price.recipeRevisionRef !== item.recipeRevisionId || price.approvedPriceText !== item.customerPriceText
    || !areRoundingPoliciesEqual(price.roundingPolicy, priceSet.roundingPolicy)) return false;
  const assignments = sources.commercial.assignments.filter((assignment) => assignment.state === "approved"
    && assignment.branchId === priceSet.branchId && assignment.salesItemIds.includes(item.salesItemId));
  return assignments.some((assignment) => sources.commercial.configurations.some((configuration) => configuration.state === "approved"
    && configuration.assignmentId === assignment.assignmentId
    && configuration.branchId === priceSet.branchId
    && configuration.channelId === priceSet.channelId));
}

function versionDependenciesReady(
  version: ManagedMenuVersion,
  sources: MenuDependencySources,
): boolean {
  return version.items.length > 0
    && version.items.every((item) => itemDependenciesReady(item, sources));
}

function useMenuAction() {
  const menu = useManagedMenuVersion();
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  async function run(command: MenuVersionCommand, successMessage: string): Promise<void> {
    setFeedback(null);
    try {
      await menu.execute(command);
      setFeedback({ kind: "success", message: successMessage });
    } catch {
      setFeedback({ kind: "error", message: "บันทึก Menu Version ไม่สำเร็จ ข้อมูลอาจเปลี่ยนแล้ว กรุณาโหลดใหม่" });
    }
  }
  return { feedback, run };
}

function ActionFeedback({ feedback }: {
  readonly feedback: ReturnType<typeof useMenuAction>["feedback"];
}) {
  if (feedback === null) return null;
  return <p className={`managed-menu-version__feedback managed-menu-version__feedback--${feedback.kind}`} role={feedback.kind === "error" ? "alert" : "status"}>{feedback.message}</p>;
}

/** Resolves only branch/channel combinations whose current managed facts prove eligibility. */
function MenuCreationSection({ actionsDisabled }: { readonly actionsDisabled: boolean }) {
  const catalog = useManagedSalesCatalog();
  const pricing = useManagedPricing();
  const commercial = useManagedBranchCommercial();
  const foundation = useManagedCommercialFoundation();
  const [title, setTitle] = useState("");
  const [layoutTemplateId, setLayoutTemplateId] = useState("menu-standard");
  const [selection, setSelection] = useState<MenuCreationSelection>({ assignmentId: "", priceSetId: "", categoryId: "เมนูแนะนำ", selectedPriceIds: [] });
  const action = useMenuAction();
  const assignments = commercial.snapshot!.assignments.filter(({ state }) => state === "approved");
  const assignment = assignments.find(({ assignmentId }) => assignmentId === selection.assignmentId);
  const priceSets = pricing.snapshot!.priceSets.filter((priceSet) => priceSet.state === "active"
    && priceSet.branchId === assignment?.branchId
    && commercial.snapshot!.configurations.some((configuration) => configuration.state === "approved"
      && configuration.assignmentId === assignment.assignmentId
      && configuration.channelId === priceSet.channelId));
  const priceSet = priceSets.find(({ priceSetId }) => priceSetId === selection.priceSetId);
  const options = eligibleItems(selection, catalog.items!, pricing.snapshot!.salesItemPrices)
    .filter(({ salesItem, price }) => assignment?.salesItemIds.includes(salesItem.salesItemId) === true
      && priceSet !== undefined
      && areRoundingPoliciesEqual(price.roundingPolicy, priceSet.roundingPolicy));
  const branchName = foundation.snapshot!.branches.find(({ branchId }) => branchId === assignment?.branchId)?.displayName;

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const items = createVersionItems(options, selection);
    if (items.length === 0) return;
    void action.run({ kind: "create", title, layoutTemplateId, items }, "สร้าง Menu Version แบบร่างแล้ว");
  }

  return <section className="managed-menu-version__panel" aria-labelledby="menu-version-create-title">
    <h2 id="menu-version-create-title">สร้าง Menu Version</h2>
    <p>เลือกข้อมูลที่อนุมัติแล้วจากสาขา ช่องทาง และราคาเดียวกัน ก่อนเติมหลักฐาน SOP และความปลอดภัย</p>
    <form onSubmit={submit}>
      <div className="managed-menu-version__fields">
        <label><span>ชื่อเวอร์ชัน</span><input required disabled={actionsDisabled} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label><span>Layout template</span><input required disabled={actionsDisabled} value={layoutTemplateId} onChange={(event) => setLayoutTemplateId(event.target.value)} /></label>
        <label><span>ชุดเมนูสาขา</span><select required disabled={actionsDisabled} value={selection.assignmentId} onChange={(event) => setSelection({ ...selection, assignmentId: event.target.value, priceSetId: "", selectedPriceIds: [] })}><option value="">เลือกชุดเมนู</option>{assignments.map((item) => <option key={item.assignmentId} value={item.assignmentId}>{foundation.snapshot!.branches.find(({ branchId }) => branchId === item.branchId)?.displayName ?? item.branchId}</option>)}</select></label>
        <label><span>Price Set</span><select required disabled={actionsDisabled || assignment === undefined} value={selection.priceSetId} onChange={(event) => setSelection({ ...selection, priceSetId: event.target.value, selectedPriceIds: [] })}><option value="">เลือก Price Set</option>{priceSets.map((item) => <option key={item.priceSetId} value={item.priceSetId}>{item.name}</option>)}</select></label>
        <label><span>หมวดเริ่มต้น</span><input required disabled={actionsDisabled} value={selection.categoryId} onChange={(event) => setSelection({ ...selection, categoryId: event.target.value })} /></label>
      </div>
      {priceSet !== undefined && <fieldset><legend>รายการขายจาก {branchName ?? "สาขาที่เลือก"}</legend>{options.length === 0 ? <p>ยังไม่มีราคาที่อนุมัติและตรงกับชุดเมนูนี้</p> : options.map(({ price, salesItem }) => <label className="managed-menu-version__choice" key={price.salesItemPriceId}><input type="checkbox" disabled={actionsDisabled} checked={selection.selectedPriceIds.includes(price.salesItemPriceId)} onChange={(event) => setSelection({ ...selection, selectedPriceIds: event.target.checked ? [...selection.selectedPriceIds, price.salesItemPriceId] : selection.selectedPriceIds.filter((id) => id !== price.salesItemPriceId) })} /><span><strong>{salesItem.customerName}</strong><small>฿{price.approvedPriceText}</small></span></label>)}</fieldset>}
      <button disabled={actionsDisabled || title.trim() === "" || layoutTemplateId.trim() === "" || selection.categoryId.trim() === "" || selection.selectedPriceIds.length === 0} type="submit">สร้างแบบร่าง</button>
    </form>
    <ActionFeedback feedback={action.feedback} />
  </section>;
}

function ReviewSelect<T extends string>({ label, value, disabled, options, onChange }: {
  readonly label: string;
  readonly value: T;
  readonly disabled: boolean;
  readonly options: readonly { value: T; label: string }[];
  readonly onChange: (value: T) => void;
}) {
  return <label><span>{label}</span><select disabled={disabled} value={value} onChange={(event) => onChange(event.target.value as T)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
}

const REVIEW_OPTIONS: readonly { value: EvidenceReviewState; label: string }[] = [
  { value: "missing", label: "ยังไม่ตรวจ" },
  { value: "approved", label: "ตรวจแล้ว" },
  { value: "not_applicable", label: "ไม่เกี่ยวข้อง" },
];
const CONTENT_OPTIONS: readonly { value: CustomerContentState; label: string }[] = [
  { value: "missing", label: "ยังไม่พร้อม" },
  { value: "ready", label: "พร้อม" },
  { value: "not_applicable", label: "ไม่เกี่ยวข้อง" },
];

function ReadinessFields({ readiness, disabled, onChange }: {
  readonly readiness: MenuItemPublicationReadiness;
  readonly disabled: boolean;
  readonly onChange: (readiness: MenuItemPublicationReadiness) => void;
}) {
  const update = <K extends keyof MenuItemPublicationReadiness>(key: K, value: MenuItemPublicationReadiness[K]) => onChange({ ...readiness, [key]: value });
  return <div className="managed-menu-version__readiness">
    <ReviewSelect label="Recipe Revision" disabled={disabled} value={readiness.recipeRevision} options={[{ value: "missing", label: "ยังไม่อนุมัติ" }, { value: "approved", label: "อนุมัติแล้ว" }]} onChange={(value) => update("recipeRevision", value)} />
    <ReviewSelect label="Food Cost" disabled={disabled} value={readiness.foodCostCoverage} options={[{ value: "missing", label: "ยังไม่ครบ" }, { value: "complete", label: "ครบ" }, { value: "explicitly_bounded", label: "กำหนดขอบเขตแล้ว" }]} onChange={(value) => update("foodCostCoverage", value)} />
    <ReviewSelect label="SOP ครัว" disabled={disabled} value={readiness.kitchenSop} options={[{ value: "missing", label: "ยังไม่ครบ" }, { value: "complete", label: "ครบ" }]} onChange={(value) => update("kitchenSop", value)} />
    <ReviewSelect label="สารก่อภูมิแพ้" disabled={disabled} value={readiness.allergenReview} options={REVIEW_OPTIONS} onChange={(value) => update("allergenReview", value)} />
    <ReviewSelect label="การจัดเก็บ" disabled={disabled} value={readiness.storageReview} options={REVIEW_OPTIONS} onChange={(value) => update("storageReview", value)} />
    <ReviewSelect label="อายุการเก็บ" disabled={disabled} value={readiness.shelfLifeReview} options={REVIEW_OPTIONS} onChange={(value) => update("shelfLifeReview", value)} />
    <ReviewSelect label="ข้อความลูกค้า" disabled={disabled} value={readiness.customerCopy} options={CONTENT_OPTIONS} onChange={(value) => update("customerCopy", value)} />
    <ReviewSelect label="รูปลูกค้า" disabled={disabled} value={readiness.customerImage} options={CONTENT_OPTIONS} onChange={(value) => update("customerImage", value)} />
  </div>;
}

function DraftItemEditor({ item, disabled, onChange }: {
  readonly item: MenuVersionItem;
  readonly disabled: boolean;
  readonly onChange: (item: MenuVersionItem) => void;
}) {
  return <article className="managed-menu-version__draft-item">
    <header><strong>{item.customerName}</strong><span>฿{item.customerPriceText}</span></header>
    <div className="managed-menu-version__fields">
      <label><span>หมวด</span><input required disabled={disabled} value={item.categoryId} onChange={(event) => onChange({ ...item, categoryId: event.target.value })} /></label>
      <label><span>ลำดับ</span><input required disabled={disabled} type="number" min="0" value={item.displayOrder} onChange={(event) => onChange({ ...item, displayOrder: Number(event.target.value) })} /></label>
      <label><span>คำอธิบายลูกค้า</span><input disabled={disabled} value={item.customerDescription ?? ""} onChange={(event) => onChange({ ...item, customerDescription: event.target.value.trim() === "" ? null : event.target.value })} /></label>
      <label><span>Asset รูป (ถ้ามี)</span><input disabled={disabled} value={item.imageAssetId ?? ""} onChange={(event) => onChange({ ...item, imageAssetId: event.target.value.trim() === "" ? null : event.target.value })} /></label>
    </div>
    <ReadinessFields readiness={item.readiness} disabled={disabled} onChange={(readiness) => onChange({ ...item, readiness })} />
  </article>;
}

/** Keeps a complete draft copy so one replace RPC carries an internally coherent revision. */
function DraftEditor({ version, actionsDisabled }: {
  readonly version: ManagedMenuVersion;
  readonly actionsDisabled: boolean;
}) {
  const [title, setTitle] = useState(version.title);
  const [layoutTemplateId, setLayoutTemplateId] = useState(version.layoutTemplateId);
  const [items, setItems] = useState(() => structuredClone(version.items));
  const action = useMenuAction();
  const content = { title, layoutTemplateId, items };
  const dirty = JSON.stringify(content) !== JSON.stringify({ title: version.title, layoutTemplateId: version.layoutTemplateId, items: version.items });
  const readiness = evaluateMenuApprovalReadiness({ ...version, ...content });
  const updateItem = (index: number, item: MenuVersionItem) => setItems((current) => current.map((value, itemIndex) => itemIndex === index ? item : value));
  return <form className="managed-menu-version__editor" onSubmit={(event) => { event.preventDefault(); void action.run({ kind: "replace_draft", menuVersionId: version.menuVersionId, expectedRevision: version.revision, ...content }, "บันทึก Menu Version แบบร่างแล้ว"); }}>
    <div className="managed-menu-version__fields"><label><span>ชื่อเวอร์ชัน</span><input required disabled={actionsDisabled} value={title} onChange={(event) => setTitle(event.target.value)} /></label><label><span>Layout template</span><input required disabled={actionsDisabled} value={layoutTemplateId} onChange={(event) => setLayoutTemplateId(event.target.value)} /></label></div>
    {items.map((item, index) => <DraftItemEditor key={item.salesItemId} item={item} disabled={actionsDisabled} onChange={(next) => updateItem(index, next)} />)}
    {!readiness.ready && <ul className="managed-menu-version__issues">{readiness.issues.map((issue, index) => <li key={`${issue.code}:${issue.salesItemId ?? "menu"}:${index}`}>{ISSUE_LABELS[issue.code]}</li>)}</ul>}
    <footer><button disabled={actionsDisabled || !dirty} type="submit">บันทึกแบบร่าง</button><button className="button-link--secondary" disabled={actionsDisabled || dirty || version.items.length === 0} type="button" onClick={() => void action.run({ kind: "submit_review", menuVersionId: version.menuVersionId, expectedRevision: version.revision }, "ส่ง Menu Version เข้าตรวจแล้ว")}>ส่งตรวจ</button></footer>
    {dirty && <p className="managed-menu-version__warning">บันทึกข้อมูลที่แก้ก่อนส่งตรวจ เพื่อให้ server ตรวจ revision ปัจจุบัน</p>}
    <ActionFeedback feedback={action.feedback} />
  </form>;
}

function VersionActions({ version, actionsDisabled, dependenciesReady }: {
  readonly version: ManagedMenuVersion;
  readonly actionsDisabled: boolean;
  readonly dependenciesReady: boolean;
}) {
  const [scheduleText, setScheduleText] = useState("");
  const action = useMenuAction();
  const readiness = evaluateMenuApprovalReadiness(version);
  const scheduledAt = canonicalScheduleTimestamp(scheduleText);
  if (version.state === "draft") return <DraftEditor version={version} actionsDisabled={actionsDisabled} />;
  const transition = (command: MenuVersionCommand, message: string) => void action.run(command, message);
  return <div className="managed-menu-version__transitions">
    {version.state === "review" && <button disabled={actionsDisabled || !readiness.ready || !dependenciesReady} type="button" onClick={() => transition({ kind: "approve", menuVersionId: version.menuVersionId, expectedRevision: version.revision }, "เจ้าของอนุมัติ Menu Version แล้ว")}>เจ้าของอนุมัติ</button>}
    {version.state === "review" && <button className="button-link--secondary" disabled={actionsDisabled} type="button" onClick={() => transition({ kind: "withdraw_review", menuVersionId: version.menuVersionId, expectedRevision: version.revision }, "ถอน Menu Version กลับเป็นแบบร่างแล้ว")}>ถอนส่งตรวจ</button>}
    {version.state === "approved" && <><label><span>เวลาเริ่มเผยแพร่</span><input disabled={actionsDisabled} type="datetime-local" min={new Date().toISOString().slice(0, 16)} value={scheduleText} onChange={(event) => setScheduleText(event.target.value)} /></label><button disabled={actionsDisabled || scheduledAt === "" || scheduledAt < new Date().toISOString()} type="button" onClick={() => transition({ kind: "schedule", menuVersionId: version.menuVersionId, expectedRevision: version.revision, effectiveAt: scheduledAt }, "ตั้งเวลาเผยแพร่แล้ว")}>ตั้งเวลา</button></>}
    {version.state === "scheduled" && <button disabled={actionsDisabled || !dependenciesReady || version.effectiveAt === null || version.effectiveAt > new Date().toISOString()} type="button" onClick={() => transition({ kind: "publish", menuVersionId: version.menuVersionId, expectedRevision: version.revision }, "เผยแพร่ Menu Version แล้ว")}>เผยแพร่</button>}
    {version.state === "published" && <><Link className="button-link button-link--primary" to={`/menus/${encodeURIComponent(version.menuVersionId)}/print`}>ดูและพิมพ์เมนูลูกค้า</Link><button className="button-link--secondary" disabled={actionsDisabled} type="button" onClick={() => transition({ kind: "retire", menuVersionId: version.menuVersionId, expectedRevision: version.revision }, "เลิกใช้ Menu Version แล้ว")}>เลิกใช้เวอร์ชันนี้</button></>}
    {version.state === "review" && !readiness.ready && <p className="managed-menu-version__warning">ยังอนุมัติไม่ได้: {readiness.issues.length} จุดต้องได้รับการยืนยันในแบบร่าง</p>}
    {(version.state === "review" || version.state === "scheduled") && !dependenciesReady && <p className="managed-menu-version__warning">Sales Item, ราคา หรือคอนฟิกสาขา/ช่องทางเปลี่ยนแล้ว ต้องแก้ dependency ก่อนดำเนินการต่อ</p>}
    <ActionFeedback feedback={action.feedback} />
  </div>;
}

function VersionCard({ version, actionsDisabled, dependenciesReady }: {
  readonly version: ManagedMenuVersion;
  readonly actionsDisabled: boolean;
  readonly dependenciesReady: boolean;
}) {
  const readiness = evaluateMenuApprovalReadiness(version);
  return <article className="managed-menu-version__record">
    <header><div><strong>{version.title}</strong><small>รุ่น {version.versionNumber} · revision {version.revision}</small></div><span>{STATE_LABELS[version.state]}</span></header>
    <dl><div><dt>รายการ</dt><dd>{version.items.length}</dd></div><div><dt>ความพร้อม</dt><dd>{readiness.ready ? "ครบ" : `ขาด ${readiness.issues.length} จุด`}</dd></div><div><dt>Layout</dt><dd>{version.layoutTemplateId}</dd></div></dl>
    <VersionActions version={version} actionsDisabled={actionsDisabled} dependenciesReady={dependenciesReady} />
  </article>;
}

function MenuApprovalQueue({ versions, actionsDisabled, dependencySources }: {
  readonly versions: readonly ManagedMenuVersion[];
  readonly actionsDisabled: boolean;
  readonly dependencySources: MenuDependencySources;
}) {
  const pending = versions.filter(({ state }) => state === "review");
  return <section className="managed-menu-version__approval" aria-labelledby="menu-approval-title">
    <header><div><h2 id="menu-approval-title">คิวรอเจ้าของอนุมัติเมนู</h2><p>Menu Version ที่ส่งตรวจถูกล็อกไม่ให้แก้ จนกว่าเจ้าของจะอนุมัติหรือถอนกลับเป็นแบบร่าง</p></div><strong>{pending.length} เวอร์ชันรอตรวจ</strong></header>
    {pending.length === 0
      ? <div className="module-empty"><h3>ไม่มี Menu Version ที่รอตรวจ</h3><p>แบบร่างจะเข้าคิวนี้หลังผู้จัดเตรียมกดส่งตรวจ</p></div>
      : <div className="managed-menu-version__records">{pending.map((version) => <VersionCard key={`${version.menuVersionId}:${version.revision}`} version={version} actionsDisabled={actionsDisabled} dependenciesReady={versionDependenciesReady(version, dependencySources)} />)}</div>}
  </section>;
}

function MenuPrintOutputs({ publications }: {
  readonly publications: readonly PublishedMenuSnapshot[];
}) {
  return <section className="managed-menu-version__outputs" aria-labelledby="menu-print-outputs-title">
    <header><div><h2 id="menu-print-outputs-title">เมนูลูกค้าและงานพิมพ์</h2><p>หน้าพิมพ์ใช้เฉพาะ frozen snapshot ที่ publish แล้ว จึงไม่ดึงราคาหรือต้นทุนสดระหว่างพิมพ์</p></div><strong>{publications.length} แบบพร้อมพิมพ์</strong></header>
    {publications.length === 0
      ? <div className="module-empty"><h3>ยังพิมพ์เมนูลูกค้าไม่ได้</h3><p>สร้าง ส่งตรวจ อนุมัติ ตั้งเวลา และ publish Menu Version ก่อน ระบบจึงจะเปิดหน้าพิมพ์</p></div>
      : <ul>{publications.map((publication) => <li key={publication.menuVersionId}><div><strong>{publication.title}</strong><small>รุ่น {publication.versionNumber} · เผยแพร่ {publication.publishedAt}</small></div><Link className="button-link button-link--primary" to={`/menus/${encodeURIComponent(publication.menuVersionId)}/print`}>ดูและพิมพ์</Link></li>)}</ul>}
  </section>;
}

function StaleNotice() {
  const menu = useManagedMenuVersion();
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const commercial = useManagedBranchCommercial();
  const foundation = useManagedCommercialFoundation();
  const disabled = [menu, pricing, catalog, commercial, foundation].some(({ operation }) => operation !== "idle");
  return <aside className="managed-menu-version__stale"><p role="alert">กำลังแสดงข้อมูลล่าสุดที่เคยโหลดได้ แต่ dependency บางส่วนอาจเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนบันทึก</p><button disabled={disabled} type="button" onClick={() => void Promise.all([menu.refresh(), pricing.refresh(), catalog.refresh(), commercial.refresh(), foundation.refresh()])}>โหลดข้อมูลใหม่</button></aside>;
}

function ManagedCustomerMenu({ snapshot }: { readonly snapshot: PublishedMenuSnapshot }) {
  const menu = projectCustomerMenu(snapshot);
  return <section className="managed-customer-menu" aria-labelledby="managed-customer-menu-title"><header><p>NNTN</p><h1 id="managed-customer-menu-title">{menu.title}</h1></header>{menu.categories.map((category) => <section key={category.categoryId}><h2>{category.categoryId}</h2><ul>{category.items.map((item) => <li key={item.salesItemId}><div><strong>{item.customerName}</strong>{item.customerDescription !== null && <small>{item.customerDescription}</small>}</div><b>฿{item.customerPriceText}</b></li>)}</ul></section>)}</section>;
}

function ManagedMenuPrintPage() {
  const { menuVersionId } = useParams();
  const menu = useManagedMenuVersion();
  if (menu.snapshot === null) {
    const failed = menu.phase === "error";
    return <section className="module-empty"><h1>เมนูลูกค้า</h1><p role={failed ? "alert" : "status"}>{failed ? "เปิด frozen publication ไม่สำเร็จ กรุณาลองโหลดใหม่" : "กำลังโหลด frozen publication…"}</p>{failed && <button disabled={menu.operation !== "idle"} type="button" onClick={() => void menu.refresh()}>ลองใหม่</button>}</section>;
  }
  const publication = menu.snapshot.publications.find((item) => item.menuVersionId === menuVersionId);
  if (publication === undefined) return <section className="module-empty"><h1>ยังไม่มีเมนูที่เผยแพร่</h1><p>ต้อง publish Menu Version นี้ก่อนเปิดหน้าพิมพ์</p><Link className="button-link" to="/menus/managed">กลับไปผลิตเมนู</Link></section>;
  return <><ManagedCustomerMenu snapshot={publication} /><footer className="managed-customer-menu__actions"><Link className="button-link button-link--secondary" to="/menus/managed">กลับไปผลิตเมนู</Link><button type="button" onClick={() => window.print()}>พิมพ์</button></footer></>;
}

function LoadState() {
  const contexts = [useManagedMenuVersion(), useManagedPricing(), useManagedSalesCatalog(), useManagedBranchCommercial(), useManagedCommercialFoundation()];
  const failed = contexts.some(({ phase }) => phase === "error");
  const busy = contexts.some(({ operation }) => operation !== "idle");
  return <section className="module-empty"><h1>ผลิตเมนูขาย</h1><p role={failed ? "alert" : "status"}>{failed ? "เปิดข้อมูลผลิตเมนูไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่" : "กำลังโหลด Menu Version, ราคา, Sales Catalog และข้อมูลสาขา…"}</p>{failed && <button disabled={busy} type="button" onClick={() => void Promise.all(contexts.map(({ refresh }) => refresh()))}>ลองใหม่</button>}</section>;
}

/** Coordinates five managed snapshots without treating partial or stale data as writable truth. */
export function ManagedMenuVersionPage({ print = false }: { readonly print?: boolean }) {
  const menu = useManagedMenuVersion();
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const commercial = useManagedBranchCommercial();
  const foundation = useManagedCommercialFoundation();
  if (print) return <ManagedMenuPrintPage />;
  if (menu.snapshot === null || pricing.snapshot === null || catalog.items === null || commercial.snapshot === null || foundation.snapshot === null) return <LoadState />;
  const contexts = [menu, pricing, catalog, commercial, foundation];
  const stale = contexts.some(({ errorCode }) => errorCode !== null);
  const actionsDisabled = stale || contexts.some(({ operation }) => operation !== "idle");
  const dependencySources = { catalogItems: catalog.items, pricing: pricing.snapshot, commercial: commercial.snapshot };
  const otherVersions = menu.snapshot.versions.filter(({ state }) => state !== "review");
  return <section className="managed-menu-version" aria-labelledby="managed-menu-version-title">
    <header className="page-heading"><div><h1 id="managed-menu-version-title">ผลิตเมนูขาย</h1><p>ตรึงรายการและราคาที่อนุมัติเป็น Menu Version ก่อนเผยแพร่ให้ลูกค้า</p></div><span>{menu.snapshot.versions.length} เวอร์ชัน</span></header>
    {stale && <StaleNotice />}
    <MenuApprovalQueue versions={menu.snapshot.versions} actionsDisabled={actionsDisabled} dependencySources={dependencySources} />
    <MenuPrintOutputs publications={menu.snapshot.publications} />
    <MenuCreationSection actionsDisabled={actionsDisabled} />
    <section className="managed-menu-version__panel" aria-labelledby="menu-version-list-title"><h2 id="menu-version-list-title">Menu Version อื่นทั้งหมด</h2>{otherVersions.length === 0 ? <div className="module-empty"><h3>ยังไม่มี Menu Version อื่น</h3><p>สร้างแบบร่างจากข้อมูลสาขาและราคาที่อนุมัติแล้ว</p></div> : <div className="managed-menu-version__records">{otherVersions.map((version) => <VersionCard key={`${version.menuVersionId}:${version.revision}`} version={version} actionsDisabled={actionsDisabled} dependenciesReady={versionDependenciesReady(version, dependencySources)} />)}</div>}</section>
  </section>;
}
