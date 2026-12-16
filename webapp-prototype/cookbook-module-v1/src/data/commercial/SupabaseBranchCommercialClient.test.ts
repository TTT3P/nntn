import { describe, expect, test, vi } from "vitest";
import type {
  CommercialTable,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";
import {
  SupabaseBranchCommercialClient,
  SupabaseBranchCommercialError,
} from "./SupabaseBranchCommercialClient.ts";

const assignmentId = "018f3f98-1111-7222-8333-123456789abc";
const configurationId = "018f3f98-2222-7333-8444-123456789abc";
const branchId = "018f3f98-3333-7444-8555-123456789abc";
const channelId = "018f3f98-4444-7555-8666-123456789abc";
const salesItemId = "018f3f98-5555-7666-8777-123456789abc";
const actorId = "018f3f98-6666-7777-8888-123456789abc";
const createdAt = "2026-08-18T10:00:00.000+00:00";
const approvedAt = "2026-08-18T10:00:01.000+00:00";
const effectiveFrom = "2026-09-01T00:00:00.000+00:00";
const adjustments = [{
  adjustmentId: "grab-fee",
  label: "ค่าธรรมเนียม Grab",
  kind: "percent_of_sales",
  valueText: "25",
}] as const;
const overhead = { kind: "percent_of_sales", percentText: "5" } as const;

function data(): Partial<Record<CommercialTable, unknown>> {
  return {
    branch_menu_assignment: [{
      id: assignmentId,
      branch_id: branchId,
      effective_from: effectiveFrom,
      state: "draft",
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
    }],
    branch_menu_assignment_item: [{ assignment_id: assignmentId, sales_item_id: salesItemId }],
    branch_menu_assignment_audit: [{
      id: 1,
      assignment_id: assignmentId,
      action: "created",
      actor: actorId,
      authority: "automation",
      at: createdAt,
      revision: 1,
      detail: {
        branch_id: branchId,
        effective_from: effectiveFrom,
        sales_item_ids: [salesItemId],
        state: "draft",
      },
    }],
    branch_commercial_configuration: [{
      id: configurationId,
      assignment_id: assignmentId,
      branch_id: branchId,
      channel_id: channelId,
      effective_from: effectiveFrom,
      channel_adjustments: adjustments,
      overhead_scenario: overhead,
      state: "draft",
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
    }],
    branch_commercial_configuration_audit: [{
      id: 1,
      configuration_id: configurationId,
      action: "created",
      actor: actorId,
      authority: "automation",
      at: createdAt,
      revision: 1,
      detail: {
        assignment_id: assignmentId,
        branch_id: branchId,
        channel_id: channelId,
        effective_from: effectiveFrom,
        channel_adjustments: adjustments,
        overhead_scenario: overhead,
        state: "draft",
      },
    }],
  };
}

function transport(overrides: Partial<SupabaseCommercialTransport> = {}): SupabaseCommercialTransport {
  const records = data();
  return {
    select: vi.fn(async (table: CommercialTable) => ({ data: records[table] ?? [], error: null })),
    rpc: vi.fn(async () => ({ data: assignmentId, error: null })),
    ...overrides,
  };
}

describe("SupabaseBranchCommercialClient", () => {
  test("loads strict assignment and configuration histories", async () => {
    const gateway = transport();
    const snapshot = await new SupabaseBranchCommercialClient(gateway).load();

    expect(snapshot.assignments).toEqual([expect.objectContaining({
      assignmentId,
      branchId,
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: [salesItemId],
      revision: 1,
      createdAt: "2026-08-18T10:00:00.000Z",
    })]);
    expect(snapshot.configurations).toEqual([expect.objectContaining({
      configurationId,
      assignmentId,
      branchId,
      channelId,
      revision: 1,
    })]);
    expect(gateway.select).toHaveBeenCalledTimes(5);
  });

  test("maps assignment creation without client actor, authority or timestamp", async () => {
    const gateway = transport();
    await new SupabaseBranchCommercialClient(gateway).execute({
      kind: "create_assignment",
      branchId,
      effectiveFrom: "2026-09-01T00:00:00.000Z",
      salesItemIds: [salesItemId],
    });

    expect(gateway.rpc).toHaveBeenCalledWith("rpc_branch_menu_assignment_create", {
      p_branch_id: branchId,
      p_effective_from: "2026-09-01T00:00:00.000Z",
      p_sales_item_ids: [salesItemId],
    });
    expect(JSON.stringify(vi.mocked(gateway.rpc).mock.calls[0])).not.toMatch(/actor|authority|occurred/i);
  });

  test("maps configuration replacement with optimistic revision", async () => {
    const gateway = transport();
    await new SupabaseBranchCommercialClient(gateway).execute({
      kind: "replace_configuration_draft",
      configurationId,
      expectedRevision: 2,
      effectiveFrom: "2026-10-01T00:00:00.000Z",
      channelAdjustments: adjustments,
      overheadScenario: overhead,
    });
    expect(gateway.rpc).toHaveBeenCalledWith(
      "rpc_branch_commercial_configuration_replace_draft",
      {
        p_id: configurationId,
        p_expected_revision: 2,
        p_effective_from: "2026-10-01T00:00:00.000Z",
        p_channel_adjustments: adjustments,
        p_overhead_scenario: overhead,
      },
    );
  });

  test("fails closed on malformed audit history", async () => {
    const records = data();
    const audits = records.branch_menu_assignment_audit as Record<string, unknown>[];
    audits[0]!.authority = "operator";
    const gateway = transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: records[table] ?? [], error: null })),
    });
    await expect(new SupabaseBranchCommercialClient(gateway).load())
      .rejects.toEqual(new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_INVALID_RESPONSE"));
  });

  test("rejects an approval audit that changes assignment business facts", async () => {
    const records = data();
    const assignment = (records.branch_menu_assignment as Record<string, unknown>[])[0]!;
    assignment.state = "approved";
    assignment.revision = 2;
    assignment.updated_at = approvedAt;
    (records.branch_menu_assignment_audit as Record<string, unknown>[]).push({
      id: 2,
      assignment_id: assignmentId,
      action: "approved",
      actor: actorId,
      authority: "owner",
      at: approvedAt,
      revision: 2,
      detail: {
        branch_id: branchId,
        effective_from: effectiveFrom,
        sales_item_ids: ["018f3f98-7777-7888-8999-123456789abc"],
        state: "approved",
      },
    });
    const gateway = transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: records[table] ?? [], error: null })),
    });

    await expect(new SupabaseBranchCommercialClient(gateway).load())
      .rejects.toEqual(new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_INVALID_RESPONSE"));
  });

  test("rejects an approval audit that changes configuration business facts", async () => {
    const records = data();
    const configuration = (records.branch_commercial_configuration as Record<string, unknown>[])[0]!;
    configuration.state = "approved";
    configuration.revision = 2;
    configuration.updated_at = approvedAt;
    (records.branch_commercial_configuration_audit as Record<string, unknown>[]).push({
      id: 2,
      configuration_id: configurationId,
      action: "approved",
      actor: actorId,
      authority: "owner",
      at: approvedAt,
      revision: 2,
      detail: {
        assignment_id: assignmentId,
        branch_id: branchId,
        channel_id: channelId,
        effective_from: effectiveFrom,
        channel_adjustments: adjustments,
        overhead_scenario: { kind: "fixed_per_item", amountThbText: "99" },
        state: "approved",
      },
    });
    const gateway = transport({
      select: vi.fn(async (table: CommercialTable) => ({ data: records[table] ?? [], error: null })),
    });

    await expect(new SupabaseBranchCommercialClient(gateway).load())
      .rejects.toEqual(new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_INVALID_RESPONSE"));
  });

  test("maps exact P0001 conflicts and sanitizes unknown errors", async () => {
    const conflict = transport({
      rpc: vi.fn(async () => ({ data: null, error: {
        code: "P0001",
        message: "cookbook_commercial: branch commercial revision conflict or missing",
      } })),
    });
    await expect(new SupabaseBranchCommercialClient(conflict).execute({
      kind: "approve_assignment",
      assignmentId,
      expectedRevision: 1,
    })).rejects.toEqual(new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_REVISION_CONFLICT"));

    const unknown = transport({ rpc: vi.fn(async () => ({
      data: null,
      error: { code: "XX000", message: "private database detail" },
    })) });
    await expect(new SupabaseBranchCommercialClient(unknown).execute({
      kind: "approve_assignment",
      assignmentId,
      expectedRevision: 1,
    })).rejects.toEqual(new SupabaseBranchCommercialError("BRANCH_COMMERCIAL_REQUEST_FAILED"));
  });
});
