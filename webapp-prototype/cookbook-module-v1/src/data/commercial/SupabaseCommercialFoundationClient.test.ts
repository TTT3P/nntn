import { describe, expect, test, vi } from "vitest";
import {
  SupabaseCommercialFoundationClient,
  SupabaseCommercialFoundationError,
  type SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";

const ownerId = "018f3f98-1111-7222-8333-123456789abc";
const branchId = "018f3f98-2222-7333-8444-123456789abc";
const channelId = "018f3f98-3333-7444-8555-123456789abc";
const databaseCreatedAt = "2026-08-18T01:00:00.123456+00:00";
const createdAt = "2026-08-18T01:00:00.123Z";

function successfulTransport(): SupabaseCommercialTransport {
  return {
    select: vi.fn(async (table) => ({
      data: table === "membership" ? [{
        user_id: ownerId,
        role: "owner",
        created_at: databaseCreatedAt,
      }] : table === "branch" ? [{
        id: branchId,
        code: "MAIN",
        name: "สาขาหลัก",
        revision: 1,
        created_at: databaseCreatedAt,
        updated_at: databaseCreatedAt,
      }] : [{
        id: channelId,
        code: "FRONT_COUNTER",
        name: "หน้าร้าน",
        revision: 2,
        created_at: databaseCreatedAt,
        updated_at: "2026-08-18T02:00:00.987654+00:00",
      }],
      error: null,
    })),
    rpc: vi.fn(async (functionName) => ({
      data: functionName === "rpc_branch_upsert" ? branchId : channelId,
      error: null,
    })),
  };
}

describe("SupabaseCommercialFoundationClient", () => {
  test("loads exact owner, Branch and Channel rows through allowlisted schema reads", async () => {
    const transport = successfulTransport();
    const client = new SupabaseCommercialFoundationClient(transport);

    await expect(client.load()).resolves.toEqual({
      schemaVersion: "1.0.0",
      members: [{ authUserId: ownerId, role: "owner", createdAt }],
      branches: [{
        branchId,
        branchCode: "MAIN",
        displayName: "สาขาหลัก",
        revision: 1,
        createdAt,
        updatedAt: createdAt,
      }],
      channels: [{
        channelId,
        channelCode: "FRONT_COUNTER",
        displayName: "หน้าร้าน",
        revision: 2,
        createdAt,
        updatedAt: "2026-08-18T02:00:00.987Z",
      }],
    });
    expect(transport.select).toHaveBeenNthCalledWith(1, "membership", "user_id,role,created_at");
    expect(transport.select).toHaveBeenNthCalledWith(2, "branch", "id,code,name,revision,created_at,updated_at");
    expect(transport.select).toHaveBeenNthCalledWith(3, "channel", "id,code,name,revision,created_at,updated_at");
  });

  test("loads the trusted automation role added by the Sales Catalog authority contract", async () => {
    const transport = successfulTransport();
    vi.mocked(transport.select).mockResolvedValueOnce({
      data: [{
        user_id: "018f3f98-5555-7666-8777-123456789abc",
        role: "automation",
        created_at: databaseCreatedAt,
      }],
      error: null,
    });

    await expect(new SupabaseCommercialFoundationClient(transport).load()).resolves.toMatchObject({
      members: [{
        authUserId: "018f3f98-5555-7666-8777-123456789abc",
        role: "automation",
      }],
    });
  });

  test("creates and updates only through the exact revision-aware RPC arguments", async () => {
    const transport = successfulTransport();
    const client = new SupabaseCommercialFoundationClient(transport);

    await expect(client.upsertBranch({
      branchId: null,
      branchCode: "TESTBR",
      displayName: "Test Branch",
      expectedRevision: null,
    })).resolves.toBe(branchId);
    await expect(client.upsertChannel({
      channelId,
      channelCode: "TESTCH",
      displayName: "Test Channel",
      expectedRevision: 2,
    })).resolves.toBe(channelId);

    expect(transport.rpc).toHaveBeenNthCalledWith(1, "rpc_branch_upsert", {
      p_id: null,
      p_code: "TESTBR",
      p_name: "Test Branch",
      p_expected_revision: null,
    });
    expect(transport.rpc).toHaveBeenNthCalledWith(2, "rpc_channel_upsert", {
      p_id: channelId,
      p_code: "TESTCH",
      p_name: "Test Channel",
      p_expected_revision: 2,
    });
    expect(JSON.stringify(vi.mocked(transport.rpc).mock.calls)).not.toMatch(/actor|occurred|timestamp/iu);
  });

  test.each([
    ["branch", "cookbook_commercial: revision conflict or missing branch"],
    ["channel", "cookbook_commercial: revision conflict or missing channel"],
  ] as const)("maps the exact %s revision conflict without retrying", async (kind, message) => {
    const transport = successfulTransport();
    vi.mocked(transport.rpc).mockResolvedValue({ data: null, error: { code: "P0001", message } });
    const client = new SupabaseCommercialFoundationClient(transport);

    const request = kind === "branch"
      ? client.upsertBranch({ branchId, branchCode: "MAIN", displayName: "Main", expectedRevision: 1 })
      : client.upsertChannel({ channelId, channelCode: "POS", displayName: "POS", expectedRevision: 1 });
    await expect(request).rejects.toMatchObject({ code: "COMMERCIAL_FOUNDATION_REVISION_CONFLICT" });
    expect(transport.rpc).toHaveBeenCalledOnce();
  });

  test("maps the exact owner denial to a sanitized authorization error", async () => {
    const transport = successfulTransport();
    vi.mocked(transport.rpc).mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "cookbook_commercial: not owner" },
    });

    const error = await new SupabaseCommercialFoundationClient(transport).upsertBranch({
      branchId: null,
      branchCode: "TESTBR",
      displayName: "Test Branch",
      expectedRevision: null,
    }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      name: "SupabaseCommercialFoundationError",
      code: "COMMERCIAL_FOUNDATION_FORBIDDEN",
    });
    expect(String(error)).not.toContain("cookbook_commercial");
  });

  test("rejects malformed rows and scalar RPC responses without exposing response contents", async () => {
    const malformedRows = successfulTransport();
    vi.mocked(malformedRows.select).mockResolvedValueOnce({
      data: [{ user_id: ownerId, role: "owner", created_at: databaseCreatedAt, email: "owner@example.com" }],
      error: null,
    });
    await expect(new SupabaseCommercialFoundationClient(malformedRows).load())
      .rejects.toMatchObject({ code: "COMMERCIAL_FOUNDATION_INVALID_RESPONSE" });

    const malformedRpc = successfulTransport();
    vi.mocked(malformedRpc.rpc).mockResolvedValue({ data: "private-response-body", error: null });
    const error = await new SupabaseCommercialFoundationClient(malformedRpc).upsertBranch({
      branchId: null,
      branchCode: "TESTBR",
      displayName: "Test Branch",
      expectedRevision: null,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SupabaseCommercialFoundationError);
    expect(error).toMatchObject({ code: "COMMERCIAL_FOUNDATION_INVALID_RESPONSE" });
    expect(String(error)).not.toContain("private-response-body");
  });

  test("fails before transport on invalid revision pairings and sanitizes network failures", async () => {
    const transport = successfulTransport();
    const client = new SupabaseCommercialFoundationClient(transport);
    await expect(client.upsertBranch({
      branchId: null,
      branchCode: "TESTBR",
      displayName: "Test Branch",
      expectedRevision: 1,
    })).rejects.toMatchObject({ code: "COMMERCIAL_FOUNDATION_INVALID_INPUT" });
    await expect(client.upsertBranch({
      branchId: null,
      branchCode: "TESTBR",
      displayName: "Test\nBranch",
      expectedRevision: null,
    })).rejects.toMatchObject({ code: "COMMERCIAL_FOUNDATION_INVALID_INPUT" });
    expect(transport.rpc).not.toHaveBeenCalled();

    vi.mocked(transport.select).mockRejectedValue(new Error("secret network path"));
    const error = await client.load().catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "COMMERCIAL_FOUNDATION_NETWORK_ERROR" });
    expect(String(error)).not.toContain("secret network path");
  });
});
