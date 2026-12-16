import { useState, type FormEvent } from "react";
import {
  createPricingCalculationEvidence,
  type ManagedPriceSet,
  type ManagedPricingSnapshot,
  type ManagedSalesItemPrice,
} from "../../data/commercial/SupabasePricingClient.ts";
import {
  areRoundingPoliciesEqual,
  type RoundingPolicy,
} from "../../domain/pricing/priceSet.ts";
import type { CommercialBranch, CommercialChannel } from "../../domain/sales/commercialFoundation.ts";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import { useManagedCommercialFoundation } from "../branches/ManagedCommercialFoundationContext.ts";
import { useManagedSalesCatalog } from "../salesCatalog/ManagedSalesCatalogContext.ts";
import { useManagedPricing } from "./ManagedPricingContext.ts";
import "./managed-pricing.css";

const ROUNDING_OPTIONS: readonly { readonly label: string; readonly policy: RoundingPolicy }[] = [
  { label: "ทศนิยมจริง", policy: { kind: "currency_precision" } },
  { label: "ปัดขึ้น 1 บาท", policy: { kind: "round_up", incrementThb: "1" } },
  { label: "ปัดขึ้น 5 บาท", policy: { kind: "round_up", incrementThb: "5" } },
  { label: "ปัดขึ้น 10 บาท", policy: { kind: "round_up", incrementThb: "10" } },
  { label: "ลงท้าย 0", policy: { kind: "chosen_ending", endingDigit: "0" } },
  { label: "ลงท้าย 5", policy: { kind: "chosen_ending", endingDigit: "5" } },
  { label: "ลงท้าย 9", policy: { kind: "chosen_ending", endingDigit: "9" } },
];

const PRICE_STATE_LABELS = {
  draft: "แบบร่าง",
  review: "รอตรวจ",
  approved: "อนุมัติแล้ว",
  retired: "เลิกใช้แล้ว",
} as const;

const PRICE_SET_STATE_LABELS = {
  draft: "แบบร่าง",
  active: "ใช้งานอยู่",
  retired: "เลิกใช้แล้ว",
} as const;

function PriceSetCard({ priceSet, prices, actionsDisabled }: {
  readonly priceSet: ManagedPriceSet;
  readonly prices: readonly ManagedSalesItemPrice[];
  readonly actionsDisabled: boolean;
}) {
  const pricing = useManagedPricing();
  const [error, setError] = useState<string | null>(null);
  const activePrices = prices.filter(({ state }) => state !== "retired");
  const canActivate = activePrices.length > 0 && activePrices.every((price) => (
    price.state === "approved"
    && areRoundingPoliciesEqual(price.roundingPolicy, priceSet.roundingPolicy)
  ));

  async function transition(kind: "activate_price_set" | "retire_price_set"): Promise<void> {
    setError(null);
    try {
      await pricing.execute({ kind, priceSetId: priceSet.priceSetId, expectedRevision: priceSet.revision });
    } catch {
      setError("เปลี่ยนสถานะ Price Set ไม่สำเร็จ ข้อมูลอาจเปลี่ยนแล้ว กรุณาลองใหม่");
    }
  }

  return <article className="managed-pricing__set">
    <header><div><strong>{priceSet.name}</strong><small>{priceSet.code}</small></div><span>{PRICE_SET_STATE_LABELS[priceSet.state]}</span></header>
    <p>{prices.length} ราคาของรายการ · วิธีปัด {roundingLabel(priceSet.roundingPolicy)}</p>
    {priceSet.state === "draft" && !canActivate && <p className="managed-pricing__warning">ต้องมีราคาที่ยังใช้งานอย่างน้อยหนึ่งรายการ อนุมัติทุกราคาที่ยังไม่เลิกใช้ และใช้วิธีปัดเดียวกับ Price Set ก่อนเปิดใช้</p>}
    {error !== null && <p className="managed-pricing__error" role="alert">{error}</p>}
    <footer>
      {priceSet.state === "draft" && <button disabled={!canActivate || actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void transition("activate_price_set")}>เปิดใช้ Price Set</button>}
      {priceSet.state === "active" && <button className="button-link--secondary" disabled={actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void transition("retire_price_set")}>เลิกใช้ Price Set</button>}
    </footer>
  </article>;
}

function roundingLabel(policy: RoundingPolicy): string {
  return ROUNDING_OPTIONS.find((option) => areRoundingPoliciesEqual(option.policy, policy))?.label
    ?? "ไม่ทราบวิธีปัด";
}

function ItemPriceCard({ item, actionsDisabled, reviewActions = false }: {
  readonly item: ManagedSalesItemPrice;
  readonly actionsDisabled: boolean;
  readonly reviewActions?: boolean;
}) {
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const priceSet = pricing.snapshot?.priceSets.find(({ priceSetId }) => priceSetId === item.priceSetId);
  const salesItem = catalog.items?.find(({ salesItemId }) => salesItemId === item.salesItemId);
  const [message, setMessage] = useState<string | null>(null);

  async function execute(command: Parameters<typeof pricing.execute>[0]): Promise<void> {
    setMessage(null);
    try {
      await pricing.execute(command);
    } catch {
      setMessage("ทำรายการราคาไม่สำเร็จ ข้อมูลอาจเปลี่ยนแล้ว กรุณาลองใหม่");
    }
  }

  const ready = item.calculation.state === "ready";
  return <article className="managed-pricing__item">
    <header><div><strong>{salesItem?.customerName ?? item.salesItemId}</strong><small>{priceSet?.name ?? item.priceSetId}</small></div><span>{PRICE_STATE_LABELS[item.state]}</span></header>
    <dl>
      <div><dt>Recipe Cost</dt><dd>฿{item.scenario.recipeCostThbText}</dd></div>
      <div><dt>ราคาขั้นต่ำ</dt><dd>{ready ? `฿${item.calculation.calculatedMinimumDisplayThb}` : "คำนวณไม่ได้"}</dd></div>
      <div><dt>ข้อเสนอ</dt><dd>{ready ? `฿${item.calculation.roundingProposalText}` : "—"}</dd></div>
      <div><dt>ราคาอนุมัติ</dt><dd>{item.approvedPriceText === null ? "—" : `฿${item.approvedPriceText}`}</dd></div>
    </dl>
    {message !== null && <p role="alert">{message}</p>}
    <footer>
      {item.state === "draft" && <button disabled={!ready || actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void execute({ kind: "submit_sales_item_price_review", salesItemPriceId: item.salesItemPriceId, expectedRevision: item.revision, evidence: createPricingCalculationEvidence(item) })}>ส่งตรวจราคา</button>}
      {item.state === "review" && reviewActions && <><button disabled={actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void execute({ kind: "approve_sales_item_price", salesItemPriceId: item.salesItemPriceId, expectedRevision: item.revision, evidence: createPricingCalculationEvidence(item) })}>เจ้าของอนุมัติราคา</button><button className="button-link--secondary" disabled={actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void execute({ kind: "withdraw_sales_item_price_review", salesItemPriceId: item.salesItemPriceId, expectedRevision: item.revision })}>ถอนส่งตรวจ</button></>}
      {item.state === "approved" && <button className="button-link--secondary" disabled={actionsDisabled || pricing.operation !== "idle"} type="button" onClick={() => void execute({ kind: "retire_sales_item_price", salesItemPriceId: item.salesItemPriceId, expectedRevision: item.revision })}>เลิกใช้ราคานี้</button>}
    </footer>
  </article>;
}

function PricingApprovalQueue({ prices, actionsDisabled }: {
  readonly prices: readonly ManagedSalesItemPrice[];
  readonly actionsDisabled: boolean;
}) {
  const pending = prices.filter(({ state }) => state === "review");
  return <section className="managed-pricing__approval" aria-labelledby="managed-pricing-approval-title">
    <header><div><h2 id="managed-pricing-approval-title">คิวรอเจ้าของอนุมัติ</h2><p>รายการที่ส่งตรวจถูกล็อกไม่ให้แก้ราคา จนกว่าเจ้าของจะอนุมัติหรือถอนกลับเป็นแบบร่าง</p></div><strong>{pending.length} รายการรอตรวจ</strong></header>
    {pending.length === 0
      ? <div className="module-empty"><h3>ไม่มีราคาที่รอเจ้าของตรวจ</h3><p>รายการใหม่จะเข้าคิวนี้หลังผู้เตรียมราคากดส่งตรวจ</p></div>
      : <div className="managed-pricing__approval-items">{pending.map((item) => <ItemPriceCard key={item.salesItemPriceId} item={item} actionsDisabled={actionsDisabled} reviewActions />)}</div>}
  </section>;
}

interface PricingActionFeedbackState {
  readonly kind: "success" | "error";
  readonly message: string;
}

function usePricingActionFeedback() {
  const [feedback, setFeedback] = useState<PricingActionFeedbackState | null>(null);

  async function run(action: () => Promise<void>, successMessage: string): Promise<void> {
    setFeedback(null);
    try {
      await action();
      setFeedback({ kind: "success", message: successMessage });
    } catch {
      setFeedback({ kind: "error", message: "บันทึกไม่สำเร็จ ตรวจข้อมูลแล้วลองใหม่" });
    }
  }

  return { feedback, run };
}

function PricingActionFeedback({ feedback }: { readonly feedback: PricingActionFeedbackState | null }) {
  if (feedback === null) return null;
  const className = feedback.kind === "success" ? "managed-pricing__message" : "managed-pricing__error";
  return <p className={className} role={feedback.kind === "success" ? "status" : "alert"}>{feedback.message}</p>;
}

function PriceSetCreationSection({ branches, channels, actionsDisabled }: {
  readonly branches: readonly CommercialBranch[];
  readonly channels: readonly CommercialChannel[];
  readonly actionsDisabled: boolean;
}) {
  const pricing = useManagedPricing();
  const [priceSetForm, setPriceSetForm] = useState({ code: "", name: "", branchId: "", channelId: "", roundingIndex: "0" });
  const action = usePricingActionFeedback();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const option = ROUNDING_OPTIONS[Number(priceSetForm.roundingIndex)];
    if (option === undefined) return;
    void action.run(() => pricing.execute({
      kind: "create_price_set",
      code: priceSetForm.code,
      name: priceSetForm.name,
      branchId: priceSetForm.branchId,
      channelId: priceSetForm.channelId,
      currency: "THB",
      roundingPolicy: option.policy,
    }), "สร้าง Price Set แบบร่างแล้ว");
  }

  return <section className="managed-pricing__form" aria-labelledby="managed-price-set-create-title">
    <h2 id="managed-price-set-create-title">สร้าง Price Set</h2>
    <form onSubmit={submit}>
      <label><span>รหัส</span><input required pattern="[A-Za-z0-9][A-Za-z0-9_-]*" value={priceSetForm.code} onChange={(event) => setPriceSetForm({ ...priceSetForm, code: event.target.value })} /></label>
      <label><span>ชื่อชุดราคา</span><input required value={priceSetForm.name} onChange={(event) => setPriceSetForm({ ...priceSetForm, name: event.target.value })} /></label>
      <label><span>สาขา</span><select required value={priceSetForm.branchId} onChange={(event) => setPriceSetForm({ ...priceSetForm, branchId: event.target.value })}><option value="">เลือกสาขา</option>{branches.map((branch) => <option key={branch.branchId} value={branch.branchId}>{branch.displayName}</option>)}</select></label>
      <label><span>ช่องทาง</span><select required value={priceSetForm.channelId} onChange={(event) => setPriceSetForm({ ...priceSetForm, channelId: event.target.value })}><option value="">เลือกช่องทาง</option>{channels.map((channel) => <option key={channel.channelId} value={channel.channelId}>{channel.displayName}</option>)}</select></label>
      <label><span>วิธีปัดราคา</span><select value={priceSetForm.roundingIndex} onChange={(event) => setPriceSetForm({ ...priceSetForm, roundingIndex: event.target.value })}>{ROUNDING_OPTIONS.map((option, index) => <option key={option.label} value={index}>{option.label}</option>)}</select></label>
      <button disabled={actionsDisabled || pricing.operation !== "idle"} type="submit">สร้าง Price Set</button>
    </form>
    <PricingActionFeedback feedback={action.feedback} />
  </section>;
}

function ItemPriceCreationSection({ priceSets, approvedItems, actionsDisabled }: {
  readonly priceSets: readonly ManagedPriceSet[];
  readonly approvedItems: readonly SalesItem[];
  readonly actionsDisabled: boolean;
}) {
  const pricing = useManagedPricing();
  const [itemForm, setItemForm] = useState({ priceSetId: "", salesItemId: "", recipeRevisionRef: "", costSnapshotRef: "", recipeCostThbText: "", feePercentText: "", targetFoodCostPercentText: "" });
  const action = usePricingActionFeedback();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void action.run(() => pricing.execute({
      kind: "create_sales_item_price",
      priceSetId: itemForm.priceSetId,
      salesItemId: itemForm.salesItemId,
      recipeRevisionRef: itemForm.recipeRevisionRef,
      costSnapshotRef: itemForm.costSnapshotRef,
      scenario: {
        recipeCostThbText: itemForm.recipeCostThbText,
        adjustments: itemForm.feePercentText.trim() === "" ? [] : [{
          adjustmentId: "channel-fee",
          label: "ค่าช่องทาง",
          layer: "channel",
          kind: "percent_of_sales",
          valueText: itemForm.feePercentText,
        }],
        targets: {
          targetFoodCostPercentText: itemForm.targetFoodCostPercentText.trim() === "" ? null : itemForm.targetFoodCostPercentText,
          minimumContributionThbText: null,
          minimumLoadedMarginPercentText: null,
        },
      },
    }), "สร้างราคาของ Sales Item แล้ว");
  }

  return <section className="managed-pricing__form" aria-labelledby="managed-item-price-create-title">
    <h2 id="managed-item-price-create-title">เพิ่มราคาของ Sales Item</h2>
    <form onSubmit={submit}>
      <label><span>Price Set</span><select required value={itemForm.priceSetId} onChange={(event) => setItemForm({ ...itemForm, priceSetId: event.target.value })}><option value="">เลือก Price Set แบบร่าง</option>{priceSets.filter(({ state }) => state === "draft").map((set) => <option key={set.priceSetId} value={set.priceSetId}>{set.name}</option>)}</select></label>
      <label><span>Sales Item</span><select required value={itemForm.salesItemId} onChange={(event) => setItemForm({ ...itemForm, salesItemId: event.target.value })}><option value="">เลือกรายการอนุมัติแล้ว</option>{approvedItems.map((item) => <option key={item.salesItemId} value={item.salesItemId}>{item.customerName}</option>)}</select></label>
      <label><span>Recipe Revision Ref</span><input required value={itemForm.recipeRevisionRef} onChange={(event) => setItemForm({ ...itemForm, recipeRevisionRef: event.target.value })} /></label>
      <label><span>Cost Snapshot Ref</span><input required value={itemForm.costSnapshotRef} onChange={(event) => setItemForm({ ...itemForm, costSnapshotRef: event.target.value })} /></label>
      <div className="managed-pricing__field"><label htmlFor="managed-recipe-cost">Recipe Cost จาก Cost Snapshot (บาท)</label><input id="managed-recipe-cost" aria-describedby="managed-recipe-cost-help" required inputMode="decimal" value={itemForm.recipeCostThbText} onChange={(event) => setItemForm({ ...itemForm, recipeCostThbText: event.target.value })} /><small id="managed-recipe-cost-help">กรอกค่าจาก Cost Snapshot ที่อนุมัติ หน้านี้ไม่แก้ต้นทุนสูตร</small></div>
      <label><span>ค่าช่องทาง (% ยอดขาย)</span><input inputMode="decimal" value={itemForm.feePercentText} onChange={(event) => setItemForm({ ...itemForm, feePercentText: event.target.value })} /></label>
      <label><span>เป้าหมาย Food Cost (%)</span><input inputMode="decimal" value={itemForm.targetFoodCostPercentText} onChange={(event) => setItemForm({ ...itemForm, targetFoodCostPercentText: event.target.value })} /></label>
      <button disabled={actionsDisabled || pricing.operation !== "idle" || priceSets.every(({ state }) => state !== "draft") || approvedItems.length === 0} type="submit">คำนวณและสร้างราคา</button>
    </form>
    <PricingActionFeedback feedback={action.feedback} />
  </section>;
}

function PricingStaleNotice() {
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  const disabled = pricing.operation !== "idle" || catalog.operation !== "idle" || foundation.operation !== "idle";

  function refreshAll(): void {
    void Promise.all([pricing.refresh(), catalog.refresh(), foundation.refresh()]);
  }

  return <aside className="managed-pricing__stale" aria-label="ข้อมูลอาจไม่เป็นปัจจุบัน">
    <p role="alert">แสดงข้อมูลล่าสุดที่เปิดได้ แต่บางส่วนอาจเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนทำรายการสำคัญ</p>
    <button disabled={disabled} type="button" onClick={refreshAll}>โหลดข้อมูลใหม่</button>
  </aside>;
}

function PriceSetList({ snapshot, actionsDisabled }: {
  readonly snapshot: ManagedPricingSnapshot;
  readonly actionsDisabled: boolean;
}) {
  return <section className="managed-pricing__list" aria-labelledby="managed-price-set-list-title">
    <h2 id="managed-price-set-list-title">Price Sets</h2>
    {snapshot.priceSets.length === 0
      ? <div className="module-empty"><h3>ยังไม่มี Price Set</h3><p>สร้างชุดราคาแรกจากสาขาและช่องทางด้านบน</p></div>
      : <div>{snapshot.priceSets.map((set) => <PriceSetCard key={set.priceSetId} priceSet={set} prices={snapshot.salesItemPrices.filter(({ priceSetId }) => priceSetId === set.priceSetId)} actionsDisabled={actionsDisabled} />)}</div>}
  </section>;
}

function ItemPriceList({ prices, actionsDisabled }: {
  readonly prices: readonly ManagedSalesItemPrice[];
  readonly actionsDisabled: boolean;
}) {
  const otherPrices = prices.filter(({ state }) => state !== "review");
  return <section className="managed-pricing__list" aria-labelledby="managed-price-list-title">
    <h2 id="managed-price-list-title">ราคาอื่นทั้งหมด</h2>
    {otherPrices.length === 0
      ? <div className="module-empty"><h3>ยังไม่มีราคา</h3><p>สร้าง Price Set และเพิ่มราคาของ Sales Item ก่อน</p></div>
      : <div>{otherPrices.map((item) => <ItemPriceCard key={item.salesItemPriceId} item={item} actionsDisabled={actionsDisabled} />)}</div>}
  </section>;
}

function PricingLoadState() {
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  const failed = pricing.phase === "error" || catalog.phase === "error" || foundation.phase === "error";

  function refreshAll(): void {
    void Promise.all([pricing.refresh(), catalog.refresh(), foundation.refresh()]);
  }

  return <section className="module-empty">
    <h1>ตั้งราคาขาย</h1>
    <p role={failed ? "alert" : "status"}>{failed ? "เปิดข้อมูลตั้งราคาไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่" : "กำลังโหลด Sales Catalog, สาขา ช่องทาง และ Pricing…"}</p>
    {failed && <button type="button" onClick={refreshAll}>ลองใหม่</button>}
  </section>;
}

function ManagedPricingWorkspace({ snapshot, items, branches, channels, actionsDisabled }: {
  readonly snapshot: ManagedPricingSnapshot;
  readonly items: readonly SalesItem[];
  readonly branches: readonly CommercialBranch[];
  readonly channels: readonly CommercialChannel[];
  readonly actionsDisabled: boolean;
}) {
  const approvedItems = items.filter(({ state }) => state === "approved");
  return <section className="managed-pricing" aria-labelledby="managed-pricing-title">
    <header className="page-heading"><div><h1 id="managed-pricing-title">ตั้งราคาขาย</h1><p>Pricing รับ Recipe Cost ที่อนุมัติแล้วมา pin กับ Cost Snapshot โดยไม่คำนวณหรือแก้ต้นทุนสูตร ค่าใช้จ่าย เป้าหมาย วิธีปัด และราคาอนุมัติเป็นคนละ fact</p></div><span>{snapshot.priceSets.length} Price Set</span></header>
    {actionsDisabled && <PricingStaleNotice />}
    <PricingApprovalQueue prices={snapshot.salesItemPrices} actionsDisabled={actionsDisabled} />
    <PriceSetCreationSection branches={branches} channels={channels} actionsDisabled={actionsDisabled} />
    <ItemPriceCreationSection priceSets={snapshot.priceSets} approvedItems={approvedItems} actionsDisabled={actionsDisabled} />
    <PriceSetList snapshot={snapshot} actionsDisabled={actionsDisabled} />
    <ItemPriceList prices={snapshot.salesItemPrices} actionsDisabled={actionsDisabled} />
  </section>;
}

export function ManagedPricingPage() {
  const pricing = useManagedPricing();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  if (pricing.snapshot === null || catalog.items === null || foundation.snapshot === null) return <PricingLoadState />;
  const actionsDisabled = pricing.errorCode !== null || catalog.errorCode !== null || foundation.errorCode !== null;
  return <ManagedPricingWorkspace
    snapshot={pricing.snapshot}
    items={catalog.items}
    branches={foundation.snapshot.branches}
    channels={foundation.snapshot.channels}
    actionsDisabled={actionsDisabled}
  />;
}
