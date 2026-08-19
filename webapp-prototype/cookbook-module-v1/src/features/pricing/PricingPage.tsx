import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  areRoundingPoliciesEqual,
  projectApprovedSalesItemPrice,
  type PriceConstraintKind,
  type PricingIssueCode,
  type PricingScenarioInput,
  type RoundingPolicy,
  type SalesItemPrice,
  type SalesItemPriceState,
} from "../../domain/pricing/priceSet.ts";
import { useLocalMenuVersion } from "../menuProduction/LocalMenuVersionProvider.tsx";
import { useLocalPricing } from "./LocalPricingProvider.tsx";
import "./pricing.css";

const STATE_LABELS: Record<SalesItemPriceState, string> = {
  draft: "แบบร่างราคา",
  review: "รอตรวจราคา",
  approved: "ราคาอนุมัติแล้ว",
  retired: "เลิกใช้แล้ว",
};

const ISSUE_LABELS: Record<PricingIssueCode, string> = {
  INVALID_RECIPE_COST: "Recipe Cost ไม่ถูกต้อง",
  DUPLICATE_ADJUSTMENT_ID: "รายการค่าใช้จ่ายซ้ำ",
  INVALID_ADJUSTMENT: "ค่าใช้จ่ายไม่ถูกต้อง",
  INVALID_TARGET_FOOD_COST_PERCENT: "เป้าหมาย Food Cost ไม่ถูกต้อง",
  INVALID_MINIMUM_CONTRIBUTION: "Contribution ขั้นต่ำไม่ถูกต้อง",
  INVALID_MINIMUM_MARGIN_PERCENT: "Margin scenario ไม่ถูกต้อง",
  UNSATISFIABLE_PERCENTAGE_RATE: "ผลรวมเปอร์เซ็นต์ทำให้คำนวณราคาที่เป็นไปไม่ได้",
};

const CONSTRAINT_LABELS: Record<PriceConstraintKind, string> = {
  cost_recovery: "ครอบคลุมต้นทุนที่กำหนด",
  target_food_cost: "เป้าหมาย Food Cost",
  minimum_contribution: "Contribution ขั้นต่ำ",
  minimum_loaded_margin: "Loaded margin scenario",
};

const ROUNDING_OPTIONS: readonly { label: string; policy: RoundingPolicy }[] = [
  { label: "ทศนิยมจริง", policy: { kind: "currency_precision" } },
  { label: "ปัดขึ้น 1 บาท", policy: { kind: "round_up", incrementThb: "1" } },
  { label: "ปัดขึ้น 5 บาท", policy: { kind: "round_up", incrementThb: "5" } },
  { label: "ปัดขึ้น 10 บาท", policy: { kind: "round_up", incrementThb: "10" } },
  { label: "กลม (ลงท้าย 0)", policy: { kind: "chosen_ending", endingDigit: "0" } },
  { label: "ลงท้าย 5", policy: { kind: "chosen_ending", endingDigit: "5" } },
  { label: "ลงท้าย 9", policy: { kind: "chosen_ending", endingDigit: "9" } },
];

function validManualPriceText(value: string): boolean {
  const trimmed = value.trim();
  return /^(0|[1-9]\d*)(?:\.\d{1,2})?$/u.test(trimmed)
    && !/^0(?:\.0{1,2})?$/u.test(trimmed);
}

function PricingDraftControls({
  salesItemPrice,
  calculationReady,
  updateScenario,
  setRounding,
  setManualOverride,
}: {
  salesItemPrice: SalesItemPrice;
  calculationReady: boolean;
  updateScenario(scenario: PricingScenarioInput): void;
  setRounding(policy: RoundingPolicy): void;
  setManualOverride(priceText: string, reason: string): void;
}) {
  const [draftScenario, setDraftScenario] = useState<PricingScenarioInput>(() => structuredClone(salesItemPrice.scenario));
  const [overridePrice, setOverridePrice] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  return <>
    <section className="pricing-page__configuration" aria-labelledby="pricing-config-title"><h2 id="pricing-config-title">คอนฟิกตัวอย่าง</h2><p>Recipe Cost มาจาก Food Cost และแก้จากหน้านี้ไม่ได้ ส่วนค่าใช้จ่ายกับเป้าหมายแก้ได้โดยไม่ย้อนกลับไปเปลี่ยนสูตร</p><div className="pricing-page__fields">{draftScenario.adjustments.map((item, index) => <label key={item.adjustmentId}><span>{item.label}</span><input aria-label={`ค่า ${item.label}`} value={item.valueText} inputMode="decimal" onChange={(event) => setDraftScenario((current) => ({ ...current, adjustments: current.adjustments.map((candidate, candidateIndex) => candidateIndex === index ? { ...candidate, valueText: event.target.value } : candidate) }))} /><small>{item.kind === "fixed_thb" ? "บาทต่อรายการ" : "% ของยอดขาย"}</small></label>)}<label><span>เป้าหมาย Food Cost</span><input aria-label="เป้าหมาย Food Cost" value={draftScenario.targets.targetFoodCostPercentText ?? ""} inputMode="decimal" onChange={(event) => setDraftScenario((current) => ({ ...current, targets: { ...current.targets, targetFoodCostPercentText: event.target.value === "" ? null : event.target.value } }))} /><small>%</small></label><label><span>Contribution ขั้นต่ำ</span><input aria-label="Contribution ขั้นต่ำ" value={draftScenario.targets.minimumContributionThbText ?? ""} inputMode="decimal" onChange={(event) => setDraftScenario((current) => ({ ...current, targets: { ...current.targets, minimumContributionThbText: event.target.value === "" ? null : event.target.value } }))} /><small>บาทต่อรายการ</small></label><label><span>Loaded margin scenario</span><input aria-label="Loaded margin scenario" value={draftScenario.targets.minimumLoadedMarginPercentText ?? ""} inputMode="decimal" onChange={(event) => setDraftScenario((current) => ({ ...current, targets: { ...current.targets, minimumLoadedMarginPercentText: event.target.value === "" ? null : event.target.value } }))} /><small>%</small></label></div><button type="button" onClick={() => updateScenario(draftScenario)}>คำนวณจากค่าที่กรอก</button></section>
    {calculationReady && <section className="pricing-page__rounding" aria-labelledby="pricing-rounding-title"><h2 id="pricing-rounding-title">เลือกวิธีปัดเศษ</h2><p>เลือกตามกลยุทธ์ราคาแต่ละสาขาได้ ทุกแบบปัดขึ้นและไม่ลดต่ำกว่าราคาขั้นต่ำ</p><div>{ROUNDING_OPTIONS.map((option) => <button type="button" key={option.label} aria-pressed={areRoundingPoliciesEqual(option.policy, salesItemPrice.roundingPolicy)} onClick={() => setRounding(option.policy)}>{option.label}</button>)}</div></section>}
    {calculationReady && <section className="pricing-page__override" aria-labelledby="pricing-override-title"><h2 id="pricing-override-title">กำหนดราคาเองโดยเจ้าของ</h2><p>ใช้ได้แม้ต่ำกว่าราคาขั้นต่ำ แต่ต้องบันทึกเหตุผลและผู้อนุมัติอย่างชัดเจน</p><div><label><span>ราคาที่ต้องการ</span><input aria-label="ราคากำหนดเอง" value={overridePrice} inputMode="decimal" onChange={(event) => setOverridePrice(event.target.value)} /></label><label><span>เหตุผล</span><input aria-label="เหตุผลกำหนดราคาเอง" value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} /></label><button type="button" disabled={!validManualPriceText(overridePrice) || overrideReason.trim() === ""} onClick={() => setManualOverride(overridePrice, overrideReason)}>ใช้ราคากำหนดเอง</button></div>{salesItemPrice.manualOverride !== null && <small role="status">เลือก ฿{salesItemPrice.manualOverride.priceText} — {salesItemPrice.manualOverride.reason}</small>}</section>}
  </>;
}

function LocalPricingApprovalQueue() {
  const { priceSet, salesItemPrice, approve, withdrawReview } = useLocalPricing();
  const pending = salesItemPrice.state === "review";
  const proposal = salesItemPrice.calculation.state === "ready"
    ? salesItemPrice.calculation.roundingProposalText
    : "—";
  return <section className="pricing-page__approval" aria-labelledby="pricing-approval-title">
    <header><div><h2 id="pricing-approval-title">คิวรอเจ้าของอนุมัติ</h2><p>รายการที่ส่งตรวจจะหยุดแก้ไขจนกว่าเจ้าของอนุมัติหรือถอนกลับเป็นแบบร่าง</p></div><strong>{pending ? 1 : 0} รายการรอตรวจ</strong></header>
    {pending
      ? <article><div><strong>ราคาสำหรับ Sales Item ตัวอย่าง</strong><small>ข้อเสนอ ฿{proposal} · {priceSet.name}</small></div><div className="pricing-page__approval-actions"><button type="button" onClick={approve}>เจ้าของอนุมัติราคา</button><button type="button" className="pricing-page__secondary" onClick={withdrawReview}>ถอนส่งตรวจ</button></div></article>
      : <div className="module-empty"><h3>ไม่มีราคาที่รอเจ้าของตรวจ</h3><p>รายการใหม่จะเข้าคิวนี้หลังผู้เตรียมราคากดส่งตรวจ</p></div>}
    <p className="pricing-page__approval-note">ตัวอย่าง Local นี้จำลองคิวในเบราว์เซอร์เดียว ยังไม่ส่งแจ้งเตือนหรือเปิดบัญชีเจ้าของจริง</p>
  </section>;
}

export function PricingPage() {
  const { priceSetId } = useParams<{ priceSetId: string }>();
  const {
    priceSet,
    salesItemPrice,
    setRounding,
    updateScenario,
    setManualOverride,
    submitForReview,
    activate,
    reset,
  } = useLocalPricing();
  const { startFromApprovedPrice } = useLocalMenuVersion();
  const [bridged, setBridged] = useState(false);
  if (priceSetId !== priceSet.priceSetId) {
    return <section className="module-empty"><h1>ไม่พบ Price Set นี้</h1><Link className="button-link" to={`/pricing/${encodeURIComponent(priceSet.priceSetId)}`}>เปิด Price Set ปัจจุบัน</Link></section>;
  }
  const calculation = salesItemPrice.calculation;
  return <section className="pricing-page" aria-labelledby="pricing-title">
    <header className="page-heading"><div><h1 id="pricing-title">ตั้งราคาขาย</h1><p>แยกชุดราคา ราคาของแต่ละรายการ Recipe Cost ค่าใช้จ่าย ข้อเสนอ และราคาที่เจ้าของอนุมัติออกจากกัน</p></div><span className={`pricing-page__state pricing-page__state--${salesItemPrice.state}`}>{STATE_LABELS[salesItemPrice.state]}</span></header>
    <p className="pricing-page__evaluation" role="note"><strong>ข้อมูลประเมิน local เท่านั้น</strong> ตัวเลขทั้งหมดใช้ทดสอบ framework ไม่ใช่ต้นทุน ค่าธรรมเนียม หรือราคาขายจริงของร้าน</p>
    <section className="pricing-page__layers" aria-labelledby="price-set-context-title"><h2 id="price-set-context-title">ชุดราคา</h2><dl><div><dt>ชื่อชุดราคา</dt><dd>{priceSet.name}</dd></div><div><dt>สาขา</dt><dd>{priceSet.branchId}</dd></div><div><dt>ช่องทาง</dt><dd>{priceSet.channelId}</dd></div><div><dt>สถานะชุด</dt><dd>{priceSet.state === "draft" ? "แบบร่าง" : priceSet.state === "active" ? "ใช้งานได้" : "เลิกใช้แล้ว"}</dd></div></dl></section>
    <section className="pricing-page__layers" aria-labelledby="pricing-layers-title"><h2 id="pricing-layers-title">ชั้นข้อมูลราคาของรายการ</h2><dl><div><dt>Recipe Cost</dt><dd>฿{salesItemPrice.scenario.recipeCostThbText}</dd></div>{salesItemPrice.scenario.adjustments.map((item) => <div key={item.adjustmentId}><dt>{item.label}</dt><dd>{item.kind === "fixed_thb" ? `฿${item.valueText}` : `${item.valueText}% ของยอดขาย`}</dd></div>)}</dl></section>
    {salesItemPrice.state === "draft" && <PricingDraftControls key={salesItemPrice.auditTrail[0]?.occurredAt} salesItemPrice={salesItemPrice} calculationReady={calculation.state === "ready"} updateScenario={updateScenario} setRounding={setRounding} setManualOverride={setManualOverride} />}
    {calculation.state === "incomplete" ? <section className="pricing-page__issues"><h2>ข้อมูลที่ต้องแก้</h2><ul>{calculation.issues.map((issue, index) => <li key={`${issue.code}-${issue.adjustmentId ?? index}`}>{ISSUE_LABELS[issue.code]}</li>)}</ul></section> : <>
      <section className="pricing-page__summary" aria-label="สรุปราคา"><div><span>ราคาขั้นต่ำที่คำนวณ</span><strong>฿{calculation.calculatedMinimumDisplayThb}</strong><small>ยังไม่ใช่ราคาขาย</small></div><div><span>ข้อเสนอหลังปัดเศษ</span><strong>฿{calculation.roundingProposalText}</strong><small>รอเจ้าของอนุมัติ</small></div><div><span>ราคาที่อนุมัติ</span><strong>{salesItemPrice.approvedPriceText === null ? "—" : `฿${salesItemPrice.approvedPriceText}`}</strong><small>ใช้ต่อใน Menu Version</small></div></section>
      <section className="pricing-page__constraints" aria-labelledby="pricing-constraints-title"><h2 id="pricing-constraints-title">เหตุผลของราคาขั้นต่ำ</h2><ul>{calculation.constraints.map((item) => <li key={item.kind}><span>{CONSTRAINT_LABELS[item.kind]}</span><strong>฿{item.displayThb}</strong></li>)}</ul></section>
    </>}
    <LocalPricingApprovalQueue />
    <footer className="pricing-page__actions">{salesItemPrice.state === "draft" && <button type="button" disabled={calculation.state !== "ready"} onClick={submitForReview}>ส่งตรวจราคา</button>}{salesItemPrice.state === "approved" && priceSet.state === "draft" && <button type="button" onClick={activate}>เจ้าของเปิดใช้ชุดราคา</button>}{salesItemPrice.state === "approved" && priceSet.state === "active" && <><button type="button" onClick={() => { startFromApprovedPrice(projectApprovedSalesItemPrice(priceSet, salesItemPrice)); setBridged(true); }}>สร้าง Menu Draft จากราคานี้</button><button type="button" className="pricing-page__secondary" onClick={() => { reset(); setBridged(false); }}>เริ่มตัวอย่างใหม่</button></>}{bridged && <Link className="button-link button-link--primary" to="/menus/local-evaluation-menu">เปิด Menu Draft</Link>}</footer>
  </section>;
}

export function PricingUnavailablePage() {
  return <section className="module-empty"><h1>ยังไม่เชื่อมข้อมูลตั้งราคา</h1><p>Pricing framework พร้อมเฉพาะ local evaluation และยังไม่ผูกข้อมูลขายจริงหรือ managed persistence</p><Link className="button-link" to="/food-cost">เปิดต้นทุนสูตร</Link></section>;
}
