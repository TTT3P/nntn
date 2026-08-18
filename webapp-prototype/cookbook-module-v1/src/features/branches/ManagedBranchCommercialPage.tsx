import { useState, type FormEvent } from "react";
import type {
  BranchCommercialCommand,
  ManagedBranchCommercialConfiguration,
  ManagedBranchCommercialSnapshot,
  ManagedBranchMenuAssignment,
} from "../../data/commercial/SupabaseBranchCommercialClient.ts";
import type {
  CommercialAdjustment,
  OverheadScenario,
} from "../../domain/sales/branchCommercialConfiguration.ts";
import type {
  CommercialBranch,
  CommercialChannel,
} from "../../domain/sales/commercialFoundation.ts";
import type { SalesItem } from "../../domain/sales/salesCatalog.ts";
import { useManagedSalesCatalog } from "../salesCatalog/ManagedSalesCatalogContext.ts";
import { useManagedBranchCommercial } from "./ManagedBranchCommercialContext.ts";
import { useManagedCommercialFoundation } from "./ManagedCommercialFoundationContext.ts";
import "./managed-branch-commercial.css";

type AdjustmentKind = CommercialAdjustment["kind"];
type OverheadKind = OverheadScenario["kind"];

interface CommercialFactsForm {
  readonly adjustmentKind: AdjustmentKind;
  readonly adjustmentValueText: string;
  readonly overheadKind: OverheadKind;
  readonly overheadValueText: string;
  readonly poolThbText: string;
  readonly forecastUnitCountText: string;
}

interface ActionFeedbackState {
  readonly kind: "success" | "error";
  readonly message: string;
}

function canonicalEffectiveTimestamp(dateText: string): string {
  return `${dateText}T00:00:00.000Z`;
}

function effectiveDate(timestamp: string): string {
  return timestamp.slice(0, 10);
}

function initialCommercialFacts(
  configuration?: ManagedBranchCommercialConfiguration,
): CommercialFactsForm {
  const adjustment = configuration?.channelAdjustments[0];
  const overhead = configuration?.overheadScenario;
  return {
    adjustmentKind: adjustment?.kind ?? "percent_of_sales",
    adjustmentValueText: adjustment?.valueText ?? "",
    overheadKind: overhead?.kind ?? "percent_of_sales",
    overheadValueText: overhead?.kind === "fixed_per_item"
      ? overhead.amountThbText
      : overhead?.kind === "percent_of_sales" ? overhead.percentText : "",
    poolThbText: overhead?.kind === "monthly_pool" ? overhead.poolThbText : "",
    forecastUnitCountText: overhead?.kind === "monthly_pool"
      ? overhead.forecastUnitCountText
      : "",
  };
}

function overheadScenario(form: CommercialFactsForm): OverheadScenario {
  if (form.overheadKind === "fixed_per_item") return {
    kind: form.overheadKind,
    amountThbText: form.overheadValueText,
  };
  if (form.overheadKind === "percent_of_sales") return {
    kind: form.overheadKind,
    percentText: form.overheadValueText,
  };
  return {
    kind: form.overheadKind,
    poolThbText: form.poolThbText,
    forecastUnitCountText: form.forecastUnitCountText,
  };
}

function commercialFacts(form: CommercialFactsForm) {
  return {
    channelAdjustments: [{
      adjustmentId: "channel-fee",
      label: "ค่าช่องทาง",
      kind: form.adjustmentKind,
      valueText: form.adjustmentValueText,
    }],
    overheadScenario: overheadScenario(form),
  } as const;
}

function useBranchCommercialAction() {
  const commercial = useManagedBranchCommercial();
  const [feedback, setFeedback] = useState<ActionFeedbackState | null>(null);

  async function run(command: BranchCommercialCommand, successMessage: string): Promise<void> {
    setFeedback(null);
    try {
      await commercial.execute(command);
      setFeedback({ kind: "success", message: successMessage });
    } catch {
      setFeedback({ kind: "error", message: "บันทึกไม่สำเร็จ ข้อมูลอาจเปลี่ยนแล้ว กรุณาตรวจและลองใหม่" });
    }
  }

  return { feedback, run };
}

function ActionFeedback({ feedback }: { readonly feedback: ActionFeedbackState | null }) {
  if (feedback === null) return null;
  return <p
    className={feedback.kind === "success"
      ? "managed-branch-commercial__message"
      : "managed-branch-commercial__error"}
    role={feedback.kind === "success" ? "status" : "alert"}
  >{feedback.message}</p>;
}

function SalesItemChecklist({ items, selectedIds, disabled, onChange }: {
  readonly items: readonly SalesItem[];
  readonly selectedIds: readonly string[];
  readonly disabled: boolean;
  readonly onChange: (nextIds: readonly string[]) => void;
}) {
  const listedItems = items.filter(({ state, salesItemId }) => (
    state === "approved" || selectedIds.includes(salesItemId)
  ));
  const missingIds = selectedIds.filter((id) => (
    !items.some(({ salesItemId }) => salesItemId === id)
  ));
  return <fieldset className="managed-branch-commercial__checklist" disabled={disabled}>
    <legend>Sales Item ที่สาขาขาย</legend>
    {listedItems.length === 0 && <p>ยังไม่มี Sales Item ที่อนุมัติแล้ว</p>}
    {listedItems.map((item) => {
      const checked = selectedIds.includes(item.salesItemId);
      return <label key={item.salesItemId}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled || (item.state !== "approved" && !checked)}
          onChange={() => onChange(checked
            ? selectedIds.filter((id) => id !== item.salesItemId)
            : [...selectedIds, item.salesItemId])}
        />
        <span>{item.customerName}<small>{item.code} · {item.state === "approved" ? "อนุมัติแล้ว" : "ยังไม่พร้อม"}</small></span>
      </label>;
    })}
    {missingIds.map((id) => <label key={id}>
      <input
        type="checkbox"
        checked
        disabled={disabled}
        onChange={() => onChange(selectedIds.filter((selectedId) => selectedId !== id))}
      />
      <span>ไม่พบ Sales Item<small>{id} · นำออกก่อนอนุมัติ</small></span>
    </label>)}
  </fieldset>;
}

function AssignmentCreationSection({ branches, items, actionsDisabled }: {
  readonly branches: readonly CommercialBranch[];
  readonly items: readonly SalesItem[];
  readonly actionsDisabled: boolean;
}) {
  const [branchId, setBranchId] = useState("");
  const [dateText, setDateText] = useState("");
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const action = useBranchCommercialAction();

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void action.run({
      kind: "create_assignment",
      branchId,
      effectiveFrom: canonicalEffectiveTimestamp(dateText),
      salesItemIds: selectedIds,
    }, "สร้างชุดเมนูสาขาแบบร่างแล้ว");
  }

  return <section className="managed-branch-commercial__panel" aria-labelledby="assignment-create-title">
    <h2 id="assignment-create-title">สร้างชุดเมนูของสาขา</h2>
    <p>เลือกจาก Sales Item กลางที่อนุมัติแล้ว สูตรและต้นทุนยังอยู่ที่แหล่งข้อมูลเดิม</p>
    <form onSubmit={submit}>
      <label><span>สาขา</span><select required value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">เลือกสาขา</option>{branches.map((branch) => <option key={branch.branchId} value={branch.branchId}>{branch.displayName}</option>)}</select></label>
      <label><span>มีผลตั้งแต่</span><input required type="date" value={dateText} onChange={(event) => setDateText(event.target.value)} /></label>
      <SalesItemChecklist items={items} selectedIds={selectedIds} disabled={actionsDisabled} onChange={setSelectedIds} />
      <button disabled={actionsDisabled || selectedIds.length === 0} type="submit">สร้างชุดเมนูแบบร่าง</button>
    </form>
    <ActionFeedback feedback={action.feedback} />
  </section>;
}

function AssignmentCard({ assignment, branch, items, actionsDisabled }: {
  readonly assignment: ManagedBranchMenuAssignment;
  readonly branch: CommercialBranch | undefined;
  readonly items: readonly SalesItem[];
  readonly actionsDisabled: boolean;
}) {
  const [selectedIds, setSelectedIds] = useState(assignment.salesItemIds);
  const action = useBranchCommercialAction();
  const selectedItems = selectedIds.map((id) => items.find(({ salesItemId }) => salesItemId === id));
  const ready = selectedIds.length > 0
    && selectedItems.every((item) => item?.state === "approved");
  const changed = JSON.stringify([...selectedIds].sort())
    !== JSON.stringify([...assignment.salesItemIds].sort());
  const disabled = actionsDisabled || assignment.state === "approved";

  return <article className="managed-branch-commercial__record">
    <header><div><strong>{branch?.displayName ?? "ไม่พบสาขา"}</strong><small>มีผล {effectiveDate(assignment.effectiveFrom)} · revision {assignment.revision}</small></div><span>{assignment.state === "approved" ? "อนุมัติแล้ว" : "แบบร่าง"}</span></header>
    <SalesItemChecklist items={items} selectedIds={selectedIds} disabled={disabled} onChange={setSelectedIds} />
    {assignment.state === "draft" && <footer>
      <button disabled={actionsDisabled || !changed || selectedIds.length === 0} type="button" onClick={() => void action.run({ kind: "replace_assignment_draft", assignmentId: assignment.assignmentId, expectedRevision: assignment.revision, salesItemIds: selectedIds }, "บันทึกชุดเมนูแบบร่างแล้ว")}>บันทึกรายการ</button>
      <button className="button-link--secondary" disabled={actionsDisabled || changed || !ready} type="button" onClick={() => void action.run({ kind: "approve_assignment", assignmentId: assignment.assignmentId, expectedRevision: assignment.revision }, "เจ้าของอนุมัติชุดเมนูแล้ว")}>เจ้าของอนุมัติ</button>
    </footer>}
    {!ready && assignment.state === "draft" && <p className="managed-branch-commercial__warning">ต้องใช้ Sales Item ที่อนุมัติแล้วครบทุกตัวก่อนอนุมัติชุดเมนู</p>}
    <ActionFeedback feedback={action.feedback} />
  </article>;
}

function CommercialFactsFields({ form, disabled, onChange }: {
  readonly form: CommercialFactsForm;
  readonly disabled: boolean;
  readonly onChange: (next: CommercialFactsForm) => void;
}) {
  return <div className="managed-branch-commercial__fields">
    <label><span>รูปแบบค่าช่องทาง</span><select disabled={disabled} value={form.adjustmentKind} onChange={(event) => onChange({ ...form, adjustmentKind: event.target.value as AdjustmentKind })}><option value="fixed_thb">บาทต่อรายการ</option><option value="percent_of_sales">% ของยอดขาย</option></select></label>
    <label><span>ค่าช่องทาง</span><input required disabled={disabled} inputMode="decimal" value={form.adjustmentValueText} onChange={(event) => onChange({ ...form, adjustmentValueText: event.target.value })} /></label>
    <label><span>วิธีคิด Overhead</span><select disabled={disabled} value={form.overheadKind} onChange={(event) => onChange({ ...form, overheadKind: event.target.value as OverheadKind })}><option value="fixed_per_item">บาทต่อรายการ</option><option value="percent_of_sales">% ของยอดขาย</option><option value="monthly_pool">Pool รายเดือน</option></select></label>
    {form.overheadKind === "monthly_pool" ? <>
      <label><span>Pool ต่อเดือน (บาท)</span><input required disabled={disabled} inputMode="decimal" value={form.poolThbText} onChange={(event) => onChange({ ...form, poolThbText: event.target.value })} /></label>
      <label><span>จำนวนรายการคาดการณ์</span><input required disabled={disabled} inputMode="numeric" value={form.forecastUnitCountText} onChange={(event) => onChange({ ...form, forecastUnitCountText: event.target.value })} /></label>
    </> : <label><span>ค่า Overhead</span><input required disabled={disabled} inputMode="decimal" value={form.overheadValueText} onChange={(event) => onChange({ ...form, overheadValueText: event.target.value })} /></label>}
  </div>;
}

function ConfigurationCreationSection({ assignments, branches, channels, actionsDisabled }: {
  readonly assignments: readonly ManagedBranchMenuAssignment[];
  readonly branches: readonly CommercialBranch[];
  readonly channels: readonly CommercialChannel[];
  readonly actionsDisabled: boolean;
}) {
  const approvedAssignments = assignments.filter(({ state }) => state === "approved");
  const [assignmentId, setAssignmentId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [dateText, setDateText] = useState("");
  const [form, setForm] = useState<CommercialFactsForm>(() => initialCommercialFacts());
  const action = useBranchCommercialAction();
  const assignment = approvedAssignments.find((item) => item.assignmentId === assignmentId);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (assignment === undefined) return;
    void action.run({
      kind: "create_configuration",
      assignmentId: assignment.assignmentId,
      branchId: assignment.branchId,
      channelId,
      effectiveFrom: canonicalEffectiveTimestamp(dateText),
      ...commercialFacts(form),
    }, "สร้างคอนฟิกสาขาและช่องทางแบบร่างแล้ว");
  }

  return <section className="managed-branch-commercial__panel" aria-labelledby="configuration-create-title">
    <h2 id="configuration-create-title">สร้างคอนฟิกสาขา × ช่องทาง</h2>
    <p>ค่าธรรมเนียมและ Overhead อยู่ในชั้นการขาย ไม่ย้อนกลับไปแก้ Recipe Cost กลาง</p>
    <form onSubmit={submit}>
      <label><span>ชุดเมนูที่อนุมัติแล้ว</span><select required value={assignmentId} onChange={(event) => setAssignmentId(event.target.value)}><option value="">เลือกชุดเมนู</option>{approvedAssignments.map((item) => <option key={item.assignmentId} value={item.assignmentId}>{branches.find(({ branchId }) => branchId === item.branchId)?.displayName ?? item.branchId} · {effectiveDate(item.effectiveFrom)}</option>)}</select></label>
      <label><span>ช่องทาง</span><select required value={channelId} onChange={(event) => setChannelId(event.target.value)}><option value="">เลือกช่องทาง</option>{channels.map((channel) => <option key={channel.channelId} value={channel.channelId}>{channel.displayName}</option>)}</select></label>
      <label><span>มีผลตั้งแต่</span><input required type="date" min={assignment === undefined ? undefined : effectiveDate(assignment.effectiveFrom)} value={dateText} onChange={(event) => setDateText(event.target.value)} /></label>
      <CommercialFactsFields form={form} disabled={actionsDisabled} onChange={setForm} />
      <button disabled={actionsDisabled || approvedAssignments.length === 0 || channels.length === 0} type="submit">สร้างคอนฟิกแบบร่าง</button>
    </form>
    <ActionFeedback feedback={action.feedback} />
  </section>;
}

function ConfigurationCard({ configuration, assignment, branch, channel, actionsDisabled }: {
  readonly configuration: ManagedBranchCommercialConfiguration;
  readonly assignment: ManagedBranchMenuAssignment | undefined;
  readonly branch: CommercialBranch | undefined;
  readonly channel: CommercialChannel | undefined;
  readonly actionsDisabled: boolean;
}) {
  const [dateText, setDateText] = useState(effectiveDate(configuration.effectiveFrom));
  const [form, setForm] = useState<CommercialFactsForm>(() => initialCommercialFacts(configuration));
  const action = useBranchCommercialAction();
  const frozen = configuration.state === "approved";
  const assignmentReady = assignment?.state === "approved"
    && assignment.effectiveFrom <= canonicalEffectiveTimestamp(dateText);
  const facts = commercialFacts(form);
  const dirty = canonicalEffectiveTimestamp(dateText) !== configuration.effectiveFrom
    || JSON.stringify(facts.channelAdjustments) !== JSON.stringify(configuration.channelAdjustments)
    || JSON.stringify(facts.overheadScenario) !== JSON.stringify(configuration.overheadScenario);

  return <article className="managed-branch-commercial__record">
    <header><div><strong>{branch?.displayName ?? "ไม่พบสาขา"} × {channel?.displayName ?? "ไม่พบช่องทาง"}</strong><small>revision {configuration.revision}</small></div><span>{frozen ? "อนุมัติแล้ว" : "แบบร่าง"}</span></header>
    <form onSubmit={(event) => { event.preventDefault(); void action.run({ kind: "replace_configuration_draft", configurationId: configuration.configurationId, expectedRevision: configuration.revision, effectiveFrom: canonicalEffectiveTimestamp(dateText), ...facts }, "บันทึกคอนฟิกแบบร่างแล้ว"); }}>
      <label><span>มีผลตั้งแต่</span><input required disabled={frozen || actionsDisabled} type="date" min={assignment === undefined ? undefined : effectiveDate(assignment.effectiveFrom)} value={dateText} onChange={(event) => setDateText(event.target.value)} /></label>
      <CommercialFactsFields form={form} disabled={frozen || actionsDisabled} onChange={setForm} />
      {!frozen && <footer>
        <button disabled={actionsDisabled || !dirty} type="submit">บันทึกคอนฟิก</button>
        <button className="button-link--secondary" disabled={actionsDisabled || dirty || !assignmentReady} type="button" onClick={() => void action.run({ kind: "approve_configuration", configurationId: configuration.configurationId, expectedRevision: configuration.revision }, "เจ้าของอนุมัติคอนฟิกแล้ว")}>เจ้าของอนุมัติ</button>
      </footer>}
    </form>
    {!assignmentReady && !frozen && <p className="managed-branch-commercial__warning">ต้องมีชุดเมนูสาขาที่อนุมัติแล้วและมีผลไม่ช้ากว่าคอนฟิกนี้</p>}
    {dirty && !frozen && <p className="managed-branch-commercial__warning">บันทึกค่าที่แก้ก่อนอนุมัติ เพื่อให้อนุมัติข้อมูล revision ปัจจุบัน</p>}
    <ActionFeedback feedback={action.feedback} />
  </article>;
}

function StaleNotice() {
  const commercial = useManagedBranchCommercial();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  const disabled = commercial.operation !== "idle"
    || catalog.operation !== "idle"
    || foundation.operation !== "idle";
  return <aside className="managed-branch-commercial__stale">
    <p role="alert">กำลังแสดงข้อมูลล่าสุดที่เคยโหลดได้ แต่บางส่วนอาจเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนบันทึก</p>
    <button disabled={disabled} type="button" onClick={() => void Promise.all([commercial.refresh(), catalog.refresh(), foundation.refresh()])}>โหลดข้อมูลใหม่</button>
  </aside>;
}

function LoadState() {
  const commercial = useManagedBranchCommercial();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  const failed = commercial.phase === "error" || catalog.phase === "error" || foundation.phase === "error";
  return <section className="module-empty"><h1>สาขาและเมนู</h1><p role={failed ? "alert" : "status"}>{failed ? "เปิดข้อมูลสาขาและเมนูไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่" : "กำลังโหลดสาขา ช่องทาง Sales Catalog และชุดเมนู…"}</p>{failed && <button type="button" onClick={() => void Promise.all([commercial.refresh(), catalog.refresh(), foundation.refresh()])}>ลองใหม่</button>}</section>;
}

function CommercialWorkspace({ snapshot, items, branches, channels, actionsDisabled, stale }: {
  readonly snapshot: ManagedBranchCommercialSnapshot;
  readonly items: readonly SalesItem[];
  readonly branches: readonly CommercialBranch[];
  readonly channels: readonly CommercialChannel[];
  readonly actionsDisabled: boolean;
  readonly stale: boolean;
}) {
  return <section className="managed-branch-commercial" aria-labelledby="managed-branch-commercial-title">
    <header className="page-heading"><div><h1 id="managed-branch-commercial-title">สาขาและเมนู</h1><p>Sales Item เป็นเบสกลาง สาขาเลือกสิ่งที่ขาย แล้วกำหนดค่าช่องทางและ Overhead แยกตามวันเริ่มใช้</p></div><span>{snapshot.assignments.length} ชุดเมนู</span></header>
    {stale && <StaleNotice />}
    <div className="managed-branch-commercial__creation-grid"><AssignmentCreationSection branches={branches} items={items.filter(({ state }) => state === "approved")} actionsDisabled={actionsDisabled} /><ConfigurationCreationSection assignments={snapshot.assignments} branches={branches} channels={channels} actionsDisabled={actionsDisabled} /></div>
    <section className="managed-branch-commercial__panel" aria-labelledby="assignment-list-title"><h2 id="assignment-list-title">ชุดเมนูตามสาขา</h2>{snapshot.assignments.length === 0 ? <div className="module-empty"><h3>ยังไม่มีชุดเมนู</h3><p>สร้างชุดแรกจาก Sales Item ที่อนุมัติแล้ว</p></div> : <div className="managed-branch-commercial__records">{snapshot.assignments.map((assignment) => <AssignmentCard key={`${assignment.assignmentId}:${assignment.revision}`} assignment={assignment} branch={branches.find(({ branchId }) => branchId === assignment.branchId)} items={items} actionsDisabled={actionsDisabled} />)}</div>}</section>
    <section className="managed-branch-commercial__panel" aria-labelledby="configuration-list-title"><h2 id="configuration-list-title">คอนฟิกสาขา × ช่องทาง</h2>{snapshot.configurations.length === 0 ? <div className="module-empty"><h3>ยังไม่มีคอนฟิก</h3><p>อนุมัติชุดเมนูสาขาก่อน แล้วสร้างคอนฟิกช่องทาง</p></div> : <div className="managed-branch-commercial__records">{snapshot.configurations.map((configuration) => <ConfigurationCard key={`${configuration.configurationId}:${configuration.revision}`} configuration={configuration} assignment={snapshot.assignments.find(({ assignmentId }) => assignmentId === configuration.assignmentId)} branch={branches.find(({ branchId }) => branchId === configuration.branchId)} channel={channels.find(({ channelId }) => channelId === configuration.channelId)} actionsDisabled={actionsDisabled} />)}</div>}</section>
  </section>;
}

export function ManagedBranchCommercialPage() {
  const commercial = useManagedBranchCommercial();
  const catalog = useManagedSalesCatalog();
  const foundation = useManagedCommercialFoundation();
  if (commercial.snapshot === null || catalog.items === null || foundation.snapshot === null) {
    return <LoadState />;
  }
  const stale = commercial.errorCode !== null
    || catalog.errorCode !== null
    || foundation.errorCode !== null;
  const actionsDisabled = stale
    || commercial.operation !== "idle"
    || catalog.operation !== "idle"
    || foundation.operation !== "idle";
  return <CommercialWorkspace snapshot={commercial.snapshot} items={catalog.items}
    branches={foundation.snapshot.branches} channels={foundation.snapshot.channels}
    actionsDisabled={actionsDisabled} stale={stale} />;
}
