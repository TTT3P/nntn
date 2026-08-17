import { describe, expect, test } from "vitest";
import {
  acceptExperimentAsRecipe,
  addExperimentRevision,
  createMenuDevelopmentProject,
  decidePilot,
  evaluateExperimentReadiness,
  evaluatePilotReadiness,
  linkApprovedPriceSet,
  linkApprovedRecipeRevision,
  MenuDevelopmentError,
  recordPilotObservation,
  recordTastingBallot,
  startPilot,
  submitExperimentForTasting,
  summarizeTastingByGroup,
  type ExperimentRevision,
  type PilotSetup,
  type TastingBallot,
} from "./menuDevelopmentProject.ts";

const T0 = "2026-08-17T01:00:00.000Z";

function project() {
  return createMenuDevelopmentProject({
    projectId: "menu-development-001",
    title: "ทดลองข้าวกะเพราเนื้อพิคานย่า",
    startingRecipeRevisionId: "recipe-revision-37",
    actorId: "owner-tine",
    occurredAt: T0,
  });
}

function revision(overrides: Partial<ExperimentRevision> = {}): ExperimentRevision {
  return {
    revisionId: "experiment-001",
    sequence: 1,
    startingRecipeRevisionId: "recipe-revision-37",
    hypothesis: "เพิ่มใบกะเพราเพื่อให้กลิ่นชัดขึ้นโดยไม่เพิ่มความเค็ม",
    ingredientChanges: [{
      targetId: "ingredient-holy-basil",
      beforeText: "10 กรัม",
      afterText: "20 กรัม",
      reason: "ทดสอบกลิ่นกะเพราที่ชัดขึ้น",
    }],
    methodChanges: [],
    batchFacts: [{ label: "จำนวนทดลอง", value: "3 จาน" }],
    photoAssetIds: [],
    costObservationText: "รอเชื่อม Food Cost",
    observations: "กลิ่นกะเพราชัดขึ้น",
    problems: "สีเข้มขึ้นเล็กน้อย",
    nextAction: "ส่งให้ครัวและเจ้าของชิมแบบปิดรหัส",
    authorId: "owner-tine",
    createdAt: "2026-08-17T02:00:00.000Z",
    ...overrides,
  };
}

function ballot(overrides: Partial<TastingBallot> = {}): TastingBallot {
  return {
    ballotId: "ballot-owner-001",
    experimentRevisionId: "experiment-001",
    group: "owner",
    overallLiking: 8,
    readyState: "continue_testing",
    whatWorked: "กลิ่นกะเพราชัดและยังเค็มพอดี",
    whatShouldChange: "ลดความเข้มของสีเล็กน้อย",
    attributes: [{ attribute: "aroma", score: 5 }],
    purchaseIntent: "buy",
    blindSampleCode: "A17",
    actorId: "owner-tine",
    occurredAt: "2026-08-17T04:00:00.000Z",
    ...overrides,
  };
}

function acceptedProject() {
  const withRevision = addExperimentRevision(project(), revision(), "owner");
  const tasting = submitExperimentForTasting(withRevision, "owner-tine", "2026-08-17T03:00:00.000Z");
  const withBallot = recordTastingBallot(tasting, ballot());
  const accepted = acceptExperimentAsRecipe(withBallot, "owner", "owner-tine", "2026-08-17T05:00:00.000Z");
  return linkApprovedRecipeRevision(
    accepted,
    "recipe-revision-approved-001",
    "owner",
    "owner-tine",
    "2026-08-17T06:00:00.000Z",
  );
}

function pricedProject() {
  return linkApprovedPriceSet(
    acceptedProject(),
    "price-set-approved-001",
    "owner",
    "owner-tine",
    "2026-08-17T07:00:00.000Z",
  );
}

function pilotSetup(overrides: Partial<PilotSetup> = {}): PilotSetup {
  return {
    pilotCycleId: "pilot-cycle-001",
    branchIds: ["central-kitchen-front"],
    channelIds: ["front-counter"],
    startsAt: "2026-08-18T00:00:00.000Z",
    endsAt: "2026-08-25T00:00:00.000Z",
    successMeasures: [{ measureId: "repeat-order", label: "ลูกค้าซื้อซ้ำ", targetText: "มีหลักฐานจากช่วง Pilot" }],
    readiness: {
      approvedRecipeRevision: "approved",
      foodCostCoverage: "explicitly_bounded",
      salesItemConfiguration: "approved",
      approvedPrice: "approved",
      kitchenSop: "complete",
      allergenReview: "ready",
      storageReview: "ready",
      shelfLifeReview: "explicitly_bounded",
      customerContent: "ready",
      ownerApproval: "approved",
    },
    ...overrides,
  };
}

describe("Menu Development Project", () => {
  test("preserves append-only experiment revisions and monotonic audit evidence", () => {
    const first = addExperimentRevision(project(), revision(), "owner");
    const before = structuredClone(first);
    const second = addExperimentRevision(first, revision({
      revisionId: "experiment-002",
      sequence: 2,
      hypothesis: "ลดสีเข้มโดยย้ายใบกะเพราไปช่วงท้าย",
      ingredientChanges: [],
      methodChanges: [{ targetId: "step-finish", beforeText: "ใส่พร้อมซอส", afterText: "ใส่หลังปิดไฟ", reason: "รักษาสีและกลิ่น" }],
      createdAt: "2026-08-17T03:00:00.000Z",
    }), "kitchen");

    expect(first).toEqual(before);
    expect(second.experimentRevisions.map(({ revisionId }) => revisionId)).toEqual(["experiment-001", "experiment-002"]);
    expect(second.auditTrail.map(({ action }) => action)).toEqual(["created", "experiment_revision_added", "experiment_revision_added"]);
    expect(() => addExperimentRevision(project(), revision(), "automation")).toThrowError("OWNER_AUTHORITY_REQUIRED");
  });

  test("names every missing experiment fact and blocks tasting", () => {
    const incomplete = revision({
      hypothesis: " ",
      ingredientChanges: [],
      batchFacts: [],
      observations: "",
      problems: "",
      nextAction: "",
    });
    expect(evaluateExperimentReadiness(incomplete).issues.map(({ code }) => code)).toEqual([
      "MISSING_HYPOTHESIS",
      "MISSING_EXACT_CHANGE",
      "MISSING_BATCH_FACTS",
      "MISSING_OBSERVATIONS",
      "MISSING_PROBLEMS",
      "MISSING_NEXT_ACTION",
    ]);
    const candidate = addExperimentRevision(project(), incomplete, "owner");
    expect(() => submitExperimentForTasting(candidate, "owner-tine", "2026-08-17T03:00:00.000Z"))
      .toThrowError("EXPERIMENT_NOT_READY_FOR_TASTING");
  });

  test.each([
    { overallLiking: 0 },
    { overallLiking: 11 },
    { attributes: [{ attribute: "salt", score: 0 }] },
    { attributes: [{ attribute: "salt", score: 6 }] },
  ] as const)("rejects invalid tasting scale: %o", (overrides) => {
    const tasting = submitExperimentForTasting(addExperimentRevision(project(), revision(), "owner"), "owner-tine", "2026-08-17T03:00:00.000Z");
    expect(() => recordTastingBallot(tasting, ballot(overrides))).toThrow(MenuDevelopmentError);
  });

  test("keeps owner, kitchen and trial-customer evidence separate", () => {
    let tasting = submitExperimentForTasting(addExperimentRevision(project(), revision(), "owner"), "owner-tine", "2026-08-17T03:00:00.000Z");
    tasting = recordTastingBallot(tasting, ballot());
    tasting = recordTastingBallot(tasting, ballot({
      ballotId: "ballot-kitchen-001",
      group: "kitchen",
      overallLiking: 6,
      readyState: "continue_testing",
      actorId: "cook-01",
      occurredAt: "2026-08-17T04:10:00.000Z",
    }));
    tasting = recordTastingBallot(tasting, ballot({
      ballotId: "ballot-customer-001",
      group: "trial_customer",
      overallLiking: 9,
      readyState: "ready",
      actorId: "trial-customer-01",
      occurredAt: "2026-08-17T04:20:00.000Z",
    }));

    expect(summarizeTastingByGroup(tasting)).toEqual([
      expect.objectContaining({ group: "owner", averageOverallLiking: 8, ballotCount: 1 }),
      expect.objectContaining({ group: "kitchen", averageOverallLiking: 6, ballotCount: 1 }),
      expect.objectContaining({ group: "trial_customer", averageOverallLiking: 9, ballotCount: 1 }),
    ]);
  });

  test("requires tasting evidence and owner authority before creating an approved recipe request", () => {
    const tasting = submitExperimentForTasting(addExperimentRevision(project(), revision(), "owner"), "owner-tine", "2026-08-17T03:00:00.000Z");
    expect(() => acceptExperimentAsRecipe(tasting, "owner", "owner-tine", "2026-08-17T05:00:00.000Z"))
      .toThrowError("EXPERIMENT_NOT_READY_FOR_ACCEPTANCE");
    const withBallot = recordTastingBallot(tasting, ballot());
    expect(() => acceptExperimentAsRecipe(withBallot, "automation", "ai-summary", "2026-08-17T05:00:00.000Z"))
      .toThrowError("OWNER_AUTHORITY_REQUIRED");

    const accepted = acceptExperimentAsRecipe(withBallot, "owner", "owner-tine", "2026-08-17T05:00:00.000Z");
    expect(accepted.state).toBe("approved_recipe");
    expect(accepted.approvedRecipeRequest).toMatchObject({
      projectId: "menu-development-001",
      experimentRevisionId: "experiment-001",
      startingRecipeRevisionId: "recipe-revision-37",
      requestedBy: "owner-tine",
    });
    expect(project().approvedRecipeRequest).toBeNull();
  });

  test("reports exact Pilot blockers and refuses an incomplete Pilot", () => {
    const candidate = pricedProject();
    const incomplete = pilotSetup({
      branchIds: [],
      successMeasures: [],
      readiness: { ...pilotSetup().readiness, kitchenSop: "missing", customerContent: "missing" },
    });
    expect(evaluatePilotReadiness(candidate, incomplete).issues.map(({ code }) => code)).toEqual([
      "MISSING_KITCHEN_SOP",
      "MISSING_CUSTOMER_CONTENT",
      "MISSING_PILOT_BRANCH",
      "MISSING_SUCCESS_MEASURE",
    ]);
    expect(() => startPilot(candidate, incomplete, "owner", "owner-tine", "2026-08-17T08:00:00.000Z"))
      .toThrowError("PILOT_NOT_READY");
  });

  test("never auto-publishes when every Pilot measure is complete", () => {
    let pilot = startPilot(pricedProject(), pilotSetup(), "owner", "owner-tine", "2026-08-17T08:00:00.000Z");
    pilot = recordPilotObservation(pilot, {
      observationId: "pilot-observation-001",
      pilotCycleId: "pilot-cycle-001",
      salesObservation: "มีคำสั่งซื้อในช่วง Pilot",
      feedbackObservation: "กลุ่มทดลองต้องการกลิ่นกะเพราชัด",
      costAndFeeObservation: "ต้นทุนยังอยู่ในขอบเขตที่อนุมัติ",
      operatingProblems: "ต้องเตรียมใบกะเพราเพิ่มก่อนเปิดร้าน",
      completedMeasureIds: ["repeat-order"],
      actorId: "owner-tine",
      occurredAt: "2026-08-24T12:00:00.000Z",
    });

    expect(pilot.state).toBe("pilot");
    expect(pilot.menuVersionDraftRequest).toBeNull();
    expect(() => decidePilot(pilot, "publish", "automation", "pilot-bot", "2026-08-25T00:00:00.000Z"))
      .toThrowError("OWNER_AUTHORITY_REQUIRED");

    const published = decidePilot(pilot, "publish", "owner", "owner-tine", "2026-08-25T00:00:00.000Z");
    expect(published.state).toBe("approved_for_publication");
    expect(published.menuVersionDraftRequest).toEqual({
      projectId: "menu-development-001",
      approvedRecipeRevisionId: "recipe-revision-approved-001",
      approvedPriceSetId: "price-set-approved-001",
      requestedBy: "owner-tine",
      requestedAt: "2026-08-25T00:00:00.000Z",
    });
  });

  test("keeps observations scoped to the active Pilot cycle", () => {
    const pilot = startPilot(pricedProject(), pilotSetup(), "owner", "owner-tine", "2026-08-17T08:00:00.000Z");
    expect(() => recordPilotObservation(pilot, {
      observationId: "pilot-observation-wrong-cycle",
      pilotCycleId: "pilot-cycle-older",
      salesObservation: "ยอดขายตัวอย่าง",
      feedbackObservation: "feedback ตัวอย่าง",
      costAndFeeObservation: "ต้นทุนตัวอย่าง",
      operatingProblems: "ปัญหาตัวอย่าง",
      completedMeasureIds: [],
      actorId: "owner-tine",
      occurredAt: "2026-08-24T12:00:00.000Z",
    })).toThrowError("INVALID_MENU_DEVELOPMENT_INPUT");
  });

  test.each([
    ["continue_testing", "experiment", null],
    ["pause", "paused", null],
    ["cancel", "cancelled", null],
  ] as const)("records the owner Pilot decision %s without leaking a menu request", (decision, expectedState, request) => {
    const pilot = startPilot(pricedProject(), pilotSetup(), "owner", "owner-tine", "2026-08-17T08:00:00.000Z");
    const decided = decidePilot(pilot, decision, "owner", "owner-tine", "2026-08-25T00:00:00.000Z");
    expect(decided.state).toBe(expectedState);
    expect(decided.menuVersionDraftRequest).toBe(request);
  });
});
