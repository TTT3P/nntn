import { describe, expect, test } from "vitest";
import {
  CommercialFoundationError,
  evaluateCommercialFoundationReadiness,
  parseCommercialFoundationSnapshot,
  type CommercialFoundationSnapshot,
} from "./commercialFoundation.ts";

function makeSnapshot() {
  return {
    schemaVersion: "1.0.0",
    members: [{
      authUserId: "018f3f98-1111-7222-8333-123456789abc",
      role: "owner",
      createdAt: "2026-08-18T01:00:00.000Z",
    }],
    branches: [{
      branchId: "018f3f98-2222-7333-8444-123456789abc",
      branchCode: "GLASS",
      displayName: "Glass Bangna",
      revision: 1,
      createdAt: "2026-08-18T01:01:00.000Z",
      updatedAt: "2026-08-18T01:01:00.000Z",
    }],
    channels: [{
      channelId: "018f3f98-3333-7444-8555-123456789abc",
      channelCode: "FRONT_COUNTER",
      displayName: "หน้าร้าน",
      revision: 1,
      createdAt: "2026-08-18T01:02:00.000Z",
      updatedAt: "2026-08-18T01:02:00.000Z",
    }],
  } satisfies CommercialFoundationSnapshot;
}

describe("commercial foundation contract", () => {
  test("parses trusted owner, Branch and Channel identities without sharing caller objects", () => {
    const input = makeSnapshot();
    const parsed = parseCommercialFoundationSnapshot(input);

    input.branches[0]!.displayName = "mutated";

    expect(parsed).toEqual(makeSnapshot());
    expect(evaluateCommercialFoundationReadiness(parsed)).toEqual({ ready: true, issues: [] });
  });

  test("accepts a trusted automation member without treating it as an owner", () => {
    const automationOnly = parseCommercialFoundationSnapshot({
      ...makeSnapshot(),
      members: [{
        authUserId: "018f3f98-5555-7666-8777-123456789abc",
        role: "automation",
        createdAt: "2026-08-18T01:00:00.001Z",
      }],
    });

    expect(automationOnly.members[0]?.role).toBe("automation");
    expect(evaluateCommercialFoundationReadiness(automationOnly)).toEqual({
      ready: false,
      issues: [{ code: "MISSING_ACTIVE_OWNER" }],
    });
  });

  test.each([
    ["unknown top-level key", { ...makeSnapshot(), extra: true }],
    ["unknown member key", {
      ...makeSnapshot(),
      members: [{ ...makeSnapshot().members[0], email: "owner@example.com" }],
    }],
    ["non-canonical auth UUID", {
      ...makeSnapshot(),
      members: [{ ...makeSnapshot().members[0], authUserId: "018F3F98-1111-7222-8333-123456789ABC" }],
    }],
    ["nil auth UUID", {
      ...makeSnapshot(),
      members: [{ ...makeSnapshot().members[0], authUserId: "00000000-0000-0000-0000-000000000000" }],
    }],
    ["display label used as identifier", {
      ...makeSnapshot(),
      branches: [{ ...makeSnapshot().branches[0], branchId: "Glass Bangna" }],
    }],
    ["non-canonical timestamp", {
      ...makeSnapshot(),
      branches: [{ ...makeSnapshot().branches[0], updatedAt: "2026-08-18 01:01:00Z" }],
    }],
    ["non-positive revision", {
      ...makeSnapshot(),
      channels: [{ ...makeSnapshot().channels[0], revision: 0 }],
    }],
    ["unsupported privileged role", {
      ...makeSnapshot(),
      members: [{ ...makeSnapshot().members[0], role: "operator" }],
    }],
  ])("rejects %s", (_label, value) => {
    expect(() => parseCommercialFoundationSnapshot(value)).toThrow(CommercialFoundationError);
  });

  test.each([
    ["auth user ID", {
      ...makeSnapshot(),
      members: [...makeSnapshot().members, {
        ...makeSnapshot().members[0],
      }],
    }],
    ["Branch code", {
      ...makeSnapshot(),
      branches: [...makeSnapshot().branches, {
        ...makeSnapshot().branches[0],
        branchId: "branch-glass-second",
      }],
    }],
    ["Channel ID", {
      ...makeSnapshot(),
      channels: [...makeSnapshot().channels, {
        ...makeSnapshot().channels[0],
        channelCode: "delivery",
      }],
    }],
  ])("rejects duplicate %s", (_label, value) => {
    expect(() => parseCommercialFoundationSnapshot(value)).toThrow(CommercialFoundationError);
  });

  test("reports exact missing active foundation identities without inventing defaults", () => {
    const snapshot = parseCommercialFoundationSnapshot({
      schemaVersion: "1.0.0",
      members: [],
      branches: [],
      channels: [],
    });

    expect(evaluateCommercialFoundationReadiness(snapshot)).toEqual({
      ready: false,
      issues: [
        { code: "MISSING_ACTIVE_OWNER" },
        { code: "MISSING_ACTIVE_BRANCH" },
        { code: "MISSING_ACTIVE_CHANNEL" },
      ],
    });
  });
});
