import type { CookbookRuntime } from "./cookbookRuntime.ts";

export type CookbookCapabilityId =
  | "recipe-management"
  | "food-cost"
  | "sales-catalog"
  | "menu-development"
  | "pricing"
  | "menu-production"
  | "branch-commercial";

export type CookbookCapabilityStatus =
  | "available"
  | "requires-integration"
  | "unavailable";

export interface CookbookCapability {
  readonly capabilityId: CookbookCapabilityId;
  readonly label: string;
  readonly status: CookbookCapabilityStatus;
  readonly detail: string;
}

const CAPABILITY_LABELS: Record<CookbookCapabilityId, string> = {
  "recipe-management": "จัดการสูตรและข้อมูลครัว",
  "food-cost": "ต้นทุนสูตร",
  "sales-catalog": "รายการขายกลาง",
  "menu-development": "พัฒนาเมนูและ Pilot",
  pricing: "ตั้งราคาขาย",
  "menu-production": "ผลิตเมนูขาย",
  "branch-commercial": "สาขา ช่องทาง และค่าใช้จ่าย",
};

const CAPABILITY_IDS = Object.keys(CAPABILITY_LABELS) as CookbookCapabilityId[];
const PRODUCT_PROVIDER_CAPABILITIES = new Set<CookbookCapabilityId>([
  "sales-catalog",
  "menu-development",
  "pricing",
  "menu-production",
  "branch-commercial",
]);

export function resolveCookbookCapabilities(
  runtime: CookbookRuntime,
  boundProductCapabilities: readonly CookbookCapabilityId[] = [],
): readonly CookbookCapability[] {
  const bound = new Set(boundProductCapabilities);
  return CAPABILITY_IDS.map((capabilityId) => ({
    capabilityId,
    label: CAPABILITY_LABELS[capabilityId],
    ...resolveCapabilityStatus(runtime, capabilityId, bound),
  }));
}

export function isCookbookCapabilityAvailable(
  capabilities: readonly CookbookCapability[],
  capabilityId: CookbookCapabilityId,
): boolean {
  return capabilities.some((capability) => (
    capability.capabilityId === capabilityId && capability.status === "available"
  ));
}

function resolveCapabilityStatus(
  runtime: CookbookRuntime,
  capabilityId: CookbookCapabilityId,
  boundProductCapabilities: ReadonlySet<CookbookCapabilityId>,
): Pick<CookbookCapability, "status" | "detail"> {
  if (runtime.surface !== "owner") {
    return {
      status: "unavailable",
      detail: "หน้าครัวเปิดเฉพาะการอ่านสูตร ใบงาน และงานพิมพ์",
    };
  }
  if (runtime.source === "fixture") {
    return {
      status: "unavailable",
      detail: "Preview ใช้ข้อมูลตัวอย่างแบบอ่านอย่างเดียว",
    };
  }
  if (runtime.source === "managed" && PRODUCT_PROVIDER_CAPABILITIES.has(capabilityId)) {
    if (boundProductCapabilities.has(capabilityId)) {
      return {
        status: "available",
        detail: "ผูก provider ของ workflow นี้แล้วใน composition root",
      };
    }
    return {
      status: "requires-integration",
      detail: "Domain และหน้าจอพร้อมแล้ว แต่ยังไม่ผูก provider และข้อมูลจริงของ workflow นี้",
    };
  }
  return {
    status: "available",
    detail: runtime.source === "local-filesystem"
      ? "เปิดใช้ใน Local Tracer เพื่อทดสอบ framework"
      : "เปิดใช้กับข้อมูลที่ runtime นี้จัดเตรียมไว้",
  };
}
