import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { BranchCommercialPage } from "./BranchCommercialPage.tsx";
import { LocalBranchCommercialProvider } from "./LocalBranchCommercialProvider.tsx";

afterEach(cleanup);

function renderPage(times = [
  "2026-08-17T02:00:00.000Z",
  "2026-08-17T03:00:00.000Z",
  "2026-08-17T04:00:00.000Z",
]) {
  let index = 0;
  return render(<MemoryRouter><LocalBranchCommercialProvider clock={() => times[index++]!}>
    <BranchCommercialPage />
  </LocalBranchCommercialProvider></MemoryRouter>);
}

describe("BranchCommercialPage", () => {
  test("shows branch-agnostic selection and three explicit overhead methods", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "สาขาและเมนู" })).toBeVisible();
    expect(screen.getByText("ข้อมูลประเมิน local เท่านั้น")).toBeVisible();
    expect(screen.getByText("สูตรและ Sales Item เป็นเบสกลาง ไม่ผูกสาขา")).toBeVisible();
    const glass = screen.getByRole("article", { name: "Glass (ตัวอย่าง)" });
    const central = screen.getByRole("article", { name: "Central (ตัวอย่าง)" });
    expect(within(glass).getByRole("checkbox", { name: "ข้าวหน้าเนื้อตุ๋น" })).toBeChecked();
    expect(within(glass).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" })).not.toBeChecked();
    expect(within(central).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" })).toBeChecked();
    const overheadSelect = within(central).getByRole("combobox", { name: "วิธีคิด Overhead Central (ตัวอย่าง)" });
    expect(overheadSelect).toHaveValue("monthly_pool");
    expect(within(overheadSelect).getByRole("option", { name: "บาทต่อรายการ" })).toBeInTheDocument();
    expect(within(overheadSelect).getByRole("option", { name: "% ของยอดขาย" })).toBeInTheDocument();
    expect(within(overheadSelect).getByRole("option", { name: "Pool รายเดือน" })).toBeInTheDocument();
  });

  test("changes one branch assignment without affecting the other branch", async () => {
    const user = userEvent.setup();
    renderPage();
    const glass = screen.getByRole("article", { name: "Glass (ตัวอย่าง)" });
    const central = screen.getByRole("article", { name: "Central (ตัวอย่าง)" });

    await user.click(within(glass).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" }));

    expect(within(glass).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" })).toBeChecked();
    expect(within(central).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" })).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("อัปเดตชุดเมนู Glass (ตัวอย่าง) แล้ว");
  });

  test("projects an approved monthly pool to a branch-specific minimum without calling it a selling price", async () => {
    const user = userEvent.setup();
    renderPage();
    let central = screen.getByRole("article", { name: "Central (ตัวอย่าง)" });

    await user.click(within(central).getByRole("button", { name: "เจ้าของอนุมัติชุดนี้" }));

    central = screen.getByRole("article", { name: "Central (ตัวอย่าง)" });
    expect(within(central).getByText("฿92")).toBeVisible();
    expect(within(central).getByText(/ยังไม่ใช่ราคาขายจริง/u)).toBeVisible();
    expect(within(central).getByRole("checkbox", { name: "ข้าวหน้าเนื้อตุ๋น" })).toBeDisabled();
    expect(within(central).queryByRole("button", { name: "บันทึกคอนฟิกแบบร่าง" })).not.toBeInTheDocument();
  });

  test("edits a fixed overhead draft before owner approval", async () => {
    const user = userEvent.setup();
    renderPage();
    let glass = screen.getByRole("article", { name: "Glass (ตัวอย่าง)" });
    await user.selectOptions(
      within(glass).getByRole("combobox", { name: "รูปแบบค่าช่องทาง Glass (ตัวอย่าง)" }),
      "fixed_thb",
    );
    await user.clear(within(glass).getByRole("textbox", { name: "ค่าช่องทาง Glass (ตัวอย่าง)" }));
    await user.type(within(glass).getByRole("textbox", { name: "ค่าช่องทาง Glass (ตัวอย่าง)" }), "0");
    await user.selectOptions(
      within(glass).getByRole("combobox", { name: "วิธีคิด Overhead Glass (ตัวอย่าง)" }),
      "fixed_per_item",
    );
    await user.clear(within(glass).getByRole("textbox", { name: "ค่า Overhead Glass (ตัวอย่าง)" }));
    await user.type(within(glass).getByRole("textbox", { name: "ค่า Overhead Glass (ตัวอย่าง)" }), "8");
    expect(within(glass).getByRole("button", { name: "เจ้าของอนุมัติชุดนี้" })).toBeDisabled();
    expect(within(glass).getByText(/บันทึกคอนฟิกแบบร่างก่อนอนุมัติ/u)).toBeVisible();
    await user.click(within(glass).getByRole("button", { name: "บันทึกคอนฟิกแบบร่าง" }));

    glass = screen.getByRole("article", { name: "Glass (ตัวอย่าง)" });
    expect(within(glass).getByText("8 บาทต่อรายการ")).toBeVisible();
    await user.click(within(glass).getByRole("button", { name: "เจ้าของอนุมัติชุดนี้" }));
    expect(within(screen.getByRole("article", { name: "Glass (ตัวอย่าง)" })).getByText("฿80")).toBeVisible();
  });

  test("keeps the last selected Sales Item enabled in data but disabled in the UI", () => {
    renderPage();
    const glass = screen.getByRole("article", { name: "Glass (ตัวอย่าง)" });
    expect(within(glass).getByRole("checkbox", { name: "ข้าวหน้าเนื้อตุ๋น" })).toBeDisabled();
  });

  test("shows an actionable error and preserves the draft when a transition timestamp is invalid", async () => {
    const user = userEvent.setup();
    renderPage(["2026-08-17T00:00:00.000Z"]);

    await user.click(within(screen.getByRole("article", { name: "Glass (ตัวอย่าง)" })).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" }));

    expect(screen.getByRole("alert")).toHaveTextContent("บันทึกไม่ได้");
    expect(within(screen.getByRole("article", { name: "Glass (ตัวอย่าง)" })).getByRole("checkbox", { name: "ข้าวกะเพราเนื้อ" })).not.toBeChecked();
  });
});
