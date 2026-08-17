import { startTransition, useMemo, useOptimistic } from "react";
import { useSearchParams } from "react-router-dom";
import type {
  CookbookSnapshot,
  FocalPoint,
  IngredientLine,
  MediaAsset,
  MediaCrop,
  MethodTable,
  RecipeIdentity,
  RecipeVersion,
  StepMediaLink,
  WorkDocument,
  WorkStage,
  WorkStep,
} from "../../domain/cookbook/types";
import {
  buildMediaIndex,
  buildPrintPlan,
  UnpageableDocumentError,
  UnpageableStepError,
  type MediaIndex,
  type PrintPage,
  type PrintTemplate,
  type WorkstationPage,
} from "../../domain/print/printPlanner";
import {
  evaluateRecipeCompleteness,
  type RecipeCompleteness,
} from "../../domain/review/recipeCompleteness";
import { projectKitchenSotPrintSnapshot } from "../../domain/sot/kitchenSotPrintProjection";
import { projectWorkDocuments } from "../../domain/work/workDocuments";
import { KITCHEN_PHASE_LABELS } from "../../domain/work/workSheetLanguage";
import { usePrototype } from "../../prototype/PrototypeProvider";
import { useOptionalKitchenSotDraft } from "../review/KitchenSotDraftProvider";
import { CookbookBooklet } from "./CookbookBooklet";
import { PrintCollectionPicker } from "./PrintCollectionPicker";
import { buildPrintCollections, type PrintCollectionKey } from "./printCollections";
import {
  projectPrintSet,
  type PrintSetProjection,
} from "./printSetProjection";
import { WorkstationCard } from "./WorkstationCard";
import { useOptionalCookbookDocument } from "../cookbook/CookbookDocumentProvider";
import {
  parsePrintUrlState,
  serializePrintUrlState,
  type PrintOutputIntent,
  type PrintPreviewMode,
  type PrintUrlState,
} from "./printUrlState";
import "./print.css";

type DependencyPolicy = "reference" | "include";
const EMPTY_RECIPE_IDS: RecipeIdentity[] = [];

class InvalidPrintUiSnapshotError extends Error {
  constructor() {
    super("Print Center snapshot has an invalid declared field");
    this.name = "InvalidPrintUiSnapshotError";
  }
}

class DuplicatePrintRecipeIdentityError extends Error {
  constructor() {
    super("Print Center snapshot contains duplicate recipe identity");
    this.name = "DuplicatePrintRecipeIdentityError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new InvalidPrintUiSnapshotError();
  return value;
}

function requireArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new InvalidPrintUiSnapshotError();
  return value;
}

function meaningfulString(value: unknown): value is string {
  return typeof value === "string" && value.replace(/[\s\p{Cf}]/gu, "").length > 0;
}

function captureIdentity(value: unknown): RecipeIdentity {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (meaningfulString(value)) return value;
  throw new InvalidPrintUiSnapshotError();
}

function capturePoint(value: unknown, crop: boolean): MediaCrop | FocalPoint | null {
  if (value === null) return null;
  const point = requireRecord(value);
  return crop
    ? { x: point.x as number, y: point.y as number, width: point.width as number, height: point.height as number }
    : { x: point.x as number, y: point.y as number };
}

function captureIngredient(value: unknown): IngredientLine {
  const line = requireRecord(value);
  return {
    lineKey: line.lineKey as string,
    itemName: line.itemName as string,
    itemKind: line.itemKind as IngredientLine["itemKind"],
    ingredientId: line.ingredientId as number | null,
    componentRecipeId: line.componentRecipeId as RecipeIdentity | null,
    sourceText: line.sourceText as string | null,
    sourceValue: line.sourceValue as number | null,
    sourceUnit: line.sourceUnit as string | null,
    servingNote: line.servingNote as string | null,
    decisionStatus: line.decisionStatus as string,
    selectedSource: line.selectedSource as string | null,
  };
}

function captureStep(value: unknown): WorkStep {
  const step = requireRecord(value);
  return {
    stepId: step.stepId as string,
    stage: step.stage as WorkStage,
    instruction: step.instruction as string,
    order: step.order as number,
  };
}

function captureWorkDocument(value: unknown): WorkDocument {
  const document = requireRecord(value);
  const ingredientLineKeys = requireArray(document.ingredientLineKeys);
  const steps = requireArray(document.steps);
  return {
    stage: document.stage as WorkStage,
    scalable: document.scalable as boolean,
    ingredientLineKeys: ingredientLineKeys.map((lineKey) => lineKey as string),
    steps: steps.map(captureStep),
  };
}

function captureMethodTable(value: unknown): MethodTable {
  const table = requireRecord(value);
  return {
    tableId: table.tableId as string,
    title: table.title as string,
    stage: table.stage as WorkStage,
    afterStepId: table.afterStepId as string | null,
    columns: requireArray(table.columns).map((column) => column as string),
    rows: requireArray(table.rows).map((candidate) => {
      const row = requireRecord(candidate);
      return { rowId: row.rowId as string, cells: requireArray(row.cells).map((cell) => cell as string) };
    }),
    notes: requireArray(table.notes).map((note) => note as string),
  };
}

function captureRecipe(value: unknown): RecipeVersion {
  const recipe = requireRecord(value);
  const recipeId = captureIdentity(recipe.recipeId);
  const recipeVersionId = recipe.recipeVersionId;
  const name = recipe.name;
  if (!meaningfulString(recipeVersionId) || !meaningfulString(name)) {
    throw new InvalidPrintUiSnapshotError();
  }
  const rawWorkDocuments = requireRecord(recipe.workDocuments);
  const workDocuments: RecipeVersion["workDocuments"] = {};
  for (const stage of ["prep", "cook", "service"] as const) {
    const document = rawWorkDocuments[stage];
    if (document !== undefined) workDocuments[stage] = captureWorkDocument(document);
  }
  return {
    recipeId,
    recipeVersionId,
    name,
    kind: recipe.kind as RecipeVersion["kind"],
    category: meaningfulString(recipe.category) ? recipe.category : null,
    parentRecipeIds: requireArray(recipe.parentRecipeIds).map(captureIdentity),
    reviewState: recipe.reviewState as RecipeVersion["reviewState"],
    sourceLocators: requireArray(recipe.sourceLocators).map((locator) => locator as string),
    lines: requireArray(recipe.lines).map(captureIngredient),
    methodText: recipe.methodText as string | null,
    methodDecisionNote: recipe.methodDecisionNote as string | null,
    yieldText: recipe.yieldText as string | null,
    blockers: requireArray(recipe.blockers).map((blocker) => blocker as string),
    operationalNotes: requireArray(recipe.operationalNotes).map((note) => note as string),
    methodTables: recipe.methodTables === undefined ? [] : requireArray(recipe.methodTables).map(captureMethodTable),
    workDocuments,
  };
}

function captureMediaAsset(value: unknown): MediaAsset {
  const asset = requireRecord(value);
  return {
    mediaId: asset.mediaId as string,
    url: asset.url as string,
    caption: asset.caption as string,
    altText: asset.altText as string,
    source: asset.source as string | null,
    capturedAt: asset.capturedAt as string | null,
    author: asset.author as string | null,
    reviewState: asset.reviewState as MediaAsset["reviewState"],
    localSessionOnly: asset.localSessionOnly as boolean,
    crop: capturePoint(asset.crop, true) as MediaCrop | null,
    focalPoint: capturePoint(asset.focalPoint, false) as FocalPoint | null,
    measurementAnnotation: asset.measurementAnnotation as string | null,
  };
}

function captureMediaLink(value: unknown): StepMediaLink {
  const link = requireRecord(value);
  return {
    stepId: link.stepId as string,
    mediaId: link.mediaId as string,
    order: link.order as number,
    role: link.role as StepMediaLink["role"],
    vessel: link.vessel as StepMediaLink["vessel"],
    reviewNeeded: link.reviewNeeded as boolean,
  };
}

function capturePrintSnapshot(value: unknown): CookbookSnapshot {
  const snapshot = requireRecord(value);
  const recipes = requireArray(snapshot.recipes).map(captureRecipe);
  const identities = new Set<string>();
  for (const recipe of recipes) {
    const key = identityKey(recipe.recipeId);
    if (identities.has(key)) throw new DuplicatePrintRecipeIdentityError();
    identities.add(key);
  }
  return {
    recipes,
    media: requireArray(snapshot.media).map(captureMediaAsset),
    stepMedia: requireArray(snapshot.stepMedia).map(captureMediaLink),
  };
}

function identityKey(recipeId: RecipeIdentity): string {
  return typeof recipeId === "number"
    ? `number:${String(recipeId)}`
    : `string:${JSON.stringify(recipeId)}`;
}

function publicRecipeCode(recipeId: RecipeIdentity): string | null {
  return typeof recipeId === "string" && /^(?:RCP|SRCP)-/u.test(recipeId)
    ? recipeId
    : null;
}

function compareRecipes(left: RecipeVersion, right: RecipeVersion): number {
  const byName = left.name.localeCompare(right.name, "th");
  if (byName !== 0) return byName;
  return identityKey(left.recipeId).localeCompare(identityKey(right.recipeId));
}

function isDuplicateSnapshotError(
  error: unknown,
): error is DuplicatePrintRecipeIdentityError {
  try {
    return error instanceof DuplicatePrintRecipeIdentityError;
  } catch {
    return false;
  }
}

function isUnpageableStepError(error: unknown): error is UnpageableStepError {
  try {
    return error instanceof UnpageableStepError;
  } catch {
    return false;
  }
}

function isUnpageableDocumentError(
  error: unknown,
): error is UnpageableDocumentError {
  try {
    return error instanceof UnpageableDocumentError;
  } catch {
    return false;
  }
}

function isStandardError(error: unknown): error is Error {
  try {
    return error instanceof Error;
  } catch {
    return false;
  }
}

function pageKey(page: WorkstationPage): string {
  const document = page.document;
  return [
    identityKey(document.recipeId),
    JSON.stringify(document.recipeVersionId),
    document.stage,
    String(document.multiplier),
    String(page.partNumber),
    String(page.totalParts),
  ].join(":");
}

function plannerErrorMessage(error: unknown): string {
  if (isUnpageableStepError(error)) {
    return `ขั้นตอนยาวเกินพื้นที่ A5 และไม่สามารถตัดกลางขั้นตอนได้ · สูตร ${String(error.recipeId)} · ขั้นตอน ${error.stepId}`;
  }
  if (isUnpageableDocumentError(error)) {
    const sectionLabels = {
      header: "หัวเอกสาร",
      ingredients: "วัตถุดิบ",
      operational_facts: "ข้อมูลใช้งานตามต้นฉบับ",
      media_metadata: "รายละเอียดรูป",
      combined: "องค์ประกอบรวม",
    } as const;
    return `เนื้อหาส่วน${sectionLabels[error.section]}เกินพื้นที่ A5 และไม่สามารถพิมพ์โดยตัดข้อมูลได้`;
  }
  if (isStandardError(error)) {
    return `ข้อมูลชุดพิมพ์ไม่ถูกต้อง กรุณาตรวจสูตร ใบงาน และรูปประกอบ · ${error.name}: ${error.message}`;
  }
  return "ข้อมูลชุดพิมพ์ไม่ถูกต้อง กรุณาตรวจสูตร ใบงาน และรูปประกอบ";
}

function PreviewPage({
  page,
  media,
  previewMode,
  readinessByRecipe,
  completenessByRecipe,
  componentLabelFor,
}: {
  page: PrintPage;
  media: MediaIndex;
  previewMode: PrintPreviewMode;
  readinessByRecipe: Map<string, "draft" | "ready">;
  completenessByRecipe: ReadonlyMap<string, RecipeCompleteness>;
  componentLabelFor: (componentRecipeId: RecipeIdentity) => string | null;
}) {
  if (page.kind === "station") {
    return (
      <section
        className="workstation-sheet"
        data-page-name="workstation"
        data-sheet-size="210mm × 148mm"
      >
        <WorkstationCard
          page={page}
          media={media}
          previewMode={previewMode}
          readiness={readinessByRecipe.get(identityKey(page.document.recipeId)) ?? "draft"}
          missingFields={completenessByRecipe.get(identityKey(page.document.recipeId))?.missingFields ?? []}
          componentLabelFor={componentLabelFor}
        />
      </section>
    );
  }

  return (
    <section
      className="two-up-sheet"
      data-page-name="two-up"
      data-sheet-size="210mm × 297mm"
    >
      {page.slots.map((slot) => (
        <div className="two-up-slot" key={pageKey(slot)}>
          <WorkstationCard
            page={slot}
            media={media}
            previewMode={previewMode}
            readiness={readinessByRecipe.get(identityKey(slot.document.recipeId)) ?? "draft"}
            missingFields={completenessByRecipe.get(identityKey(slot.document.recipeId))?.missingFields ?? []}
            componentLabelFor={componentLabelFor}
          />
        </div>
      ))}
    </section>
  );
}

export function PrintCenterPage({
  initialRecipeIds = EMPTY_RECIPE_IDS,
}: {
  initialRecipeIds?: RecipeIdentity[];
}) {
  const { snapshot: rawSnapshot } = usePrototype();
  const cookbookDocument = useOptionalCookbookDocument();
  const kitchenSotDraft = useOptionalKitchenSotDraft();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchParamText = searchParams.toString();
  const parsedUrlState = useMemo(
    () => parsePrintUrlState(new URLSearchParams(searchParamText), initialRecipeIds),
    [initialRecipeIds, searchParamText],
  );
  const [selectedRecipeIds, setSelectedRecipeIds] = useOptimistic(
    parsedUrlState.selectedRecipeIds,
  );
  const urlState = { ...parsedUrlState, selectedRecipeIds };
  const { printSetMode, outputIntent, stage, template, multiplierText, previewMode } = urlState;
  const selectedKeys = [...new Set(urlState.selectedRecipeIds.map(identityKey))];

  function updateUrlState(next: PrintUrlState, replace = false): void {
    startTransition(() => {
      setSelectedRecipeIds(next.selectedRecipeIds);
      setSearchParams(serializePrintUrlState(next), { replace });
    });
  }

  let snapshot: CookbookSnapshot;
  try {
    if (cookbookDocument !== null) {
      snapshot = capturePrintSnapshot(cookbookDocument.snapshot);
    } else if (kitchenSotDraft === null) {
      snapshot = capturePrintSnapshot(rawSnapshot);
    } else {
      const projected = projectKitchenSotPrintSnapshot(
        kitchenSotDraft.document,
        rawSnapshot,
      );
      snapshot = capturePrintSnapshot(projected.snapshot);
    }
  } catch (error) {
    const message = isDuplicateSnapshotError(error)
      ? "พบรหัสสูตรซ้ำในชุดข้อมูลศูนย์การพิมพ์"
      : "ข้อมูลสูตรสำหรับศูนย์การพิมพ์ไม่ถูกต้อง";
    return (
      <section className="print-center-page" aria-labelledby="print-center-title">
        <header className="print-center-header">
          <h2 id="print-center-title">ศูนย์การพิมพ์</h2>
          <p>จัดชุดใบงาน A5 หรือ A4 สำหรับพิมพ์หน้าครัว</p>
        </header>
        <section className="print-error" role="alert">
          <h3>เปิดข้อมูลศูนย์การพิมพ์ไม่ได้</h3>
          <p>{message}</p>
        </section>
      </section>
    );
  }

  const availableRecipes = [...snapshot.recipes].sort(compareRecipes);
  const completenessByRecipe = new Map(availableRecipes.map((recipe) => [
    identityKey(recipe.recipeId),
    evaluateRecipeCompleteness(recipe),
  ]));
  const completenessFor = (recipeId: RecipeIdentity): RecipeCompleteness =>
    completenessByRecipe.get(identityKey(recipeId)) ?? {
      complete: false,
      missingFields: [{ code: "review", label: "ข้อมูลที่ต้องยืนยัน" }],
    };
  const recipesByIdentity = new Map(
    availableRecipes.map((recipe) => [identityKey(recipe.recipeId), recipe]),
  );
  const selectedIds = selectedKeys.flatMap((key) => {
    const recipe = recipesByIdentity.get(key);
    return recipe === undefined ? [] : [recipe.recipeId];
  });
  const selectedRecipes = selectedKeys.flatMap((key) => {
    const recipe = recipesByIdentity.get(key);
    return recipe === undefined ? [] : [recipe];
  });
  const collections = buildPrintCollections(availableRecipes);
  const activeCollection = printSetMode.kind === "collection"
    ? collections.find(({ key }) => key === printSetMode.collectionKey) ?? null
    : null;
  const componentLabelFor = (componentRecipeId: RecipeIdentity): string | null => {
    const component = recipesByIdentity.get(identityKey(componentRecipeId));
    if (component === undefined) return null;
    const code = publicRecipeCode(component.recipeId);
    return code === null ? component.name : `${component.name} · ${code}`;
  };
  const dependencyPolicy: DependencyPolicy = printSetMode.kind === "manual"
    ? printSetMode.dependencyPolicy
    : printSetMode.kind === "daily" ? "include" : "reference";

  const parsedMultiplier = stage === "service" ? 1 : Number(multiplierText);
  const multiplierValid =
    Number.isSafeInteger(parsedMultiplier) && parsedMultiplier >= 1;
  let pages: PrintPage[] = [];
  let media: MediaIndex | null = null;
  let planningError: string | null = null;
  let bookletRecipes: RecipeVersion[] = [];
  let projection: PrintSetProjection | null = null;
  const readinessByRecipe = new Map<string, "draft" | "ready">();

  if (selectedIds.length > 0 && (outputIntent === "booklet" || multiplierValid)) {
    try {
      projection = projectPrintSet(snapshot.recipes, selectedIds, printSetMode);
      const includedRecipes = projection.fullRecipes;
      for (const recipe of includedRecipes) {
        readinessByRecipe.set(
          identityKey(recipe.recipeId),
          completenessFor(recipe.recipeId).complete ? "ready" : "draft",
        );
      }
      const printableRecipes = previewMode === "approved"
        ? includedRecipes.filter((recipe) => readinessByRecipe.get(identityKey(recipe.recipeId)) === "ready")
        : includedRecipes;
      if (outputIntent === "booklet") {
        bookletRecipes = printableRecipes;
      } else {
        const documents = projectWorkDocuments(printableRecipes, {
          stage: "all",
          multiplier: parsedMultiplier,
        });
        media = buildMediaIndex(snapshot);
        pages = buildPrintPlan(documents, media, {
          template,
          stage,
          multiplier: parsedMultiplier,
        }, componentLabelFor);
      }
    } catch (error) {
      planningError = plannerErrorMessage(error);
      projection = null;
      pages = [];
      media = null;
    }
  }

  function toggleRecipe(recipeId: RecipeIdentity, checked: boolean): void {
    const key = identityKey(recipeId);
    const selected = checked
      ? selectedKeys.includes(key)
        ? urlState.selectedRecipeIds
        : [...urlState.selectedRecipeIds, recipeId]
      : urlState.selectedRecipeIds.filter((candidate) => identityKey(candidate) !== key);
    updateUrlState({ ...urlState, selectedRecipeIds: selected });
  }

  function chooseCollection(collectionKey: PrintCollectionKey): void {
    const collection = collections.find(({ key }) => key === collectionKey);
    updateUrlState({
      ...urlState,
      printSetMode: { kind: "collection", collectionKey },
      selectedRecipeIds: collection?.recipes.map(({ recipeId }) => recipeId) ?? [],
    });
  }

  function chooseDaily(): void {
    updateUrlState({ ...urlState, printSetMode: { kind: "daily" }, selectedRecipeIds: [] });
  }

  function chooseManual(): void {
    updateUrlState({ ...urlState, printSetMode: { kind: "manual", dependencyPolicy: "reference" }, selectedRecipeIds: [] });
  }

  function clearCollection(collectionKey: PrintCollectionKey): void {
    const collectionKeys = new Set(
      collections.find(({ key }) => key === collectionKey)?.recipes.map(({ recipeId }) => identityKey(recipeId)) ?? [],
    );
    updateUrlState({
      ...urlState,
      selectedRecipeIds: urlState.selectedRecipeIds.filter((recipeId) => !collectionKeys.has(identityKey(recipeId))),
    });
  }

  function selectAllCollection(collectionKey: PrintCollectionKey): void {
    const selected = new Set(selectedKeys);
    const additions = collections.find(({ key }) => key === collectionKey)?.recipes
      .filter(({ recipeId }) => !selected.has(identityKey(recipeId)))
      .map(({ recipeId }) => recipeId) ?? [];
    updateUrlState({ ...urlState, selectedRecipeIds: [...urlState.selectedRecipeIds, ...additions] });
  }

  function chooseOutput(next: PrintOutputIntent): void {
    let nextMode = printSetMode;
    if (next === "booklet") {
      if (printSetMode.kind === "manual") {
        nextMode = { kind: "manual", dependencyPolicy: "reference" };
      }
      updateUrlState({ ...urlState, outputIntent: next, printSetMode: nextMode });
      return;
    }
    if (printSetMode.kind === "manual") nextMode = { kind: "manual", dependencyPolicy: "include" };
    updateUrlState({
      ...urlState,
      outputIntent: next,
      printSetMode: nextMode,
      template: next === "master" ? "two-up" : "station",
    });
  }

  const outputCount = outputIntent === "booklet" ? bookletRecipes.length : pages.length;
  const printDisabled = selectedIds.length === 0
    || (outputIntent !== "booklet" && !multiplierValid)
    || planningError !== null
    || outputCount === 0;

  return (
    <section className="print-center-page" aria-labelledby="print-center-title">
      <header className="print-center-header">
        <div>
          <p className="print-center-header__eyebrow">งานพิมพ์เอกสารครัว</p>
          <h2 id="print-center-title">ศูนย์การพิมพ์</h2>
          <p>จัดชุดใบงาน A5 หรือ A4 สำหรับพิมพ์หน้าครัว</p>
        </div>
        <p className="print-center-header__note">ข้อมูลที่มีแสดงทันที · ช่องว่างเติมภายหลังได้</p>
      </header>

      <div className="print-workspace">
        <form className="print-sidebar" onSubmit={(event) => event.preventDefault()}>
          <div className="print-sidebar__scroll">
            <PrintCollectionPicker
              collections={collections}
              activeMode={printSetMode.kind}
              activeCollectionKey={printSetMode.kind === "collection" ? printSetMode.collectionKey : null}
              selectedRecipeKeys={selectedKeys}
              onChooseCollection={chooseCollection}
              onChooseDaily={chooseDaily}
              onChooseManual={chooseManual}
              onToggleRecipe={toggleRecipe}
              onSelectAll={selectAllCollection}
              onClearCollection={clearCollection}
              completenessFor={completenessFor}
            />

            <fieldset className="print-intents">
              <legend>2. พิมพ์เพื่อใช้อะไร</legend>
              <div>
                <button type="button" aria-pressed={outputIntent === "master"} onClick={() => chooseOutput("master")}>
                  <span aria-hidden="true">▤</span><strong>A4 สูตรเต็ม</strong><small>สูตรอ้างอิงฉบับเต็ม</small>
                </button>
                <button type="button" aria-pressed={outputIntent === "station"} onClick={() => chooseOutput("station")}>
                  <span aria-hidden="true">✓</span><strong>A5 ใบงาน</strong><small>ใช้ตามช่วงงานครัว</small>
                </button>
                <button type="button" aria-pressed={outputIntent === "booklet"} onClick={() => chooseOutput("booklet")}>
                  <span aria-hidden="true">▥</span><strong>พิมพ์เป็นเล่ม</strong><small>ปก สารบัญ และสูตร</small>
                </button>
              </div>
            </fieldset>

            <section className="print-selected" aria-label="รายการที่เลือก" aria-live="polite">
              <header><strong>เลือกแล้ว {selectedRecipes.length} สูตร</strong><button type="button" onClick={() => updateUrlState({ ...urlState, selectedRecipeIds: [] })}>ล้างการเลือก</button></header>
              {selectedRecipes.length === 0
                ? <p>เลือกสูตรจากชุดด้านบน</p>
                : <div>{selectedRecipes.map((recipe) => <span className="print-selected-chip" key={identityKey(recipe.recipeId)}>{recipe.name}</span>)}</div>}
            </section>

            <label className="print-dependency-policy">
              <span><strong>3. สูตรประกอบ</strong><small>กำหนดว่าต้องแนบสูตรที่อ้างอิงหรือไม่</small></span>
              <select
                aria-label="สูตรประกอบ"
                value={dependencyPolicy}
                disabled={printSetMode.kind !== "manual"}
                onChange={(event) => updateUrlState({ ...urlState, printSetMode: { kind: "manual", dependencyPolicy: event.target.value as DependencyPolicy } })}
              >
                <option value="reference">ใช้คู่มือเตรียมกลาง</option>
                <option value="include">แนบของที่ต้องเตรียมครั้งเดียว</option>
              </select>
            </label>

            {outputIntent !== "booklet" && (
              <details className="print-advanced">
                <summary>ตั้งค่าการพิมพ์เพิ่มเติม</summary>
                <div className="print-control-grid">
                  <label>
                    เลือกใบงานที่จะพิมพ์
                    <select value={stage} onChange={(event) => {
                      const nextStage = event.target.value as WorkStage | "all";
                      updateUrlState({ ...urlState, stage: nextStage, multiplierText: nextStage === "service" ? "1" : multiplierText });
                    }}>
                      <option value="all">ทุกใบงาน</option>
                      <option value="prep">{KITCHEN_PHASE_LABELS.prep}</option>
                      <option value="cook">{KITCHEN_PHASE_LABELS.cook}</option>
                      <option value="service">{KITCHEN_PHASE_LABELS.service}</option>
                    </select>
                  </label>
                  <label>
                    รูปแบบกระดาษ
                    <select value={template} onChange={(event) => {
                      const nextTemplate = event.target.value as PrintTemplate;
                      updateUrlState({ ...urlState, template: nextTemplate, outputIntent: nextTemplate === "two-up" ? "master" : "station" });
                    }}>
                      <option value="auto">แนะนำอัตโนมัติ</option>
                      <option value="station">A5 ใบงาน</option>
                      <option value="two-up">A4 สองใบต่อหน้า</option>
                    </select>
                  </label>
                  <label>
                    <span id="print-multiplier-label">จำนวนรอบการผลิต</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      disabled={stage === "service"}
                      value={stage === "service" ? "1" : multiplierText}
                      aria-invalid={!multiplierValid}
                      aria-labelledby="print-multiplier-label"
                      aria-describedby={`print-multiplier-help${!multiplierValid ? " print-multiplier-error" : ""}`}
                      onChange={(event) => updateUrlState({ ...urlState, multiplierText: event.target.value }, true)}
                    />
                    <small id="print-multiplier-help">จำนวนรอบจะแสดงบนใบงานที่รองรับ ปริมาณข้อความเดิมไม่เปลี่ยนอัตโนมัติ</small>
                  </label>
                  <label>
                    แสดงสูตรสถานะ
                    <select value={previewMode} onChange={(event) => updateUrlState({ ...urlState, previewMode: event.target.value as PrintPreviewMode })}>
                      <option value="draft">ทุกสถานะ (รวมรอข้อมูล)</option>
                      <option value="approved">เฉพาะข้อมูลครบ</option>
                    </select>
                  </label>
                </div>
              </details>
            )}

            {outputIntent === "booklet" && (
              <label className="print-booklet-status">
                แสดงสูตรสถานะ
                <select value={previewMode} onChange={(event) => updateUrlState({ ...urlState, previewMode: event.target.value as PrintPreviewMode })}>
                  <option value="draft">ทุกสถานะ (รวมรอข้อมูล)</option>
                  <option value="approved">เฉพาะข้อมูลครบ</option>
                </select>
              </label>
            )}

            {outputIntent !== "booklet" && !multiplierValid && (
              <p id="print-multiplier-error" role="alert">ตัวคูณต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป</p>
            )}
          </div>

          <footer className="print-sidebar__footer">
            <p><strong>{selectedRecipes.length} สูตร</strong><span>{outputCount} {outputIntent === "booklet" ? "หน้าสูตร" : "แผ่น"}</span></p>
            <button type="button" disabled={printDisabled} onClick={() => window.print()}>พิมพ์ชุดที่เลือก</button>
          </footer>
        </form>

        <section className="print-proof" aria-label="ตรวจตัวอย่างก่อนพิมพ์">
          <header className="print-proof__header">
            <div><strong>{outputIntent === "booklet" ? "เล่มคู่มือสูตรครัว" : outputIntent === "master" ? "A4 สูตรเต็ม" : "A5 ใบงาน"}</strong><span>ตรวจรายการและหน้ากระดาษก่อนพิมพ์</span></div>
            {projection !== null && (
              <div>
                <span>{activeCollection?.label ?? (printSetMode.kind === "daily" ? "ชุดงานวันนี้" : "ชุดเลือกเอง")}</span>
                <span>{selectedRecipes.length} สูตร</span>
                <span>{outputCount} {outputIntent === "booklet" ? "หน้าสูตร" : "แผ่น"}</span>
                <span>อ้างอิงสูตรนอกชุด {projection.externalReferences.length} สูตร</span>
                <span>{projection.duplicateFree ? "ไม่มีเอกสารซ้ำ" : "พบเอกสารซ้ำ"}</span>
              </div>
            )}
          </header>

          <div className="print-proof__canvas">
            {planningError !== null && (
              <section className="print-error" role="alert" aria-labelledby="print-error-title">
                <h3 id="print-error-title">สร้างตัวอย่างพิมพ์ไม่ได้</h3>
                <p>{planningError}</p>
              </section>
            )}

            {selectedIds.length === 0 && <p className="print-empty-state" role="status">เลือกอย่างน้อยหนึ่งสูตรเพื่อสร้างชุดพิมพ์</p>}
            {selectedIds.length > 0 && (outputIntent === "booklet" || multiplierValid) && planningError === null && outputCount === 0 && (
              <p className="print-empty-state" role="status">ไม่มีใบงานที่ตรงกับช่วงงานและชุดที่เลือก</p>
            )}

            {outputIntent === "booklet" && bookletRecipes.length > 0 && (
              <CookbookBooklet
                recipes={bookletRecipes}
                allRecipes={availableRecipes}
                readinessFor={(recipeId) => readinessByRecipe.get(identityKey(recipeId)) ?? "draft"}
                completenessFor={completenessFor}
              />
            )}

            {outputIntent !== "booklet" && media !== null && pages.length > 0 && (
              <div className="print-preview" aria-label="ตัวอย่างชุดพิมพ์">
                {pages.map((page, index) => (
                  <PreviewPage
                    key={page.kind === "station" ? pageKey(page) : `two-up:${String(index)}:${page.slots.map(pageKey).join("|")}`}
                    page={page}
                    media={media}
                    previewMode={previewMode}
                    readinessByRecipe={readinessByRecipe}
                    completenessByRecipe={completenessByRecipe}
                    componentLabelFor={componentLabelFor}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}
