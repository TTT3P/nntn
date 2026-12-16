export const OWNER_RECIPE_DECISION_KINDS = [
  "formula",
  "method",
  "identity",
  "relationship",
  "service",
  "supersession",
  "yield",
  "policy",
] as const;

export type OwnerRecipeDecisionKind = typeof OWNER_RECIPE_DECISION_KINDS[number];

export interface OwnerRecipeDecision {
  readonly decisionId: string;
  readonly recipeCodes: readonly string[];
  readonly kind: OwnerRecipeDecisionKind;
  readonly decidedAt: string;
  readonly ownerConfirmation: string;
  readonly recordedIn: string;
  readonly evidenceRefs: readonly string[];
  readonly selectedValue: Readonly<Record<string, unknown>>;
  readonly losingEvidence: readonly string[];
}

export interface OwnerRecipeDecisionSet {
  readonly schemaVersion: "cookbook-owner-recipe-decisions-v1";
  readonly decisionSetId: string;
  readonly policy: {
    readonly sourceLed: true;
    readonly dryRunOnly: true;
    readonly v6Mutation: false;
    readonly databaseWrite: false;
    readonly publication: false;
    readonly deployment: false;
  };
  readonly decisions: readonly OwnerRecipeDecision[];
}

function record(value: unknown, error: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(error);
  return value as Record<string, unknown>;
}

function string(value: unknown, error: string): string {
  if (typeof value !== "string" || value.trim().length === 0) throw new Error(error);
  return value;
}

function strings(value: unknown, error: string, allowEmpty = false): readonly string[] {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0) ||
    value.some((entry) => typeof entry !== "string" || entry.trim().length === 0)) throw new Error(error);
  return value as readonly string[];
}

export function parseOwnerRecipeDecisionSet(value: unknown): OwnerRecipeDecisionSet {
  const input = record(value, "OWNER_DECISION_SET_REQUIRED");
  if (input.schemaVersion !== "cookbook-owner-recipe-decisions-v1") {
    throw new Error("OWNER_DECISION_SCHEMA_UNSUPPORTED");
  }
  const policy = record(input.policy, "OWNER_DECISION_POLICY_REQUIRED");
  if (policy.sourceLed !== true || policy.dryRunOnly !== true || policy.v6Mutation !== false ||
    policy.databaseWrite !== false || policy.publication !== false || policy.deployment !== false) {
    throw new Error("OWNER_DECISION_POLICY_MUST_FAIL_CLOSED");
  }
  if (!Array.isArray(input.decisions) || input.decisions.length === 0) {
    throw new Error("OWNER_DECISIONS_REQUIRED");
  }
  const decisionIds = new Set<string>();
  const decisions = input.decisions.map((candidate) => {
    const decision = record(candidate, "OWNER_DECISION_REQUIRED");
    const decisionId = string(decision.decisionId, "OWNER_DECISION_ID_REQUIRED");
    if (decisionIds.has(decisionId)) throw new Error("DUPLICATE_OWNER_DECISION_ID");
    decisionIds.add(decisionId);
    const kind = string(decision.kind, "OWNER_DECISION_KIND_REQUIRED");
    if (!(OWNER_RECIPE_DECISION_KINDS as readonly string[]).includes(kind)) {
      throw new Error("OWNER_DECISION_KIND_UNSUPPORTED");
    }
    return {
      decisionId,
      recipeCodes: strings(decision.recipeCodes, "OWNER_DECISION_RECIPE_CODES_REQUIRED"),
      kind: kind as OwnerRecipeDecisionKind,
      decidedAt: string(decision.decidedAt, "OWNER_DECISION_DATE_REQUIRED"),
      ownerConfirmation: string(decision.ownerConfirmation, "OWNER_CONFIRMATION_REQUIRED"),
      recordedIn: string(decision.recordedIn, "OWNER_DECISION_RECORD_REQUIRED"),
      evidenceRefs: strings(decision.evidenceRefs, "OWNER_DECISION_EVIDENCE_REQUIRED"),
      selectedValue: record(decision.selectedValue, "OWNER_SELECTED_VALUE_REQUIRED"),
      losingEvidence: strings(decision.losingEvidence, "OWNER_LOSING_EVIDENCE_INVALID", true),
    } satisfies OwnerRecipeDecision;
  });
  return {
    schemaVersion: "cookbook-owner-recipe-decisions-v1",
    decisionSetId: string(input.decisionSetId, "OWNER_DECISION_SET_ID_REQUIRED"),
    policy: policy as OwnerRecipeDecisionSet["policy"],
    decisions,
  };
}
