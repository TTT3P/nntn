import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function byText(left, right) {
  return String(left).localeCompare(String(right), "en");
}

function byRecipeCode(left, right) {
  return byText(left.code ?? left.rcp_code ?? left.recipeCode, right.code ?? right.rcp_code ?? right.recipeCode);
}

function renderedClassification(recipe) {
  if (recipe.is_active !== true) return "inactive_or_deprecated";
  if (recipe.category === null) return "null_category_excluded_by_neq";
  if (recipe.category === "เซ็ต/ดีล") return "set_or_deal_excluded";
  if (String(recipe.rcp_code).startsWith("PKG-")) return "packaging_excluded";
  return "rendered";
}

function methodAuditIndex(audit) {
  const index = new Map();
  for (const entry of audit.legacyMethodCandidates ?? []) index.set(entry.recipeCode, "legacy_method_candidate");
  for (const entry of audit.manualMethodComparisons ?? []) index.set(entry.recipeCode, "manual_method_comparison");
  for (const entry of audit.v6OnlyMethods ?? []) index.set(entry.recipeCode, "v6_only_method");
  for (const code of audit.missingMethodsBoth ?? []) index.set(code, "missing_method_both");
  return index;
}

function originEvidenceFor(coverageEntry, extractionBySource) {
  return [...(coverageEntry?.evidence ?? [])]
    .sort((left, right) => left.authorityRank - right.authorityRank ||
      byText(left.sourceId, right.sourceId) || byText(left.sourceLocator, right.sourceLocator))
    .map((reference) => {
      const extraction = extractionBySource.get(reference.sourceId);
      const block = extraction?.status === "extracted"
        ? extraction.blocks.find(({ sourceLocator }) => sourceLocator === reference.sourceLocator)
        : undefined;
      return {
        ...reference,
        rawText: block?.rawText ?? null,
      };
    });
}

function methodReconciliation(sopRows) {
  const latest = sopRows[0];
  if (!latest || typeof latest.steps_freeform !== "string" || latest.steps_freeform.trim().length === 0) {
    return {
      state: "missing",
      classification: "none",
      selectedSourceId: null,
      selectedValue: null,
      ownerReviewState: "required",
    };
  }
  return {
    state: "proposed",
    classification: "web_baseline",
    selectedSourceId: "legacy-cookbook-db",
    selectedValue: latest.steps_freeform,
    sourceLocator: `cookingbook.sop_steps:id=${latest.id}`,
    ownerReviewState: "required",
  };
}

function webInventory(recipes) {
  const counts = new Map();
  for (const recipe of recipes) counts.set(recipe.rcp_code, (counts.get(recipe.rcp_code) ?? 0) + 1);
  return [...recipes]
    .sort((left, right) => byRecipeCode(left, right) || left.id - right.id)
    .map((recipe) => ({
      recipeCode: recipe.rcp_code,
      recipeId: recipe.id,
      renderedClassification: renderedClassification(recipe),
      duplicateCode: counts.get(recipe.rcp_code) > 1,
      rawRow: recipe,
    }));
}

export function buildCookbookReconciliation({ catalog, coverage, extraction, structuredOrigin, quantityComparison, legacy, audit }) {
  const recipes = legacy.tables.recipes;
  const bomItems = legacy.tables.bom_items;
  const ingredients = legacy.tables.ingredients;
  const sopSteps = legacy.tables.sop_steps;
  const legacyByCode = new Map(recipes.map((recipe) => [recipe.rcp_code, recipe]));
  const ingredientById = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const coverageByCode = new Map(coverage.catalogEntries.map((entry) => [entry.recipeCode, entry]));
  const extractionBySource = new Map(extraction.results.map((entry) => [entry.sourceId, entry]));
  const structuredByCode = new Map(structuredOrigin.recipes.map((entry) => [entry.recipeCode, entry]));
  const quantityComparisonByCode = new Map(quantityComparison.recipes.map((entry) => [entry.recipeCode, entry]));
  const auditByCode = methodAuditIndex(audit);
  const catalogCodes = new Set(catalog.map(({ code }) => code));

  const recipeReports = [...catalog].sort(byRecipeCode).map((catalogRecipe) => {
    const legacyRecipe = legacyByCode.get(catalogRecipe.code) ?? null;
    const originEvidence = originEvidenceFor(coverageByCode.get(catalogRecipe.code), extractionBySource);
    const structuredRecipe = structuredByCode.get(catalogRecipe.code) ?? {
      recipeCode: catalogRecipe.code,
      sourceRecords: [],
      amendments: [],
    };
    const ownerDocxSourceRecords = structuredRecipe.sourceRecords.filter(({ sourceClass }) =>
      sourceClass === "owner_docx");
    const ownerDocxReviewRecords = ownerDocxSourceRecords.filter(({ sourceRole }) =>
      sourceRole !== "lineage_only");
    const latestCompiledOrigin = structuredRecipe.sourceRecords.find(({ sourceClass, selectedAsLatestCompiledBaseline }) =>
      sourceClass === "compiled_reference" && selectedAsLatestCompiledBaseline) ?? null;
    const originQuantityCandidates = [
      ...ownerDocxReviewRecords.flatMap(({ quantities }) => quantities),
      ...(latestCompiledOrigin?.quantities ?? []),
    ];
    const originMethodCandidates = [
      ...ownerDocxReviewRecords.flatMap(({ methodSteps }) => methodSteps),
      ...(latestCompiledOrigin?.methodSteps ?? []),
    ];
    const recipeBom = legacyRecipe === null
      ? []
      : bomItems.filter(({ recipe_id }) => recipe_id === legacyRecipe.id)
        .sort((left, right) => left.line_no - right.line_no || left.id - right.id);
    const recipeSop = legacyRecipe === null
      ? []
      : sopSteps.filter(({ recipe_id }) => recipe_id === legacyRecipe.id)
        .sort((left, right) => right.version - left.version || right.id - left.id);
    const legacyQuantities = recipeBom.map((rawRow) => ({
      evidenceId: `legacy-bom:${rawRow.id}`,
      sourceId: "legacy-cookbook-db",
      sourceLocator: `cookingbook.bom_items:id=${rawRow.id}`,
      state: "legacy_derived_untraced",
      selectedAsKitchenQuantity: false,
      rawRow,
      ingredient: rawRow.ingredient_id === null ? null : ingredientById.get(rawRow.ingredient_id) ?? null,
    }));
    const componentRelationships = recipeBom
      .filter(({ sub_recipe_id }) => sub_recipe_id !== null)
      .map((rawRow) => ({
        evidenceId: `legacy-component:${rawRow.id}`,
        sourceId: "legacy-cookbook-db",
        sourceLocator: `cookingbook.bom_items:id=${rawRow.id}`,
        state: "web_baseline",
        ownerReviewState: "required",
        rawRow,
        candidateRecipe: recipes.find(({ id }) => id === rawRow.sub_recipe_id) ?? null,
      }));
    return {
      recipeCode: catalogRecipe.code,
      catalogRecipe,
      originCoverageState: coverageByCode.get(catalogRecipe.code)?.state ?? "not_found",
      originEvidence,
      originFieldParsingState: structuredRecipe.sourceRecords.length > 0 || structuredRecipe.amendments.length > 0
        ? "structured_candidates_ready_for_review"
        : "origin_not_found",
      latestCompiledOrigin,
      originOwnerDocxRecords: ownerDocxSourceRecords,
      originHistoryRecords: structuredRecipe.sourceRecords.filter(({ sourceClass, selectedAsLatestCompiledBaseline, sourceRole }) =>
        (sourceClass === "compiled_reference" && !selectedAsLatestCompiledBaseline) ||
        (sourceClass === "owner_docx" && sourceRole === "lineage_only")),
      originQuantityCandidates,
      originMethodCandidates,
      originYieldCandidate: latestCompiledOrigin?.yieldEvidence ?? null,
      originAmendments: structuredRecipe.amendments,
      compiledLegacyQuantityComparison: quantityComparisonByCode.get(catalogRecipe.code) ?? {
        recipeCode: catalogRecipe.code,
        comparisons: [],
        unmatchedLegacyRows: [],
      },
      legacyRecipe,
      legacyQuantities,
      legacySopRows: recipeSop,
      methodReconciliation: methodReconciliation(recipeSop),
      yieldReconciliation: legacyRecipe?.yield_pct === null || legacyRecipe?.yield_pct === undefined
        ? { state: "missing", classification: "none", selectedValue: null, ownerReviewState: "required" }
        : {
          state: "proposed",
          classification: "web_baseline",
          selectedValue: legacyRecipe.yield_pct,
          sourceLocator: `cookingbook.recipes:id=${legacyRecipe.id}:yield_pct`,
          ownerReviewState: "required",
        },
      componentRelationships,
      sopAuditCategory: auditByCode.get(catalogRecipe.code) ?? "outside_rendered_sop_audit",
    };
  });

  const inventory = webInventory(recipes);
  const webOnlyRecipes = recipes.filter(({ rcp_code }) => !catalogCodes.has(rcp_code)).sort(byRecipeCode);
  const renderedCounts = Object.fromEntries(
    [...new Set(inventory.map(({ renderedClassification: value }) => value))].sort()
      .map((value) => [value, inventory.filter(({ renderedClassification }) => renderedClassification === value).length]),
  );

  return {
    schemaVersion: "cookbook-origin-first-reconciliation-v1",
    authorityPolicy: {
      selectedOrder: ["owner_confirmation", "kitchen_scan", "owner_docx", "compiled_reference", "legacy_web"],
      webKitchenQuantityPolicy: "legacy_derived_untraced_never_recovered_origin",
    },
    summary: {
      catalogRecipes: catalog.length,
      rawWebRecipes: recipes.length,
      rawWebBomItems: bomItems.length,
      rawWebIngredients: ingredients.length,
      rawWebSopSteps: sopSteps.length,
      webOnlyRecipes: webOnlyRecipes.length,
      renderedCounts,
      originStructuredRecipes: recipeReports.filter(({ originFieldParsingState }) =>
        originFieldParsingState === "structured_candidates_ready_for_review").length,
      originNotFoundRecipes: recipeReports.filter(({ originFieldParsingState }) =>
        originFieldParsingState === "origin_not_found").length,
      latestOriginQuantityCandidates: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originQuantityCandidates.length, 0),
      latestOriginMethodCandidates: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originMethodCandidates.length, 0),
      originAmendmentCandidates: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originAmendments.length, 0),
      ownerDocxSourceRecords: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originOwnerDocxRecords.length, 0),
      ownerDocxQuantityCandidates: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originOwnerDocxRecords.reduce((recordSum, record) =>
          recordSum + record.quantities.length, 0), 0),
      ownerDocxMethodCandidates: recipeReports.reduce((sum, recipe) =>
        sum + recipe.originOwnerDocxRecords.reduce((recordSum, record) =>
          recordSum + record.methodSteps.length, 0), 0),
      unassignedOriginSources: structuredOrigin.unassignedSourceRecords?.length ?? 0,
      unassignedOriginAmendments: structuredOrigin.unassignedAmendments?.length ?? 0,
      originSourcesWithTranscripts: structuredOrigin.sourcesWithTranscripts?.length ?? 0,
      originSourcesNeedingTranscription: structuredOrigin.needsTranscription?.length ?? 0,
      compiledLegacyQuantityComparison: quantityComparison.summary,
      legacyDerivedUntracedQuantities: recipeReports.reduce((sum, recipe) => sum + recipe.legacyQuantities.length, 0),
    },
    recipes: recipeReports,
    unassignedOriginSources: structuredOrigin.unassignedSourceRecords ?? [],
    unassignedOriginAmendments: structuredOrigin.unassignedAmendments ?? [],
    originSourcesWithTranscripts: structuredOrigin.sourcesWithTranscripts ?? [],
    originSourcesNeedingTranscription: structuredOrigin.needsTranscription ?? [],
    webInventory: inventory,
    webOnlyRecipes,
  };
}

function parseArgs(argv) {
  const allowed = new Set(["--catalog", "--coverage", "--extraction", "--structured-origin", "--quantity-comparison", "--legacy", "--audit", "--output"]);
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!allowed.has(flag) || !value || value.startsWith("--")) throw new Error(`INVALID_ARGUMENT:${flag ?? "missing"}`);
    options[flag.slice(2)] = resolve(value);
  }
  for (const key of ["catalog", "coverage", "extraction", "structured-origin", "quantity-comparison", "legacy", "audit", "output"]) {
    if (!options[key]) throw new Error(`MISSING_ARGUMENT:--${key}`);
  }
  return options;
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputNames = ["catalog", "coverage", "extraction", "structured-origin", "quantity-comparison", "legacy", "audit"];
  const bytes = Object.fromEntries(await Promise.all(inputNames.map(async (name) => [name, await readFile(options[name])])));
  const documents = Object.fromEntries(inputNames.map((name) => [name, JSON.parse(bytes[name].toString("utf8"))]));
  if (documents["structured-origin"].inputHashes?.coverageSha256 !== sha256(bytes.coverage)) {
    throw new Error("RECONCILIATION_STRUCTURED_ORIGIN_HASH_MISMATCH");
  }
  if (documents["quantity-comparison"].inputHashes?.structuredOriginSha256 !== sha256(bytes["structured-origin"]) ||
    documents["quantity-comparison"].inputHashes?.legacySha256 !== sha256(bytes.legacy)) {
    throw new Error("RECONCILIATION_QUANTITY_COMPARISON_HASH_MISMATCH");
  }
  const report = {
    ...buildCookbookReconciliation({
      catalog: documents.catalog,
      coverage: documents.coverage,
      extraction: documents.extraction,
      structuredOrigin: documents["structured-origin"],
      quantityComparison: documents["quantity-comparison"],
      legacy: documents.legacy,
      audit: documents.audit,
    }),
    inputHashes: {
      ...Object.fromEntries(inputNames.map((name) => [`${name}Sha256`, sha256(bytes[name])])),
      "origin-manifestSha256": documents["structured-origin"].inputHashes?.manifestSha256 ?? null,
    },
  };
  await mkdir(dirname(options.output), { recursive: true });
  await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(report.summary)}\n${options.output}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
