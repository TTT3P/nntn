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
      memberId: "member-tine",
      authUserId: "018f3f98-1111-7222-8333-123456789abc",
      role: "owner",
      status: "active",
      displayName: "TINE",
    }],
    branches: [{
      branchId: "branch-glass",
      branchCode: "glass",
      status: "active",
      displayName: "Glass Bangna",
    }],
    channels: [{
      channelId: "channel-front-counter",
      channelCode: "front-counter",
      status: "active",
      displayName: "หน้าร้าน",
    }],
  } satisfies CommercialFoundationSnapshot;
}

describe("commercial foundation contract", () => {
  test("parses trusted owner, Branch and Channel identities without sharing caller objects", () => {
    const input = makeSnapshot();
    const parsed = parseCommercialFoundationSnapshot(input);

    input.members[0]!.displayName = "mutated";
    input.branches[0]!.displayName = "mutated";

    expect(parsed).toEqual(makeSnapshot());
    expect(evaluateCommercialFoundationReadiness(parsed)).toEqual({ ready: true, issues: [] });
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
    ["unsupported privileged role", {
      ...makeSnapshot(),
      members: [{ ...makeSnapshot().members[0], role: "operator" }],
    }],
  ])("rejects %s", (_label, value) => {
    expect(() => parseCommercialFoundationSnapshot(value)).toThrow(CommercialFoundationError);
  });

  test.each([
    ["member ID", {
      ...makeSnapshot(),
      members: [...makeSnapshot().members, {
        ...makeSnapshot().members[0],
        authUserId: "018f3f98-1111-7222-8333-123456789abd",
      }],
    }],
    ["auth user ID", {
      ...makeSnapshot(),
      members: [...makeSnapshot().members, {
        ...makeSnapshot().members[0],
        memberId: "member-second",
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
      members: [{ ...makeSnapshot().members[0], status: "inactive" }],
      branches: [],
      channels: [{ ...makeSnapshot().channels[0], status: "inactive" }],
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
