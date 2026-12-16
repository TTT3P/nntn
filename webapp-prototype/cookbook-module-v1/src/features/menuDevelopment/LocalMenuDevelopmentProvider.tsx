import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  acceptExperimentAsRecipe,
  addExperimentRevision,
  createMenuDevelopmentProject,
  decidePilot,
  linkApprovedPriceSet,
  linkApprovedRecipeRevision,
  recordPilotObservation,
  recordTastingBallot,
  startPilot,
  submitExperimentForTasting,
  type MenuDevelopmentProject,
  type PilotDecision,
  type TasterGroup,
  type TastingReadyState,
} from "../../domain/menuDevelopment/menuDevelopmentProject.ts";

const OWNER_ID = "owner-local-evaluation";
const EVALUATION_PROJECT_ID = "menu-development-local-evaluation";

function requireCurrentRevision(project: MenuDevelopmentProject) {
  const revision = project.experimentRevisions.at(-1);
  if (revision === undefined) throw new Error("LOCAL_MENU_DEVELOPMENT_REVISION_REQUIRED");
  return revision;
}

function requirePilotCycleId(project: MenuDevelopmentProject): string {
  if (project.pilotSetup === null) throw new Error("LOCAL_MENU_DEVELOPMENT_PILOT_REQUIRED");
  return project.pilotSetup.pilotCycleId;
}

function createEvaluationProject(): MenuDevelopmentProject {
  const created = createMenuDevelopmentProject({
    projectId: EVALUATION_PROJECT_ID,
    title: "ทดลองเมนูตัวอย่างสำหรับตรวจ framework",
    startingRecipeRevisionId: "recipe-revision-local-evaluation",
    actorId: OWNER_ID,
    occurredAt: "2026-08-17T01:00:00.000Z",
  });
  const experiment = addExperimentRevision(created, {
    revisionId: "experiment-local-001",
    sequence: 1,
    startingRecipeRevisionId: created.startingRecipeRevisionId,
    hypothesis: "ตัวอย่าง: เปลี่ยนตัวแปรหนึ่งจุดแล้วตรวจว่ากลุ่มผู้ชิมเห็นผลตรงกันหรือไม่",
    ingredientChanges: [
      {
        targetId: "ingredient-evaluation-only",
        beforeText: "ค่าตั้งต้นตัวอย่าง",
        afterText: "ค่าทดลองตัวอย่าง",
        reason: "ใช้ตรวจ workflow เท่านั้น ไม่ใช่การแก้สูตรจริง",
      },
    ],
    methodChanges: [],
    batchFacts: [{ label: "ขอบเขต batch", value: "ตัวอย่าง 3 ชุด ไม่ใช่ข้อมูลการผลิต" }],
    photoAssetIds: [],
    costObservationText: "รอข้อมูล Food Cost ที่อนุมัติ",
    observations: "บันทึกตัวอย่างเพื่อแสดงตำแหน่ง observation",
    problems: "ยังไม่มีหลักฐานจากการผลิตจริง",
    nextAction: "เปรียบเทียบ feedback แยกตามกลุ่ม แล้วให้เจ้าของตัดสินใจ",
    authorId: OWNER_ID,
    createdAt: "2026-08-17T02:00:00.000Z",
  }, "owner");
  let tasting = submitExperimentForTasting(experiment, OWNER_ID, "2026-08-17T03:00:00.000Z");
  tasting = recordTastingBallot(tasting, {
    ballotId: "ballot-owner-local-001",
    experimentRevisionId: "experiment-local-001",
    group: "owner",
    overallLiking: 8,
    readyState: "continue_testing",
    whatWorked: "ตัวอย่าง: สมมติฐานอ่านและเปรียบเทียบได้",
    whatShouldChange: "ต้องเก็บผลจากครัวเพิ่ม",
    attributes: [{ attribute: "ความชัดของแนวคิด", score: 4 }],
    purchaseIntent: null,
    blindSampleCode: "A",
    actorId: OWNER_ID,
    occurredAt: "2026-08-17T04:00:00.000Z",
  });
  return recordTastingBallot(tasting, {
    ballotId: "ballot-kitchen-local-001",
    experimentRevisionId: "experiment-local-001",
    group: "kitchen",
    overallLiking: 6,
    readyState: "continue_testing",
    whatWorked: "ตัวอย่าง: ขั้นตอนทดลองระบุสิ่งที่เปลี่ยนชัด",
    whatShouldChange: "ต้องยืนยันว่าหน้างานทำซ้ำได้",
    attributes: [{ attribute: "ทำซ้ำได้", score: 3 }],
    purchaseIntent: null,
    blindSampleCode: "A",
    actorId: "kitchen-local-evaluation",
    occurredAt: "2026-08-17T05:00:00.000Z",
  });
}

interface LocalMenuDevelopmentContextValue {
  readonly project: MenuDevelopmentProject;
  addBallot(input: {
    readonly group: TasterGroup;
    readonly overallLiking: number;
    readonly readyState: TastingReadyState;
    readonly whatWorked: string;
    readonly whatShouldChange: string;
  }): void;
  acceptExperiment(): void;
  linkApprovedRecipe(): void;
  linkApprovedPrice(): void;
  beginPilot(): void;
  addPilotObservation(): void;
  decide(decision: PilotDecision): void;
  reset(): void;
}

const LocalMenuDevelopmentContext = createContext<LocalMenuDevelopmentContextValue | null>(null);

export function LocalMenuDevelopmentProvider({
  children,
  clock = () => new Date().toISOString(),
}: {
  children: ReactNode;
  clock?: () => string;
}) {
  const [project, setProject] = useState(createEvaluationProject);
  const value = useMemo<LocalMenuDevelopmentContextValue>(() => ({
    project,
    addBallot(input) {
      const revision = requireCurrentRevision(project);
      setProject(recordTastingBallot(project, {
        ballotId: `ballot-local-${project.tastingBallots.length + 1}`,
        experimentRevisionId: revision.revisionId,
        group: input.group,
        overallLiking: input.overallLiking,
        readyState: input.readyState,
        whatWorked: input.whatWorked,
        whatShouldChange: input.whatShouldChange,
        attributes: [],
        purchaseIntent: null,
        blindSampleCode: null,
        actorId: `${input.group}-local-evaluation`,
        occurredAt: clock(),
      }));
    },
    acceptExperiment() {
      setProject(acceptExperimentAsRecipe(project, "owner", OWNER_ID, clock()));
    },
    linkApprovedRecipe() {
      setProject(linkApprovedRecipeRevision(
        project,
        "recipe-revision-approved-local-evaluation",
        "owner",
        OWNER_ID,
        clock(),
      ));
    },
    linkApprovedPrice() {
      setProject(linkApprovedPriceSet(
        project,
        "price-set-approved-local-evaluation",
        "owner",
        OWNER_ID,
        clock(),
      ));
    },
    beginPilot() {
      setProject(startPilot(project, {
        pilotCycleId: `pilot-cycle-local-${project.auditTrail.filter(({ action }) => action === "pilot_started").length + 1}`,
        branchIds: ["branch-local-evaluation"],
        channelIds: ["front-counter-local-evaluation"],
        startsAt: "2026-08-18T00:00:00.000Z",
        endsAt: "2026-08-25T00:00:00.000Z",
        successMeasures: [{
          measureId: "repeatable-operation",
          label: "ทำซ้ำที่หน้างานได้",
          targetText: "มีหลักฐานการทำซ้ำจาก Pilot",
        }],
        readiness: {
          approvedRecipeRevision: "approved",
          foodCostCoverage: "explicitly_bounded",
          salesItemConfiguration: "approved",
          approvedPrice: "approved",
          kitchenSop: "complete",
          allergenReview: "not_applicable",
          storageReview: "ready",
          shelfLifeReview: "explicitly_bounded",
          customerContent: "ready",
          ownerApproval: "approved",
        },
      }, "owner", OWNER_ID, clock()));
    },
    addPilotObservation() {
      setProject(recordPilotObservation(project, {
        observationId: `pilot-observation-local-${project.pilotObservations.length + 1}`,
        pilotCycleId: requirePilotCycleId(project),
        salesObservation: "ข้อมูลตัวอย่าง: มีคำสั่งซื้อในช่วง Pilot",
        feedbackObservation: "ข้อมูลตัวอย่าง: feedback ยังต่างกันระหว่างกลุ่ม",
        costAndFeeObservation: "ข้อมูลตัวอย่าง: ต้นทุนอยู่ในขอบเขตประเมิน",
        operatingProblems: "ข้อมูลตัวอย่าง: ต้องยืนยันความพร้อมหน้างาน",
        completedMeasureIds: ["repeatable-operation"],
        actorId: OWNER_ID,
        occurredAt: clock(),
      }));
    },
    decide(decision) {
      setProject(decidePilot(project, decision, "owner", OWNER_ID, clock()));
    },
    reset() {
      setProject(createEvaluationProject());
    },
  }), [clock, project]);
  return <LocalMenuDevelopmentContext.Provider value={value}>{children}</LocalMenuDevelopmentContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocalMenuDevelopment(): LocalMenuDevelopmentContextValue {
  const context = useContext(LocalMenuDevelopmentContext);
  if (context === null) throw new Error("LOCAL_MENU_DEVELOPMENT_PROVIDER_REQUIRED");
  return context;
}
