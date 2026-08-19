import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LocalMenuVersionProvider } from "./LocalMenuVersionProvider.tsx";
import { MenuProductionPage } from "./MenuProductionPage.tsx";
import type { KeyValueStorage } from "../../data/menuProduction/LocalMenuVersionStore.ts";

afterEach(cleanup);

function renderMenuProduction(
  initialPath = "/menus/local-evaluation-menu",
  storage: KeyValueStorage | null = null,
) {
  const timestamps = [
    "2026-08-17T01:00:00.000Z",
    "2026-08-17T02:00:00.000Z",
    "2026-08-17T03:00:00.000Z",
    "2026-08-17T04:00:00.000Z",
    "2026-08-17T05:00:00.000Z",
  ];
  let index = 0;
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LocalMenuVersionProvider
        clock={() => timestamps[index++]!}
        storage={storage}
        initialApprovedPrice={{
          priceSetId: "local-evaluation-price-set",
          salesItemPriceId: "local-evaluation-sales-item-price",
          salesItemId: "sales-item-local-evaluation",
          recipeRevisionRef: "local-evaluation-revision-001",
          customerPriceText: "189",
        }}
      >
        <Routes>
          <Route path="/menus/:menuVersionId" element={<MenuProductionPage />} />
          <Route path="/menus/:menuVersionId/print" element={<MenuProductionPage print />} />
        </Routes>
      </LocalMenuVersionProvider>
    </MemoryRouter>,
  );
}

function memoryStorage(initialValue?: string): KeyValueStorage {
  const values = new Map<string, string>();
  if (initialValue !== undefined) values.set("nntn-cookbook:menu-production:v2", initialValue);
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

describe("MenuProductionPage", () => {
  test("walks the owner through review, approval, schedule and publication", async () => {
    const user = userEvent.setup();
    renderMenuProduction();

    expect(screen.getByRole("heading", { name: "ผลิตเมนูขาย" })).toBeVisible();
    expect(screen.getByText("พื้นที่ทดสอบ local เท่านั้น")).toBeVisible();
    expect(screen.getByText("พร้อมอนุมัติ")).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติเมนู" })).toBeVisible();
    expect(screen.getByText("ไม่มี Menu Version ที่รอตรวจ")).toBeVisible();
    expect(screen.getByRole("heading", { name: "เมนูลูกค้าและงานพิมพ์" })).toBeVisible();
    expect(screen.getByText("ยังพิมพ์เมนูลูกค้าไม่ได้")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "ส่งตรวจเมนู" }));
    expect(screen.getByText("รอตรวจ")).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติเมนู" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "อนุมัติเมนู" }));
    expect(screen.getByText("อนุมัติแล้ว")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "ตั้งเวลาเผยแพร่" }));
    expect(screen.getByText("ตั้งเวลาแล้ว")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "เผยแพร่เมนู" }));

    expect(screen.getByText("เผยแพร่แล้ว")).toBeVisible();
    expect(screen.getByRole("heading", { name: "ผลลัพธ์จากเมนูเวอร์ชันนี้" })).toBeVisible();
    expect(screen.getByText("ใบเมนู A4/A3")).toBeVisible();
    expect(screen.getAllByText("รอคอนฟิก")).toHaveLength(3);
    expect(screen.getAllByText("ทำต่อโดยผู้ใช้")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "เปิดเมนูลูกค้า" })).toHaveAttribute(
      "href",
      "/menus/local-evaluation-menu/print",
    );
  });

  test("withdraws a submitted menu review to an editable draft", async () => {
    const user = userEvent.setup();
    renderMenuProduction("/menus/local-evaluation-menu", memoryStorage());

    await user.click(screen.getByRole("button", { name: "ส่งตรวจเมนู" }));
    expect(screen.getByText("รอตรวจ")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "ถอนส่งตรวจ" }));

    expect(screen.getByText("แบบร่าง")).toBeVisible();
    expect(screen.getByRole("button", { name: "ส่งตรวจเมนู" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "คิวรอเจ้าของอนุมัติเมนู" })).toBeVisible();
    expect(screen.getByText("ไม่มี Menu Version ที่รอตรวจ")).toBeVisible();
  });

  test("renders the customer menu from the frozen publication without internal costing facts", async () => {
    const user = userEvent.setup();
    renderMenuProduction();
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }
    await user.click(screen.getByRole("link", { name: "เปิดเมนูลูกค้า" }));

    expect(screen.getByRole("heading", { name: "ตัวอย่างเมนูขาย" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "เมนูข้าว" })).toBeVisible();
    expect(screen.getAllByText("189")[0]).toBeVisible();
    expect(screen.getByRole("button", { name: "พิมพ์" })).toBeVisible();
    expect(document.body).not.toHaveTextContent(/Food Cost|overhead|margin|price-set|recipe-revision/i);
  });

  test("switches among bounded paper, orientation, column and panel templates", async () => {
    const user = userEvent.setup();
    renderMenuProduction();
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }
    await user.click(screen.getByRole("link", { name: "เปิดเมนูลูกค้า" }));

    await user.selectOptions(screen.getByRole("combobox", { name: "ขนาดกระดาษ" }), "A3");
    await user.selectOptions(screen.getByRole("combobox", { name: "แนวกระดาษ" }), "landscape");
    await user.selectOptions(screen.getByRole("combobox", { name: "จำนวนคอลัมน์" }), "4");
    const preview = document.querySelector(".customer-menu__preview .customer-menu__sheet");
    expect(preview).toHaveAttribute("data-layout-paper", "A3");
    expect(preview).toHaveAttribute("data-layout-orientation", "landscape");
    expect(preview).toHaveAttribute("data-layout-columns", "4");

    await user.selectOptions(screen.getByRole("combobox", { name: "จำนวนชุดต่อกระดาษ" }), "2");
    expect(document.querySelector(".customer-menu__preview .customer-menu__sheet"))
      .toHaveAttribute("data-layout-columns", "2");
    expect(screen.getAllByRole("article", { name: /เมนูชุดที่/u })).toHaveLength(2);
  });

  test("fails closed for an unsupported layout deep link after publication", async () => {
    const storage = memoryStorage();
    const user = userEvent.setup();
    const first = renderMenuProduction("/menus/local-evaluation-menu", storage);
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }
    first.unmount();

    renderMenuProduction(
      "/menus/local-evaluation-menu/print?paper=A4&orientation=portrait&columns=3&panels=1&density=comfortable",
      storage,
    );

    expect(screen.getByRole("heading", { name: "รูปแบบจัดหน้าไม่ถูกต้อง" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิดรูปแบบมาตรฐาน A4" })).toHaveAttribute(
      "href",
      "/menus/local-evaluation-menu/print",
    );
  });

  test("keeps printing disabled when the deterministic Thai font cannot load", async () => {
    const storage = memoryStorage();
    const user = userEvent.setup();
    const first = renderMenuProduction("/menus/local-evaluation-menu", storage);
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }
    first.unmount();

    const originalFonts = document.fonts;
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: {
        ready: Promise.resolve(),
        load: () => Promise.resolve([]),
      },
    });
    try {
      renderMenuProduction("/menus/local-evaluation-menu/print", storage);
      expect(await screen.findByRole("alert")).toHaveTextContent(/โหลดฟอนต์ไทย/u);
      expect(screen.getByRole("button", { name: "พิมพ์" })).toBeDisabled();
    } finally {
      Object.defineProperty(document, "fonts", {
        configurable: true,
        value: originalFonts,
      });
    }
  });

  test("confirms manual rollout per branch-channel only after an external SKU is entered", async () => {
    const user = userEvent.setup();
    renderMenuProduction();
    expect(screen.queryByRole("heading", { name: "กระจายเมนูไปช่องทางขาย" })).not.toBeInTheDocument();
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }

    expect(screen.getByRole("heading", { name: "กระจายเมนูไปช่องทางขาย" })).toBeVisible();
    expect(screen.getByText("เสร็จ 0 จาก 2")).toBeVisible();
    expect(screen.getByText("ตัวอย่าง local เท่านั้น รายการยืนยันนี้ยังไม่บันทึกลงระบบจริง")).toBeVisible();
    const skuInput = screen.getByRole("textbox", {
      name: "External SKU สำหรับ สาขาตัวอย่าง · เดลิเวอรี A",
    });
    const confirmButton = screen.getAllByRole("button", { name: "ยืนยันเสร็จ" })[0]!;
    expect(confirmButton).toBeDisabled();

    await user.type(skuInput, "DELIVERY-A-189");
    expect(confirmButton).toBeEnabled();
    await user.click(confirmButton);

    expect(screen.getByText("เสร็จ 1 จาก 2")).toBeVisible();
    expect(screen.getByText("ยืนยันแล้ว")).toBeVisible();
    expect(screen.getByText("DELIVERY-A-189")).toBeVisible();
    expect(screen.queryByRole("textbox", {
      name: "External SKU สำหรับ สาขาตัวอย่าง · เดลิเวอรี A",
    })).not.toBeInTheDocument();
  });

  test("does not create a printable customer document before publication", () => {
    renderMenuProduction("/menus/local-evaluation-menu/print");
    expect(screen.getByRole("heading", { name: "เมนูนี้ยังไม่เผยแพร่" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "ตัวอย่างเมนูขาย" })).not.toBeInTheDocument();
  });

  test("fails closed for an unknown Menu Version deep link", () => {
    renderMenuProduction("/menus/not-found");
    expect(screen.getByRole("heading", { name: "ไม่พบ Menu Version นี้" })).toBeVisible();
    expect(screen.getByRole("link", { name: "เปิด Menu Version ปัจจุบัน" })).toHaveAttribute(
      "href",
      "/menus/local-evaluation-menu",
    );
  });

  test("restores only a validated local lifecycle and its frozen output manifest", async () => {
    const storage = memoryStorage();
    const user = userEvent.setup();
    const first = renderMenuProduction("/menus/local-evaluation-menu", storage);
    for (const label of ["ส่งตรวจเมนู", "อนุมัติเมนู", "ตั้งเวลาเผยแพร่", "เผยแพร่เมนู"]) {
      await user.click(screen.getByRole("button", { name: label }));
    }
    first.unmount();

    renderMenuProduction("/menus/local-evaluation-menu", storage);

    expect(screen.getByText("กู้สถานะที่ตรวจแล้วจากเครื่องนี้")).toBeVisible();
    expect(screen.getByText("เผยแพร่แล้ว")).toBeVisible();
    expect(screen.getByRole("heading", { name: "ผลลัพธ์จากเมนูเวอร์ชันนี้" })).toBeVisible();
  });

  test("rejects corrupted local state until the user explicitly resets it", async () => {
    const user = userEvent.setup();
    renderMenuProduction("/menus/local-evaluation-menu", memoryStorage("{broken"));

    expect(screen.getByText("ข้อมูลเดิมไม่ผ่าน validation จึงไม่ถูกนำมาใช้")).toBeVisible();
    expect(screen.queryByRole("button", { name: "ส่งตรวจเมนู" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "ล้างข้อมูล local ที่อ่านไม่ได้" }));

    expect(screen.getByText("บันทึกสถานะที่ตรวจแล้วในเครื่องนี้")).toBeVisible();
    expect(screen.getByRole("button", { name: "ส่งตรวจเมนู" })).toBeVisible();
  });
});
