import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  approveBranchCommercialConfiguration,
  approveBranchMenuAssignment,
  createBranchCommercialConfiguration,
  createBranchMenuAssignment,
  replaceBranchCommercialConfigurationDraft,
  replaceBranchMenuAssignmentDraft,
  type BranchCommercialConfiguration,
  type BranchMenuAssignment,
  type CommercialAdjustment,
  type OverheadScenario,
} from "../../domain/sales/branchCommercialConfiguration.ts";

const OWNER = { actorId: "owner-local-evaluation", authority: "owner" as const };
const AUTOMATION = { actorId: "commercial-local-evaluation", authority: "automation" as const };
const CREATED_AT = "2026-08-17T01:00:00.000Z";

export interface LocalSalesItem {
  readonly salesItemId: string;
  readonly customerName: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const LOCAL_SALES_ITEMS: readonly LocalSalesItem[] = [
  { salesItemId: "sales-stew-rice", customerName: "ข้าวหน้าเนื้อตุ๋น" },
  { salesItemId: "sales-basil-beef", customerName: "ข้าวกะเพราเนื้อ" },
  { salesItemId: "sales-fried-wonton", customerName: "เกี๊ยวทอดเนื้อสับ" },
];

export interface LocalBranchCommercialEvaluation {
  readonly branchLabel: string;
  readonly channelLabel: string;
  readonly recipeCostThbText: string;
  readonly assignment: BranchMenuAssignment;
  readonly configuration: BranchCommercialConfiguration;
}

function createEvaluationRecords(): readonly LocalBranchCommercialEvaluation[] {
  return [
    {
      branchLabel: "Glass (ตัวอย่าง)",
      channelLabel: "Grab (ตัวอย่าง)",
      recipeCostThbText: "72",
      assignment: createBranchMenuAssignment({
        assignmentId: "assignment-glass-v1",
        branchId: "branch-glass",
        effectiveFrom: "2026-09-01T00:00:00.000Z",
        salesItemIds: ["sales-stew-rice"],
        actor: AUTOMATION,
        occurredAt: CREATED_AT,
      }),
      configuration: createBranchCommercialConfiguration({
        configurationId: "commercial-glass-grab-v1",
        assignmentId: "assignment-glass-v1",
        branchId: "branch-glass",
        channelId: "grab",
        effectiveFrom: "2026-09-01T00:00:00.000Z",
        channelAdjustments: [{
          adjustmentId: "grab-fee",
          label: "ค่าธรรมเนียม Grab",
          kind: "percent_of_sales",
          valueText: "25",
        }],
        overheadScenario: { kind: "percent_of_sales", percentText: "5" },
        actor: AUTOMATION,
        occurredAt: CREATED_AT,
      }),
    },
    {
      branchLabel: "Central (ตัวอย่าง)",
      channelLabel: "หน้าร้าน (ตัวอย่าง)",
      recipeCostThbText: "72",
      assignment: createBranchMenuAssignment({
        assignmentId: "assignment-central-v1",
        branchId: "branch-central",
        effectiveFrom: "2026-09-01T00:00:00.000Z",
        salesItemIds: ["sales-stew-rice", "sales-basil-beef", "sales-fried-wonton"],
        actor: AUTOMATION,
        occurredAt: CREATED_AT,
      }),
      configuration: createBranchCommercialConfiguration({
        configurationId: "commercial-central-counter-v1",
        assignmentId: "assignment-central-v1",
        branchId: "branch-central",
        channelId: "front-counter",
        effectiveFrom: "2026-09-01T00:00:00.000Z",
        channelAdjustments: [{
          adjustmentId: "front-counter-fee",
          label: "ค่าช่องทางหน้าร้าน",
          kind: "fixed_thb",
          valueText: "0",
        }],
        overheadScenario: {
          kind: "monthly_pool",
          poolThbText: "30000",
          forecastUnitCountText: "1500",
        },
        actor: AUTOMATION,
        occurredAt: CREATED_AT,
      }),
    },
  ];
}

interface CommercialDraftReplacement {
  readonly effectiveFrom: string;
  readonly channelAdjustments: readonly CommercialAdjustment[];
  readonly overheadScenario: OverheadScenario;
}

interface LocalBranchCommercialContextValue {
  readonly evaluations: readonly LocalBranchCommercialEvaluation[];
  toggleSalesItem(branchId: string, salesItemId: string): void;
  replaceConfiguration(branchId: string, replacement: CommercialDraftReplacement): void;
  approve(branchId: string): void;
  reset(): void;
}

const LocalBranchCommercialContext = createContext<LocalBranchCommercialContextValue | null>(null);

function replaceEvaluation(
  evaluations: readonly LocalBranchCommercialEvaluation[],
  branchId: string,
  replacement: LocalBranchCommercialEvaluation,
): readonly LocalBranchCommercialEvaluation[] {
  return evaluations.map((evaluation) => (
    evaluation.assignment.branchId === branchId ? replacement : evaluation
  ));
}

function requireEvaluation(
  evaluations: readonly LocalBranchCommercialEvaluation[],
  branchId: string,
): LocalBranchCommercialEvaluation {
  const evaluation = evaluations.find((candidate) => candidate.assignment.branchId === branchId);
  if (evaluation === undefined) throw new Error("LOCAL_BRANCH_EVALUATION_NOT_FOUND");
  return evaluation;
}

export function LocalBranchCommercialProvider({
  children,
  clock = () => new Date().toISOString(),
}: {
  readonly children: ReactNode;
  readonly clock?: () => string;
}) {
  const [evaluations, setEvaluations] = useState(createEvaluationRecords);
  const value = useMemo<LocalBranchCommercialContextValue>(() => ({
    evaluations,
    toggleSalesItem(branchId, salesItemId) {
      const evaluation = requireEvaluation(evaluations, branchId);
      const selected = evaluation.assignment.salesItemIds.includes(salesItemId);
      const salesItemIds = selected
        ? evaluation.assignment.salesItemIds.filter((candidate) => candidate !== salesItemId)
        : [...evaluation.assignment.salesItemIds, salesItemId];
      const assignment = replaceBranchMenuAssignmentDraft(
        evaluation.assignment,
        salesItemIds,
        OWNER,
        clock(),
      );
      setEvaluations(replaceEvaluation(evaluations, branchId, { ...evaluation, assignment }));
    },
    replaceConfiguration(branchId, replacement) {
      const evaluation = requireEvaluation(evaluations, branchId);
      const configuration = replaceBranchCommercialConfigurationDraft(
        evaluation.configuration,
        replacement,
        OWNER,
        clock(),
      );
      setEvaluations(replaceEvaluation(evaluations, branchId, { ...evaluation, configuration }));
    },
    approve(branchId) {
      const evaluation = requireEvaluation(evaluations, branchId);
      const occurredAt = clock();
      const assignment = approveBranchMenuAssignment(evaluation.assignment, OWNER, occurredAt);
      const configuration = approveBranchCommercialConfiguration(
        evaluation.configuration,
        OWNER,
        occurredAt,
      );
      setEvaluations(replaceEvaluation(evaluations, branchId, {
        ...evaluation,
        assignment,
        configuration,
      }));
    },
    reset() {
      setEvaluations(createEvaluationRecords());
    },
  }), [clock, evaluations]);
  return <LocalBranchCommercialContext.Provider value={value}>
    {children}
  </LocalBranchCommercialContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocalBranchCommercial(): LocalBranchCommercialContextValue {
  const context = useContext(LocalBranchCommercialContext);
  if (context === null) throw new Error("LOCAL_BRANCH_COMMERCIAL_PROVIDER_REQUIRED");
  return context;
}
