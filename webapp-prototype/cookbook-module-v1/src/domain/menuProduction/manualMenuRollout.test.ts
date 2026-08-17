import { describe, expect, test } from "vitest";
import type { PublishedMenuSnapshot } from "./menuVersion.ts";
import {
  completeManualMenuRolloutTask,
  createManualMenuRollout,
  summarizeManualMenuRollout,
  MenuRolloutError,
  type MenuRolloutAuthority,
  type MenuRolloutTarget,
} from "./manualMenuRollout.ts";

function publishedSnapshot(): PublishedMenuSnapshot {
  return {
    menuVersionId: "menu-version-001",
    versionNumber: 3,
    state: "published",
    title: "เมนูลูกค้า",
    layoutTemplateId: "customer-a4-v1",
    effectiveAt: "2026-08-17T04:00:00.000Z",
    publishedAt: "2026-08-17T04:00:00.000Z",
    items: [],
  };
}

function targets(): readonly MenuRolloutTarget[] {
  return [
    {
      targetId: "glass-grab",
      branchId: "branch-glass",
      channelId: "grab",
      label: "Glass · Grab",
    },
    {
      targetId: "glass-foodstory",
      branchId: "branch-glass",
      channelId: "foodstory",
      label: "Glass · FoodStory",
    },
  ];
}

function rollout() {
  return createManualMenuRollout(publishedSnapshot(), {
    rolloutId: "rollout-001",
    targets: targets(),
    actorId: "owner-tine",
    occurredAt: "2026-08-17T05:00:00.000Z",
  });
}

describe("manual menu rollout", () => {
  test("creates explicit branch-channel tasks from a frozen publication without retaining menu content", () => {
    const sourceTargets = targets().map((target) => ({ ...target }));
    const result = createManualMenuRollout(publishedSnapshot(), {
      rolloutId: "rollout-001",
      targets: sourceTargets,
      actorId: "owner-tine",
      occurredAt: "2026-08-17T05:00:00.000Z",
    });

    sourceTargets[0]!.label = "mutated outside";

    expect(result).toMatchObject({
      rolloutId: "rollout-001",
      menuVersionId: "menu-version-001",
      versionNumber: 3,
      snapshotPublishedAt: "2026-08-17T04:00:00.000Z",
    });
    expect(result.tasks).toEqual([
      expect.objectContaining({
        taskId: "rollout-001:glass-grab",
        branchId: "branch-glass",
        channelId: "grab",
        label: "Glass · Grab",
        state: "pending",
      }),
      expect.objectContaining({ taskId: "rollout-001:glass-foodstory" }),
    ]);
    expect(JSON.stringify(result)).not.toMatch(/customerName|customerPrice|recipeRevision|priceSet/u);
    expect(summarizeManualMenuRollout(result)).toEqual({ completed: 0, total: 2 });
  });

  test.each([
    ["owner", "owner-tine"],
    ["operator", "operator-glass"],
  ] as const)("allows %s authority to complete one task with retained evidence", (authority, actorId) => {
    const before = rollout();
    const result = completeManualMenuRolloutTask(before, {
      taskId: "rollout-001:glass-grab",
      externalSku: "GRAB-123",
      screenshotAssetId: "asset-rollout-001",
      authority,
      actorId,
      occurredAt: "2026-08-17T06:00:00.000Z",
    });

    expect(before.tasks[0]?.state).toBe("pending");
    expect(result.tasks[0]).toMatchObject({
      state: "completed",
      externalSku: "GRAB-123",
      screenshotAssetId: "asset-rollout-001",
      completedBy: actorId,
      completedAt: "2026-08-17T06:00:00.000Z",
    });
    expect(result.tasks[1]?.state).toBe("pending");
    expect(result.auditTrail.at(-1)).toEqual({
      action: "task_completed",
      taskId: "rollout-001:glass-grab",
      actorId,
      occurredAt: "2026-08-17T06:00:00.000Z",
    });
    expect(summarizeManualMenuRollout(result)).toEqual({ completed: 1, total: 2 });
  });

  test.each([
    { targetId: "", branchId: "branch", channelId: "grab", label: "Grab" },
    { targetId: "target", branchId: "", channelId: "grab", label: "Grab" },
    { targetId: "target", branchId: "branch", channelId: "", label: "Grab" },
    { targetId: "target", branchId: "branch", channelId: "grab", label: "" },
  ])("rejects incomplete rollout targets", (invalidTarget) => {
    expect(() => createManualMenuRollout(publishedSnapshot(), {
      rolloutId: "rollout-001",
      targets: [invalidTarget],
      actorId: "owner-tine",
      occurredAt: "2026-08-17T05:00:00.000Z",
    })).toThrowError("INVALID_MENU_ROLLOUT_INPUT");
  });

  test("rejects duplicate target ids and duplicate branch-channel pairs", () => {
    const duplicateId = [targets()[0]!, { ...targets()[1]!, targetId: "glass-grab" }];
    const duplicatePair = [targets()[0]!, { ...targets()[1]!, branchId: "branch-glass", channelId: "grab" }];

    for (const duplicateTargets of [duplicateId, duplicatePair]) {
      expect(() => createManualMenuRollout(publishedSnapshot(), {
        rolloutId: "rollout-001",
        targets: duplicateTargets,
        actorId: "owner-tine",
        occurredAt: "2026-08-17T05:00:00.000Z",
      })).toThrowError("DUPLICATE_MENU_ROLLOUT_TARGET");
    }
  });

  test.each([
    "2026-08-17T04:00:00.000Z",
    "2026-08-17T03:59:59.999Z",
  ])("rejects rollout creation at or before publication (%s)", (occurredAt) => {
    expect(() => createManualMenuRollout(publishedSnapshot(), {
      rolloutId: "rollout-001",
      targets: targets(),
      actorId: "owner-tine",
      occurredAt,
    })).toThrowError("INVALID_MENU_ROLLOUT_TIMESTAMP");
  });

  test.each([
    ["automation", "automation-agent", "GRAB-123", "2026-08-17T06:00:00.000Z", "MENU_ROLLOUT_CONFIRMATION_FORBIDDEN"],
    ["owner", "owner-tine", "", "2026-08-17T06:00:00.000Z", "INVALID_MENU_ROLLOUT_INPUT"],
    ["owner", "owner-tine", "GRAB-123", "2026-08-17T05:00:00.000Z", "INVALID_MENU_ROLLOUT_TIMESTAMP"],
  ] as const)(
    "fails closed for invalid completion evidence",
    (authority, actorId, externalSku, occurredAt, expectedCode) => {
      expect(() => completeManualMenuRolloutTask(rollout(), {
        taskId: "rollout-001:glass-grab",
        externalSku,
        screenshotAssetId: null,
        authority: authority as MenuRolloutAuthority,
        actorId,
        occurredAt,
      })).toThrowError(expectedCode);
    },
  );

  test("rejects unknown and already-completed tasks", () => {
    expect(() => completeManualMenuRolloutTask(rollout(), {
      taskId: "missing-task",
      externalSku: "SKU-1",
      screenshotAssetId: null,
      authority: "owner",
      actorId: "owner-tine",
      occurredAt: "2026-08-17T06:00:00.000Z",
    })).toThrowError(MenuRolloutError);

    const completed = completeManualMenuRolloutTask(rollout(), {
      taskId: "rollout-001:glass-grab",
      externalSku: "SKU-1",
      screenshotAssetId: null,
      authority: "owner",
      actorId: "owner-tine",
      occurredAt: "2026-08-17T06:00:00.000Z",
    });
    expect(() => completeManualMenuRolloutTask(completed, {
      taskId: "rollout-001:glass-grab",
      externalSku: "SKU-2",
      screenshotAssetId: null,
      authority: "owner",
      actorId: "owner-tine",
      occurredAt: "2026-08-17T07:00:00.000Z",
    })).toThrowError("MENU_ROLLOUT_TASK_ALREADY_COMPLETED");
  });
});
