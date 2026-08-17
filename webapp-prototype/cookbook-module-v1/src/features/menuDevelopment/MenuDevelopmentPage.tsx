import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  evaluateExperimentReadiness,
  evaluatePilotReadiness,
  summarizeTastingByGroup,
  type ExperimentReadinessIssueCode,
  type ExperimentRevision,
  type MenuDevelopmentProject,
  type MenuDevelopmentState,
  type PilotObservation,
  type PilotReadiness,
  type PilotReadinessIssueCode,
  type PilotSetup,
  type TasterGroup,
  type TastingGroupSummary,
  type TastingReadyState,
} from "../../domain/menuDevelopment/menuDevelopmentProject.ts";
import { useLocalMenuDevelopment } from "./LocalMenuDevelopmentProvider.tsx";
import "./menu-development.css";

const STATE_LABELS: Record<MenuDevelopmentState, string> = {
  idea: "แนวคิด",
  experiment: "กำลังทดลอง",
  tasting: "กำลังเก็บผลชิม",
  approved_recipe: "อนุมัติแนวทางสูตรแล้ว",
  priced: "ผูกราคาที่อนุมัติแล้ว",
  pilot: "กำลัง Pilot",
  approved_for_publication: "พร้อมส่งต่อผลิตเมนู",
  published: "ส่งต่อผลิตเมนูแล้ว",
  retired: "เลิกใช้แล้ว",
  paused: "พักไว้",
  cancelled: "ยกเลิกแล้ว",
};

const GROUP_LABELS: Record<TasterGroup, string> = {
  owner: "เจ้าของ",
  kitchen: "ครัว",
  trial_customer: "ลูกค้าทดลอง",
};

const READY_LABELS: Record<TastingReadyState, string> = {
  ready: "พร้อม",
  continue_testing: "ทดลองต่อ",
  pause: "พัก",
};

const EXPERIMENT_ISSUES: Record<ExperimentReadinessIssueCode, string> = {
  MISSING_STARTING_RECIPE: "ยังไม่มีสูตรตั้งต้น",
  MISSING_HYPOTHESIS: "ยังไม่มีสมมติฐานหนึ่งบรรทัด",
  MISSING_EXACT_CHANGE: "ยังไม่ได้ระบุสิ่งที่เปลี่ยนอย่างชัดเจน",
  MISSING_BATCH_FACTS: "ยังไม่มีข้อมูล batch ทดลอง",
  MISSING_OBSERVATIONS: "ยังไม่มี observation",
  MISSING_PROBLEMS: "ยังไม่ได้ระบุปัญหาหรือยืนยันว่าไม่พบปัญหา",
  MISSING_NEXT_ACTION: "ยังไม่มีขั้นถัดไป",
  MISSING_TASTING_BALLOT: "ยังไม่มีแบบประเมินการชิม",
};

const PILOT_ISSUES: Record<PilotReadinessIssueCode, string> = {
  MISSING_APPROVED_RECIPE: "ยังไม่มี Recipe Revision ที่อนุมัติ",
  MISSING_FOOD_COST_COVERAGE: "Food Cost ยังไม่ครบหรือยังไม่กำหนดขอบเขต",
  MISSING_SALES_CONFIGURATION: "Sales Item ยังไม่อนุมัติ",
  MISSING_APPROVED_PRICE: "ยังไม่มีราคาที่อนุมัติ",
  MISSING_KITCHEN_SOP: "SOP ครัวยังไม่ครบ",
  MISSING_ALLERGEN_REVIEW: "ยังไม่ตรวจสารก่อภูมิแพ้",
  MISSING_STORAGE_REVIEW: "ยังไม่ตรวจการจัดเก็บ",
  MISSING_SHELF_LIFE_REVIEW: "ยังไม่ตรวจอายุการเก็บ",
  MISSING_CUSTOMER_CONTENT: "ข้อมูลที่ลูกค้าเห็นยังไม่พร้อม",
  MISSING_OWNER_APPROVAL: "ยังไม่มี owner approval",
  MISSING_PILOT_BRANCH: "ยังไม่เลือกสาขา Pilot",
  MISSING_PILOT_CHANNEL: "ยังไม่เลือกช่องทาง Pilot",
  MISSING_PILOT_CYCLE: "ยังไม่มีรอบ Pilot ที่อ้างอิงได้",
  INVALID_PILOT_PERIOD: "ช่วงเวลา Pilot ไม่ถูกต้อง",
  MISSING_SUCCESS_MEASURE: "ยังไม่มีเกณฑ์วัดผล Pilot",
};

const THAI_DATE = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium" });
const ACTION_ERROR =
  "บันทึกการตัดสินใจไม่ได้ เนื่องจากข้อมูลหรือสถานะยังไม่พร้อม กรุณาตรวจรายการที่ขาดแล้วลองใหม่";

function runProjectAction(
  action: () => void,
  successMessage: string,
  onSuccess: (message: string) => void,
  onError: (message: string) => void,
) {
  try {
    action();
    onSuccess(successMessage);
  } catch {
    onError(ACTION_ERROR);
  }
}

function TastingForm({ onSaved }: { onSaved(message: string): void }) {
  const { addBallot } = useLocalMenuDevelopment();
  const [group, setGroup] = useState<TasterGroup>("trial_customer");
  const [overall, setOverall] = useState("7");
  const [readyState, setReadyState] = useState<TastingReadyState>("continue_testing");
  const [worked, setWorked] = useState("");
  const [change, setChange] = useState("");
  const overallScore = Number(overall);
  const valid = Number.isSafeInteger(overallScore)
    && overallScore >= 1
    && overallScore <= 10
    && worked.trim() !== ""
    && change.trim() !== "";

  return (
    <form
      className="menu-development__ballot"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        addBallot({
          group,
          overallLiking: overallScore,
          readyState,
          whatWorked: worked,
          whatShouldChange: change,
        });
        setWorked("");
        setChange("");
        onSaved("บันทึกผลชิมตัวอย่างแล้ว");
      }}
    >
      <h3>เพิ่มผลชิม</h3>
      <div className="menu-development__form-grid">
        <label>
          <span>กลุ่มผู้ชิม</span>
          <select value={group} onChange={(event) => setGroup(event.target.value as TasterGroup)}>
            <option value="owner">เจ้าของ</option>
            <option value="kitchen">ครัว</option>
            <option value="trial_customer">ลูกค้าทดลอง</option>
          </select>
        </label>
        <label>
          <span>คะแนนความชอบ 1–10</span>
          <input
            aria-label="คะแนนความชอบ"
            value={overall}
            inputMode="numeric"
            onChange={(event) => setOverall(event.target.value)}
          />
        </label>
        <label>
          <span>สถานะที่แนะนำ</span>
          <select
            value={readyState}
            onChange={(event) => setReadyState(event.target.value as TastingReadyState)}
          >
            <option value="ready">พร้อม</option>
            <option value="continue_testing">ทดลองต่อ</option>
            <option value="pause">พัก</option>
          </select>
        </label>
      </div>
      <label>
        <span>สิ่งที่ได้ผล</span>
        <textarea value={worked} onChange={(event) => setWorked(event.target.value)} />
      </label>
      <label>
        <span>สิ่งที่ควรเปลี่ยน</span>
        <textarea value={change} onChange={(event) => setChange(event.target.value)} />
      </label>
      <button type="submit" disabled={!valid}>บันทึกผลชิม</button>
      {!valid && <small>กรอกคะแนน 1–10 พร้อมสิ่งที่ได้ผลและสิ่งที่ควรเปลี่ยน</small>}
    </form>
  );
}

function ProjectActions({
  onMessage,
  onError,
}: {
  onMessage(message: string): void;
  onError(message: string): void;
}) {
  const {
    project,
    acceptExperiment,
    linkApprovedRecipe,
    linkApprovedPrice,
    beginPilot,
    addPilotObservation,
    decide,
    reset,
  } = useLocalMenuDevelopment();
  const run = (action: () => void, success: string) => (
    runProjectAction(action, success, onMessage, onError)
  );

  if (project.state === "tasting") {
    return (
      <button
        type="button"
        onClick={() =>
          run(
            acceptExperiment,
            "เจ้าของรับแนวทางทดลองและสร้างคำขอ Recipe Revision แล้ว",
          )
        }
      >
        เจ้าของอนุมัติแนวทางสูตร
      </button>
    );
  }
  if (project.state === "approved_recipe" && project.approvedRecipeRevisionId === null) {
    return (
      <button
        type="button"
        onClick={() =>
          run(
            linkApprovedRecipe,
            "เชื่อม Recipe Revision ตัวอย่างที่อนุมัติแล้ว",
          )
        }
      >
        เชื่อม Recipe Revision ที่อนุมัติ
      </button>
    );
  }
  if (project.state === "approved_recipe") {
    return (
      <button
        type="button"
        onClick={() =>
          run(linkApprovedPrice, "เชื่อม Price Set ตัวอย่างที่อนุมัติแล้ว")
        }
      >
        เชื่อมราคาที่อนุมัติ
      </button>
    );
  }
  if (project.state === "priced") {
    return (
      <button
        type="button"
        onClick={() => run(beginPilot, "เริ่ม Pilot ตัวอย่างแล้ว")}
      >
        เริ่ม Pilot
      </button>
    );
  }
  if (project.state === "pilot" && project.pilotObservations.length === 0) {
    return (
      <button
        type="button"
        onClick={() =>
          run(
            addPilotObservation,
            "บันทึกผล Pilot ตัวอย่างแล้ว โดยยังไม่เผยแพร่",
          )
        }
      >
        บันทึกผล Pilot ตัวอย่าง
      </button>
    );
  }
  if (project.state === "pilot") {
    return (
      <>
        <button type="button" onClick={() => run(() => decide("publish"), "เจ้าของส่งคำขอสร้าง Menu Version แล้ว")}>ส่งคำขอผลิตเมนู</button>
        <div className="menu-development__secondary-actions" aria-label="ทางเลือก Pilot">
          <button type="button" onClick={() => run(() => decide("continue_testing"), "ส่งกลับไปทดลองรอบใหม่")}>ทดลองต่อ</button>
          <button type="button" onClick={() => run(() => decide("pause"), "พักโครงการแล้ว")}>พัก</button>
          <button type="button" onClick={() => run(() => decide("cancel"), "ยกเลิกโครงการแล้ว")}>ยกเลิก</button>
        </div>
      </>
    );
  }
  return (
    <button
      type="button"
      className="menu-development__secondary"
      onClick={() => {
        reset();
        onMessage("เริ่มข้อมูลประเมินใหม่แล้ว");
      }}
    >
      เริ่มตัวอย่างใหม่
    </button>
  );
}

function ProjectIdentity({
  project,
  revision,
}: {
  project: MenuDevelopmentProject;
  revision: ExperimentRevision;
}) {
  const ballotCount = project.tastingBallots.filter(
    ({ experimentRevisionId }) => experimentRevisionId === revision.revisionId,
  ).length;
  return (
    <>
      <dl className="menu-development__identity" aria-label="ข้อมูลโครงการ">
        <div><dt>สูตรตั้งต้น</dt><dd>{project.startingRecipeRevisionId}</dd></div>
        <div><dt>รอบทดลอง</dt><dd>{revision.sequence}</dd></div>
        <div><dt>ผลชิม</dt><dd>{ballotCount} รายการ</dd></div>
        <div><dt>ขั้นถัดไป</dt><dd>{revision.nextAction}</dd></div>
      </dl>
      <nav className="menu-development__revisions" aria-label="รอบทดลอง">
        <ol>
          {project.experimentRevisions.map((item) => (
            <li key={item.revisionId}>
              <button
                type="button"
                aria-current={item.revisionId === revision.revisionId ? "step" : undefined}
              >
                รอบ {item.sequence}
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}

function ExperimentPanel({ revision }: { revision: ExperimentRevision }) {
  const changes = [...revision.ingredientChanges, ...revision.methodChanges];
  return (
    <section className="menu-development__experiment" aria-labelledby="experiment-title">
      <h2 id="experiment-title">สิ่งที่ทดลอง</h2>
      <p className="menu-development__hypothesis">
        <strong>สมมติฐาน</strong>
        {revision.hypothesis}
      </p>
      <h3>การเปลี่ยนแปลงที่ระบุชัด</h3>
      <ul>
        {changes.map((change) => (
          <li key={`${change.targetId}-${change.afterText}`}>
            <strong>{change.targetId}</strong>
            <span>{change.beforeText ?? "ไม่มี"} → {change.afterText ?? "นำออก"}</span>
            <small>{change.reason}</small>
          </li>
        ))}
      </ul>
      <h3>ข้อมูล batch</h3>
      <dl>
        {revision.batchFacts.map((fact) => (
          <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>
        ))}
      </dl>
      <div className="menu-development__notes">
        <p><strong>Observation</strong>{revision.observations}</p>
        <p><strong>ปัญหา</strong>{revision.problems}</p>
      </div>
    </section>
  );
}

function readyStateSummary(summary: TastingGroupSummary): string {
  return Object.entries(summary.readyStateCounts)
    .filter(([, count]) => count > 0)
    .map(([state, count]) => `${READY_LABELS[state as TastingReadyState]} ${count}`)
    .join(" · ");
}

function TastingPanel({
  summaries,
  allowBallot,
  onSaved,
}: {
  summaries: readonly TastingGroupSummary[];
  allowBallot: boolean;
  onSaved(message: string): void;
}) {
  return (
    <section className="menu-development__tasting" aria-labelledby="tasting-title">
      <h2 id="tasting-title">ผลชิมแยกตามกลุ่ม</h2>
      <p>คะแนนแต่ละกลุ่มแสดงแยกกัน ไม่รวมจนซ่อนความเห็นต่าง</p>
      {summaries.length === 0 ? (
        <p className="menu-development__empty">ยังไม่มีผลชิมสำหรับรอบนี้</p>
      ) : (
        <div className="menu-development__summary-table" role="table" aria-label="สรุปผลชิม">
          <div role="row" className="menu-development__summary-head">
            <span role="columnheader">กลุ่ม</span>
            <span role="columnheader">คะแนนเฉลี่ย</span>
            <span role="columnheader">ข้อเสนอ</span>
          </div>
          {summaries.map((summary) => (
            <div role="row" key={summary.group}>
              <strong role="cell">{GROUP_LABELS[summary.group]}</strong>
              <span role="cell">{summary.averageOverallLiking.toFixed(1)} / 10</span>
              <span role="cell">{readyStateSummary(summary)}</span>
            </div>
          ))}
        </div>
      )}
      {allowBallot && <TastingForm onSaved={onSaved} />}
    </section>
  );
}

function PilotPanel({
  setup,
  observations,
  readiness,
}: {
  setup: PilotSetup;
  observations: readonly PilotObservation[];
  readiness: PilotReadiness;
}) {
  const currentObservations = observations.filter(
    ({ pilotCycleId }) => pilotCycleId === setup.pilotCycleId,
  );
  return (
    <section className="menu-development__pilot" aria-labelledby="pilot-title">
      <h2 id="pilot-title">Pilot</h2>
      <dl>
        <div><dt>สาขา</dt><dd>{setup.branchIds.join(", ")}</dd></div>
        <div><dt>ช่องทาง</dt><dd>{setup.channelIds.join(", ")}</dd></div>
        <div>
          <dt>ช่วงทดลอง</dt>
          <dd>{THAI_DATE.format(new Date(setup.startsAt))} – {THAI_DATE.format(new Date(setup.endsAt))}</dd>
        </div>
      </dl>
      {!readiness.ready && (
        <ul>
          {readiness.issues.map((issue) => <li key={issue.code}>{PILOT_ISSUES[issue.code]}</li>)}
        </ul>
      )}
      {currentObservations.map((observation) => (
        <article key={observation.observationId}>
          <h3>ผลทบทวน Pilot</h3>
          <p><strong>ยอดขาย</strong>{observation.salesObservation}</p>
          <p><strong>Feedback</strong>{observation.feedbackObservation}</p>
          <p><strong>ต้นทุนและค่าธรรมเนียม</strong>{observation.costAndFeeObservation}</p>
          <p><strong>ปัญหาหน้างาน</strong>{observation.operatingProblems}</p>
          <small>KPI ครบไม่ได้แปลว่าเผยแพร่อัตโนมัติ เจ้าของต้องตัดสินใจด้านล่าง</small>
        </article>
      ))}
    </section>
  );
}

export function MenuDevelopmentPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { project } = useLocalMenuDevelopment();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (projectId !== project.projectId) {
    return (
      <section className="module-empty">
        <h1>ไม่พบโครงการพัฒนาเมนูนี้</h1>
        <p>ลิงก์ไม่ตรงกับข้อมูลประเมินที่เปิดอยู่</p>
        <Link className="button-link" to={`/menu-development/${encodeURIComponent(project.projectId)}`}>เปิดโครงการปัจจุบัน</Link>
      </section>
    );
  }

  const revision = project.experimentRevisions.at(-1);
  if (revision === undefined) {
    return (
      <section className="module-empty">
        <h1>เริ่มพัฒนาเมนูแรก</h1>
        <p>สร้าง Experiment Revision เพื่อบันทึกสมมติฐาน สิ่งที่เปลี่ยน และ batch ทดลองก่อนส่งชิม</p>
      </section>
    );
  }

  const experimentReadiness = evaluateExperimentReadiness(
    revision,
    project.state === "tasting",
    project.tastingBallots,
  );
  const summaries = summarizeTastingByGroup(project, revision.revisionId);
  const pilotReadiness = project.pilotSetup === null
    ? null
    : evaluatePilotReadiness(project, project.pilotSetup);
  const showMessage = (text: string) => {
    setError(null);
    setMessage(text);
  };
  const showError = (text: string) => {
    setMessage(null);
    setError(text);
  };

  return (
    <section className="menu-development" aria-labelledby="menu-development-title">
      <header className="page-heading">
        <div><h1 id="menu-development-title">พัฒนาเมนู</h1><p>{project.title}</p></div>
        <span className={`menu-development__state menu-development__state--${project.state}`}>
          {STATE_LABELS[project.state]}
        </span>
      </header>
      <p className="menu-development__evaluation" role="note">
        <strong>Prototype · ข้อมูลจำลอง/เฉพาะเครื่อง</strong>{" "}
        ใช้ตรวจ framework เท่านั้น ไม่ใช่สูตร ราคา หรือผลทดสอบจริงของร้าน
      </p>
      {error !== null && <p className="menu-development__error" role="alert">{error}</p>}
      {message !== null && <p className="menu-development__success" role="status">{message}</p>}
      <ProjectIdentity project={project} revision={revision} />
      <div className="menu-development__workspace">
        <ExperimentPanel revision={revision} />
        <TastingPanel
          summaries={summaries}
          allowBallot={project.state === "tasting"}
          onSaved={showMessage}
        />
      </div>
      {!experimentReadiness.ready && (
        <section className="menu-development__issues" aria-labelledby="experiment-issues-title">
          <h2 id="experiment-issues-title">ข้อมูลทดลองที่ยังขาด</h2>
          <ul>
            {experimentReadiness.issues.map((issue) => (
              <li key={issue.code}>{EXPERIMENT_ISSUES[issue.code]}</li>
            ))}
          </ul>
        </section>
      )}
      {project.pilotSetup !== null && pilotReadiness !== null && (
        <PilotPanel
          setup={project.pilotSetup}
          observations={project.pilotObservations}
          readiness={pilotReadiness}
        />
      )}
      {project.menuVersionDraftRequest !== null && (
        <section className="menu-development__handoff" aria-labelledby="handoff-title">
          <h2 id="handoff-title">พร้อมส่งต่อระบบผลิตเมนู</h2>
          <p>
            สร้างคำขอจาก Recipe Revision และ Price Set ที่อนุมัติแล้ว
            โดยยังไม่เผยแพร่ลูกค้าอัตโนมัติ
          </p>
          <Link
            className="button-link button-link--primary"
            to="/menus/local-evaluation-menu"
          >
            เปิดระบบผลิตเมนู
          </Link>
        </section>
      )}
      <footer className="menu-development__actions">
        <ProjectActions onMessage={showMessage} onError={showError} />
      </footer>
    </section>
  );
}

export function MenuDevelopmentUnavailablePage() {
  return (
    <section className="module-empty">
      <h1>ยังไม่เชื่อมข้อมูลพัฒนาเมนู</h1>
      <p>Menu R&amp;D framework พร้อมเฉพาะ local evaluation และยังไม่ผูกสูตรจริงหรือ managed persistence</p>
      <Link className="button-link" to="/recipes">เปิดสูตรอาหาร</Link>
    </section>
  );
}
