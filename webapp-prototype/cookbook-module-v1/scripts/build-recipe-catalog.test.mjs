import assert from "node:assert/strict";
import test from "node:test";
import { buildRecipeCatalog } from "./build-recipe-catalog.mjs";

test("keeps the approved 85-recipe totals in the dataset adapter, not the domain parser", () => {
  const incompleteSource = [
    "## เตรียม (prep)",
    "| สถานะ | รหัส | ชื่อ | BOM | วิธีทำ |",
    "|---|---|---|---|---|",
    "| ⬜ | RCP-SYNTHETIC-001 | สูตรทดสอบ | ❌ ไม่มี | ❌ ไม่มี |",
  ].join("\n");

  assert.throws(
    () => buildRecipeCatalog(incompleteSource),
    /approved 85-recipe index/u,
  );
});
