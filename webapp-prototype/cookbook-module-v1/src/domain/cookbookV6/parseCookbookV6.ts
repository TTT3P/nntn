import type {
  CookbookV6BlockerEvidence,
  CookbookV6Document,
  CookbookV6IngredientLine,
  CookbookV6MethodStep,
  CookbookV6MethodTable,
  CookbookV6ConfigKind,
  CookbookV6MenuComponent,
  CookbookV6PortionSpec,
  CookbookV6Recipe,
  CookbookV6RecordRole,
  CookbookV6Stage,
  CookbookV6VariantAxis,
  CookbookV6WorkDocument,
} from "./types.ts";

const STAGES: CookbookV6Stage[] = ["prep", "cook", "service"];

function invalid(): never {
  throw new Error("INVALID_COOKBOOK_DOCUMENT");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : invalid();
}

function meaningfulString(value: unknown): string {
  const text = stringValue(value);
  return text.trim().length > 0 ? text : invalid();
}

function nullableString(value: unknown): string | null {
  return value === null ? null : stringValue(value);
}

function booleanValue(value: unknown): boolean {
  return typeof value === "boolean" ? value : invalid();
}

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : invalid();
}

function positiveNumber(value: unknown): number {
  const number = finiteNumber(value);
  return number > 0 ? number : invalid();
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) invalid();
  return value.map(stringValue);
}

function identity(value: unknown): string | number | null {
  if (value === null) return null;
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return invalid();
}

function sha256(value: unknown): string {
  const text = stringValue(value);
  return /^[0-9a-f]{64}$/u.test(text) ? text : invalid();
}

function parseIngredient(value: unknown): CookbookV6IngredientLine {
  if (!isRecord(value)) invalid();
  const kind = value.kind;
  if (kind !== "ingredient" && kind !== "prepared_recipe") invalid();
  const line: CookbookV6IngredientLine = {
    lineId: meaningfulString(value.lineId),
    name: meaningfulString(value.name),
    kind,
    amountText: stringValue(value.amountText),
    unitText: stringValue(value.unitText),
    sourceDisplayText: stringValue(value.sourceDisplayText),
    ingredientId: identity(value.ingredientId),
    ingredientSpecificationId: nullableString(value.ingredientSpecificationId ?? null),
    componentRecipeId: nullableString(value.componentRecipeId),
    servingNote: stringValue(value.servingNote),
    costBasisText: stringValue(value.costBasisText ?? ""),
    decisionStatus: stringValue(value.decisionStatus ?? ""),
    selectedSource: nullableString(value.selectedSource ?? null),
    active: booleanValue(value.active),
  };
  if (line.kind === "ingredient" && line.componentRecipeId !== null) invalid();
  if (line.kind === "prepared_recipe" && line.ingredientSpecificationId !== null) invalid();
  return line;
}

function parseMethodStep(value: unknown): CookbookV6MethodStep {
  if (!isRecord(value)) invalid();
  if (!STAGES.includes(value.stage as CookbookV6Stage)) invalid();
  return {
    stepId: meaningfulString(value.stepId),
    stage: value.stage as CookbookV6Stage,
    instruction: meaningfulString(value.instruction),
    order: finiteNumber(value.order),
  };
}

function parseMethodTable(value: unknown): CookbookV6MethodTable {
  if (!isRecord(value) || !STAGES.includes(value.stage as CookbookV6Stage) ||
    !Array.isArray(value.columns) || !Array.isArray(value.rows) || !Array.isArray(value.notes)) invalid();
  const columns = value.columns.map(meaningfulString);
  if (columns.length < 2) invalid();
  const rows = value.rows.map((candidate) => {
    if (!isRecord(candidate) || !Array.isArray(candidate.cells)) invalid();
    const cells = candidate.cells.map(meaningfulString);
    if (cells.length !== columns.length) invalid();
    return { rowId: meaningfulString(candidate.rowId), cells };
  });
  if (rows.length === 0 || new Set(rows.map(({ rowId }) => rowId)).size !== rows.length) invalid();
  return {
    tableId: meaningfulString(value.tableId),
    title: meaningfulString(value.title),
    stage: value.stage as CookbookV6Stage,
    afterStepId: nullableString(value.afterStepId),
    columns,
    rows,
    notes: value.notes.map(meaningfulString),
  };
}

function parsePortionSpec(value: unknown): CookbookV6PortionSpec | null {
  if (value === null) return null;
  if (!isRecord(value)) invalid();
  return {
    amountText: meaningfulString(value.amountText),
    unitText: meaningfulString(value.unitText),
  };
}

function parseMenuComponent(value: unknown): CookbookV6MenuComponent {
  if (!isRecord(value)) invalid();
  return { recipeId: meaningfulString(value.recipeId), qty: positiveNumber(value.qty) };
}

function parseConfiguration(value: Record<string, unknown>, kind: CookbookV6Recipe["kind"],
  methodSteps: CookbookV6MethodStep[]) {
  if (value.branchId !== undefined || value.beefGradeDelta !== undefined) invalid();
  if (value.recordRole === undefined) {
    if (["configKind", "portionSpec", "variantAxis", "variantValue", "components"]
      .some((field) => value[field] !== undefined)) invalid();
    return {};
  }
  const recordRole = value.recordRole;
  if (recordRole !== "recipe_master" && recordRole !== "menu_config") invalid();
  const configKind = value.configKind;
  if (configKind !== null && configKind !== "size" && configKind !== "portion" && configKind !== "set" &&
    configKind !== "variant" && configKind !== "costing_aggregate") invalid();
  const portionSpec = parsePortionSpec(value.portionSpec);
  const variantAxis = nullableString(value.variantAxis);
  if (variantAxis !== null && variantAxis !== "meat" && variantAxis !== "doneness") invalid();
  const variantValue = stringValue(value.variantValue);
  if (!Array.isArray(value.components)) invalid();
  const components = value.components.map(parseMenuComponent);
  if (new Set(components.map(({ recipeId }) => recipeId)).size !== components.length) invalid();

  if (recordRole === "recipe_master") {
    if (configKind !== null || portionSpec !== null || variantAxis !== null ||
      variantValue !== "" || components.length > 0) invalid();
  } else {
    if (kind !== "sellable_menu" || methodSteps.length > 0 ||
      stringValue(value.yieldText).trim() !== "") invalid();
    if ((configKind === null || configKind === "costing_aggregate") &&
      (portionSpec !== null || variantAxis !== null || variantValue !== "" || components.length > 0)) invalid();
    if ((configKind === "size" || configKind === "portion") &&
      (variantAxis !== null || variantValue !== "" || components.length > 0)) invalid();
    if (configKind === "set" &&
      (portionSpec !== null || variantAxis !== null || variantValue !== "")) invalid();
    if (configKind === "variant" && (portionSpec !== null || components.length > 0)) invalid();
  }
  return {
    recordRole: recordRole as CookbookV6RecordRole,
    configKind: configKind as CookbookV6ConfigKind | null,
    portionSpec,
    variantAxis: variantAxis as CookbookV6VariantAxis | null,
    variantValue,
    components,
  };
}

function parseBlocker(value: unknown): CookbookV6BlockerEvidence {
  if (!isRecord(value)) invalid();
  const resolved = booleanValue(value.resolved);
  const resolutionKind = value.resolutionKind;
  if (resolutionKind !== undefined &&
    resolutionKind !== "evidence_supplied" && resolutionKind !== "not_applicable") invalid();
  if (!resolved && resolutionKind !== undefined) invalid();
  return {
    code: meaningfulString(value.code),
    message: meaningfulString(value.message),
    resolved,
    resolvedNote: stringValue(value.resolvedNote),
    resolvedAt: stringValue(value.resolvedAt),
    ...(resolutionKind === undefined ? {} : { resolutionKind }),
  };
}

function parseWorkDocument(value: unknown, stage: CookbookV6Stage): CookbookV6WorkDocument {
  if (!isRecord(value) || value.stage !== stage) invalid();
  return {
    stage,
    scalable: booleanValue(value.scalable),
    ingredientLineIds: stringArray(value.ingredientLineIds),
    stepIds: stringArray(value.stepIds),
  };
}

function parseRecipe(value: unknown): CookbookV6Recipe {
  if (!isRecord(value)) invalid();
  const kind = value.kind;
  if (kind !== "sellable_menu" && kind !== "prepared_recipe" && kind !== "sub_recipe") invalid();
  if (!Array.isArray(value.ingredients) || !Array.isArray(value.methodSteps) || !Array.isArray(value.blockers)) invalid();
  if (!isRecord(value.workDocuments) || !isRecord(value.lineage)) invalid();

  const ingredients = value.ingredients.map(parseIngredient);
  const methodSteps = value.methodSteps.map(parseMethodStep);
  const methodTables = value.methodTables === undefined
    ? undefined
    : Array.isArray(value.methodTables) ? value.methodTables.map(parseMethodTable) : invalid();
  if (new Set(ingredients.map(({ lineId }) => lineId)).size !== ingredients.length) invalid();
  if (new Set(methodSteps.map(({ stepId }) => stepId)).size !== methodSteps.length) invalid();
  if (methodTables !== undefined &&
    new Set(methodTables.map(({ tableId }) => tableId)).size !== methodTables.length) invalid();
  const configuration = parseConfiguration(value, kind, methodSteps);

  const workDocuments: CookbookV6Recipe["workDocuments"] = {};
  for (const stage of STAGES) {
    if (value.workDocuments[stage] !== undefined) {
      workDocuments[stage] = parseWorkDocument(value.workDocuments[stage], stage);
    }
  }
  const lineIds = new Set(ingredients.map(({ lineId }) => lineId));
  const stepIds = new Set(methodSteps.map(({ stepId }) => stepId));
  if (methodTables?.some(({ afterStepId }) => afterStepId !== null && !stepIds.has(afterStepId)) === true) invalid();
  for (const document of Object.values(workDocuments)) {
    if (document.ingredientLineIds.some((lineId) => !lineIds.has(lineId))) invalid();
    if (document.stepIds.some((stepId) => !stepIds.has(stepId))) invalid();
  }

  const source = value.lineage.source;
  if (source !== "v5" && source !== "catalog") invalid();
  if (value.primaryWorkStage !== undefined && !STAGES.includes(value.primaryWorkStage as CookbookV6Stage)) invalid();
  return {
    recipeId: meaningfulString(value.recipeId),
    code: nullableString(value.code),
    name: meaningfulString(value.name),
    kind,
    category: stringValue(value.category),
    ...(value.primaryWorkStage === undefined
      ? {}
      : { primaryWorkStage: value.primaryWorkStage as CookbookV6Stage }),
    active: booleanValue(value.active),
    reviewState: stringValue(value.reviewState),
    sourceLocators: stringArray(value.sourceLocators),
    yieldText: stringValue(value.yieldText),
    operationalNotes: stringArray(value.operationalNotes),
    methodDecisionNote: stringValue(value.methodDecisionNote),
    ingredients,
    methodSteps,
    ...(methodTables === undefined ? {} : { methodTables }),
    ...configuration,
    blockers: value.blockers.map(parseBlocker),
    workDocuments,
    parentRecipeIds: stringArray(value.parentRecipeIds),
    lineage: { source, sourceRecipeId: identity(value.lineage.sourceRecipeId) },
  };
}

export function parseCookbookV6(value: unknown): CookbookV6Document {
  if (!isRecord(value) || value.schemaVersion !== "6.0.0" || !isRecord(value.derivedFrom) || !Array.isArray(value.recipes)) {
    invalid();
  }
  const recipes = value.recipes.map(parseRecipe);
  const recipeIds = new Set(recipes.map(({ recipeId }) => recipeId));
  if (recipeIds.size !== recipes.length) invalid();
  for (const recipe of recipes) {
    for (const line of recipe.ingredients) {
      if (line.componentRecipeId !== null && !recipeIds.has(line.componentRecipeId)) invalid();
    }
    if (recipe.parentRecipeIds.some((recipeId) => !recipeIds.has(recipeId))) invalid();
    if (recipe.components?.some(({ recipeId }) => !recipeIds.has(recipeId)) === true) invalid();
    if (recipe.recordRole === "recipe_master" && recipe.parentRecipeIds.some((recipeId) =>
      recipes.find((candidate) => candidate.recipeId === recipeId)?.recordRole === "menu_config")) invalid();
  }
  const dependencies = new Map(recipes.map((recipe) => [recipe.recipeId, [
    ...recipe.parentRecipeIds,
    ...(recipe.components?.map(({ recipeId }) => recipeId) ?? []),
  ]]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (recipeId: string) => {
    if (visiting.has(recipeId)) invalid();
    if (visited.has(recipeId)) return;
    visiting.add(recipeId);
    for (const dependencyId of dependencies.get(recipeId) ?? []) visit(dependencyId);
    visiting.delete(recipeId);
    visited.add(recipeId);
  };
  for (const recipe of recipes) visit(recipe.recipeId);
  return {
    schemaVersion: "6.0.0",
    generatedAt: meaningfulString(value.generatedAt),
    derivedFrom: {
      v5Path: meaningfulString(value.derivedFrom.v5Path),
      v5Sha256: sha256(value.derivedFrom.v5Sha256),
      catalogSha256: sha256(value.derivedFrom.catalogSha256),
    },
    recipes,
  };
}
