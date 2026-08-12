import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { makeIngredientMasterSnapshot } from "../../test/ingredientBuilders";
import { IngredientSpecificationPicker } from "./IngredientSpecificationPicker";

afterEach(cleanup);

function renderPicker(element: ReactNode) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}

function ingredientMaster() {
  const snapshot = makeIngredientMasterSnapshot();
  snapshot.ingredients[0]!.primaryName = "ซอสหอยนางรม";
  snapshot.specifications = [{
    specificationId: "spec-oyster-mae-krua",
    ingredientId: snapshot.ingredients[0]!.ingredientId,
    label: "ซอสหอยนางรม แม่ครัว",
    attributes: { brand: "แม่ครัว" },
    status: "active",
    approvalState: "approved",
  }, {
    specificationId: "spec-oyster-gold-label",
    ingredientId: snapshot.ingredients[0]!.ingredientId,
    label: "ซอสหอยนางรม ฉลากทอง",
    attributes: { brand: "ฉลากทอง" },
    status: "active",
    approvalState: "approved",
  }, {
    specificationId: "spec-oyster-retired",
    ingredientId: snapshot.ingredients[0]!.ingredientId,
    label: "ซอสหอยนางรม เลิกใช้",
    attributes: {},
    status: "inactive",
    approvalState: "approved",
  }];
  return snapshot;
}

test("selects Mae Krua once and exposes no second Food Cost control", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={onSelect}
    createHref="/ingredients/new?returnTo=%2Frecipes%2FRCP-1%2Fedit&lineId=line-1"
  />);

  await user.type(screen.getByRole("combobox", { name: "วัตถุดิบ" }), "ซอสหอย");
  await user.click(screen.getByRole("option", { name: /ซอสหอยนางรม แม่ครัว/u }));

  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith({
    specificationId: "spec-oyster-mae-krua",
    displayLabel: "ซอสหอยนางรม แม่ครัว",
  });
  expect(screen.getByText("เลือกแล้ว: ซอสหอยนางรม แม่ครัว")).toBeVisible();
  expect(screen.queryByText(/เชื่อม.*ต้นทุน|cost/iu)).not.toBeInTheDocument();
});

test("keeps branded choices separate and never offers inactive specifications", async () => {
  const user = userEvent.setup();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={vi.fn()}
    createHref="/ingredients/new?returnTo=%2Frecipes%2FRCP-1%2Fedit&lineId=line-1"
  />);

  await user.type(screen.getByRole("combobox", { name: "วัตถุดิบ" }), "ซอสหอย");
  expect(screen.getByRole("option", { name: /แม่ครัว/u })).toBeVisible();
  expect(screen.getByRole("option", { name: /ฉลากทอง/u })).toBeVisible();
  expect(screen.queryByRole("option", { name: /เลิกใช้/u })).not.toBeInTheDocument();
});

test("selects an active option with ArrowUp and Enter", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={onSelect}
    createHref="/ingredients/new"
  />);

  const input = screen.getByRole("combobox", { name: "วัตถุดิบ" });
  await user.type(input, "ซอสหอย");
  await user.keyboard("{ArrowUp}");

  const activeId = input.getAttribute("aria-activedescendant");
  expect(activeId).toBeTruthy();
  expect(document.getElementById(activeId!)).toHaveTextContent("ซอสหอยนางรม แม่ครัว");

  await user.keyboard("{Enter}");
  expect(onSelect).toHaveBeenCalledWith({
    specificationId: "spec-oyster-mae-krua",
    displayLabel: "ซอสหอยนางรม แม่ครัว",
  });
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(input).not.toHaveAttribute("aria-activedescendant");
});

test("moves with ArrowDown and closes without selecting on Escape", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={onSelect}
    createHref="/ingredients/new"
  />);

  const input = screen.getByRole("combobox", { name: "วัตถุดิบ" });
  await user.type(input, "ซอสหอย");
  await user.keyboard("{ArrowDown}");
  expect(input).toHaveAttribute("aria-activedescendant");

  await user.keyboard("{Escape}");
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(input).not.toHaveAttribute("aria-activedescendant");
  expect(onSelect).not.toHaveBeenCalled();
});

test("hydrates the selected label after a late catalog response", async () => {
  const props = {
    value: "spec-oyster-mae-krua",
    onSelect: vi.fn(),
    createHref: "/ingredients/new",
    initialLabel: "ซอสหอยนางรมเดิม",
  };
  const view = renderPicker(<IngredientSpecificationPicker snapshot={null} {...props} />);

  expect(screen.getByText("เลือกแล้ว: ซอสหอยนางรมเดิม")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "วัตถุดิบ" })).toHaveValue("ซอสหอยนางรมเดิม");

  view.rerender(<MemoryRouter><IngredientSpecificationPicker snapshot={ingredientMaster()} {...props} /></MemoryRouter>);
  expect(await screen.findByText("เลือกแล้ว: ซอสหอยนางรม แม่ครัว")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "วัตถุดิบ" })).toHaveValue("ซอสหอยนางรม แม่ครัว");
});

test("updates the selected identity when the controlled value changes", async () => {
  const snapshot = ingredientMaster();
  const sharedProps = { snapshot, onSelect: vi.fn(), createHref: "/ingredients/new" };
  const view = renderPicker(<IngredientSpecificationPicker value="spec-oyster-mae-krua" {...sharedProps} />);

  expect(screen.getByText("เลือกแล้ว: ซอสหอยนางรม แม่ครัว")).toBeVisible();
  view.rerender(<MemoryRouter><IngredientSpecificationPicker value="spec-oyster-gold-label" {...sharedProps} /></MemoryRouter>);

  expect(await screen.findByText("เลือกแล้ว: ซอสหอยนางรม ฉลากทอง")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "วัตถุดิบ" })).toHaveValue("ซอสหอยนางรม ฉลากทอง");
});

test("keeps the selected specification while typing a different search", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value="spec-oyster-mae-krua"
    onSelect={onSelect}
    createHref="/ingredients/new"
  />);

  const input = screen.getByRole("combobox", { name: "วัตถุดิบ" });
  await user.clear(input);
  await user.type(input, "ฉลากทอง");

  expect(input).toHaveValue("ฉลากทอง");
  expect(screen.getByText("เลือกแล้ว: ซอสหอยนางรม แม่ครัว")).toBeVisible();
  expect(screen.getByRole("option", { name: /ฉลากทอง/u })).toHaveAttribute("aria-selected", "false");
  expect(onSelect).not.toHaveBeenCalled();
});

test("offers create-return without manufacturing a match", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={onSelect}
    createHref="/ingredients/new?returnTo=%2Frecipes%2FRCP-1%2Fedit&lineId=line-1"
  />);

  await user.type(screen.getByRole("combobox", { name: "วัตถุดิบ" }), "ยี่ห้อที่ไม่มี");
  expect(screen.queryAllByRole("option")).toHaveLength(0);
  expect(onSelect).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "เพิ่มในทะเบียนวัตถุดิบ" }))
    .toHaveAttribute("href", expect.stringContaining("returnTo="));
});

test("disables search and selection when the Ingredient Master is unavailable", () => {
  renderPicker(<IngredientSpecificationPicker
    snapshot={ingredientMaster()}
    value={null}
    onSelect={vi.fn()}
    createHref="/ingredients/new"
    disabled
  />);

  expect(screen.getByRole("combobox", { name: "วัตถุดิบ" })).toBeDisabled();
  expect(screen.queryByRole("link", { name: "เพิ่มในทะเบียนวัตถุดิบ" })).not.toBeInTheDocument();
});
