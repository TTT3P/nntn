import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { CookbookV6Edit } from "../../domain/cookbookV6/editCookbookV6";
import {
  inferPrimaryWorkStage,
  ingredientStagesAfterPrimaryChange,
  ingredientWorkStages,
  methodStageAfterPrimaryChange,
} from "../../domain/cookbookV6/recipeWorkSheets";
import type { CookbookV6IngredientLine, CookbookV6MethodStep, CookbookV6Recipe, CookbookV6Stage } from "../../domain/cookbookV6/types";
import { KITCHEN_PHASE_DESCRIPTIONS, KITCHEN_PHASE_LABELS } from "../../domain/work/workSheetLanguage";
import { useCookbookDocument } from "../cookbook/CookbookDocumentProvider";
import { useIngredientMaster } from "../ingredients/IngredientMasterProvider";
import { IngredientSpecificationPicker } from "../ingredients/IngredientSpecificationPicker";
import { STANDARD_PRINT_COLLECTIONS } from "../print/printCollections";
import { CUSTOM_INGREDIENT_UNIT, normalizeSelectedUnit, STANDARD_INGREDIENT_UNITS } from "./ingredientUnits";
import { decodeRecipeIdentity, encodeRecipeIdentity } from "./recipeRoute";
import "./recipe-editor.css";

type IngredientDraft = CookbookV6IngredientLine & {
  removed: boolean;
  unitSelection: string;
  customUnit: string;
  workStages: CookbookV6Stage[];
};

type MethodDraft = Omit<CookbookV6MethodStep, "stage"> & {
  stage: CookbookV6Stage | "";
  removed: boolean;
};

type RecipeDraft = Omit<CookbookV6Recipe, "ingredients" | "methodSteps" | "workDocuments"> & {
  ingredients: IngredientDraft[];
  methodSteps: MethodDraft[];
};

const STANDARD_CATEGORY_OPTIONS = STANDARD_PRINT_COLLECTIONS.flatMap((collection) => (
  collection.key === "unassigned" || collection.category === null
    ? []
    : [{ label: collection.label, value: collection.category }]
));

const WORK_STAGE_OPTIONS: { value: CookbookV6Stage; label: string }[] = [
  { value: "prep", label: KITCHEN_PHASE_LABELS.prep },
  { value: "cook", label: KITCHEN_PHASE_LABELS.cook },
  { value: "service", label: KITCHEN_PHASE_LABELS.service },
];

let localSequence = 0;

function nextId(prefix: string): string {
  localSequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${localSequence.toString(36)}`;
}

function unitDraft(unitText: string) {
  const standard = STANDARD_INGREDIENT_UNITS.some((unit) => unit === unitText);
  return {
    unitSelection: unitText === "" || standard ? unitText : CUSTOM_INGREDIENT_UNIT,
    customUnit: standard ? "" : unitText,
  };
}

function defaultIngredientWorkStages(draft: RecipeDraft): CookbookV6Stage[] {
  return draft.primaryWorkStage === undefined ? [] : [draft.primaryWorkStage];
}

function sameStages(left: readonly CookbookV6Stage[], right: readonly CookbookV6Stage[]): boolean {
  return [...left].sort().join("|") === [...right].sort().join("|");
}

function toDraft(recipe: CookbookV6Recipe): RecipeDraft {
  const { ingredients, methodSteps, workDocuments, ...recipeFields } = structuredClone(recipe);
  void workDocuments;
  return {
    ...recipeFields,
    primaryWorkStage: inferPrimaryWorkStage(recipe) ?? undefined,
    ingredients: ingredients.map((line) => ({
      ...line,
      removed: false,
      ...unitDraft(line.unitText),
      workStages: ingredientWorkStages(recipe, line.lineId),
    })),
    methodSteps: methodSteps.map((step) => ({ ...step, removed: false })),
  };
}

function buildEdits(original: CookbookV6Recipe, draft: RecipeDraft): CookbookV6Edit[] {
  const edits: CookbookV6Edit[] = [{
    type: "recipe-update",
    recipeId: original.recipeId,
    patch: {
      code: draft.code?.trim() || null,
      name: draft.name.trim(),
      kind: draft.kind,
      category: draft.category,
      active: draft.active,
      yieldText: draft.yieldText,
      operationalNotes: draft.operationalNotes,
      methodDecisionNote: draft.methodDecisionNote,
    },
  }];
  if (draft.primaryWorkStage !== undefined && draft.primaryWorkStage !== original.primaryWorkStage) {
    edits.push({
      type: "recipe-primary-work-stage-update",
      recipeId: original.recipeId,
      stage: draft.primaryWorkStage,
    });
  }
  const originalLineIds = new Set(original.ingredients.map(({ lineId }) => lineId));
  for (const line of draft.ingredients) {
    if (originalLineIds.has(line.lineId) && line.removed) {
      edits.push({ type: "ingredient-remove", recipeId: original.recipeId, lineId: line.lineId });
    }
  }
  let previousLineId: string | null = null;
  for (let index = 0; index < draft.ingredients.length; index += 1) {
    const line = draft.ingredients[index]!;
    if (line.removed) continue;
    const unitText = normalizeSelectedUnit(line.unitSelection, line.customUnit);
    if (originalLineIds.has(line.lineId)) {
      edits.push({
        type: "ingredient-update",
        recipeId: original.recipeId,
        lineId: line.lineId,
        patch: {
          name: line.name.trim(),
          kind: line.kind,
          amountText: line.amountText,
          unitText,
          ingredientId: line.ingredientId,
          componentRecipeId: line.componentRecipeId,
          servingNote: line.servingNote,
          active: line.active,
        },
      });
      const originalLine = original.ingredients.find(({ lineId }) => lineId === line.lineId)!;
      if (
        line.kind === "ingredient" &&
        line.ingredientSpecificationId !== null &&
        line.ingredientSpecificationId !== originalLine.ingredientSpecificationId
      ) {
        edits.push({
          type: "ingredient-specification-select",
          recipeId: original.recipeId,
          lineId: line.lineId,
          specificationId: line.ingredientSpecificationId,
          displayLabel: line.name,
        });
      }
      const originalStages = ingredientWorkStages(original, line.lineId);
      if (!sameStages(originalStages, line.workStages)) {
        edits.push({
          type: "ingredient-work-stages-update",
          recipeId: original.recipeId,
          lineId: line.lineId,
          stages: line.workStages,
        });
      }
    } else {
      edits.push({
        type: "ingredient-add",
        recipeId: original.recipeId,
        afterLineId: previousLineId,
        line: {
          lineId: line.lineId,
          name: line.name.trim(),
          kind: line.kind,
          amountText: line.amountText,
          unitText,
          sourceDisplayText: unitText === "" ? line.amountText : `${line.amountText} ${unitText}`,
          ingredientId: line.ingredientId,
          ingredientSpecificationId: line.ingredientSpecificationId,
          componentRecipeId: line.componentRecipeId,
          servingNote: line.servingNote,
          costBasisText: "",
          decisionStatus: "",
          selectedSource: null,
          active: line.active,
        },
        workStages: line.workStages,
      });
    }
    previousLineId = line.lineId;
  }
  draft.ingredients.filter((line) => !line.removed).forEach((line, toIndex) => {
    edits.push({ type: "ingredient-move", recipeId: original.recipeId, lineId: line.lineId, toIndex });
  });

  const originalStepIds = new Set(original.methodSteps.map(({ stepId }) => stepId));
  for (const step of draft.methodSteps) {
    if (originalStepIds.has(step.stepId) && step.removed) {
      edits.push({ type: "method-remove", recipeId: original.recipeId, stepId: step.stepId });
    }
  }
  for (const step of draft.methodSteps) {
    if (step.removed || step.stage === "") continue;
    if (originalStepIds.has(step.stepId)) {
      edits.push({
        type: "method-update",
        recipeId: original.recipeId,
        stepId: step.stepId,
        patch: { stage: step.stage, instruction: step.instruction.trim() },
      });
    } else {
      edits.push({
        type: "method-add",
        recipeId: original.recipeId,
        step: { stepId: step.stepId, stage: step.stage, instruction: step.instruction.trim(), order: step.order },
      });
    }
  }
  draft.methodSteps.filter((step) => !step.removed).forEach((step, toIndex) => {
    edits.push({ type: "method-move", recipeId: original.recipeId, stepId: step.stepId, toIndex });
  });
  return edits;
}

function moveItem<T>(values: T[], from: number, to: number): T[] {
  if (to < 0 || to >= values.length) return values;
  const next = [...values];
  const [value] = next.splice(from, 1);
  if (value !== undefined) next.splice(to, 0, value);
  return next;
}

function ingredientRoutingLabel(stages: readonly CookbookV6Stage[], primary: CookbookV6Stage | undefined): string {
  if (stages.length === 0) return "ยังไม่อยู่ในใบงาน — รายการนี้จะไม่ถูกพิมพ์";
  if (primary !== undefined && stages.length === 1 && stages[0] === primary) {
    return `อยู่ในใบ${KITCHEN_PHASE_LABELS[primary]}ตามสูตร`;
  }
  return `แยกไปใบ${stages.map((stage) => KITCHEN_PHASE_LABELS[stage]).join(" และ ")}`;
}

function methodRoutingLabel(stage: MethodDraft["stage"], primary: CookbookV6Stage | undefined): string {
  if (stage === "") return "ยังไม่อยู่ในใบงาน — ขั้นตอนนี้จะไม่ถูกพิมพ์";
  return stage === primary
    ? `อยู่ในใบ${KITCHEN_PHASE_LABELS[stage]}ตามสูตร`
    : `แยกไปใบ${KITCHEN_PHASE_LABELS[stage]}`;
}

export function RecipeEditor() {
  const { recipeId: routeSegment } = useParams();
  const cookbook = useCookbookDocument();
  const ingredientMaster = useIngredientMaster();
  const identity = routeSegment === undefined ? null : decodeRecipeIdentity(routeSegment);
  const sourceRecipe = identity === null ? undefined : cookbook.document.recipes.find((recipe) => recipe.recipeId === identity);
  const [draft, setDraft] = useState<RecipeDraft | null>(() => sourceRecipe === undefined ? null : toDraft(sourceRecipe));
  const [submitted, setSubmitted] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [advancedRoutingOpen, setAdvancedRoutingOpen] = useState(false);

  const draftChanged = sourceRecipe !== undefined && draft !== null && JSON.stringify(draft) !== JSON.stringify(toDraft(sourceRecipe));
  const hasUnsavedChanges = (draftChanged && !submitted) || cookbook.dirty;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    let acceptedHistoryIndex = typeof window.history.state?.idx === "number" ? window.history.state.idx : 0;
    let restoringHistory = false;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const guardSpaLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;
      const origin = event.target;
      const anchor = origin instanceof Element ? origin.closest("a[href]") : null;
      if (anchor === null || anchor.hasAttribute("download") || anchor.getAttribute("target") === "_blank") return;
      if (!window.confirm("มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้หรือไม่")) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const guardHistory = (event: PopStateEvent) => {
      const nextIndex = typeof event.state?.idx === "number" ? event.state.idx : null;
      if (restoringHistory) {
        restoringHistory = false;
        if (nextIndex !== null) acceptedHistoryIndex = nextIndex;
        return;
      }
      if (window.confirm("มีการแก้ไขที่ยังไม่ได้บันทึก ต้องการออกจากหน้านี้หรือไม่")) {
        if (nextIndex !== null) acceptedHistoryIndex = nextIndex;
        return;
      }
      if (nextIndex !== null && nextIndex !== acceptedHistoryIndex) {
        restoringHistory = true;
        window.history.go(acceptedHistoryIndex - nextIndex);
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("popstate", guardHistory);
    document.addEventListener("click", guardSpaLink, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("popstate", guardHistory);
      document.removeEventListener("click", guardSpaLink, true);
    };
  }, [hasUnsavedChanges]);

  const encodedId = useMemo(() => sourceRecipe === undefined ? "" : encodeRecipeIdentity(sourceRecipe.recipeId), [sourceRecipe]);
  const componentRecipes = useMemo(() => cookbook.document.recipes
    .filter((recipe) => recipe.active && recipe.recipeId !== sourceRecipe?.recipeId && (recipe.kind === "prepared_recipe" || recipe.kind === "sub_recipe"))
    .sort((left, right) => left.name.localeCompare(right.name, "th")), [cookbook.document.recipes, sourceRecipe?.recipeId]);
  const hasLegacyCategory = draft !== null
    && draft.category.trim() !== ""
    && !STANDARD_CATEGORY_OPTIONS.some(({ value }) => value === draft.category);
  const visibleLines = draft?.ingredients.filter((line) => !line.removed && line.active) ?? [];
  const visibleSteps = draft?.methodSteps.filter((step) => !step.removed) ?? [];

  if (sourceRecipe === undefined || draft === null) {
    return <section role="alert"><h1>ไม่พบสูตรอาหาร</h1><Link to="/recipes">กลับไปสูตรอาหาร</Link></section>;
  }

  function change(update: (current: RecipeDraft) => RecipeDraft) {
    setDraft((current) => current === null ? current : update(current));
    setSubmitted(false);
    setValidationMessage(null);
  }

  function patchIngredient(index: number, patch: Partial<IngredientDraft>) {
    change((current) => ({
      ...current,
      ingredients: current.ingredients.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line),
    }));
  }

  function patchMethod(index: number, patch: Partial<MethodDraft>) {
    change((current) => ({
      ...current,
      methodSteps: current.methodSteps.map((step, stepIndex) => stepIndex === index ? { ...step, ...patch } : step),
    }));
  }

  function selectPrimaryWorkStage(nextPrimary: CookbookV6Stage) {
    const currentSource = sourceRecipe;
    if (currentSource === undefined) return;
    const hadWorkDocuments = Object.keys(currentSource.workDocuments).length > 0;
    change((current) => {
      const previousPrimary = current.primaryWorkStage ?? null;
      return {
        ...current,
        primaryWorkStage: nextPrimary,
        ingredients: current.ingredients.map((line) => ({
          ...line,
          workStages: line.active
            ? ingredientStagesAfterPrimaryChange(line.workStages, previousPrimary, nextPrimary, hadWorkDocuments)
            : line.workStages,
        })),
        methodSteps: current.methodSteps.map((step) => ({
          ...step,
          stage: step.stage === ""
            ? (previousPrimary === null && !hadWorkDocuments ? nextPrimary : step.stage)
            : methodStageAfterPrimaryChange(step.stage, previousPrimary, nextPrimary, hadWorkDocuments),
        })),
      };
    });
  }

  async function save() {
    const currentDraft = draft;
    const currentSource = sourceRecipe;
    if (currentDraft === null || currentSource === undefined) return;
    if (ingredientMaster.state !== "ready") return setValidationMessage("ทะเบียนวัตถุดิบยังไม่พร้อม");
    const visibleLines = currentDraft.ingredients.filter((line) => !line.removed);
    const visibleSteps = currentDraft.methodSteps.filter((step) => !step.removed);
    if (currentDraft.name.trim() === "") return setValidationMessage("กรุณาระบุชื่อสูตร");
    if (!currentDraft.active && cookbook.document.recipes.some((recipe) =>
      recipe.active
      && recipe.recipeId !== currentSource.recipeId
      && recipe.ingredients.some((line) => line.active && line.componentRecipeId === currentSource.recipeId),
    )) return setValidationMessage("สูตรนี้ยังถูกใช้งานในสูตรอื่น จึงปิดใช้งานไม่ได้");
    if (visibleLines.some((line) => line.active && line.kind === "prepared_recipe" && line.componentRecipeId === null)) {
      return setValidationMessage("กรุณาเลือกสูตรเตรียมสำหรับรายการที่เปิดใช้งาน");
    }
    if (visibleLines.some((line) => line.active && line.kind === "prepared_recipe" && !componentRecipes.some((recipe) => recipe.recipeId === line.componentRecipeId))) {
      return setValidationMessage("สูตรเตรียมที่เลือกไม่ได้เปิดใช้งาน กรุณาเลือกสูตรอื่น");
    }
    if (visibleLines.some((line) => line.name.trim() === "")) return setValidationMessage("กรุณาระบุชื่อวัตถุดิบที่เพิ่ม");
    if (visibleSteps.some((step) => step.instruction.trim() === "")) return setValidationMessage("กรุณาระบุวิธีทำในขั้นตอนที่เพิ่ม");
    const blankStageIndex = currentDraft.methodSteps.findIndex((step) => !step.removed && step.stage === "");
    if (blankStageIndex >= 0) return setValidationMessage(`เลือกใบงานของขั้นตอนที่ ${blankStageIndex + 1}`);
    cookbook.applyEdits(buildEdits(currentSource, currentDraft));
    setSubmitted(true);
    await cookbook.save();
  }

  return (
    <form className="recipe-editor" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="recipe-editor__topline">
        <div><Link to={`/recipes/${encodedId}`}>← กลับไปดูสูตร</Link><h1>แก้ไขสูตร</h1><p>{sourceRecipe.code ?? sourceRecipe.name}</p></div>
      </div>

      {validationMessage !== null && <p role="alert">{validationMessage}</p>}
      {ingredientMaster.state !== "ready" && <p role="status">ทะเบียนวัตถุดิบยังไม่พร้อม</p>}

      <section className="content-panel recipe-editor__basics">
        <h2>ข้อมูลสูตร</h2>
        <label>รหัสสูตร<input value={draft.code ?? ""} onChange={(event) => change((current) => ({ ...current, code: event.target.value || null }))} /></label>
        <label>ชื่อสูตร<input value={draft.name} onChange={(event) => change((current) => ({ ...current, name: event.target.value }))} /></label>
        <label>ประเภทสูตร<select value={draft.kind} onChange={(event) => change((current) => ({ ...current, kind: event.target.value as CookbookV6Recipe["kind"] }))}>
          <option value="sellable_menu">เมนูขาย</option><option value="prepared_recipe">สูตรเตรียม</option><option value="sub_recipe">สูตรย่อย</option>
        </select></label>
        <div className="recipe-editor__field-help"><label>ชุดสูตร<select value={draft.category} onChange={(event) => change((current) => ({ ...current, category: event.target.value }))}>
          <option value="">ยังไม่จัดชุดสูตร</option>
          {hasLegacyCategory && <option value={draft.category}>{draft.category}</option>}
          {STANDARD_CATEGORY_OPTIONS.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
        </select></label><p>ใช้รวมสูตรประเภทเดียวกันในคลังและศูนย์พิมพ์</p></div>
        <label>ผลผลิต<input value={draft.yieldText} onChange={(event) => change((current) => ({ ...current, yieldText: event.target.value }))} placeholder="เช่น 1 หม้อ หรือ 10 ที่" /></label>
        <label className="recipe-editor__toggle"><input type="checkbox" checked={draft.active} onChange={(event) => change((current) => ({ ...current, active: event.target.checked }))} />เปิดใช้งานสูตร</label>
        <label className="recipe-editor__wide">หมายเหตุหน้าครัว<textarea value={draft.operationalNotes.join("\n")} onChange={(event) => change((current) => ({ ...current, operationalNotes: event.target.value.split("\n") }))} /></label>
      </section>

      <section className="content-panel recipe-editor__work-summary">
        <div className="recipe-editor__section-heading"><div><h2>ใบงานของสูตร</h2><p>เลือกช่วงหลักที่ครัวจะใช้สูตรนี้ ระบบจะจัดวัตถุดิบและวิธีทำให้อยู่ในใบเดียวกัน</p></div></div>
        <fieldset className="recipe-editor__primary-work-sheet" role="radiogroup">
          <legend>ใบงานหลักของสูตร</legend>
          <div className="recipe-editor__primary-options">
            {WORK_STAGE_OPTIONS.map(({ value, label }) => <label key={value}>
              <input
                aria-label={label}
                type="radio"
                name="primary-work-stage"
                checked={draft.primaryWorkStage === value}
                onChange={() => selectPrimaryWorkStage(value)}
              />
              <span><strong>{label}</strong><small>{KITCHEN_PHASE_DESCRIPTIONS[value]}</small></span>
            </label>)}
          </div>
        </fieldset>
        <div className="recipe-editor__primary-outcome" aria-live="polite">
          {draft.primaryWorkStage === undefined
            ? <p>ยังไม่ได้เลือกใบงานหลัก · รายการเดิมจะไม่ถูกย้าย</p>
            : <p>สูตรนี้ใช้ใบ{KITCHEN_PHASE_LABELS[draft.primaryWorkStage]}เป็นหลัก · วัตถุดิบ {visibleLines.length} รายการ · ขั้นตอน {visibleSteps.length} ขั้น</p>}
        </div>
      </section>

      <section className="content-panel">
        <div className="recipe-editor__section-heading"><div><h2>วัตถุดิบ</h2><p>กรอกปริมาณและหน่วยตามที่ใช้จริงในครัว</p></div><button type="button" onClick={() => change((current) => ({
          ...current,
          ingredients: [...current.ingredients, {
            lineId: nextId("ingredient"), name: "", kind: "ingredient", amountText: "", unitText: "", sourceDisplayText: "",
            ingredientId: null, ingredientSpecificationId: null, componentRecipeId: null, servingNote: "", costBasisText: "", decisionStatus: "", selectedSource: null,
            active: true, removed: false, unitSelection: "", customUnit: "", workStages: defaultIngredientWorkStages(current),
          }],
        }))}>เพิ่มวัตถุดิบ</button></div>
        <div className="recipe-editor__list">{draft.ingredients.map((line, index) => {
          const number = index + 1;
          return <fieldset className={line.removed ? "editor-row editor-row--removed" : "editor-row"} key={line.lineId} aria-label={`แถววัตถุดิบ รายการ ${number}`}>
            <legend>รายการ {number}</legend>
            {line.removed ? <><p>รอลบเมื่อบันทึก</p><button type="button" onClick={() => patchIngredient(index, { removed: false })}>เลิกทำ</button></> : <>
              <div className="editor-row__fields">
                {line.kind === "ingredient" && <IngredientSpecificationPicker
                  snapshot={ingredientMaster.snapshot}
                  value={line.ingredientSpecificationId}
                  initialLabel={line.name}
                  label={`วัตถุดิบ รายการ ${number}`}
                  disabled={ingredientMaster.state !== "ready"}
                  createHref={`/ingredients/new?returnTo=${encodeURIComponent(`/recipes/${encodedId}/edit`)}&lineId=${encodeURIComponent(line.lineId)}`}
                  onSelect={({ specificationId, displayLabel }) => patchIngredient(index, {
                    ingredientSpecificationId: specificationId,
                    ingredientId: null,
                    componentRecipeId: null,
                    name: displayLabel,
                  })}
                />}
                {line.kind === "prepared_recipe" && <label>สูตรเตรียม รายการ {number}<select required={line.active} value={line.componentRecipeId ?? ""} onChange={(event) => {
                  const componentRecipeId = event.target.value || null;
                  const selected = componentRecipes.find((recipe) => recipe.recipeId === componentRecipeId);
                  patchIngredient(index, { componentRecipeId, name: selected?.name ?? line.name });
                }}>
                  <option value="">เลือกสูตรเตรียม</option>
                  {componentRecipes.map((recipe) => <option key={recipe.recipeId} value={recipe.recipeId}>{recipe.name}{recipe.active ? "" : " (ปิดใช้งาน)"}</option>)}
                </select></label>}
                <label>ปริมาณ รายการ {number}<input inputMode="decimal" value={line.amountText} onChange={(event) => patchIngredient(index, { amountText: event.target.value })} /></label>
                <div className="editor-row__unit">
                  <label>หน่วย รายการ {number}<select value={line.unitSelection} onChange={(event) => patchIngredient(index, { unitSelection: event.target.value, customUnit: event.target.value === CUSTOM_INGREDIENT_UNIT ? line.customUnit : "" })}>
                    <option value="">ไม่ระบุหน่วย</option>{STANDARD_INGREDIENT_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}<option value={CUSTOM_INGREDIENT_UNIT}>หน่วยอื่น</option>
                  </select></label>
                  {line.unitSelection === CUSTOM_INGREDIENT_UNIT && <label>หน่วยอื่น รายการ {number}<input value={line.customUnit} onChange={(event) => patchIngredient(index, { customUnit: event.target.value })} /></label>}
                </div>
                <label>ประเภทวัตถุดิบ รายการ {number}<select value={line.kind} onChange={(event) => {
                  const kind = event.target.value as IngredientDraft["kind"];
                  patchIngredient(index, kind === "ingredient"
                    ? { kind, componentRecipeId: null }
                    : { kind, componentRecipeId: line.componentRecipeId, ingredientId: null, ingredientSpecificationId: null });
                }}><option value="ingredient">วัตถุดิบ</option><option value="prepared_recipe">สูตรเตรียม</option></select></label>
              </div>
              <p className="recipe-editor__routing-badge">{ingredientRoutingLabel(line.workStages, draft.primaryWorkStage)}</p>
              <label className="recipe-editor__toggle"><input type="checkbox" checked={line.active} onChange={(event) => patchIngredient(index, { active: event.target.checked })} />ใช้งานวัตถุดิบ รายการ {number}</label>
              <div className="editor-row__actions">
                <button type="button" aria-label={`ย้ายวัตถุดิบรายการ ${number} ขึ้น`} disabled={index === 0} onClick={() => change((current) => ({ ...current, ingredients: moveItem(current.ingredients, index, index - 1) }))}>ขึ้น</button>
                <button type="button" aria-label={`ย้ายวัตถุดิบรายการ ${number} ลง`} disabled={index === draft.ingredients.length - 1} onClick={() => change((current) => ({ ...current, ingredients: moveItem(current.ingredients, index, index + 1) }))}>ลง</button>
                <button type="button" aria-label={`ลบวัตถุดิบรายการ ${number}`} onClick={() => patchIngredient(index, { removed: true })}>ลบ</button>
              </div>
            </>}
          </fieldset>;
        })}</div>
      </section>

      <section className="content-panel">
        <div className="recipe-editor__section-heading"><div><h2>วิธีทำ</h2><p>เรียงตามลำดับที่พนักงานต้องทำจริง</p></div><button type="button" onClick={() => change((current) => ({
          ...current,
          methodSteps: [...current.methodSteps, { stepId: nextId("method"), stage: current.primaryWorkStage ?? "", instruction: "", order: current.methodSteps.length + 1, removed: false }],
        }))}>เพิ่มขั้นตอน</button></div>
        <div className="recipe-editor__list">{draft.methodSteps.map((step, index) => {
          const number = index + 1;
          return <fieldset className={step.removed ? "editor-row editor-row--removed" : "editor-row"} key={step.stepId} aria-label={`รายละเอียดวิธีทำ ขั้นตอน ${number}`}>
            <legend>ขั้นตอน {number}</legend>
            {step.removed ? <><p>รอลบเมื่อบันทึก</p><button type="button" onClick={() => patchMethod(index, { removed: false })}>เลิกทำ</button></> : <>
              <label className="recipe-editor__wide">วิธีทำ ขั้นตอน {number}<textarea value={step.instruction} onChange={(event) => patchMethod(index, { instruction: event.target.value })} /></label>
              <p className="recipe-editor__routing-badge">{methodRoutingLabel(step.stage, draft.primaryWorkStage)}</p>
              <div className="editor-row__actions">
                <button type="button" aria-label={`ย้ายขั้นตอน ${number} ขึ้น`} disabled={index === 0} onClick={() => change((current) => ({ ...current, methodSteps: moveItem(current.methodSteps, index, index - 1) }))}>ขึ้น</button>
                <button type="button" aria-label={`ย้ายขั้นตอน ${number} ลง`} disabled={index === draft.methodSteps.length - 1} onClick={() => change((current) => ({ ...current, methodSteps: moveItem(current.methodSteps, index, index + 1) }))}>ลง</button>
                <button type="button" aria-label={`ลบขั้นตอน ${number}`} onClick={() => patchMethod(index, { removed: true })}>ลบ</button>
              </div>
            </>}
          </fieldset>;
        })}</div>
      </section>

      <details className="content-panel recipe-editor__advanced-routing" open={advancedRoutingOpen}>
        <summary onClick={(event) => { event.preventDefault(); setAdvancedRoutingOpen((open) => !open); }}><strong>แยกบางรายการไปใบงานอื่น</strong><span>ใช้เมื่อรายการหนึ่งต้องไปทำคนละช่วงกับใบงานหลักเท่านั้น</span></summary>
        {advancedRoutingOpen && <div className="recipe-editor__routing-ledger">
          <section aria-labelledby="ingredient-routing-title">
            <h2 id="ingredient-routing-title">วัตถุดิบ</h2>
            {draft.ingredients.map((line, index) => {
              if (line.removed || !line.active) return null;
              const number = index + 1;
              return <fieldset className="recipe-editor__stage-membership" key={line.lineId} aria-label={`กำหนดใบงานของวัตถุดิบ รายการ ${number}`}>
                <legend>{line.name.trim() || `รายการ ${number}`}</legend>
                <div>{WORK_STAGE_OPTIONS.map(({ value, label }) => <label key={value}>
                  <input type="checkbox" checked={line.workStages.includes(value)} onChange={(event) => patchIngredient(index, {
                    workStages: event.target.checked
                      ? [...line.workStages, value]
                      : line.workStages.filter((stage) => stage !== value),
                  })} />{label}
                </label>)}</div>
                {line.workStages.length === 0 && <p>ยังไม่อยู่ในใบงาน — รายการนี้จะไม่ถูกพิมพ์</p>}
              </fieldset>;
            })}
          </section>
          <section aria-labelledby="method-routing-title">
            <h2 id="method-routing-title">วิธีทำ</h2>
            {draft.methodSteps.map((step, index) => {
              if (step.removed) return null;
              const number = index + 1;
              return <div className="recipe-editor__method-stage" key={step.stepId}>
                <label htmlFor={`method-stage-${step.stepId}`}>ใบงานของขั้นตอน ขั้นตอน {number}</label>
                <select id={`method-stage-${step.stepId}`} value={step.stage} onChange={(event) => patchMethod(index, { stage: event.target.value as MethodDraft["stage"] })}>
                  <option value="">เลือกใบงาน</option>
                  {WORK_STAGE_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
                <p>{methodRoutingLabel(step.stage, draft.primaryWorkStage)}</p>
              </div>;
            })}
          </section>
        </div>}
      </details>

      <div className="recipe-editor__savebar"><Link className="button-link" to={`/recipes/${encodedId}`}>ยกเลิก</Link><button className="button-link button-link--primary" type="submit" disabled={!hasUnsavedChanges || cookbook.saveState === "saving" || ingredientMaster.state !== "ready"}>บันทึกสูตร</button></div>
    </form>
  );
}
