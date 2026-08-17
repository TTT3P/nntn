import { useState } from "react";
import { Link } from "react-router-dom";
import { calculatePriceProposal } from "../../domain/pricing/priceSet.ts";
import {
  projectBranchPricingScenario,
  type BranchCommercialConfiguration,
  type CommercialAdjustment,
  type OverheadScenario,
} from "../../domain/sales/branchCommercialConfiguration.ts";
import {
  LOCAL_SALES_ITEMS,
  useLocalBranchCommercial,
  type LocalBranchCommercialEvaluation,
} from "./LocalBranchCommercialProvider.tsx";
import "./branch-commercial.css";

type FeeKind = CommercialAdjustment["kind"];
type OverheadKind = OverheadScenario["kind"];

function initialFee(configuration: BranchCommercialConfiguration): CommercialAdjustment {
  const fee = configuration.channelAdjustments[0];
  if (fee === undefined) throw new Error("LOCAL_CHANNEL_FEE_REQUIRED");
  return fee;
}

function initialOverheadValue(configuration: BranchCommercialConfiguration): string {
  const overhead = configuration.overheadScenario;
  if (overhead.kind === "fixed_per_item") return overhead.amountThbText;
  if (overhead.kind === "percent_of_sales") return overhead.percentText;
  return "";
}

function initialPoolValue(configuration: BranchCommercialConfiguration, field: "pool" | "forecast"): string {
  const overhead = configuration.overheadScenario;
  if (overhead.kind !== "monthly_pool") return "";
  return field === "pool" ? overhead.poolThbText : overhead.forecastUnitCountText;
}

function overheadScenario(
  kind: OverheadKind,
  valueText: string,
  poolThbText: string,
  forecastUnitCountText: string,
): OverheadScenario {
  if (kind === "fixed_per_item") return { kind, amountThbText: valueText };
  if (kind === "percent_of_sales") return { kind, percentText: valueText };
  return { kind, poolThbText, forecastUnitCountText };
}

function overheadDescription(configuration: BranchCommercialConfiguration): string {
  const overhead = configuration.overheadScenario;
  if (overhead.kind === "fixed_per_item") return `${overhead.amountThbText} บาทต่อรายการ`;
  if (overhead.kind === "percent_of_sales") return `${overhead.percentText}% ของยอดขาย`;
  return `${overhead.poolThbText} บาท/เดือน ÷ ${overhead.forecastUnitCountText} รายการคาดการณ์`;
}

function proposalText(evaluation: LocalBranchCommercialEvaluation): string | null {
  if (evaluation.configuration.state !== "approved") return null;
  const scenario = projectBranchPricingScenario({
    recipeCostThbText: evaluation.recipeCostThbText,
    configuration: evaluation.configuration,
    variableAdjustments: [],
    targets: {
      targetFoodCostPercentText: null,
      minimumContributionThbText: null,
      minimumLoadedMarginPercentText: null,
    },
  });
  const calculation = calculatePriceProposal(scenario, { kind: "currency_precision" });
  return calculation.state === "ready" ? calculation.roundingProposalText : null;
}

function BranchConfigurationCard({
  evaluation,
  onToggleSalesItem,
  onSaveConfiguration,
  onApprove,
}: {
  readonly evaluation: LocalBranchCommercialEvaluation;
  readonly onToggleSalesItem: (salesItemId: string) => void;
  readonly onSaveConfiguration: (input: {
    readonly effectiveFrom: string;
    readonly channelAdjustments: readonly CommercialAdjustment[];
    readonly overheadScenario: OverheadScenario;
  }) => void;
  readonly onApprove: () => void;
}) {
  const fee = initialFee(evaluation.configuration);
  const [feeKind, setFeeKind] = useState<FeeKind>(fee.kind);
  const [feeValueText, setFeeValueText] = useState(fee.valueText);
  const [overheadKind, setOverheadKind] = useState<OverheadKind>(evaluation.configuration.overheadScenario.kind);
  const [overheadValueText, setOverheadValueText] = useState(() => initialOverheadValue(evaluation.configuration));
  const [poolThbText, setPoolThbText] = useState(() => initialPoolValue(evaluation.configuration, "pool"));
  const [forecastUnitCountText, setForecastUnitCountText] = useState(() => initialPoolValue(evaluation.configuration, "forecast"));
  const frozen = evaluation.assignment.state === "approved"
    || evaluation.configuration.state === "approved";
  const proposal = proposalText(evaluation);
  const draftedOverhead = overheadScenario(
    overheadKind,
    overheadValueText,
    poolThbText,
    forecastUnitCountText,
  );
  const configurationDirty = feeKind !== fee.kind
    || feeValueText !== fee.valueText
    || JSON.stringify(draftedOverhead) !== JSON.stringify(evaluation.configuration.overheadScenario);
  const branchHeadingId = `${evaluation.assignment.branchId}-title`;
  return <article className="branch-commercial__card" aria-labelledby={branchHeadingId}>
    <header>
      <div><h2 id={branchHeadingId}>{evaluation.branchLabel}</h2><p>{evaluation.channelLabel}</p></div>
      <span className={`branch-commercial__state branch-commercial__state--${evaluation.configuration.state}`}>
        {frozen ? "เจ้าของอนุมัติแล้ว" : "แบบร่าง"}
      </span>
    </header>
    <fieldset className="branch-commercial__assignment" disabled={frozen}>
      <legend>เมนูที่สาขาเลือก</legend>
      <p>เลือกจาก Sales Item กลาง ระบบเก็บเฉพาะ ID และไม่ทำสำเนาสูตร</p>
      {LOCAL_SALES_ITEMS.map((item) => {
        const checked = evaluation.assignment.salesItemIds.includes(item.salesItemId);
        return <label key={item.salesItemId}><input
          type="checkbox"
          checked={checked}
          disabled={frozen || (checked && evaluation.assignment.salesItemIds.length === 1)}
          onChange={() => onToggleSalesItem(item.salesItemId)}
        /><span>{item.customerName}</span></label>;
      })}
    </fieldset>
    <section className="branch-commercial__configuration" aria-label={`คอนฟิก ${evaluation.branchLabel}`}>
      <div className="branch-commercial__facts">
        <span>Recipe Cost กลาง (ตัวอย่าง)</span><strong>฿{evaluation.recipeCostThbText}</strong>
        <span>มีผลตั้งแต่</span><strong>{evaluation.configuration.effectiveFrom.slice(0, 10)}</strong>
        <span>Overhead ปัจจุบัน</span><strong>{overheadDescription(evaluation.configuration)}</strong>
      </div>
      <div className="branch-commercial__fields">
        <label><span>รูปแบบค่าช่องทาง</span><select
          aria-label={`รูปแบบค่าช่องทาง ${evaluation.branchLabel}`}
          value={feeKind}
          disabled={frozen}
          onChange={(event) => setFeeKind(event.target.value as FeeKind)}
        ><option value="fixed_thb">บาทต่อรายการ</option><option value="percent_of_sales">% ของยอดขาย</option></select></label>
        <label><span>ค่าช่องทาง</span><input
          aria-label={`ค่าช่องทาง ${evaluation.branchLabel}`}
          inputMode="decimal"
          value={feeValueText}
          disabled={frozen}
          onChange={(event) => setFeeValueText(event.target.value)}
        /></label>
        <label><span>วิธีคิด Overhead</span><select
          aria-label={`วิธีคิด Overhead ${evaluation.branchLabel}`}
          value={overheadKind}
          disabled={frozen}
          onChange={(event) => setOverheadKind(event.target.value as OverheadKind)}
        ><option value="fixed_per_item">บาทต่อรายการ</option><option value="percent_of_sales">% ของยอดขาย</option><option value="monthly_pool">Pool รายเดือน</option></select></label>
        {overheadKind === "monthly_pool" ? <>
          <label><span>Pool ต่อเดือน (บาท)</span><input aria-label={`Pool ต่อเดือน ${evaluation.branchLabel}`} inputMode="decimal" value={poolThbText} disabled={frozen} onChange={(event) => setPoolThbText(event.target.value)} /></label>
          <label><span>จำนวนรายการคาดการณ์</span><input aria-label={`จำนวนรายการคาดการณ์ ${evaluation.branchLabel}`} inputMode="numeric" value={forecastUnitCountText} disabled={frozen} onChange={(event) => setForecastUnitCountText(event.target.value)} /></label>
        </> : <label><span>ค่า Overhead</span><input aria-label={`ค่า Overhead ${evaluation.branchLabel}`} inputMode="decimal" value={overheadValueText} disabled={frozen} onChange={(event) => setOverheadValueText(event.target.value)} /></label>}
      </div>
      {!frozen && <div className="branch-commercial__actions">
        <button type="button" onClick={() => onSaveConfiguration({
          effectiveFrom: evaluation.configuration.effectiveFrom,
          channelAdjustments: [{ ...fee, kind: feeKind, valueText: feeValueText }],
          overheadScenario: draftedOverhead,
        })}>บันทึกคอนฟิกแบบร่าง</button>
        <button type="button" className="button-link--primary" disabled={configurationDirty} onClick={onApprove}>เจ้าของอนุมัติชุดนี้</button>
        {configurationDirty && <small>บันทึกคอนฟิกแบบร่างก่อนอนุมัติ เพื่อไม่ให้ค่าที่แก้หายไป</small>}
      </div>}
      {frozen && <div className="branch-commercial__projection" role="status">
        <span>ข้อเสนอขั้นต่ำจาก Recipe Cost + คอนฟิกชุดนี้</span>
        <strong>{proposal === null ? "คำนวณไม่ได้" : `฿${proposal}`}</strong>
        <small>พร้อมส่งต่อเพื่อสร้าง Price Set แยกของสาขา/ช่องทางนี้ — ยังไม่ใช่ราคาขายจริง</small>
      </div>}
    </section>
  </article>;
}

export function BranchCommercialPage() {
  const { evaluations, toggleSalesItem, replaceConfiguration, approve, reset } = useLocalBranchCommercial();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(action: () => void, successMessage: string): void {
    try {
      action();
      setError(null);
      setMessage(successMessage);
    } catch {
      setMessage(null);
      setError("บันทึกไม่ได้ กรุณาตรวจค่าธรรมเนียม Overhead และช่วงเวลาที่กำหนด");
    }
  }

  return <section className="branch-commercial" aria-labelledby="branch-commercial-title">
    <header className="page-heading"><div><h1 id="branch-commercial-title">สาขาและเมนู</h1><p>ให้แต่ละสาขาเลือก Sales Item กลาง แล้วกำหนดค่าช่องทางและ Overhead แยกชุด</p></div></header>
    <p className="branch-commercial__evaluation" role="note"><strong>ข้อมูลประเมิน local เท่านั้น</strong> ชื่อสาขา ค่าธรรมเนียม ต้นทุน และตัวเลขทั้งหมดเป็นข้อมูลทดสอบ framework ไม่ใช่ข้อมูลขายจริง</p>
    <section className="branch-commercial__model" aria-labelledby="branch-model-title"><h2 id="branch-model-title">หลักการของระบบ</h2><ol><li>สูตรและ Sales Item เป็นเบสกลาง ไม่ผูกสาขา</li><li>สาขาเลือกเฉพาะเมนูที่ขาย โดยอ้าง ID กลาง</li><li>ค่าช่องทางและ Overhead มีวันเริ่มใช้และต้องให้เจ้าของอนุมัติ</li><li>Price Set รับ projection จากชุดที่อนุมัติแล้ว โดยไม่แก้ Recipe Cost</li></ol></section>
    {message !== null && <p className="branch-commercial__message" role="status">{message}</p>}
    {error !== null && <p className="branch-commercial__error" role="alert">{error}</p>}
    <div className="branch-commercial__cards">{evaluations.map((evaluation) => <BranchConfigurationCard
      key={`${evaluation.assignment.branchId}:${evaluation.configuration.auditTrail.at(-1)?.occurredAt}`}
      evaluation={evaluation}
      onToggleSalesItem={(salesItemId) => run(
        () => toggleSalesItem(evaluation.assignment.branchId, salesItemId),
        `อัปเดตชุดเมนู ${evaluation.branchLabel} แล้ว`,
      )}
      onSaveConfiguration={(replacement) => run(
        () => replaceConfiguration(evaluation.assignment.branchId, replacement),
        `บันทึกคอนฟิก ${evaluation.branchLabel} แล้ว`,
      )}
      onApprove={() => run(
        () => approve(evaluation.assignment.branchId),
        `เจ้าของอนุมัติ ${evaluation.branchLabel} แล้ว`,
      )}
    />)}</div>
    <button type="button" className="branch-commercial__reset" onClick={() => { reset(); setMessage("คืนค่าข้อมูลทดสอบแล้ว"); setError(null); }}>คืนค่าตัวอย่าง</button>
  </section>;
}

export function BranchCommercialUnavailablePage() {
  return <section className="module-empty"><h1>ยังไม่เชื่อมข้อมูลสาขาและช่องทาง</h1><p>Commercial configuration tracer พร้อมเฉพาะ local evaluation และยังไม่ผูกข้อมูลสาขา POS หรือ platform จริง</p><Link className="button-link" to="/recipes">เปิดคลังสูตร</Link></section>;
}
