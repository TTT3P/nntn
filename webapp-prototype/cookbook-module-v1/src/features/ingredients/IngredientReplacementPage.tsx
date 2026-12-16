import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { executeIngredientReplacement } from "../../data/revisions/IngredientReplacementTransaction.ts";
import {
  analyzeIngredientReplacement,
  type IngredientReplacementImpact,
} from "../../domain/ingredients/ingredientReplacement.ts";
import { listSelectableSpecifications } from "../../domain/ingredients/ingredientSpecificationCatalog.ts";
import { useCookbookDocument } from "../cookbook/CookbookDocumentProvider.tsx";
import { useRecipeRevisions } from "../revisions/RecipeRevisionProvider.tsx";
import { useIngredientMaster } from "./IngredientMasterProvider.tsx";
import "./ingredient-replacement.css";

type SubmissionState = "idle" | "saving" | "saved" | "error";
type ImpactState =
  | { status: "incomplete" }
  | { status: "ready"; impact: IngredientReplacementImpact }
  | { status: "error" };

function recipeKindLabel(kind: "sellable_menu" | "prepared_recipe" | "sub_recipe"): string {
  if (kind === "sellable_menu") return "สูตรเมนู";
  if (kind === "sub_recipe") return "สูตรประกอบ";
  return "สูตรเตรียม";
}

function impactByRecipe(impact: IngredientReplacementImpact) {
  const grouped = new Map<string, IngredientReplacementImpact["lines"]>();
  for (const line of impact.lines) {
    const lines = grouped.get(line.recipeId) ?? [];
    lines.push(line);
    grouped.set(line.recipeId, lines);
  }
  return [...grouped.entries()].map(([recipeId, lines]) => ({ recipeId, lines }));
}

export function IngredientReplacementPage() {
  const cookbook = useCookbookDocument();
  const ingredientMaster = useIngredientMaster();
  const revisions = useRecipeRevisions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<Set<string>>(new Set());
  const [submissionState, setSubmissionState] = useState<SubmissionState>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const master = ingredientMaster.snapshot;
  const selectable = useMemo(
    () => master === null ? [] : listSelectableSpecifications(master, ""),
    [master],
  );
  const oldOptions = useMemo(() => {
    if (master === null) return [];
    const used = new Set(cookbook.loadedDocument.recipes.flatMap(({ ingredients }) =>
      ingredients.flatMap(({ ingredientSpecificationId }) =>
        ingredientSpecificationId === null ? [] : [ingredientSpecificationId])));
    return master.specifications.filter(({ specificationId, approvalState }) =>
      used.has(specificationId) && approvalState === "approved")
      .sort((left, right) => left.label.localeCompare(right.label, "th"));
  }, [cookbook.loadedDocument, master]);
  const requestedOld = searchParams.get("from") ?? "";
  const requestedNew = searchParams.get("to") ?? "";
  const oldSpecificationId = oldOptions.some(({ specificationId }) => specificationId === requestedOld) ? requestedOld : "";
  const newSpecificationId = selectable.some(({ specificationId }) => specificationId === requestedNew) ? requestedNew : "";

  function updatePair(key: "from" | "to", value: string): void {
    const next = new URLSearchParams(searchParams);
    if (value === "") next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
    resetSelection();
  }

  const impactState = useMemo<ImpactState>(() => {
    if (master === null || oldSpecificationId === "" || newSpecificationId === "") {
      return { status: "incomplete" };
    }
    try {
      return {
        status: "ready",
        impact: analyzeIngredientReplacement(
          cookbook.loadedDocument,
          master,
          oldSpecificationId,
          newSpecificationId,
        ),
      };
    } catch {
      return { status: "error" };
    }
  }, [cookbook.loadedDocument, master, newSpecificationId, oldSpecificationId]);
  const impact = impactState.status === "ready" ? impactState.impact : null;
  const affectedRecipes = impact === null ? [] : impactByRecipe(impact);
  const selectedHasMissingEvidence = affectedRecipes.some(({ recipeId, lines }) =>
    selectedRecipeIds.has(recipeId) && lines.some(({ compatibility }) => compatibility === "missing-conversion-evidence"));
  const canSubmit = ingredientMaster.state === "ready" && revisions.state === "ready" &&
    submissionState !== "saving" && selectedRecipeIds.size > 0 && !selectedHasMissingEvidence;

  function resetSelection(): void {
    setSelectedRecipeIds(new Set());
    setSubmissionState("idle");
    setMessage(null);
  }

  function toggle(recipeId: string): void {
    setSelectedRecipeIds((current) => {
      const next = new Set(current);
      if (next.has(recipeId)) next.delete(recipeId);
      else next.add(recipeId);
      return next;
    });
    setSubmissionState("idle");
    setMessage(null);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!canSubmit || master === null || ingredientMaster.revision === null || impact === null) return;
    setSubmissionState("saving");
    setMessage("กำลังสร้างร่างสูตร…");
    try {
      const receipt = await executeIngredientReplacement({
        oldSpecificationId,
        newSpecificationId,
        selectedRecipeIds: [...selectedRecipeIds],
        cookbookBaseSha256: cookbook.baseSha256,
        ingredientMasterRevision: ingredientMaster.revision,
        revisionLedgerRevision: revisions.revision,
        createdAt: new Date().toISOString(),
      }, {
        cookbook: {
          read: async () => {
            const loaded = await cookbook.readLatest();
            return { document: loaded.document, revision: loaded.baseSha256 };
          },
        },
        ingredientMaster: { read: ingredientMaster.readLatest },
        recipeRevisions: revisions.store,
      });
      await revisions.reload();
      setSubmissionState("saved");
      setMessage(`สร้างร่างสูตร ${receipt.createdRevisionIds.length} รายการแล้ว`);
      setSelectedRecipeIds(new Set());
    } catch {
      await revisions.reload();
      setSubmissionState("error");
      setMessage("สร้างร่างสูตรไม่สำเร็จ ข้อมูลอาจมีการเปลี่ยนแปลง กรุณาตรวจสอบแล้วลองใหม่");
    }
  }

  if (ingredientMaster.state === "loading" || revisions.state === "loading") {
    return <p role="status">กำลังเปิดข้อมูลสำหรับเปลี่ยนวัตถุดิบ…</p>;
  }
  if (ingredientMaster.state !== "ready" || master === null || ingredientMaster.revision === null || revisions.state === "error") {
    return <p role="alert">เปิดข้อมูลสำหรับเปลี่ยนวัตถุดิบไม่ได้ กรุณาลองใหม่อีกครั้ง</p>;
  }

  return (
    <section className="ingredient-replacement">
      <header className="page-heading">
        <div>
          <p>จัดการสูตร</p>
          <h1>เปลี่ยนวัตถุดิบในสูตร</h1>
          <p>ตรวจสอบผลกระทบก่อน แล้วเลือกเฉพาะสูตรที่ต้องการสร้างเป็นร่างใหม่</p>
        </div>
      </header>
      <form onSubmit={(event) => { void submit(event); }}>
        <section className="ingredient-replacement__selectors" aria-label="เลือกวัตถุดิบ">
          <label>วัตถุดิบเดิม
            <select value={oldSpecificationId} onChange={(event) => updatePair("from", event.target.value)}>
              <option value="">เลือกวัตถุดิบเดิม</option>
              {oldOptions.map((specification) => <option key={specification.specificationId} value={specification.specificationId}>{specification.label}</option>)}
            </select>
          </label>
          <label>วัตถุดิบใหม่
            <select value={newSpecificationId} onChange={(event) => updatePair("to", event.target.value)}>
              <option value="">เลือกวัตถุดิบใหม่</option>
              {selectable.filter(({ specificationId }) => specificationId !== oldSpecificationId)
                .map((specification) => <option key={specification.specificationId} value={specification.specificationId}>{specification.label}</option>)}
            </select>
          </label>
        </section>

        {impactState.status === "error" && (
          <p className="ingredient-replacement__warning" role="alert">
            ตรวจสอบผลกระทบไม่ได้ วัตถุดิบที่เลือกอาจไม่พร้อมใช้งาน กรุณาเลือกใหม่
          </p>
        )}

        {impact !== null && <>
          <section className="ingredient-replacement__summary" aria-label="สรุปผลกระทบ">
            <strong>{affectedRecipes.length} สูตรได้รับผลกระทบ</strong>
            <span>{impact.lines.length} รายการวัตถุดิบ</span>
          </section>
          <section className="ingredient-replacement__recipes" aria-label="สูตรที่ได้รับผลกระทบ">
            {affectedRecipes.map(({ recipeId, lines }) => {
              const first = lines[0]!;
              const missing = lines.some(({ compatibility }) => compatibility === "missing-conversion-evidence");
              return <article key={recipeId}>
                <label>
                  <input type="checkbox" checked={selectedRecipeIds.has(recipeId)} onChange={() => toggle(recipeId)} />
                  <span><strong>{first.recipeName}</strong><small>{recipeId} · {recipeKindLabel(first.recipeKind)}</small></span>
                </label>
                <ul>{lines.map((line) => <li key={line.lineId}>{line.amountText} {line.unitText}</li>)}</ul>
                {missing && <p className="ingredient-replacement__warning">ยังไม่มีหลักฐานแปลงหน่วยสำหรับวัตถุดิบใหม่</p>}
              </article>;
            })}
          </section>
          <section className="ingredient-replacement__confirmation" aria-label="ยืนยันการสร้างร่าง">
            <p>{selectedRecipeIds.size === 0
              ? "ยังไม่ได้เลือกสูตร — ระบบจะไม่แก้สูตรใด"
              : `เลือกแล้ว ${selectedRecipeIds.size} สูตร`}</p>
            <p>สูตรที่เลือกจะได้รับร่างฉบับใหม่ สูตรที่อนุมัติแล้วจะไม่ถูกแก้ไข</p>
            {selectedHasMissingEvidence && <p role="alert">สูตรที่เลือกยังขาดหลักฐานแปลงหน่วย จึงยังสร้างร่างไม่ได้</p>}
            <button className="button-link button-link--primary" type="submit" disabled={!canSubmit}>สร้างร่างสูตรที่เลือก</button>
          </section>
        </>}
        {message !== null && <p role={submissionState === "error" ? "alert" : "status"}>{message}</p>}
      </form>
    </section>
  );
}
