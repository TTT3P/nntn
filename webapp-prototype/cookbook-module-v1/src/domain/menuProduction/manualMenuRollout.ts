import type { PublishedMenuSnapshot } from "./menuVersion.ts";

export type MenuRolloutAuthority = "owner" | "operator" | "automation";
export type MenuRolloutTaskState = "pending" | "completed";
export type MenuRolloutAuditAction = "rollout_created" | "task_completed";

export interface MenuRolloutTarget {
  readonly targetId: string;
  readonly branchId: string;
  readonly channelId: string;
  readonly label: string;
}

export interface MenuRolloutTask extends MenuRolloutTarget {
  readonly taskId: string;
  readonly state: MenuRolloutTaskState;
  readonly externalSku: string | null;
  readonly screenshotAssetId: string | null;
  readonly completedBy: string | null;
  readonly completedAt: string | null;
}

export interface MenuRolloutAuditEvent {
  readonly action: MenuRolloutAuditAction;
  readonly taskId: string | null;
  readonly actorId: string;
  readonly occurredAt: string;
}

export interface ManualMenuRollout {
  readonly rolloutId: string;
  readonly menuVersionId: string;
  readonly versionNumber: number;
  readonly snapshotPublishedAt: string;
  readonly tasks: readonly MenuRolloutTask[];
  readonly auditTrail: readonly MenuRolloutAuditEvent[];
}

export type MenuRolloutErrorCode =
  | "INVALID_MENU_ROLLOUT_INPUT"
  | "DUPLICATE_MENU_ROLLOUT_TARGET"
  | "MENU_ROLLOUT_TASK_NOT_FOUND"
  | "MENU_ROLLOUT_TASK_ALREADY_COMPLETED"
  | "MENU_ROLLOUT_CONFIRMATION_FORBIDDEN"
  | "INVALID_MENU_ROLLOUT_TIMESTAMP";

export class MenuRolloutError extends Error {
  readonly code: MenuRolloutErrorCode;

  constructor(code: MenuRolloutErrorCode) {
    super(code);
    this.name = "MenuRolloutError";
    this.code = code;
  }
}

function fail(code: MenuRolloutErrorCode): never {
  throw new MenuRolloutError(code);
}

function nonEmpty(value: string): boolean {
  return value.trim() !== "";
}

function isCanonicalTimestamp(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)) return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

function assertIdentity(value: string): void {
  if (!nonEmpty(value)) fail("INVALID_MENU_ROLLOUT_INPUT");
}

function assertCanonicalTimestamp(value: string): void {
  if (!isCanonicalTimestamp(value)) fail("INVALID_MENU_ROLLOUT_TIMESTAMP");
}

function assertTarget(target: MenuRolloutTarget): void {
  assertIdentity(target.targetId);
  assertIdentity(target.branchId);
  assertIdentity(target.channelId);
  assertIdentity(target.label);
}

function targetPairKey(target: MenuRolloutTarget): string {
  return `${target.branchId}\u0000${target.channelId}`;
}

function assertUniqueTargets(targets: readonly MenuRolloutTarget[]): void {
  const targetIds = new Set<string>();
  const targetPairs = new Set<string>();
  for (const target of targets) {
    const pairKey = targetPairKey(target);
    if (targetIds.has(target.targetId) || targetPairs.has(pairKey)) {
      fail("DUPLICATE_MENU_ROLLOUT_TARGET");
    }
    targetIds.add(target.targetId);
    targetPairs.add(pairKey);
  }
}

function pendingTask(rolloutId: string, target: MenuRolloutTarget): MenuRolloutTask {
  return {
    ...target,
    taskId: `${rolloutId}:${target.targetId}`,
    state: "pending",
    externalSku: null,
    screenshotAssetId: null,
    completedBy: null,
    completedAt: null,
  };
}

export function createManualMenuRollout(
  snapshot: PublishedMenuSnapshot,
  input: {
    readonly rolloutId: string;
    readonly targets: readonly MenuRolloutTarget[];
    readonly actorId: string;
    readonly occurredAt: string;
  },
): ManualMenuRollout {
  assertIdentity(input.rolloutId);
  assertIdentity(input.actorId);
  assertCanonicalTimestamp(input.occurredAt);
  assertCanonicalTimestamp(snapshot.publishedAt);
  if (input.occurredAt <= snapshot.publishedAt) {
    fail("INVALID_MENU_ROLLOUT_TIMESTAMP");
  }
  if (snapshot.state !== "published" || input.targets.length === 0) {
    fail("INVALID_MENU_ROLLOUT_INPUT");
  }
  input.targets.forEach(assertTarget);
  assertUniqueTargets(input.targets);
  return {
    rolloutId: input.rolloutId,
    menuVersionId: snapshot.menuVersionId,
    versionNumber: snapshot.versionNumber,
    snapshotPublishedAt: snapshot.publishedAt,
    tasks: input.targets.map((target) => pendingTask(input.rolloutId, target)),
    auditTrail: [{
      action: "rollout_created",
      taskId: null,
      actorId: input.actorId,
      occurredAt: input.occurredAt,
    }],
  };
}

function assertCompletionTime(rollout: ManualMenuRollout, occurredAt: string): void {
  assertCanonicalTimestamp(occurredAt);
  const previousTimestamp = rollout.auditTrail.at(-1)?.occurredAt;
  if (previousTimestamp === undefined || occurredAt <= previousTimestamp) {
    fail("INVALID_MENU_ROLLOUT_TIMESTAMP");
  }
}

function completedTask(
  task: MenuRolloutTask,
  input: {
    readonly externalSku: string;
    readonly screenshotAssetId: string | null;
    readonly actorId: string;
    readonly occurredAt: string;
  },
): MenuRolloutTask {
  return {
    ...task,
    state: "completed",
    externalSku: input.externalSku,
    screenshotAssetId: input.screenshotAssetId,
    completedBy: input.actorId,
    completedAt: input.occurredAt,
  };
}

export function completeManualMenuRolloutTask(
  rollout: ManualMenuRollout,
  input: {
    readonly taskId: string;
    readonly externalSku: string;
    readonly screenshotAssetId: string | null;
    readonly authority: MenuRolloutAuthority;
    readonly actorId: string;
    readonly occurredAt: string;
  },
): ManualMenuRollout {
  if (input.authority === "automation") fail("MENU_ROLLOUT_CONFIRMATION_FORBIDDEN");
  assertIdentity(input.taskId);
  assertIdentity(input.externalSku);
  assertIdentity(input.actorId);
  if (input.screenshotAssetId !== null) assertIdentity(input.screenshotAssetId);
  assertCompletionTime(rollout, input.occurredAt);
  const task = rollout.tasks.find(({ taskId }) => taskId === input.taskId);
  if (task === undefined) fail("MENU_ROLLOUT_TASK_NOT_FOUND");
  if (task.state === "completed") fail("MENU_ROLLOUT_TASK_ALREADY_COMPLETED");
  return {
    ...rollout,
    tasks: rollout.tasks.map((candidate) => (
      candidate.taskId === task.taskId ? completedTask(candidate, input) : { ...candidate }
    )),
    auditTrail: [...rollout.auditTrail.map((event) => ({ ...event })), {
      action: "task_completed",
      taskId: task.taskId,
      actorId: input.actorId,
      occurredAt: input.occurredAt,
    }],
  };
}

export function summarizeManualMenuRollout(
  rollout: ManualMenuRollout,
): { readonly completed: number; readonly total: number } {
  return {
    completed: rollout.tasks.filter(({ state }) => state === "completed").length,
    total: rollout.tasks.length,
  };
}
