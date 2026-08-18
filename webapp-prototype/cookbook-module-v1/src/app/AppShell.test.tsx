import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { resolveCookbookRuntime } from "../config/cookbookRuntime";
import { AppShell } from "./AppShell";

vi.mock("../features/cookbook/CookbookDocumentProvider", () => ({
  useOptionalCookbookDocument: () => ({ document: { recipes: [] } }),
}));

afterEach(cleanup);

test("renders the production Cookbook navigation without internal language", () => {
  render(
    <MemoryRouter initialEntries={["/recipes"]}>
      <AppShell><p>เนื้อหาทดสอบ</p></AppShell>
    </MemoryRouter>,
  );

  expect(screen.getByRole("banner")).toBeVisible();
  expect(screen.getByRole("link", { name: "NNTN Cookbook" })).toHaveAttribute("href", "/home");
  expect(screen.getByRole("navigation", { name: "เมนูหลัก" })).toBeVisible();
  expect(screen.getByRole("link", { name: "ภาพรวม" })).toHaveAttribute("href", "/home");
  expect(screen.getByRole("link", { name: "สูตรอาหาร" })).toHaveAttribute("href", "/recipes");
  expect(screen.getByRole("link", { name: "สูตรเตรียม" })).toHaveAttribute("href", "/recipes?kind=prepared_recipe");
  expect(screen.getByRole("link", { name: "ใบงานครัว" })).toHaveAttribute("href", "/recipes?mode=work");
  expect(screen.getByRole("link", { name: "ศูนย์พิมพ์" })).toHaveAttribute("href", "/print");
  expect(screen.getByRole("link", { name: "จัดการสูตร" })).toHaveAttribute("href", "/recipes?mode=manage");
  expect(screen.getByRole("link", { name: "สาขาและเมนู" })).toHaveAttribute("href", "/branches");
  expect(screen.getByRole("link", { name: "Measurement Knowledge" })).toHaveAttribute("href", "/knowledge");
  expect(screen.getByRole("link", { name: "ต้นทุนสูตร" })).toHaveAttribute("href", "/food-cost");
  expect(screen.getByRole("link", { name: "พัฒนาเมนู" })).toHaveAttribute("href", "/menu-development/menu-development-local-evaluation");
  expect(screen.getByRole("link", { name: "ตั้งค่า" })).toHaveAttribute("href", "/settings");
  expect(screen.getByRole("button", { name: "เปิดเมนู" })).toHaveAttribute("aria-expanded", "false");
  expect(within(screen.getByRole("navigation", { name: "เมนูหลัก" })).queryByRole("button", { name: "ดาวน์โหลดข้อมูล" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "เครื่องมือข้อมูล" })).toContainElement(screen.getByRole("button", { name: "ดาวน์โหลดข้อมูล" }));
  expect(screen.getByRole("main")).toHaveTextContent("เนื้อหาทดสอบ");
  expect(document.body).not.toHaveTextContent(/AI|Prototype|Mock|V[456]|schema|blocker|provenance|candidate|Supabase|snapshot/i);
});

test.each([
  ["/home", "ภาพรวม"],
  ["/work/RCP-021?stage=all", "ใบงานครัว"],
  ["/recipes?kind=prepared_recipe", "สูตรเตรียม"],
  ["/print", "ศูนย์พิมพ์"],
  ["/recipes?mode=manage", "จัดการสูตร"],
  ["/branches", "สาขาและเมนู"],
  ["/knowledge", "Measurement Knowledge"],
  ["/food-cost", "ต้นทุนสูตร"],
  ["/food-cost/RCP-011", "ต้นทุนสูตร"],
  ["/menu-development/menu-development-local-evaluation", "พัฒนาเมนู"],
  ["/settings", "ตั้งค่า"],
] as const)("marks the correct production section for %s", (entry, label) => {
  const { container } = render(
    <MemoryRouter initialEntries={[entry]}>
      <AppShell><p>เนื้อหาทดสอบ</p></AppShell>
    </MemoryRouter>,
  );

  expect(within(container).getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
});

test("keeps the managed kitchen navigation read-only and task focused", () => {
  render(
    <MemoryRouter initialEntries={["/recipes"]}>
      <AppShell runtime={resolveCookbookRuntime("managed-kitchen")}><p>เนื้อหาทดสอบ</p></AppShell>
    </MemoryRouter>,
  );

  const kitchenNavigation = within(screen.getAllByRole("region", { name: "งานครัว" }).at(-1)!);
  expect(kitchenNavigation.getByRole("link", { name: "สูตรอาหาร" })).toBeVisible();
  expect(kitchenNavigation.getByRole("link", { name: "สูตรเตรียม" })).toBeVisible();
  expect(kitchenNavigation.getByRole("link", { name: "ใบงานครัว" })).toBeVisible();
  expect(kitchenNavigation.getByRole("link", { name: "ศูนย์พิมพ์" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "จัดการระบบ" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "จัดการสูตร" })).not.toBeInTheDocument();
  expect(kitchenNavigation.queryByRole("link", { name: "ภาพรวม" })).not.toBeInTheDocument();
});

test("keeps fixture-demo owner navigation read-only and hides local or managed-data workflows", () => {
  render(
    <MemoryRouter initialEntries={["/recipes"]}>
      <AppShell runtime={resolveCookbookRuntime("fixture-demo")}><p>เนื้อหาทดสอบ</p></AppShell>
    </MemoryRouter>,
  );

  expect(screen.getByRole("link", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "สาขาและเมนู" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Measurement Knowledge" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "จัดการสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "เปลี่ยนวัตถุดิบในสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ต้นทุนสูตร" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "พัฒนาเมนู" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "ดาวน์โหลดข้อมูล" })).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "โหมดพรีวิวแบบอ่านอย่างเดียว — ยังแก้ไขหรือบันทึกสูตรไม่ได้",
  );
});

test("hides local Menu R&D from the managed-owner navigation", () => {
  render(
    <MemoryRouter initialEntries={["/recipes"]}>
      <AppShell runtime={resolveCookbookRuntime("managed-owner")}>
        <p>เนื้อหาทดสอบ</p>
      </AppShell>
    </MemoryRouter>,
  );

  expect(screen.getByRole("link", { name: "สูตรอาหาร" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "พัฒนาเมนู" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ตั้งราคาขาย" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ผลิตเมนูขาย" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "สาขาและเมนู" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "รายการขายกลาง" })).not.toBeInTheDocument();
});
