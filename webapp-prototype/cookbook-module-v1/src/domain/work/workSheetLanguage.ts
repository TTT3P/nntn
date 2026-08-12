import type { WorkStage } from "../cookbook/types";

export const KITCHEN_PHASE_LABELS: Record<WorkStage, string> = {
  prep: "เตรียมล่วงหน้า",
  cook: "ปรุงหน้าเตา",
  service: "จัดเสิร์ฟ",
};

export const KITCHEN_PHASE_DESCRIPTIONS: Record<WorkStage, string> = {
  prep: "ทำเป็นหม้อหรือเป็นชุดก่อนเปิดขาย",
  cook: "ทำเมื่อมีออเดอร์",
  service: "ตัก ประกอบ หรือจัดจาน",
};
