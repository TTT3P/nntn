import type { PublishedMenuSnapshot } from "./menuVersion.ts";

export type MenuOutputKind =
  | "customer_web"
  | "customer_print"
  | "pdf_export"
  | "share_image"
  | "qr_web"
  | "front_counter"
  | "manual_channel_rollout";

export type MenuOutputState = "ready_to_generate" | "requires_configuration" | "manual_action";

export type MenuOutputIssueCode =
  | "MISSING_PUBLIC_MENU_URL"
  | "MISSING_SHARE_IMAGE_TEMPLATE"
  | "MISSING_FRONT_COUNTER_TARGET"
  | "MISSING_CHANNEL_TARGETS";

export interface MenuOutputTarget {
  readonly targetId: string;
  readonly label: string;
}

export interface MenuOutputConfiguration {
  readonly publicMenuUrl: string | null;
  readonly shareImageTemplateId: string | null;
  readonly frontCounterTargetId: string | null;
  readonly channelTargets: readonly MenuOutputTarget[];
}

export interface MenuOutputManifestEntry {
  readonly kind: MenuOutputKind;
  readonly state: MenuOutputState;
  readonly issues: readonly MenuOutputIssueCode[];
  readonly targets: readonly MenuOutputTarget[];
}

export interface MenuOutputManifest {
  readonly menuVersionId: string;
  readonly versionNumber: number;
  readonly snapshotPublishedAt: string;
  readonly entries: readonly MenuOutputManifestEntry[];
}

function configured(value: string | null): boolean {
  return value !== null && value.trim() !== "";
}

function entry(
  kind: MenuOutputKind,
  state: MenuOutputState,
  issues: readonly MenuOutputIssueCode[] = [],
  targets: readonly MenuOutputTarget[] = [],
): MenuOutputManifestEntry {
  return { kind, state, issues: [...issues], targets: targets.map((target) => ({ ...target })) };
}

export function buildMenuOutputManifest(
  snapshot: PublishedMenuSnapshot,
  configuration: MenuOutputConfiguration,
): MenuOutputManifest {
  const entries: MenuOutputManifestEntry[] = [
    entry("customer_web", "ready_to_generate"),
    entry("customer_print", "ready_to_generate"),
    entry("pdf_export", "manual_action"),
    configured(configuration.shareImageTemplateId)
      ? entry("share_image", "ready_to_generate")
      : entry("share_image", "requires_configuration", ["MISSING_SHARE_IMAGE_TEMPLATE"]),
    configured(configuration.publicMenuUrl)
      ? entry("qr_web", "ready_to_generate")
      : entry("qr_web", "requires_configuration", ["MISSING_PUBLIC_MENU_URL"]),
    configured(configuration.frontCounterTargetId)
      ? entry("front_counter", "manual_action")
      : entry("front_counter", "requires_configuration", ["MISSING_FRONT_COUNTER_TARGET"]),
    configuration.channelTargets.length > 0
      ? entry("manual_channel_rollout", "manual_action", [], configuration.channelTargets)
      : entry("manual_channel_rollout", "requires_configuration", ["MISSING_CHANNEL_TARGETS"]),
  ];

  return {
    menuVersionId: snapshot.menuVersionId,
    versionNumber: snapshot.versionNumber,
    snapshotPublishedAt: snapshot.publishedAt,
    entries,
  };
}
