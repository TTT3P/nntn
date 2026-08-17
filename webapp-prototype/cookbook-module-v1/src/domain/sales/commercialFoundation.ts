export type CommercialFoundationStatus = "active" | "inactive";
export type CommercialMemberRole = "owner";

export interface TrustedCommercialMember {
  readonly memberId: string;
  readonly authUserId: string;
  readonly role: CommercialMemberRole;
  readonly status: CommercialFoundationStatus;
  readonly displayName: string;
}

export interface CommercialBranch {
  readonly branchId: string;
  readonly branchCode: string;
  readonly status: CommercialFoundationStatus;
  readonly displayName: string;
}

export interface CommercialChannel {
  readonly channelId: string;
  readonly channelCode: string;
  readonly status: CommercialFoundationStatus;
  readonly displayName: string;
}

export interface CommercialFoundationSnapshot {
  readonly schemaVersion: "1.0.0";
  readonly members: readonly TrustedCommercialMember[];
  readonly branches: readonly CommercialBranch[];
  readonly channels: readonly CommercialChannel[];
}

export interface CommercialFoundationReader {
  load(): Promise<CommercialFoundationSnapshot>;
}

export type CommercialFoundationIssueCode =
  | "MISSING_ACTIVE_OWNER"
  | "MISSING_ACTIVE_BRANCH"
  | "MISSING_ACTIVE_CHANNEL";

export interface CommercialFoundationIssue {
  readonly code: CommercialFoundationIssueCode;
}

export interface CommercialFoundationReadiness {
  readonly ready: boolean;
  readonly issues: readonly CommercialFoundationIssue[];
}

export class CommercialFoundationError extends Error {
  readonly code = "INVALID_COMMERCIAL_FOUNDATION";

  constructor() {
    super("INVALID_COMMERCIAL_FOUNDATION");
    this.name = "CommercialFoundationError";
  }
}

function invalid(): never {
  throw new CommercialFoundationError();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(record: Record<string, unknown>, expectedKeys: readonly string[]): void {
  const actual = Object.keys(record).sort();
  const expected = [...expectedKeys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    invalid();
  }
}

function containsControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint <= 0x1f || codePoint === 0x7f) return true;
  }
  return false;
}

function exactString(value: unknown, maximumLength: number): string {
  if (
    typeof value !== "string"
    || value.length === 0
    || value.length > maximumLength
    || value.trim() !== value
    || containsControlCharacter(value)
  ) invalid();
  return value;
}

function stableIdentifier(value: unknown): string {
  const identifier = exactString(value, 64);
  if (!/^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/u.test(identifier)) invalid();
  return identifier;
}

function canonicalAuthUserId(value: unknown): string {
  const authUserId = exactString(value, 36);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(authUserId)
    || authUserId === "00000000-0000-0000-0000-000000000000"
  ) invalid();
  return authUserId;
}

function status(value: unknown): CommercialFoundationStatus {
  if (value !== "active" && value !== "inactive") invalid();
  return value;
}

function parseMember(value: unknown): TrustedCommercialMember {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["memberId", "authUserId", "role", "status", "displayName"]);
  if (value.role !== "owner") invalid();
  return {
    memberId: stableIdentifier(value.memberId),
    authUserId: canonicalAuthUserId(value.authUserId),
    role: "owner",
    status: status(value.status),
    displayName: exactString(value.displayName, 160),
  };
}

function parseBranch(value: unknown): CommercialBranch {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["branchId", "branchCode", "status", "displayName"]);
  return {
    branchId: stableIdentifier(value.branchId),
    branchCode: stableIdentifier(value.branchCode),
    status: status(value.status),
    displayName: exactString(value.displayName, 160),
  };
}

function parseChannel(value: unknown): CommercialChannel {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["channelId", "channelCode", "status", "displayName"]);
  return {
    channelId: stableIdentifier(value.channelId),
    channelCode: stableIdentifier(value.channelCode),
    status: status(value.status),
    displayName: exactString(value.displayName, 160),
  };
}

function parsedArray<T>(value: unknown, parser: (entry: unknown) => T): readonly T[] {
  if (!Array.isArray(value)) invalid();
  return value.map(parser);
}

function requireUnique(values: readonly string[]): void {
  if (new Set(values).size !== values.length) invalid();
}

export function parseCommercialFoundationSnapshot(value: unknown): CommercialFoundationSnapshot {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["schemaVersion", "members", "branches", "channels"]);
  if (value.schemaVersion !== "1.0.0") invalid();

  const members = parsedArray(value.members, parseMember);
  const branches = parsedArray(value.branches, parseBranch);
  const channels = parsedArray(value.channels, parseChannel);

  requireUnique(members.map(({ memberId }) => memberId));
  requireUnique(members.map(({ authUserId }) => authUserId));
  requireUnique(branches.map(({ branchId }) => branchId));
  requireUnique(branches.map(({ branchCode }) => branchCode));
  requireUnique(channels.map(({ channelId }) => channelId));
  requireUnique(channels.map(({ channelCode }) => channelCode));

  return structuredClone({
    schemaVersion: "1.0.0",
    members,
    branches,
    channels,
  });
}

export function evaluateCommercialFoundationReadiness(
  snapshot: CommercialFoundationSnapshot,
): CommercialFoundationReadiness {
  const parsed = parseCommercialFoundationSnapshot(snapshot);
  const issues: CommercialFoundationIssue[] = [];
  if (!parsed.members.some(({ role, status: memberStatus }) => (
    role === "owner" && memberStatus === "active"
  ))) issues.push({ code: "MISSING_ACTIVE_OWNER" });
  if (!parsed.branches.some(({ status: branchStatus }) => branchStatus === "active")) {
    issues.push({ code: "MISSING_ACTIVE_BRANCH" });
  }
  if (!parsed.channels.some(({ status: channelStatus }) => channelStatus === "active")) {
    issues.push({ code: "MISSING_ACTIVE_CHANNEL" });
  }
  return { ready: issues.length === 0, issues };
}
