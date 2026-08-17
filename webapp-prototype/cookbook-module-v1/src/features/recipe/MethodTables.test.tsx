import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MethodTables } from "./MethodTables";

describe("MethodTables", () => {
  it("renders a structured cooking-control table and its operating notes", () => {
    render(<MethodTables tables={[{
      tableId: "doneness",
      title: "ตารางควบคุมระดับความสุก",
      stage: "cook",
      afterStepId: "measure",
      columns: ["ระดับความสุก", "ยกออกจากกระทะ", "หลังพัก 3 นาที"],
      rows: [
        { rowId: "rare", cells: ["Rare", "48–50°C", "50–52°C"] },
        { rowId: "well-done", cells: ["Well done", "68–70°C", "อย่างน้อย 71°C"] },
      ],
      notes: ["วัดตรงกลางส่วนที่หนาที่สุด"],
    }]} />);

    const table = screen.getByRole("table", { name: "ตารางควบคุมระดับความสุก" });
    expect(within(table).getByRole("columnheader", { name: "ยกออกจากกระทะ" })).toBeVisible();
    expect(within(table).getByRole("rowheader", { name: "Rare" })).toBeVisible();
    expect(within(table).getByText("อย่างน้อย 71°C")).toBeVisible();
    expect(screen.getByText("วัดตรงกลางส่วนที่หนาที่สุด")).toBeVisible();
  });
});
