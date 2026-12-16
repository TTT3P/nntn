export type CommercialMemberRole = "owner" | "automation";

export interface TrustedCommercialMember {
  readonly authUserId: string;
  readonly role: CommercialMemberRole;
  readonly createdAt: string;
}

export interface CommercialBranch {
  readonly branchId: string;
  readonly branchCode: string;
  readonly displayName: string;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CommercialChannel {
  readonly channelId: string;
  readonly channelCode: string;
  readonly displayName: string;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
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

function canonicalUuid(value: unknown): string {
  const uuid = exactString(value, 36);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(uuid)
    || uuid === "00000000-0000-0000-0000-000000000000"
  ) invalid();
  return uuid;
}

function commercialCode(value: unknown): string {
  const code = exactString(value, 64);
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?$/u.test(code)) invalid();
  return code;
}

function positiveRevision(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) invalid();
  return value as number;
}

function canonicalTimestamp(value: unknown): string {
  const timestamp = exactString(value, 24);
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== timestamp) invalid();
  return timestamp;
}

function parseMember(value: unknown): TrustedCommercialMember {
  if (!isRecord(value)) invalid();
  exactKeys(value, ["authUserId", "role", "createdAt"]);
  if (value.role !== "owner" && value.role !== "automation") invalid();
  return {
    authUserId: canonicalUuid(value.authUserId),
    role: value.role,
    createdAt: canonicalTimestamp(value.createdAt),
  };
}

function parseBranch(value: unknown): CommercialBranch {
  if (!isRecord(value)) invalid();
  exactKeys(value, [
    "branchId", "branchCode", "displayName", "revision", "createdAt", "updatedAt",
  ]);
  const branch = {
    branchId: canonicalUuid(value.branchId),
    branchCode: commercialCode(value.branchCode),
    displayName: exactString(value.displayName, 160),
    revision: positiveRevision(value.revision),
    createdAt: canonicalTimestamp(value.createdAt),
    updatedAt: canonicalTimestamp(value.updatedAt),
  };
  if (branch.updatedAt < branch.createdAt) invalid();
  return branch;
}

function parseChannel(value: unknown): CommercialChannel {
  if (!isRecord(value)) invalid();
  exactKeys(value, [
    "channelId", "channelCode", "displayName", "revision", "createdAt", "updatedAt",
  ]);
  const channel = {
    channelId: canonicalUuid(value.channelId),
    channelCode: commercialCode(value.channelCode),
    displayName: exactString(value.displayName, 160),
    revision: positiveRevision(value.revision),
    createdAt: canonicalTimestamp(value.createdAt),
    updatedAt: canonicalTimestamp(value.updatedAt),
  };
  if (channel.updatedAt < channel.createdAt) invalid();
  return channel;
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
  if (!parsed.members.some(({ role }) => role === "owner")) {
    issues.push({ code: "MISSING_ACTIVE_OWNER" });
  }
  if (parsed.branches.length === 0) {
    issues.push({ code: "MISSING_ACTIVE_BRANCH" });
  }
  if (parsed.channels.length === 0) {
    issues.push({ code: "MISSING_ACTIVE_CHANNEL" });
  }
  return { ready: issues.length === 0, issues };
}
