import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalMenuDevelopmentProvider } from "./LocalMenuDevelopmentProvider.tsx";
import { MenuDevelopmentPage } from "./MenuDevelopmentPage.tsx";

afterEach(cleanup);

function renderPage(
  path = "/menu-development/menu-development-local-evaluation",
  times = [
    "2026-08-17T06:00:00.000Z",
    "2026-08-17T07:00:00.000Z",
    "2026-08-17T08:00:00.000Z",
    "2026-08-17T09:00:00.000Z",
    "2026-08-24T12:00:00.000Z",
    "2026-08-25T00:00:00.000Z",
  ],
) {
  let index = 0;
  return render(<MemoryRouter initialEntries={[path]}>
    <LocalMenuDevelopmentProvider clock={() => times[index++]!}>
      <Routes>
        <Route path="/menu-development/:projectId" element={<MenuDevelopmentPage />} />
        <Route path="/menus/:menuVersionId" element={<h1>ผลิตเมนูขาย</h1>} />
      </Routes>
    </LocalMenuDevelopmentProvider>
  </MemoryRouter>);
}

describe("MenuDevelopmentPage", () => {
  test("shows the experiment decision first and preserves group disagreement", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "พัฒนาเมนู" })).toBeVisible();
    expect(screen.getByText("Prototype · ข้อมูลจำลอง/เฉพาะเครื่อง")).toBeVisible();
    expect(screen.getByText("ตัวอย่าง: เปลี่ยนตัวแปรหนึ่งจุดแล้วตรวจว่ากลุ่มผู้ชิมเห็นผลตรงกันหรือไม่")).toBeVisible();
    expect(screen.getByRole("table", { name: "สรุปผลชิม" })).toHaveTextContent("เจ้าของ");
    expect(screen.getByRole("table", { name: "สรุปผลชิม" })).toHaveTextContent("8.0 / 10");
    expect(screen.getByRole("table", { name: "สรุปผลชิม" })).toHaveTextContent("ครัว");
    expect(screen.getByRole("table", { name: "สรุปผลชิม" })).toHaveTextContent("6.0 / 10");
    expect(screen.queryByText(/คะแนนรวมทุกกลุ่ม/u)).not.toBeInTheDocument();
  });

  test("keeps the minimum tasting ballot disabled until every required fact is valid", async () => {
    const user = userEvent.setup();
    renderPage();

    const save = screen.getByRole("button", { name: "บันทึกผลชิม" });
    expect(save).toBeDisabled();
    await user.clear(screen.getByRole("textbox", { name: "คะแนนความชอบ" }));
    await user.type(screen.getByRole("textbox", { name: "คะแนนความชอบ" }), "11");
    await user.type(screen.getByRole("textbox", { name: "สิ่งที่ได้ผล" }), "กลิ่นชัด");
    await user.type(screen.getByRole("textbox", { name: "สิ่งที่ควรเปลี่ยน" }), "ลดสีเข้ม");
    expect(save).toBeDisabled();
    await user.clear(screen.getByRole("textbox", { name: "คะแนนความชอบ" }));
    await user.type(screen.getByRole("textbox", { name: "คะแนนความชอบ" }), "7");
    expect(save).toBeEnabled();
    await user.click(save);

    expect(screen.getByRole("status")).toHaveTextContent("บันทึกผลชิมตัวอย่างแล้ว");
    expect(screen.getByRole("table", { name: "สรุปผลชิม" })).toHaveTextContent("ลูกค้าทดลอง");
  });

  test("requires explicit owner actions through recipe, price, Pilot and Menu handoff", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "เจ้าของอนุมัติแนวทางสูตร" }));
    expect(screen.getByText("อนุมัติแนวทางสูตรแล้ว")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "เชื่อม Recipe Revision ที่อนุมัติ" }));
    await user.click(screen.getByRole("button", { name: "เชื่อมราคาที่อนุมัติ" }));
    expect(screen.getByText("ผูกราคาที่อนุมัติแล้ว")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "เริ่ม Pilot" }));
    expect(screen.getByText("กำลัง Pilot")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "บันทึกผล Pilot ตัวอย่าง" }));

    expect(screen.getByText("KPI ครบไม่ได้แปลว่าเผยแพร่อัตโนมัติ เจ้าของต้องตัดสินใจด้านล่าง")).toBeVisible();
    expect(screen.getByText("กำลัง Pilot")).toBeVisible();
    expect(screen.queryByRole("link", { name: "เปิดระบบผลิตเมนู" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "ส่งคำขอผลิตเมนู" }));

    expect(screen.getByText("พร้อมส่งต่อผลิตเมนู")).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิดระบบผลิตเมนู" })).toHaveAttribute("href", "/menus/local-evaluation-menu");
  });

  test("fails closed for an unknown project deep link", () => {
    renderPage("/menu-development/not-found");
    expect(screen.getByRole("heading", { name: "ไม่พบโครงการพัฒนาเมนูนี้" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิดโครงการปัจจุบัน" })).toHaveAttribute(
      "href",
      "/menu-development/menu-development-local-evaluation",
    );
  });

  test("shows an actionable error and preserves tasting when an owner action fails", async () => {
    const user = userEvent.setup();
    renderPage(
      "/menu-development/menu-development-local-evaluation",
      ["2026-08-17T00:00:00.000Z"],
    );

    await user.click(screen.getByRole("button", { name: "เจ้าของอนุมัติแนวทางสูตร" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "บันทึกการตัดสินใจไม่ได้ เนื่องจากข้อมูลหรือสถานะยังไม่พร้อม",
    );
    expect(screen.getByText("กำลังเก็บผลชิม")).toBeVisible();
  });
});
