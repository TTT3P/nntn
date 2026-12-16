import { describe, expect, test } from "vitest";
import { KITCHEN_PHASE_DESCRIPTIONS, KITCHEN_PHASE_LABELS } from "./workSheetLanguage";

describe("work-sheet language", () => {
  test("uses one human label and description for every kitchen phase", () => {
    expect(KITCHEN_PHASE_LABELS).toEqual({
      prep: "เตรียมล่วงหน้า",
      cook: "ปรุงหน้าเตา",
      service: "จัดเสิร์ฟ",
    });
    expect(KITCHEN_PHASE_DESCRIPTIONS).toEqual({
      prep: "ทำเป็นหม้อหรือเป็นชุดก่อนเปิดขาย",
      cook: "ทำเมื่อมีออเดอร์",
      service: "ตัก ประกอบ หรือจัดจาน",
    });
  });
});
