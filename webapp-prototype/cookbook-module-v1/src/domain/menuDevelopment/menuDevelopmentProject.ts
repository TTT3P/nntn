export type MenuDevelopmentState =
  | "idea"
  | "experiment"
  | "tasting"
  | "approved_recipe"
  | "priced"
  | "pilot"
  | "approved_for_publication"
  | "published"
  | "retired"
  | "paused"
  | "cancelled";

export type DevelopmentAuthority = "owner" | "kitchen" | "automation";
export type TasterGroup = "owner" | "kitchen" | "trial_customer";
export type TastingReadyState = "ready" | "continue_testing" | "pause";
export type PurchaseIntent = "buy" | "maybe" | "would_not_buy";
export type PilotDecision = "publish" | "continue_testing" | "pause" | "cancel";

export interface ExperimentChange {
  readonly targetId: string;
  readonly beforeText: string | null;
  readonly afterText: string | null;
  readonly reason: string;
}

export interface ExperimentBatchFact {
  readonly label: string;
  readonly value: string;
}

export interface ExperimentRevision {
  readonly revisionId: string;
  readonly sequence: number;
  readonly startingRecipeRevisionId: string;
  readonly hypothesis: string;
  readonly ingredientChanges: readonly ExperimentChange[];
  readonly methodChanges: readonly ExperimentChange[];
  readonly batchFacts: readonly ExperimentBatchFact[];
  readonly photoAssetIds: readonly string[];
  readonly costObservationText: string | null;
  readonly observations: string;
  readonly problems: string;
  readonly nextAction: string;
  readonly authorId: string;
  readonly createdAt: string;
}

export interface TastingAttributeScore {
  readonly attribute: string;
  readonly score: number;
}

export interface TastingBallot {
  readonly ballotId: string;
  readonly experimentRevisionId: string;
  readonly group: TasterGroup;
  readonly overallLiking: number;
  readonly readyState: TastingReadyState;
  readonly whatWorked: string;
  readonly whatShouldChange: string;
  readonly attributes: readonly TastingAttributeScore[];
  readonly purchaseIntent: PurchaseIntent | null;
  readonly blindSampleCode: string | null;
  readonly actorId: string;
  readonly occurredAt: string;
}

export type ExperimentReadinessIssueCode =
  | "MISSING_STARTING_RECIPE"
  | "MISSING_HYPOTHESIS"
  | "MISSING_EXACT_CHANGE"
  | "MISSING_BATCH_FACTS"
  | "MISSING_OBSERVATIONS"
  | "MISSING_PROBLEMS"
  | "MISSING_NEXT_ACTION"
  | "MISSING_TASTING_BALLOT";

export interface ExperimentReadinessIssue {
  readonly code: ExperimentReadinessIssueCode;
  readonly experimentRevisionId: string;
}

export interface ExperimentReadiness {
  readonly ready: boolean;
  readonly issues: readonly ExperimentReadinessIssue[];
}

export type PilotEvidenceState = "ready" | "explicitly_bounded" | "not_applicable" | "missing";

export interface PilotReadinessEvidence {
  readonly approvedRecipeRevision: "approved" | "missing";
  readonly foodCostCoverage: "complete" | "explicitly_bounded" | "missing";
  readonly salesItemConfiguration: "approved" | "missing";
  readonly approvedPrice: "approved" | "missing";
  readonly kitchenSop: "complete" | "missing";
  readonly allergenReview: PilotEvidenceState;
  readonly storageReview: PilotEvidenceState;
  readonly shelfLifeReview: PilotEvidenceState;
  readonly customerContent: PilotEvidenceState;
  readonly ownerApproval: "approved" | "missing";
}

export type PilotReadinessIssueCode =
  | "MISSING_APPROVED_RECIPE"
  | "MISSING_FOOD_COST_COVERAGE"
  | "MISSING_SALES_CONFIGURATION"
  | "MISSING_APPROVED_PRICE"
  | "MISSING_KITCHEN_SOP"
  | "MISSING_ALLERGEN_REVIEW"
  | "MISSING_STORAGE_REVIEW"
  | "MISSING_SHELF_LIFE_REVIEW"
  | "MISSING_CUSTOMER_CONTENT"
  | "MISSING_OWNER_APPROVAL"
  | "MISSING_PILOT_BRANCH"
  | "MISSING_PILOT_CHANNEL"
  | "MISSING_PILOT_CYCLE"
  | "INVALID_PILOT_PERIOD"
  | "MISSING_SUCCESS_MEASURE";

export interface PilotReadinessIssue {
  readonly code: PilotReadinessIssueCode;
}

export interface PilotReadiness {
  readonly ready: boolean;
  readonly issues: readonly PilotReadinessIssue[];
}

export interface PilotSuccessMeasure {
  readonly measureId: string;
  readonly label: string;
  readonly targetText: string;
}

export interface PilotSetup {
  readonly pilotCycleId: string;
  readonly branchIds: readonly string[];
  readonly channelIds: readonly string[];
  readonly startsAt: string;
  readonly endsAt: string;
  readonly successMeasures: readonly PilotSuccessMeasure[];
  readonly readiness: PilotReadinessEvidence;
}

export interface PilotObservation {
  readonly observationId: string;
  readonly pilotCycleId: string;
  readonly salesObservation: string;
  readonly feedbackObservation: string;
  readonly costAndFeeObservation: string;
  readonly operatingProblems: string;
  readonly completedMeasureIds: readonly string[];
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface ApprovedRecipeRevisionRequest {
  readonly projectId: string;
  readonly experimentRevisionId: string;
  readonly startingRecipeRevisionId: string;
  readonly ingredientChanges: readonly ExperimentChange[];
  readonly methodChanges: readonly ExperimentChange[];
  readonly requestedBy: string;
  readonly requestedAt: string;
}

export interface MenuVersionDraftRequest {
  readonly projectId: string;
  readonly approvedRecipeRevisionId: string;
  readonly approvedPriceSetId: string;
  readonly requestedBy: string;
  readonly requestedAt: string;
}

export type MenuDevelopmentAuditAction =
  | "created"
  | "experiment_revision_added"
  | "submitted_for_tasting"
  | "tasting_ballot_recorded"
  | "recipe_acceptance_requested"
  | "approved_recipe_linked"
  | "approved_price_linked"
  | "pilot_started"
  | "pilot_observation_recorded"
  | "continued_testing"
  | "paused"
  | "cancelled"
  | "publication_requested"
  | "retired";

export interface MenuDevelopmentAuditEvent {
  readonly action: MenuDevelopmentAuditAction;
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface MenuDevelopmentProject {
  readonly projectId: string;
  readonly title: string;
  readonly state: MenuDevelopmentState;
  readonly startingRecipeRevisionId: string;
  readonly experimentRevisions: readonly ExperimentRevision[];
  readonly tastingBallots: readonly TastingBallot[];
  readonly approvedRecipeRequest: ApprovedRecipeRevisionRequest | null;
  readonly approvedRecipeRevisionId: string | null;
  readonly approvedPriceSetId: string | null;
  readonly pilotSetup: PilotSetup | null;
  readonly pilotObservations: readonly PilotObservation[];
  readonly menuVersionDraftRequest: MenuVersionDraftRequest | null;
  readonly auditTrail: readonly MenuDevelopmentAuditEvent[];
}

export type MenuDevelopmentErrorCode =
  | "INVALID_MENU_DEVELOPMENT_INPUT"
  | "INVALID_MENU_DEVELOPMENT_TIMESTAMP"
  | "INVALID_MENU_DEVELOPMENT_TRANSITION"
  | "EXPERIMENT_NOT_READY_FOR_TASTING"
  | "EXPERIMENT_NOT_READY_FOR_ACCEPTANCE"
  | "PILOT_NOT_READY"
  | "OWNER_AUTHORITY_REQUIRED";

export class MenuDevelopmentError extends Error {
  readonly code: MenuDevelopmentErrorCode;

  constructor(code: MenuDevelopmentErrorCode) {
    super(code);
    this.name = "MenuDevelopmentError";
    this.code = code;
  }
}

export interface TastingGroupSummary {
  readonly group: TasterGroup;
  readonly ballotCount: number;
  readonly averageOverallLiking: number;
  readonly readyStateCounts: Readonly<Record<TastingReadyState, number>>;
}

function fail(code: MenuDevelopmentErrorCode): never {
  throw new MenuDevelopmentError(code);
}

function nonEmpty(value: string): boolean {
  return value.trim() !== "";
}

function assertIdentity(value: string): void {
  if (!nonEmpty(value)) fail("INVALID_MENU_DEVELOPMENT_INPUT");
}

function isCanonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function assertTimestamp(value: string): void {
  if (!isCanonicalTimestamp(value)) fail("INVALID_MENU_DEVELOPMENT_TIMESTAMP");
}

function assertTransitionMetadata(project: MenuDevelopmentProject, actorId: string, occurredAt: string): void {
  assertIdentity(actorId);
  assertTimestamp(occurredAt);
  const previous = project.auditTrail.at(-1);
  if (previous !== undefined && occurredAt < previous.occurredAt) {
    fail("INVALID_MENU_DEVELOPMENT_TIMESTAMP");
  }
}

function requireOwner(authority: DevelopmentAuthority): void {
  if (authority !== "owner") fail("OWNER_AUTHORITY_REQUIRED");
}

function appendAudit(
  project: MenuDevelopmentProject,
  state: MenuDevelopmentState,
  action: MenuDevelopmentAuditAction,
  actorId: string,
  occurredAt: string,
  changes: Partial<Omit<MenuDevelopmentProject, "projectId" | "title" | "startingRecipeRevisionId" | "state" | "auditTrail">> = {},
): MenuDevelopmentProject {
  assertTransitionMetadata(project, actorId, occurredAt);
  return {
    ...structuredClone(project),
    ...structuredClone(changes),
    state,
    auditTrail: [...structuredClone(project.auditTrail), { action, actorId, occurredAt }],
  };
}

function assertChange(change: ExperimentChange): void {
  assertIdentity(change.targetId);
  assertIdentity(change.reason);
  if (change.beforeText === null && change.afterText === null) fail("INVALID_MENU_DEVELOPMENT_INPUT");
  if (change.beforeText !== null && change.afterText !== null && change.beforeText === change.afterText) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
}

function assertRevision(revision: ExperimentRevision): void {
  assertIdentity(revision.revisionId);
  assertIdentity(revision.authorId);
  assertTimestamp(revision.createdAt);
  if (!Number.isSafeInteger(revision.sequence) || revision.sequence < 1) fail("INVALID_MENU_DEVELOPMENT_INPUT");
  revision.ingredientChanges.forEach(assertChange);
  revision.methodChanges.forEach(assertChange);
  for (const fact of revision.batchFacts) {
    assertIdentity(fact.label);
    assertIdentity(fact.value);
  }
  revision.photoAssetIds.forEach(assertIdentity);
}

function currentRevision(project: MenuDevelopmentProject): ExperimentRevision {
  const revision = project.experimentRevisions.at(-1);
  if (revision === undefined) fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  return revision;
}

export function createMenuDevelopmentProject(input: {
  readonly projectId: string;
  readonly title: string;
  readonly startingRecipeRevisionId: string;
  readonly actorId: string;
  readonly occurredAt: string;
}): MenuDevelopmentProject {
  assertIdentity(input.projectId);
  assertIdentity(input.title);
  assertIdentity(input.startingRecipeRevisionId);
  assertIdentity(input.actorId);
  assertTimestamp(input.occurredAt);
  return {
    projectId: input.projectId,
    title: input.title,
    state: "idea",
    startingRecipeRevisionId: input.startingRecipeRevisionId,
    experimentRevisions: [],
    tastingBallots: [],
    approvedRecipeRequest: null,
    approvedRecipeRevisionId: null,
    approvedPriceSetId: null,
    pilotSetup: null,
    pilotObservations: [],
    menuVersionDraftRequest: null,
    auditTrail: [{ action: "created", actorId: input.actorId, occurredAt: input.occurredAt }],
  };
}

export function addExperimentRevision(
  project: MenuDevelopmentProject,
  revision: ExperimentRevision,
  authority: DevelopmentAuthority,
): MenuDevelopmentProject {
  if (authority === "automation") fail("OWNER_AUTHORITY_REQUIRED");
  if (project.state !== "idea" && project.state !== "experiment" && project.state !== "tasting") {
    fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  }
  assertRevision(revision);
  const previous = project.experimentRevisions.at(-1);
  const expectedSequence = (previous?.sequence ?? 0) + 1;
  const revisionIdAlreadyExists = project.experimentRevisions.some(
    ({ revisionId }) => revisionId === revision.revisionId,
  );
  if (revision.sequence !== expectedSequence || revisionIdAlreadyExists) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
  if (revision.startingRecipeRevisionId !== project.startingRecipeRevisionId) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
  return appendAudit(
    project,
    "experiment",
    "experiment_revision_added",
    revision.authorId,
    revision.createdAt,
    { experimentRevisions: [...structuredClone(project.experimentRevisions), structuredClone(revision)] },
  );
}

export function evaluateExperimentReadiness(
  revision: ExperimentRevision,
  includeTastingEvidence = false,
  ballots: readonly TastingBallot[] = [],
): ExperimentReadiness {
  const issues: ExperimentReadinessIssue[] = [];
  const add = (code: ExperimentReadinessIssueCode) => issues.push({ code, experimentRevisionId: revision.revisionId });
  if (!nonEmpty(revision.startingRecipeRevisionId)) add("MISSING_STARTING_RECIPE");
  if (!nonEmpty(revision.hypothesis)) add("MISSING_HYPOTHESIS");
  if (revision.ingredientChanges.length + revision.methodChanges.length === 0) add("MISSING_EXACT_CHANGE");
  if (revision.batchFacts.length === 0) add("MISSING_BATCH_FACTS");
  if (!nonEmpty(revision.observations)) add("MISSING_OBSERVATIONS");
  if (!nonEmpty(revision.problems)) add("MISSING_PROBLEMS");
  if (!nonEmpty(revision.nextAction)) add("MISSING_NEXT_ACTION");
  if (includeTastingEvidence && !ballots.some(({ experimentRevisionId }) => experimentRevisionId === revision.revisionId)) {
    add("MISSING_TASTING_BALLOT");
  }
  return { ready: issues.length === 0, issues };
}

export function submitExperimentForTasting(
  project: MenuDevelopmentProject,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  if (project.state !== "experiment") fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  const revision = currentRevision(project);
  if (!evaluateExperimentReadiness(revision).ready) fail("EXPERIMENT_NOT_READY_FOR_TASTING");
  return appendAudit(project, "tasting", "submitted_for_tasting", actorId, occurredAt);
}

function assertBallot(ballot: TastingBallot): void {
  assertIdentity(ballot.ballotId);
  assertIdentity(ballot.experimentRevisionId);
  assertIdentity(ballot.actorId);
  assertTimestamp(ballot.occurredAt);
  if (!Number.isSafeInteger(ballot.overallLiking) || ballot.overallLiking < 1 || ballot.overallLiking > 10) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
  assertIdentity(ballot.whatWorked);
  assertIdentity(ballot.whatShouldChange);
  const attributes = new Set<string>();
  for (const attribute of ballot.attributes) {
    assertIdentity(attribute.attribute);
    if (attributes.has(attribute.attribute) || !Number.isSafeInteger(attribute.score) || attribute.score < 1 || attribute.score > 5) {
      fail("INVALID_MENU_DEVELOPMENT_INPUT");
    }
    attributes.add(attribute.attribute);
  }
  if (ballot.blindSampleCode !== null) assertIdentity(ballot.blindSampleCode);
}

export function recordTastingBallot(
  project: MenuDevelopmentProject,
  ballot: TastingBallot,
): MenuDevelopmentProject {
  if (project.state !== "tasting") fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  assertBallot(ballot);
  if (ballot.experimentRevisionId !== currentRevision(project).revisionId) fail("INVALID_MENU_DEVELOPMENT_INPUT");
  if (project.tastingBallots.some(({ ballotId }) => ballotId === ballot.ballotId)) fail("INVALID_MENU_DEVELOPMENT_INPUT");
  return appendAudit(
    project,
    "tasting",
    "tasting_ballot_recorded",
    ballot.actorId,
    ballot.occurredAt,
    { tastingBallots: [...structuredClone(project.tastingBallots), structuredClone(ballot)] },
  );
}

export function summarizeTastingByGroup(
  project: MenuDevelopmentProject,
  experimentRevisionId = currentRevision(project).revisionId,
): readonly TastingGroupSummary[] {
  const groups: readonly TasterGroup[] = ["owner", "kitchen", "trial_customer"];
  return groups.flatMap((group) => {
    const ballots = project.tastingBallots.filter((ballot) => (
      ballot.experimentRevisionId === experimentRevisionId && ballot.group === group
    ));
    if (ballots.length === 0) return [];
    const average = ballots.reduce((total, ballot) => total + ballot.overallLiking, 0) / ballots.length;
    return [{
      group,
      ballotCount: ballots.length,
      averageOverallLiking: Math.round(average * 10) / 10,
      readyStateCounts: {
        ready: ballots.filter(({ readyState }) => readyState === "ready").length,
        continue_testing: ballots.filter(({ readyState }) => readyState === "continue_testing").length,
        pause: ballots.filter(({ readyState }) => readyState === "pause").length,
      },
    }];
  });
}

export function acceptExperimentAsRecipe(
  project: MenuDevelopmentProject,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "tasting") fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  const revision = currentRevision(project);
  if (!evaluateExperimentReadiness(revision, true, project.tastingBallots).ready) {
    fail("EXPERIMENT_NOT_READY_FOR_ACCEPTANCE");
  }
  const approvedRecipeRequest: ApprovedRecipeRevisionRequest = {
    projectId: project.projectId,
    experimentRevisionId: revision.revisionId,
    startingRecipeRevisionId: revision.startingRecipeRevisionId,
    ingredientChanges: structuredClone(revision.ingredientChanges),
    methodChanges: structuredClone(revision.methodChanges),
    requestedBy: actorId,
    requestedAt: occurredAt,
  };
  return appendAudit(project, "approved_recipe", "recipe_acceptance_requested", actorId, occurredAt, {
    approvedRecipeRequest,
  });
}

export function linkApprovedRecipeRevision(
  project: MenuDevelopmentProject,
  approvedRecipeRevisionId: string,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "approved_recipe" || project.approvedRecipeRequest === null) {
    fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  }
  assertIdentity(approvedRecipeRevisionId);
  return appendAudit(project, "approved_recipe", "approved_recipe_linked", actorId, occurredAt, {
    approvedRecipeRevisionId,
  });
}

export function linkApprovedPriceSet(
  project: MenuDevelopmentProject,
  approvedPriceSetId: string,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "approved_recipe" || project.approvedRecipeRevisionId === null) {
    fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  }
  assertIdentity(approvedPriceSetId);
  return appendAudit(project, "priced", "approved_price_linked", actorId, occurredAt, {
    approvedPriceSetId,
  });
}

function evidenceReady(value: PilotEvidenceState): boolean {
  return value === "ready" || value === "explicitly_bounded" || value === "not_applicable";
}

export function evaluatePilotReadiness(project: MenuDevelopmentProject, setup: PilotSetup): PilotReadiness {
  const issues: PilotReadinessIssue[] = [];
  const add = (code: PilotReadinessIssueCode) => issues.push({ code });
  if (project.approvedRecipeRevisionId === null || setup.readiness.approvedRecipeRevision !== "approved") add("MISSING_APPROVED_RECIPE");
  if (setup.readiness.foodCostCoverage === "missing") add("MISSING_FOOD_COST_COVERAGE");
  if (setup.readiness.salesItemConfiguration !== "approved") add("MISSING_SALES_CONFIGURATION");
  if (project.approvedPriceSetId === null || setup.readiness.approvedPrice !== "approved") add("MISSING_APPROVED_PRICE");
  if (setup.readiness.kitchenSop !== "complete") add("MISSING_KITCHEN_SOP");
  if (!evidenceReady(setup.readiness.allergenReview)) add("MISSING_ALLERGEN_REVIEW");
  if (!evidenceReady(setup.readiness.storageReview)) add("MISSING_STORAGE_REVIEW");
  if (!evidenceReady(setup.readiness.shelfLifeReview)) add("MISSING_SHELF_LIFE_REVIEW");
  if (!evidenceReady(setup.readiness.customerContent)) add("MISSING_CUSTOMER_CONTENT");
  if (setup.readiness.ownerApproval !== "approved") add("MISSING_OWNER_APPROVAL");
  if (setup.branchIds.length === 0 || setup.branchIds.some((id) => !nonEmpty(id))) add("MISSING_PILOT_BRANCH");
  if (setup.channelIds.length === 0 || setup.channelIds.some((id) => !nonEmpty(id))) add("MISSING_PILOT_CHANNEL");
  if (!nonEmpty(setup.pilotCycleId)) add("MISSING_PILOT_CYCLE");
  if (!isCanonicalTimestamp(setup.startsAt) || !isCanonicalTimestamp(setup.endsAt) || setup.endsAt <= setup.startsAt) {
    add("INVALID_PILOT_PERIOD");
  }
  if (setup.successMeasures.length === 0 || setup.successMeasures.some((measure) => (
    !nonEmpty(measure.measureId) || !nonEmpty(measure.label) || !nonEmpty(measure.targetText)
  ))) add("MISSING_SUCCESS_MEASURE");
  return { ready: issues.length === 0, issues };
}

export function startPilot(
  project: MenuDevelopmentProject,
  setup: PilotSetup,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "priced") fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  if (!evaluatePilotReadiness(project, setup).ready) fail("PILOT_NOT_READY");
  return appendAudit(project, "pilot", "pilot_started", actorId, occurredAt, { pilotSetup: structuredClone(setup) });
}

export function recordPilotObservation(
  project: MenuDevelopmentProject,
  observation: PilotObservation,
): MenuDevelopmentProject {
  if (project.state !== "pilot" || project.pilotSetup === null) fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  assertIdentity(observation.observationId);
  assertIdentity(observation.pilotCycleId);
  assertIdentity(observation.actorId);
  assertTimestamp(observation.occurredAt);
  assertIdentity(observation.salesObservation);
  assertIdentity(observation.feedbackObservation);
  assertIdentity(observation.costAndFeeObservation);
  assertIdentity(observation.operatingProblems);
  if (project.pilotObservations.some(({ observationId }) => observationId === observation.observationId)) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
  if (observation.pilotCycleId !== project.pilotSetup.pilotCycleId) fail("INVALID_MENU_DEVELOPMENT_INPUT");
  const validMeasures = new Set(project.pilotSetup.successMeasures.map(({ measureId }) => measureId));
  if (new Set(observation.completedMeasureIds).size !== observation.completedMeasureIds.length
    || observation.completedMeasureIds.some((measureId) => !validMeasures.has(measureId))) {
    fail("INVALID_MENU_DEVELOPMENT_INPUT");
  }
  return appendAudit(project, "pilot", "pilot_observation_recorded", observation.actorId, observation.occurredAt, {
    pilotObservations: [...structuredClone(project.pilotObservations), structuredClone(observation)],
  });
}

export function decidePilot(
  project: MenuDevelopmentProject,
  decision: PilotDecision,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "pilot" || project.pilotSetup === null) fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  if (decision === "publish") {
    if (project.approvedRecipeRevisionId === null || project.approvedPriceSetId === null) {
      fail("PILOT_NOT_READY");
    }
    const menuVersionDraftRequest: MenuVersionDraftRequest = {
      projectId: project.projectId,
      approvedRecipeRevisionId: project.approvedRecipeRevisionId,
      approvedPriceSetId: project.approvedPriceSetId,
      requestedBy: actorId,
      requestedAt: occurredAt,
    };
    return appendAudit(project, "approved_for_publication", "publication_requested", actorId, occurredAt, { menuVersionDraftRequest });
  }
  if (decision === "continue_testing") return appendAudit(project, "experiment", "continued_testing", actorId, occurredAt);
  if (decision === "pause") return appendAudit(project, "paused", "paused", actorId, occurredAt);
  return appendAudit(project, "cancelled", "cancelled", actorId, occurredAt);
}

export function pauseMenuDevelopment(
  project: MenuDevelopmentProject,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (["published", "retired", "cancelled", "paused"].includes(project.state)) fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  return appendAudit(project, "paused", "paused", actorId, occurredAt);
}

export function retireMenuDevelopment(
  project: MenuDevelopmentProject,
  authority: DevelopmentAuthority,
  actorId: string,
  occurredAt: string,
): MenuDevelopmentProject {
  requireOwner(authority);
  if (project.state !== "published") fail("INVALID_MENU_DEVELOPMENT_TRANSITION");
  return appendAudit(project, "retired", "retired", actorId, occurredAt);
}
