import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalMenuVersionProvider } from "../menuProduction/LocalMenuVersionProvider.tsx";
import { MenuProductionPage } from "../menuProduction/MenuProductionPage.tsx";
import { LocalPricingProvider } from "./LocalPricingProvider.tsx";
import { PricingPage } from "./PricingPage.tsx";

afterEach(cleanup);

function renderPricing() {
  const pricingTimes = [
    "2026-08-17T01:00:00.000Z", "2026-08-17T01:30:00.000Z",
    "2026-08-17T02:00:00.000Z", "2026-08-17T03:00:00.000Z",
    "2026-08-17T04:00:00.000Z", "2026-08-17T05:00:00.000Z",
  ];
  const menuTimes = ["2026-08-17T06:00:00.000Z", "2026-08-17T07:00:00.000Z"];
  let pricingIndex = 0;
  let menuIndex = 0;
  return render(<MemoryRouter initialEntries={["/pricing/price-set-local-evaluation"]}>
    <LocalPricingProvider clock={() => pricingTimes[pricingIndex++]!}>
      <LocalMenuVersionProvider clock={() => menuTimes[menuIndex++]!} storage={null}>
        <Routes>
          <Route path="/pricing/:priceSetId" element={<PricingPage />} />
          <Route path="/menus/:menuVersionId" element={<MenuProductionPage />} />
        </Routes>
      </LocalMenuVersionProvider>
    </LocalPricingProvider>
  </MemoryRouter>);
}

describe("PricingPage", () => {
  test("keeps proposal separate from approval and bridges only the approved price into Menu Version", async () => {
    const user = userEvent.setup();
    renderPricing();

    expect(screen.getByText("ข้อมูลประเมิน local เท่านั้น")).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();
    expect(screen.getByText("ไม่มีราคาที่รอเจ้าของตรวจ")).toBeVisible();
    expect(screen.getAllByText("฿240", { selector: "strong" }).length).toBeGreaterThan(0);
    expect(screen.getByText("—")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "ลงท้าย 9" }));
    expect(screen.getByText("฿249", { selector: "strong" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "ส่งตรวจราคา" }));
    expect(screen.getByText("รอตรวจราคา")).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();
    expect(screen.getByText("1 รายการรอตรวจ")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "เจ้าของอนุมัติราคา" }));
    expect(screen.getByText("ราคาอนุมัติแล้ว")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "เจ้าของเปิดใช้ชุดราคา" }));
    await user.click(screen.getByRole("button", { name: "สร้าง Menu Draft จากราคานี้" }));
    await user.click(screen.getByRole("link", { name: "เปิด Menu Draft" }));

    expect(screen.getByRole("heading", { name: "ผลิตเมนูขาย" })).toBeVisible();
    expect(screen.getByText("พร้อมอนุมัติ")).toBeVisible();
    expect(screen.getByText("฿249")).toBeVisible();
    expect(document.body).not.toHaveTextContent(/ค่าช่องทาง|overhead scenario|minimum contribution/i);
  });

  test("withdraws a submitted review back to the editable pricing draft", async () => {
    const user = userEvent.setup();
    renderPricing();

    await user.click(screen.getByRole("button", { name: "ส่งตรวจราคา" }));
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "ถอนส่งตรวจ" }));

    expect(screen.getByText("แบบร่างราคา")).toBeVisible();
    expect(screen.getByRole("button", { name: "ส่งตรวจราคา" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติ" })).toBeVisible();
    expect(screen.getByText("ไม่มีราคาที่รอเจ้าของตรวจ")).toBeVisible();
  });

  test("fails closed for an unknown Price Set deep link", () => {
    render(<MemoryRouter initialEntries={["/pricing/not-found"]}>
      <LocalPricingProvider clock={() => "2026-08-17T01:00:00.000Z"}>
        <LocalMenuVersionProvider storage={null} clock={() => "2026-08-17T01:00:00.000Z"}>
          <Routes><Route path="/pricing/:priceSetId" element={<PricingPage />} /></Routes>
        </LocalMenuVersionProvider>
      </LocalPricingProvider>
    </MemoryRouter>);
    expect(screen.getByRole("heading", { name: "ไม่พบ Price Set นี้" })).toBeVisible();
  });

  test("recalculates from editable commercial configuration without editing Recipe Cost", async () => {
    const user = userEvent.setup();
    renderPricing();

    expect(screen.queryByRole("textbox", { name: "Recipe Cost" })).not.toBeInTheDocument();
    await user.clear(screen.getByRole("textbox", { name: "เป้าหมาย Food Cost" }));
    await user.type(screen.getByRole("textbox", { name: "เป้าหมาย Food Cost" }), "40");
    await user.click(screen.getByRole("button", { name: "ลงท้าย 9" }));
    expect(screen.getByRole("textbox", { name: "เป้าหมาย Food Cost" })).toHaveValue("40");
    await user.click(screen.getByRole("button", { name: "คำนวณจากค่าที่กรอก" }));

    expect(screen.getByText("฿189", { selector: "strong" })).toBeVisible();
    expect(screen.getByText("฿72", { selector: "dd" })).toBeVisible();
  });

  test("offers distinct chosen endings without lowering the calculated minimum", async () => {
    const user = userEvent.setup();
    renderPricing();

    await user.click(screen.getByRole("button", { name: "ลงท้าย 5" }));
    expect(screen.getByText("฿245", { selector: "strong" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "กลม (ลงท้าย 0)" }));
    expect(screen.getAllByText("฿240", { selector: "strong" }).length).toBeGreaterThan(0);
  });

  test("retains an explicit owner reason when approving a below-minimum manual price", async () => {
    const user = userEvent.setup();
    renderPricing();

    await user.type(screen.getByRole("textbox", { name: "เหตุผลกำหนดราคาเอง" }), "ทดลองราคาหน้าร้าน");
    await user.type(screen.getByRole("textbox", { name: "ราคากำหนดเอง" }), "0.00");
    expect(screen.getByRole("button", { name: "ใช้ราคากำหนดเอง" })).toBeDisabled();
    await user.clear(screen.getByRole("textbox", { name: "ราคากำหนดเอง" }));
    await user.type(screen.getByRole("textbox", { name: "ราคากำหนดเอง" }), "199");
    await user.click(screen.getByRole("button", { name: "ใช้ราคากำหนดเอง" }));
    expect(screen.getByRole("status")).toHaveTextContent("เลือก ฿199 — ทดลองราคาหน้าร้าน");
    await user.click(screen.getByRole("button", { name: "ส่งตรวจราคา" }));
    await user.click(screen.getByRole("button", { name: "เจ้าของอนุมัติราคา" }));

    expect(screen.getByText("฿199", { selector: "strong" })).toBeVisible();
  });
});
