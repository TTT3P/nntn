import type {
  CookbookV6Document,
  CookbookV6IngredientLine,
  CookbookV6Recipe,
  CookbookV6Stage,
} from "../../domain/cookbookV6/types.ts";
import type { V6MigrationRequest, V6MigrationSourceKind } from "./buildV6MigrationProposal.ts";
import type { OwnerRecipeDecision, OwnerRecipeDecisionSet } from "./ownerRecipeDecisionSet.ts";

function fail(code: string): never {
  throw new Error(code);
}

function decisionFor(decisionSet: OwnerRecipeDecisionSet, decisionId: string): OwnerRecipeDecision {
  return decisionSet.decisions.find((decision) => decision.decisionId === decisionId) ??
    fail(`OWNER_DECISION_REQUIRED:${decisionId}`);
}

function recipeFor(document: CookbookV6Document, recipeId: string) {
  return document.recipes.find((recipe) => recipe.recipeId === recipeId) ??
    fail(`V6_RECIPE_REQUIRED:${recipeId}`);
}

function assertText(value: unknown, expected: string, code: string): void {
  if (value !== expected) fail(code);
}

function recordValue(value: unknown, code: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(code);
  return value as Record<string, unknown>;
}

function arrayValue(value: unknown, code: string): unknown[] {
  if (!Array.isArray(value)) fail(code);
  return value;
}

function meaningfulText(value: unknown, code: string): string {
  if (typeof value !== "string" || value.trim() === "") fail(code);
  return value;
}

function exactStrings(value: unknown, expected: readonly (string | null)[], code: string): void {
  if (!Array.isArray(value) || JSON.stringify(value) !== JSON.stringify(expected)) fail(code);
}

type ConfigurationPatch = Pick<CookbookV6Recipe,
  "recordRole" | "configKind" | "portionSpec" | "variantAxis" | "variantValue" | "components" |
  "parentRecipeIds">;

function compileConfigurationPatches(
  taxonomyDecision: OwnerRecipeDecision,
  externalDecisions: readonly OwnerRecipeDecision[],
): {
  readonly patches: ReadonlyMap<string, ConfigurationPatch>;
  readonly externalDecisionByRecipeId: ReadonlyMap<string, OwnerRecipeDecision>;
} {
  const taxonomy = recordValue(taxonomyDecision.selectedValue.taxonomy, "RECORD_ROLE_TAXONOMY_REQUIRED");
  exactStrings(taxonomy.recordRoles, ["recipe_master", "menu_config"], "RECORD_ROLE_TAXONOMY_DRIFT");
  exactStrings(taxonomy.configKinds,
    ["size", "portion", "set", "variant", "costing_aggregate", null],
    "CONFIG_KIND_TAXONOMY_DRIFT");
  if (taxonomy.branchInCookbook !== false) fail("BRANCH_MUST_STAY_OUTSIDE_COOKBOOK");
  const mappings = recordValue(taxonomyDecision.selectedValue.configurationMappings,
    "CONFIGURATION_MAPPINGS_REQUIRED");
  const patches = new Map<string, ConfigurationPatch>();
  const add = (recipeId: string, patch: Omit<ConfigurationPatch, "recordRole">) => {
    if (patches.has(recipeId)) fail(`DUPLICATE_CONFIGURATION_MAPPING:${recipeId}`);
    patches.set(recipeId, { recordRole: "menu_config", ...patch });
  };
  for (const candidate of arrayValue(mappings.size, "SIZE_CONFIGURATION_MAPPINGS_REQUIRED")) {
    const entry = recordValue(candidate, "SIZE_CONFIGURATION_MAPPING_REQUIRED");
    const recipeId = meaningfulText(entry.recipeId, "SIZE_CONFIGURATION_RECIPE_REQUIRED");
    add(recipeId, {
      configKind: "size",
      portionSpec: {
        amountText: meaningfulText(entry.amountText, "SIZE_CONFIGURATION_AMOUNT_REQUIRED"),
        unitText: meaningfulText(entry.unitText, "SIZE_CONFIGURATION_UNIT_REQUIRED"),
      },
      variantAxis: null,
      variantValue: "",
      components: [],
      parentRecipeIds: [],
    });
  }
  for (const candidate of arrayValue(mappings.costingAggregate, "COSTING_CONFIGURATION_MAPPINGS_REQUIRED")) {
    const entry = recordValue(candidate, "COSTING_CONFIGURATION_MAPPING_REQUIRED");
    add(meaningfulText(entry.recipeId, "COSTING_CONFIGURATION_RECIPE_REQUIRED"), {
      configKind: "costing_aggregate", portionSpec: null, variantAxis: null, variantValue: "",
      components: [], parentRecipeIds: [],
    });
  }
  for (const candidate of arrayValue(mappings.set, "SET_CONFIGURATION_MAPPINGS_REQUIRED")) {
    const entry = recordValue(candidate, "SET_CONFIGURATION_MAPPING_REQUIRED");
    const components = arrayValue(entry.components, "SET_CONFIGURATION_COMPONENTS_REQUIRED").map((component) => {
      const value = recordValue(component, "SET_CONFIGURATION_COMPONENT_REQUIRED");
      const qty = value.qty;
      if (typeof qty !== "number" || !Number.isFinite(qty) || qty <= 0) fail("SET_CONFIGURATION_QTY_INVALID");
      return { recipeId: meaningfulText(value.recipeId, "SET_CONFIGURATION_COMPONENT_RECIPE_REQUIRED"), qty };
    });
    add(meaningfulText(entry.recipeId, "SET_CONFIGURATION_RECIPE_REQUIRED"), {
      configKind: "set", portionSpec: null, variantAxis: null, variantValue: "", components,
      parentRecipeIds: [],
    });
  }
  for (const candidate of arrayValue(mappings.variant, "VARIANT_CONFIGURATION_MAPPINGS_REQUIRED")) {
    const entry = recordValue(candidate, "VARIANT_CONFIGURATION_MAPPING_REQUIRED");
    const variantAxis = entry.variantAxis;
    if (variantAxis !== "meat" && variantAxis !== "doneness") fail("VARIANT_CONFIGURATION_AXIS_INVALID");
    add(meaningfulText(entry.recipeId, "VARIANT_CONFIGURATION_RECIPE_REQUIRED"), {
      configKind: "variant", portionSpec: null, variantAxis,
      variantValue: meaningfulText(entry.variantValue, "VARIANT_CONFIGURATION_VALUE_REQUIRED"),
      components: [], parentRecipeIds: [],
    });
  }
  for (const candidate of arrayValue(mappings.portion, "PORTION_CONFIGURATION_MAPPINGS_REQUIRED")) {
    const entry = recordValue(candidate, "PORTION_CONFIGURATION_MAPPING_REQUIRED");
    add(meaningfulText(entry.recipeId, "PORTION_CONFIGURATION_RECIPE_REQUIRED"), {
      configKind: "portion",
      portionSpec: {
        amountText: meaningfulText(entry.amountText, "PORTION_CONFIGURATION_AMOUNT_REQUIRED"),
        unitText: meaningfulText(entry.unitText, "PORTION_CONFIGURATION_UNIT_REQUIRED"),
      },
      variantAxis: null,
      variantValue: "",
      components: [],
      parentRecipeIds: [meaningfulText(entry.parentRecipeId, "PORTION_CONFIGURATION_PARENT_REQUIRED")],
    });
  }
  const externalIds = arrayValue(mappings.externalDeferred, "EXTERNAL_CONFIGURATION_MAPPINGS_REQUIRED")
    .map((recipeId) => meaningfulText(recipeId, "EXTERNAL_CONFIGURATION_RECIPE_REQUIRED"));
  const externalDecisionByRecipeId = new Map<string, OwnerRecipeDecision>();
  for (const externalDecision of externalDecisions) {
    const deferredIds = arrayValue(externalDecision.selectedValue.deferredRecipeIds,
      "EXTERNAL_DEFERRED_RECIPE_IDS_REQUIRED")
      .map((recipeId) => meaningfulText(recipeId, "EXTERNAL_DEFERRED_RECIPE_REQUIRED"));
    if (externalDecision.selectedValue.integrationState !== "deferred_external_sales_layer" ||
      externalDecision.selectedValue.recordRole !== "menu_config" ||
      externalDecision.selectedValue.configKind !== null ||
      JSON.stringify(externalDecision.recipeCodes) !== JSON.stringify(deferredIds)) {
      fail("EXTERNAL_DEFERRED_CONFIGURATION_DRIFT");
    }
    for (const recipeId of deferredIds) {
      if (externalDecisionByRecipeId.has(recipeId)) fail(`DUPLICATE_EXTERNAL_CONFIGURATION:${recipeId}`);
      externalDecisionByRecipeId.set(recipeId, externalDecision);
    }
  }
  const sortedExternalIds = [...externalIds].sort((left, right) => left.localeCompare(right, "en"));
  const sortedDecisionIds = [...externalDecisionByRecipeId.keys()]
    .sort((left, right) => left.localeCompare(right, "en"));
  if (JSON.stringify(sortedExternalIds) !== JSON.stringify(sortedDecisionIds)) {
    fail("EXTERNAL_DEFERRED_CONFIGURATION_DRIFT");
  }
  for (const recipeId of externalIds) {
    add(recipeId, {
      configKind: null, portionSpec: null, variantAxis: null, variantValue: "", components: [],
      parentRecipeIds: [],
    });
  }
  return { patches, externalDecisionByRecipeId };
}

function ownerLine({
  lineId,
  name,
  amountText,
  unitText,
  decision,
  kind = "ingredient",
  componentRecipeId = null,
  servingNote = "",
  costBasisText = "",
}: {
  readonly lineId: string;
  readonly name: string;
  readonly amountText: string;
  readonly unitText: string;
  readonly decision: OwnerRecipeDecision;
  readonly kind?: CookbookV6IngredientLine["kind"];
  readonly componentRecipeId?: string | null;
  readonly servingNote?: string;
  readonly costBasisText?: string;
}): CookbookV6IngredientLine {
  return {
    lineId,
    name,
    kind,
    amountText,
    unitText,
    sourceDisplayText: unitText === "" ? amountText : `${amountText} ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: null,
    componentRecipeId,
    servingNote,
    costBasisText,
    decisionStatus: "owner_confirmed",
    selectedSource: decision.evidenceRefs[0] ?? fail("OWNER_DECISION_EVIDENCE_REQUIRED"),
    active: true,
  };
}

function approvedRequest({
  proposalId,
  decision,
  sourceKind,
  edit,
}: {
  readonly proposalId: string;
  readonly decision: OwnerRecipeDecision;
  readonly sourceKind: V6MigrationSourceKind;
  readonly edit: NonNullable<V6MigrationRequest["edit"]>;
}): V6MigrationRequest {
  return {
    proposalId,
    decisionId: decision.decisionId,
    approvalState: "approved",
    evidenceIds: decision.evidenceRefs,
    sourceKind,
    stageDecisionId: sourceKind === "origin_method" ? decision.decisionId : null,
    edit,
    unresolvedReason: null,
  };
}

function addLineRequest({
  proposalId,
  recipeId,
  line,
  workStages,
  decision,
  sourceKind,
}: {
  readonly proposalId: string;
  readonly recipeId: string;
  readonly line: CookbookV6IngredientLine;
  readonly workStages: CookbookV6Stage[];
  readonly decision: OwnerRecipeDecision;
  readonly sourceKind: V6MigrationSourceKind;
}): V6MigrationRequest {
  return approvedRequest({
    proposalId,
    decision,
    sourceKind,
    edit: { type: "ingredient-add", recipeId, afterLineId: null, line, workStages },
  });
}

export function compileConfirmedOwnerDecisionRequests({
  document,
  decisionSet,
}: {
  readonly document: CookbookV6Document;
  readonly decisionSet: OwnerRecipeDecisionSet;
}): readonly V6MigrationRequest[] {
  if (decisionSet.policy.dryRunOnly !== true || decisionSet.policy.v6Mutation !== false ||
    decisionSet.policy.databaseWrite !== false) fail("OWNER_DECISION_POLICY_MUST_FAIL_CLOSED");

  const composition = decisionFor(decisionSet, "owner-2026-08-15-rcp-011-current-composition");
  const egg = decisionFor(decisionSet, "owner-2026-08-15-rcp-026-soft-egg");
  const station = decisionFor(decisionSet, "owner-2026-08-15-rcp-011-station-method");
  const tenderBeef = decisionFor(decisionSet, "owner-2026-08-16-rcp-003-current-one-kilogram-formula");
  const driedBeefVariants = decisionFor(decisionSet, "owner-2026-08-16-rcp-008-009-intentional-salt-variants");
  const chiliFishSauce = decisionFor(decisionSet, "owner-2026-08-16-rcp-014-current-fish-sauce-formula");
  const multipurposeSauce = decisionFor(decisionSet, "owner-2026-08-16-rcp-015-current-multipurpose-sauce");
  const friedRicePowder = decisionFor(decisionSet, "owner-2026-08-16-rcp-016-current-fried-rice-powder");
  const cookedJapaneseRice = decisionFor(
    decisionSet,
    "owner-2026-08-16-cooked-japanese-rice-current-formula",
  );
  const basilMenuFamily = decisionFor(
    decisionSet,
    "owner-2026-08-16-rcp-017-current-basil-menu-family",
  );
  const gyudon = decisionFor(decisionSet, "owner-2026-08-16-rcp-019-current-gyudon");
  const yumSauce = decisionFor(decisionSet, "owner-2026-08-17-rcp-020-current-batch");
  const shakenDriedBeefRice = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-021-service-seasoning",
  );
  const refreshingEggSoup = decisionFor(decisionSet, "owner-2026-08-17-rcp-025-current-soup");
  const dumplingDip = decisionFor(decisionSet, "owner-2026-08-17-rcp-024a-current-dumpling-dip");
  const chrysanthemumDrink = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-030-current-chrysanthemum-drink",
  );
  const roselleDrink = decisionFor(decisionSet, "owner-2026-08-17-rcp-031-current-roselle-drink");
  const lemongrassDrink = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-032-current-lemongrass-drink",
  );
  const baelDrink = decisionFor(decisionSet, "owner-2026-08-17-rcp-033-current-bael-drink");
  const separateBraisedBeefSeasoning = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-034-separate-braised-beef-seasoning",
  );
  const satayMarinade = decisionFor(decisionSet, "owner-2026-08-17-rcp-037-current-satay-marinade");
  const ajad = decisionFor(decisionSet, "owner-2026-08-17-rcp-038-current-ajad");
  const satayDip = decisionFor(decisionSet, "owner-2026-08-17-rcp-040-current-satay-dip");
  const sataySet = decisionFor(decisionSet, "owner-2026-08-17-rcp-041-current-satay-set");
  const braisedTongueNoodleBowl = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-043-current-braised-tongue-noodle-bowl",
  );
  const eggFriedRice = decisionFor(decisionSet, "owner-2026-08-17-rcp-049-current-egg-fried-rice");
  const friedDriedBeef = decisionFor(decisionSet, "owner-2026-08-17-rcp-056-current-fried-dried-beef");
  const grilledMeatballSet = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-057-current-grilled-meatball-set-portion",
  );
  const omelet = decisionFor(decisionSet, "owner-2026-08-17-rcp-059-current-omelet");
  const koreanSoyPickledEgg = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-062-current-korean-soy-pickled-egg",
  );
  const onsenEgg = decisionFor(decisionSet, "owner-2026-08-17-rcp-063-current-onsen-egg");
  const dryNoodleSauce = decisionFor(
    decisionSet,
    "owner-2026-08-17-srcp-002-current-dry-noodle-sauce",
  );
  const secondSeasoningSoupIntegration = decisionFor(
    decisionSet,
    "owner-2026-08-17-srcp-017-second-seasoning-soup-integration",
  );
  const chiliSaltPowder = decisionFor(
    decisionSet,
    "owner-2026-08-17-srcp-018-current-mixing-and-storage",
  );
  const friedGarlicOilRelationship = decisionFor(
    decisionSet,
    "owner-2026-08-17-srcp-007-fried-garlic-byproduct",
  );
  const retiredLegacyPreparations = decisionFor(
    decisionSet,
    "owner-2026-08-17-retired-legacy-preparations",
  );
  const seafoodDip = decisionFor(decisionSet, "owner-2026-08-16-srcp-016-water-quantity");
  const soupSpiceBag = decisionFor(decisionSet, "owner-2026-08-16-rcp-007b-spice-bag-method");
  const pickledChiliVinegar = decisionFor(decisionSet, "owner-2026-08-16-srcp-004-origin-method");
  const friedGarlic = decisionFor(decisionSet, "owner-2026-08-16-srcp-005-origin-method");
  const stirFriedChili = decisionFor(decisionSet, "owner-2026-08-16-srcp-006-origin-method");
  const beefStock = decisionFor(decisionSet, "owner-2026-08-15-rcp-029-beef-stock");
  const waterfallBeef = decisionFor(decisionSet, "owner-2026-08-15-rcp-027-station-measures");
  const garlicBeef = decisionFor(decisionSet, "owner-2026-08-15-rcp-018-service-measures");
  const chiliSaltBeef = decisionFor(decisionSet, "owner-2026-08-15-rcp-070-service-measures");
  const braisedBeef = decisionFor(decisionSet, "owner-2026-08-15-srcp-019-five-serving-production");
  const braisedRiceService = decisionFor(decisionSet, "owner-2026-08-15-rcp-071-channel-service");
  const maggiBeef = decisionFor(decisionSet, "owner-2026-08-15-rcp-039-distinct-maggi-components");
  const recordRoleTaxonomy = decisionFor(decisionSet, "owner-2026-08-17-v6-record-role-taxonomy");
  const externalGlassRecords = decisionFor(
    decisionSet,
    "owner-2026-08-17-glass-branch-records-to-sales-layer",
  );
  const externalPromotionRecords = decisionFor(
    decisionSet,
    "owner-2026-08-17-rcp-064-to-066-promotion-skip-policy",
  );
  const { patches: configurationPatches, externalDecisionByRecipeId } = compileConfigurationPatches(
    recordRoleTaxonomy,
    [externalGlassRecords, externalPromotionRecords],
  );
  const rcp011 = recipeFor(document, "RCP-011");
  const rcp003 = recipeFor(document, "RCP-003");
  const rcp008 = recipeFor(document, "RCP-008");
  const rcp009 = recipeFor(document, "RCP-009");
  const rcp014 = recipeFor(document, "RCP-014");
  const rcp015 = recipeFor(document, "RCP-015");
  const rcp016 = recipeFor(document, "RCP-016");
  const cookedJapaneseRiceRecipe = recipeFor(document, "candidate:prepared:ข้าวญี่ปุ่นหุงสุก");
  const basilMenuRecipes = ["RCP-017A", "RCP-017B", "RCP-017C", "RCP-017D", "RCP-017E"]
    .map((recipeId) => recipeFor(document, recipeId));
  const rcp019 = recipeFor(document, "RCP-019");
  const rcp020 = recipeFor(document, "RCP-020");
  const rcp021 = recipeFor(document, "RCP-021");
  const rcp025 = recipeFor(document, "RCP-025");
  const rcp024a = recipeFor(document, "RCP-024A");
  const rcp030 = recipeFor(document, "RCP-030");
  const rcp031 = recipeFor(document, "RCP-031");
  const rcp032 = recipeFor(document, "RCP-032");
  const rcp033 = recipeFor(document, "RCP-033");
  const rcp034 = recipeFor(document, "RCP-034");
  const srcp016 = recipeFor(document, "SRCP-016");
  const rcp007b = recipeFor(document, "RCP-007B");
  const rcp007 = recipeFor(document, "RCP-007");
  const srcp004 = recipeFor(document, "SRCP-004");
  const srcp005 = recipeFor(document, "SRCP-005");
  const srcp006 = recipeFor(document, "SRCP-006");
  const srcp007 = recipeFor(document, "SRCP-007");
  const srcp008 = recipeFor(document, "SRCP-008");
  const rcp018 = recipeFor(document, "RCP-018");
  const rcp026 = recipeFor(document, "RCP-026");
  const rcp027 = recipeFor(document, "RCP-027");
  const rcp029 = recipeFor(document, "RCP-029");
  const rcp035 = recipeFor(document, "RCP-035");
  const rcp037 = recipeFor(document, "RCP-037");
  const rcp038 = recipeFor(document, "RCP-038");
  const rcp039 = recipeFor(document, "RCP-039");
  const rcp040 = recipeFor(document, "RCP-040");
  const rcp041 = recipeFor(document, "RCP-041");
  const rcp043 = recipeFor(document, "RCP-043");
  const rcp049 = recipeFor(document, "RCP-049");
  const rcp056 = recipeFor(document, "RCP-056");
  const rcp057 = recipeFor(document, "RCP-057");
  const rcp059 = recipeFor(document, "RCP-059");
  const rcp062 = recipeFor(document, "RCP-062");
  const rcp063 = recipeFor(document, "RCP-063");
  const srcp002 = recipeFor(document, "SRCP-002");
  const srcp017 = recipeFor(document, "SRCP-017");
  const srcp018 = recipeFor(document, "SRCP-018");
  const rcp070 = recipeFor(document, "RCP-070");
  const rcp071 = recipeFor(document, "RCP-071");
  const srcp019 = recipeFor(document, "SRCP-019");
  const srcp020 = recipeFor(document, "SRCP-020");
  const srcp021 = recipeFor(document, "SRCP-021");

  const srcp017ExpectedBaseline = [
    ["ซอสถั่วเหลืองคิคโคแมน", "20", "ml"],
    ["ซอสลับสำหรับซุป V3", "150", "ml"],
    ["น้ำตาลกรวด", "100", "กรัม"],
    ["รสดี ผงปรุงรสเนื้อ", "70", "กรัม"],
    ["เกลือ", "5", "กรัม"],
    ["ม้ามตุ๋น", "50", "กรัม"],
    ["ใบเตย", "3", "ใบ"],
    ["ข่า", "2", "แว่น"],
  ] as const;
  if (srcp017.name !== "ชุดปรุงรอบ 2 สำหรับซุป V3" ||
    srcp017.ingredients.length !== srcp017ExpectedBaseline.length || srcp017.methodSteps.length !== 0 ||
    srcp017.ingredients.some((line, index) => {
      const expected = srcp017ExpectedBaseline[index];
      return expected === undefined || line.name !== expected[0] || line.amountText !== expected[1] ||
        line.unitText !== expected[2];
    }) || srcp017.ingredients[1]?.kind !== "prepared_recipe" ||
    srcp017.ingredients[1]?.componentRecipeId !== "SRCP-001V2" ||
    !srcp017.parentRecipeIds.includes("RCP-002")) {
    fail("SRCP_017_BASELINE_DRIFT");
  }
  const srcp018ExpectedBaseline = [
    ["น้ำตาลทรายไม่ขัดสี", "90", "กรัม"],
    ["รสดีเนื้อ", "120", "กรัม"],
    ["ผงชูรส", "90", "กรัม"],
    ["เกลือ", "30", "กรัม"],
  ] as const;
  if (srcp018.name !== "ผงคั่วพริกเกลือ" ||
    srcp018.ingredients.length !== srcp018ExpectedBaseline.length || srcp018.methodSteps.length !== 0 ||
    srcp018.ingredients.some((line, index) => {
      const expected = srcp018ExpectedBaseline[index];
      return expected === undefined || line.name !== expected[0] || line.amountText !== expected[1] ||
        line.unitText !== expected[2];
    }) || !srcp018.parentRecipeIds.includes("RCP-070")) {
    fail("SRCP_018_BASELINE_DRIFT");
  }

  if (rcp011.ingredients.length !== 0 || rcp011.methodSteps.length !== 0) {
    fail("RCP_011_BASELINE_DRIFT");
  }
  if (rcp007.name !== "กระปุกเครื่องเทศ [20g]" || rcp007.ingredients.length !== 0 ||
    rcp007.methodSteps.length !== 0 || rcp007.active !== true) fail("RCP_007_BASELINE_DRIFT");
  if (rcp003.ingredients.length !== 0 || rcp003.methodSteps.length !== 0) {
    fail("RCP_003_BASELINE_DRIFT");
  }
  if (rcp008.ingredients.length !== 0 || rcp008.methodSteps.length !== 0) {
    fail("RCP_008_BASELINE_DRIFT");
  }
  const rcp009ExpectedBaseline = [
    ["สันนอก (ดิบ)", "1000", "กรัม"],
    ["รสดีก๋วยเตี๋ยวเข้มข้น", "10", "กรัม"],
    ["น้ำตาลทรายไม่ขัดสี", "20", "กรัม"],
    ["ผงชูรส (อายิโนะโมะโต๊ะ)", "20", "กรัม"],
    ["ซอสหอยนางรม (ไฮนซ์)", "80", "กรัม"],
    ["เกลือสมุทร", "4", "กรัม"],
    ["พริกไทยดำเม็ด (ง่วนสูน)", "4", "กรัม"],
  ] as const;
  if (rcp009.ingredients.length !== rcp009ExpectedBaseline.length || rcp009.methodSteps.length !== 3 ||
    rcp009.ingredients.some((line, index) => {
      const expected = rcp009ExpectedBaseline[index];
      return expected === undefined || line.name !== expected[0] || line.amountText !== expected[1] ||
        line.unitText !== expected[2];
    })) {
    fail("RCP_009_BASELINE_DRIFT");
  }
  if (rcp014.ingredients.length !== 0 || rcp014.methodSteps.length !== 0) {
    fail("RCP_014_BASELINE_DRIFT");
  }
  const rcp015ExpectedBaseline = [
    ["น้ำมันหอย", "แม่ครัว 500", "กรัม"],
    ["น้ำตาลทราย", "น้ำตาลทรายไม่ขัดสี 75", "กรัม"],
    ["ซอสปรุงรสฝาเขียว", "38", "กรัม"],
    ["คนอร์ไก่ฮ่องกง", "60", "กรัม"],
    ["พริกไทยขาวป่น", "2.5", "กรัม"],
    ["เหล้าจีน", "25", "กรัม"],
    ["ผงชูรส", "50", "กรัม"],
  ] as const;
  if (rcp015.ingredients.length !== rcp015ExpectedBaseline.length || rcp015.methodSteps.length !== 7 ||
    rcp015.ingredients.some((line, index) => {
      const expected = rcp015ExpectedBaseline[index];
      return expected === undefined || line.name !== expected[0] || line.amountText !== expected[1] ||
        line.unitText !== expected[2];
    })) {
    fail("RCP_015_BASELINE_DRIFT");
  }
  if (rcp016.ingredients.length !== 0 || rcp016.methodSteps.length !== 0) {
    fail("RCP_016_BASELINE_DRIFT");
  }
  const cookedJapaneseRiceExpectedBaseline = [
    ["ข้าวญี่ปุ่นหุงสุก:ข้าวสารญี่ปุ่นดิบ", "ข้าวสารญี่ปุ่นดิบ", "1500", "ml"],
    ["ข้าวญี่ปุ่นหุงสุก:น้ำ", "น้ำ", "2100", "ml"],
    ["ข้าวญี่ปุ่นหุงสุก:น้ำมันรำข้าว", "น้ำมันรำข้าว", "1", "ช้อนโต๊ะ"],
  ] as const;
  if (cookedJapaneseRiceRecipe.ingredients.length !== cookedJapaneseRiceExpectedBaseline.length ||
    cookedJapaneseRiceRecipe.methodSteps.length !== 2 ||
    cookedJapaneseRiceRecipe.yieldText !== "ข้าวหุงสุก 180 กรัม ต่อข้าวสารดิบ 72 กรัม" ||
    cookedJapaneseRiceRecipe.ingredients.some((line, index) => {
      const expected = cookedJapaneseRiceExpectedBaseline[index];
      return expected === undefined || line.lineId !== expected[0] || line.name !== expected[1] ||
        line.amountText !== expected[2] || line.unitText !== expected[3];
    })) {
    fail("COOKED_JAPANESE_RICE_BASELINE_DRIFT");
  }
  const basilMenuBaselineNames = [
    "กะเพราเนื้อบด",
    "กะเพราเนื้อสดหมักนุ่ม",
    "กะเพราสามชั้นตุ๋น",
    "กะเพราน่องลายตุ๋น",
    "กะเพราเสือร้องไห้ออสเตรเลีย",
  ] as const;
  if (basilMenuRecipes.some((recipe, index) => recipe.name !== basilMenuBaselineNames[index] ||
    recipe.ingredients.length !== 0 || recipe.methodSteps.length !== 0)) {
    fail("RCP_017_MENU_FAMILY_BASELINE_DRIFT");
  }
  if (rcp019.name !== "กิวด้ง (ข้าวหน้าเนื้อ)" || rcp019.ingredients.length !== 0 ||
    rcp019.methodSteps.length !== 0) {
    fail("RCP_019_BASELINE_DRIFT");
  }
  const rcp020ExpectedBaseline = [
    ["น้ำยำ:น้ำตาลทรายไม่ขัดสี", "น้ำตาลทรายไม่ขัดสี", "100", "กรัม"],
    ["น้ำยำ:น้ำปลาทิพรส", "น้ำปลาทิพรส", "100", "กรัม"],
    ["น้ำยำ:น้ำตาลมะพร้าว", "น้ำตาลมะพร้าว", "55", "กรัม"],
    ["น้ำยำ:น้ำเปล่า", "น้ำเปล่า", "250", "กรัม"],
  ] as const;
  if (rcp020.name !== "น้ำยำ" || rcp020.ingredients.length !== rcp020ExpectedBaseline.length ||
    rcp020.methodSteps.length !== 4 || rcp020.ingredients.some((line, index) => {
      const expected = rcp020ExpectedBaseline[index];
      return expected === undefined || line.lineId !== expected[0] || line.name !== expected[1] ||
        line.amountText !== expected[2] || line.unitText !== expected[3];
    })) {
    fail("RCP_020_BASELINE_DRIFT");
  }
  const rcp021YumLine = rcp021.ingredients.find(({ lineId }) => lineId === "ข้าวขยำเนื้อแดดเดียว:น้ำยำ");
  const rcp021LimeLine = rcp021.ingredients.find(({ lineId }) => lineId === "ข้าวขยำเนื้อแดดเดียว:น้ำมะนาวสด");
  const rcp021MsgLine = rcp021.ingredients.find(({ lineId }) => lineId === "ข้าวขยำเนื้อแดดเดียว:ผงชูรส");
  const rcp021OnionLine = rcp021.ingredients.find(({ lineId }) => lineId === "ข้าวขยำเนื้อแดดเดียว:หอมอินเดีย");
  if (rcp021.name !== "ข้าวขยำเนื้อแดดเดียว" || rcp021.ingredients.length !== 9 ||
    rcp021.methodSteps.length !== 7 || rcp021YumLine?.componentRecipeId !== "RCP-020" ||
    rcp021YumLine.amountText !== "1" || rcp021YumLine.unitText !== "ช้อนโต๊ะ" ||
    rcp021LimeLine?.amountText !== "1" || rcp021LimeLine.unitText !== "ช้อนชา" ||
    rcp021MsgLine?.amountText !== "ปลายช้อน" || rcp021MsgLine.unitText !== "" ||
    rcp021OnionLine?.name !== "หอมอินเดีย" || rcp021OnionLine.amountText !== "10" ||
    rcp021OnionLine.unitText !== "กรัม") {
    fail("RCP_021_BASELINE_DRIFT");
  }
  if (rcp025.name !== "ซุปไข่สดชื่น" || rcp025.ingredients.length !== 0 ||
    rcp025.methodSteps.length !== 0) fail("RCP_025_BASELINE_DRIFT");
  if (rcp024a.name !== "น้ำจิ้มเกี๊ยว" || rcp024a.ingredients.length !== 0 ||
    rcp024a.methodSteps.length !== 0) fail("RCP_024A_BASELINE_DRIFT");
  if (rcp030.name !== "น้ำเก็กฮวย" || rcp030.ingredients.length !== 0 ||
    rcp030.methodSteps.length !== 0) fail("RCP_030_BASELINE_DRIFT");
  if (rcp031.name !== "น้ำกระเจี๊ยบ" || rcp031.ingredients.length !== 0 ||
    rcp031.methodSteps.length !== 0) fail("RCP_031_BASELINE_DRIFT");
  if (rcp032.name !== "น้ำตะไคร้" || rcp032.ingredients.length !== 0 ||
    rcp032.methodSteps.length !== 0) fail("RCP_032_BASELINE_DRIFT");
  if (rcp033.name !== "น้ำมะตูม" || rcp033.ingredients.length !== 0 ||
    rcp033.methodSteps.length !== 0) fail("RCP_033_BASELINE_DRIFT");
  if (rcp034.name !== "เครื่องปรุงสามชั้นตุ๋นแยก" || rcp034.ingredients.length !== 0 ||
    rcp034.methodSteps.length !== 0) fail("RCP_034_BASELINE_DRIFT");
  const seafoodWaterLine = srcp016.ingredients.find(({ lineId }) => lineId === "น้ำจิ้มซีฟู๊ด:น้ำเปล่า");
  const seafoodWaterStep = srcp016.methodSteps.find(({ stepId }) =>
    stepId === "kitchen-v2-158-draft-001:prep:3");
  if (srcp016.name !== "น้ำจิ้มซีฟู๊ด" || srcp016.ingredients.length !== 8 ||
    srcp016.methodSteps.length !== 3 || seafoodWaterLine?.amountText !== "120" ||
    seafoodWaterLine.unitText !== "กรัม" ||
    seafoodWaterStep?.instruction !==
      "พอส่วนผสมทุกอย่างเข้ากัน นำน้ำพริกและกระเทียมที่ปั่นไว้มาเทผสมรวมกัน จากนั้นเติมน้ำต้มสุก 100 กรัม") {
    fail("SRCP_016_BASELINE_DRIFT");
  }
  if (rcp007b.name !== "ชุดเครื่องเทศสำหรับซุป V3" || rcp007b.ingredients.length !== 11 ||
    rcp007b.methodSteps.length !== 0) {
    fail("RCP_007B_BASELINE_DRIFT");
  }
  if (srcp004.name !== "พริกน้ำส้ม" || srcp004.ingredients.length !== 0 ||
    srcp004.methodSteps.length !== 0) fail("SRCP_004_BASELINE_DRIFT");
  if (srcp005.name !== "กระเทียมเจียว" || srcp005.ingredients.length !== 0 ||
    srcp005.methodSteps.length !== 0) fail("SRCP_005_BASELINE_DRIFT");
  if (srcp007.name !== "น้ำมันกระเทียมเจียว" || srcp007.ingredients.length !== 0 ||
    srcp007.methodSteps.length !== 0) fail("SRCP_007_BASELINE_DRIFT");
  if (srcp008.name !== "ซอสกะเพรา (เผ็ดน้อย)" || srcp008.ingredients.length !== 0 ||
    srcp008.methodSteps.length !== 0 || srcp008.active !== true) fail("SRCP_008_BASELINE_DRIFT");
  if (srcp006.name !== "พริกผัด" || srcp006.ingredients.length !== 0 ||
    srcp006.methodSteps.length !== 0) fail("SRCP_006_BASELINE_DRIFT");
  const eggLine = rcp026.ingredients.find(({ name }) => name === "ไข่ไก่");
  const seasoningLine = rcp026.ingredients.find(({ name }) => name === "รสดีก๋วยเตี๋ยวเข้มข้น");
  if (rcp026.ingredients.length !== 2 || eggLine === undefined || seasoningLine === undefined ||
    rcp026.methodSteps.length !== 0) fail("RCP_026_BASELINE_DRIFT");
  if (srcp020.ingredients.length !== 0 || srcp020.methodSteps.length !== 0) {
    fail("SRCP_020_BASELINE_DRIFT");
  }
  if (rcp029.ingredients.length !== 0 || rcp029.methodSteps.length !== 0) {
    fail("RCP_029_BASELINE_DRIFT");
  }
  if (rcp027.ingredients.length !== 0 || rcp027.methodSteps.length !== 0) {
    fail("RCP_027_BASELINE_DRIFT");
  }
  if (rcp018.ingredients.length !== 0 || rcp018.methodSteps.length !== 0) {
    fail("RCP_018_BASELINE_DRIFT");
  }
  if (rcp070.ingredients.length !== 6 || rcp070.methodSteps.length !== 4) {
    fail("RCP_070_BASELINE_DRIFT");
  }
  if (srcp019.ingredients.length !== 11 || srcp019.methodSteps.length !== 5) {
    fail("SRCP_019_BASELINE_DRIFT");
  }
  if (rcp071.ingredients.length !== 4 || rcp071.methodSteps.length !== 2) {
    fail("RCP_071_BASELINE_DRIFT");
  }
  for (const [code, recipe] of [["RCP_035", rcp035], ["RCP_039", rcp039], ["SRCP_021", srcp021]] as const) {
    if (recipe.ingredients.length !== 0 || recipe.methodSteps.length !== 0) fail(`${code}_BASELINE_DRIFT`);
  }
  if (rcp037.name !== "หมักเนื้อสะเต๊ะ" || rcp037.ingredients.length !== 0 ||
    rcp037.methodSteps.length !== 0) fail("RCP_037_BASELINE_DRIFT");
  if (rcp038.name !== "อาจาด" || rcp038.ingredients.length !== 0 ||
    rcp038.methodSteps.length !== 0) fail("RCP_038_BASELINE_DRIFT");
  if (rcp040.name !== "น้ำจิ้มสะเต๊ะ" || rcp040.ingredients.length !== 0 ||
    rcp040.methodSteps.length !== 0) fail("RCP_040_BASELINE_DRIFT");
  if (rcp041.name !== "เนื้อสะเต๊ะ 1 set (10 ไม้)" || rcp041.ingredients.length !== 0 ||
    rcp041.methodSteps.length !== 0) fail("RCP_041_BASELINE_DRIFT");
  if (rcp043.name !== "ก๋วยเตี๋ยวลิ้นวัวตุ๋น" || rcp043.ingredients.length !== 0 ||
    rcp043.methodSteps.length !== 0) fail("RCP_043_BASELINE_DRIFT");
  if (rcp049.name !== "ข้าวผัดไข่" || rcp049.ingredients.length !== 0 ||
    rcp049.methodSteps.length !== 0) fail("RCP_049_BASELINE_DRIFT");
  if (rcp056.name !== "เนื้อแดดเดียวทอด" || rcp056.ingredients.length !== 0 ||
    rcp056.methodSteps.length !== 0) fail("RCP_056_BASELINE_DRIFT");
  if (rcp057.name !== "ลูกชิ้นปิ้งในตำนาน" || rcp057.ingredients.length !== 0 ||
    rcp057.methodSteps.length !== 0) fail("RCP_057_BASELINE_DRIFT");
  if (rcp059.name !== "ไข่เจียว" || rcp059.ingredients.length !== 0 ||
    rcp059.methodSteps.length !== 0) fail("RCP_059_BASELINE_DRIFT");
  if (rcp062.name !== "ไข่ดองซีอิ๊วเกาหลี" || rcp062.ingredients.length !== 0 ||
    rcp062.methodSteps.length !== 0) fail("RCP_062_BASELINE_DRIFT");
  if (rcp063.name !== "ไข่ออนเซ็น" || rcp063.ingredients.length !== 0 ||
    rcp063.methodSteps.length !== 0) fail("RCP_063_BASELINE_DRIFT");
  if (srcp002.name !== "น้ำซอสก๋วยเตี๋ยวแห้ง" || srcp002.ingredients.length !== 0 ||
    srcp002.methodSteps.length !== 0) fail("SRCP_002_BASELINE_DRIFT");

  const menuComposition = composition.selectedValue.menuComposition as Record<string, unknown> | undefined;
  assertText(menuComposition?.mincedBeef, "75 g ต่อเสิร์ฟ", "RCP_011_BEEF_DECISION_DRIFT");
  assertText(menuComposition?.softEggComponent, "RCP-026 จำนวน 1 เสิร์ฟ", "RCP_011_EGG_RELATIONSHIP_DRIFT");
  assertText(composition.selectedValue.component, "SRCP-020", "RCP_011_SEASONING_RELATIONSHIP_DRIFT");
  assertText(composition.selectedValue.serviceUsage, "2 ช้อนชา (10 ml) ต่อเสิร์ฟ", "RCP_011_SEASONING_USAGE_DRIFT");
  const seasoningBatch = composition.selectedValue.batch as Record<string, unknown> | undefined;
  assertText(seasoningBatch?.fishSauce, "150 g", "SRCP_020_FISH_SAUCE_DRIFT");
  assertText(seasoningBatch?.whiteSugar, "60 g", "SRCP_020_WHITE_SUGAR_DRIFT");
  assertText(seasoningBatch?.darkSoySauce, "30 g", "SRCP_020_DARK_SOY_DRIFT");
  assertText(seasoningBatch?.msg, "120 g", "SRCP_020_MSG_DRIFT");
  assertText(seasoningBatch?.finalVolume, "300 ml", "SRCP_020_FINAL_VOLUME_DRIFT");
  const seasoningMethod = composition.selectedValue.method as string[] | undefined;
  if (!Array.isArray(seasoningMethod) || seasoningMethod.length !== 5) {
    fail("SRCP_020_METHOD_DECISION_DRIFT");
  }
  const stockProduct = beefStock.selectedValue.product as Record<string, unknown> | undefined;
  assertText(driedBeefVariants.selectedValue.sharedBatchBasis, "เนื้อสันนอกดิบ 1000 g ต่อสูตร", "RCP_008_009_BATCH_BASIS_DRIFT");
  const driedBeefShared = driedBeefVariants.selectedValue.sharedIngredients as Array<Record<string, unknown>> | undefined;
  const expectedDriedBeefShared = [
    ["สันนอก (ดิบ)", "1000 g"],
    ["รสดีก๋วยเตี๋ยวเข้มข้น", "10 g"],
    ["น้ำตาลทรายไม่ขัดสี", "20 g"],
    ["ผงชูรส (อายิโนะโมะโต๊ะ)", "20 g"],
    ["ซอสหอยนางรม (ไฮนซ์)", "80 g"],
    ["พริกไทยดำเม็ด (ง่วนสูน)", "4 g"],
  ] as const;
  if (!Array.isArray(driedBeefShared) || driedBeefShared.length !== expectedDriedBeefShared.length) {
    fail("RCP_008_009_SHARED_INGREDIENT_DRIFT");
  }
  expectedDriedBeefShared.forEach(([name, quantity], index) => {
    assertText(driedBeefShared[index]?.name, name, "RCP_008_009_SHARED_IDENTITY_DRIFT");
    assertText(driedBeefShared[index]?.quantity, quantity, "RCP_008_009_SHARED_QUANTITY_DRIFT");
  });
  const driedBeefVariantValues = driedBeefVariants.selectedValue.variants as Record<string, Record<string, unknown>> | undefined;
  assertText(driedBeefVariantValues?.["RCP-008"]?.usage, "เนื้อแดด (กับแกล้ม)", "RCP_008_USAGE_DRIFT");
  assertText(driedBeefVariantValues?.["RCP-008"]?.seaSalt, "2 g", "RCP_008_SALT_DRIFT");
  assertText(driedBeefVariantValues?.["RCP-009"]?.usage, "เนื้อแดด (ข้าวขยำ)", "RCP_009_USAGE_DRIFT");
  assertText(driedBeefVariantValues?.["RCP-009"]?.seaSalt, "4 g", "RCP_009_SALT_DRIFT");
  const driedBeefMethod = driedBeefVariants.selectedValue.sharedMethod as string[] | undefined;
  if (!Array.isArray(driedBeefMethod) || driedBeefMethod.length !== 3) {
    fail("RCP_008_009_METHOD_DECISION_DRIFT");
  }
  const tenderBeefIngredients = tenderBeef.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const friedRicePowderIngredients = friedRicePowder.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const expectedFriedRicePowderIngredients = [
    ["เกลือสมุทร", "10 g"],
    ["ผงปรุงรสฮ่องกง", "20 g"],
    ["ผงชูรส ARO", "20 g"],
    ["คนอร์ไก่ฮ่องกง", "40 g"],
    ["น้ำตาลทรายไม่ขัดสี", "60 g"],
  ] as const;
  if (!Array.isArray(friedRicePowderIngredients) ||
    friedRicePowderIngredients.length !== expectedFriedRicePowderIngredients.length) {
    fail("RCP_016_INGREDIENT_DECISION_DRIFT");
  }
  expectedFriedRicePowderIngredients.forEach(([name, quantity], index) => {
    assertText(friedRicePowderIngredients[index]?.name, name, "RCP_016_INGREDIENT_IDENTITY_DRIFT");
    assertText(friedRicePowderIngredients[index]?.quantity, quantity, "RCP_016_INGREDIENT_QUANTITY_DRIFT");
  });
  assertText(friedRicePowder.selectedValue.formulaWeight, "150 g", "RCP_016_FORMULA_WEIGHT_DRIFT");
  const friedRicePowderMethod = friedRicePowder.selectedValue.method as string[] | undefined;
  if (!Array.isArray(friedRicePowderMethod) || friedRicePowderMethod.length !== 3) {
    fail("RCP_016_METHOD_DECISION_DRIFT");
  }
  const friedRicePowderStorage = friedRicePowder.selectedValue.storage as Record<string, unknown> | undefined;
  assertText(friedRicePowderStorage?.condition,
    "เก็บในภาชนะปิดสนิท ป้องกันความชื้น วางในที่แห้งและไม่โดนแสงแดดโดยตรง",
    "RCP_016_STORAGE_CONDITION_DRIFT");
  assertText(friedRicePowderStorage?.shelfLife, "ใช้ให้หมดภายใน 1 เดือนหลังผลิต", "RCP_016_STORAGE_LIFE_DRIFT");
  const cookedJapaneseRiceBatch = cookedJapaneseRice.selectedValue.batch as Record<string, unknown> | undefined;
  assertText(cookedJapaneseRiceBatch?.rice, "500 g", "COOKED_JAPANESE_RICE_AMOUNT_DRIFT");
  assertText(
    cookedJapaneseRiceBatch?.riceIdentity,
    "ข้าวญี่ปุ่นพันธุ์ซาซานิชิกิ",
    "COOKED_JAPANESE_RICE_IDENTITY_DRIFT",
  );
  assertText(cookedJapaneseRiceBatch?.water, "700 g", "COOKED_JAPANESE_RICE_WATER_DRIFT");
  assertText(cookedJapaneseRiceBatch?.oil, "10 g", "COOKED_JAPANESE_RICE_OIL_DRIFT");
  assertText(
    cookedJapaneseRiceBatch?.oilChoice,
    "น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง",
    "COOKED_JAPANESE_RICE_OIL_CHOICE_DRIFT",
  );
  const cookedJapaneseRiceMethod = cookedJapaneseRice.selectedValue.method as string[] | undefined;
  if (!Array.isArray(cookedJapaneseRiceMethod) || cookedJapaneseRiceMethod.length !== 4) {
    fail("COOKED_JAPANESE_RICE_METHOD_DRIFT");
  }
  const cookedJapaneseRiceStorage = cookedJapaneseRice.selectedValue.storage as Record<string, unknown> | undefined;
  assertText(
    cookedJapaneseRiceStorage?.container,
    "กล่องพลาสติก",
    "COOKED_JAPANESE_RICE_STORAGE_CONTAINER_DRIFT",
  );
  assertText(
    cookedJapaneseRiceStorage?.condition,
    "แช่ตู้เย็นช่องธรรมดา",
    "COOKED_JAPANESE_RICE_STORAGE_DRIFT",
  );
  const basilCommon = basilMenuFamily.selectedValue.common as Record<string, unknown> | undefined;
  assertText(basilCommon?.cookedJasmineRice, "180 g ต่อจาน", "RCP_017_RICE_DRIFT");
  assertText(basilCommon?.vegetableOil, "1 ช้อนชา", "RCP_017_OIL_DRIFT");
  const mixedBasil = basilCommon?.mixedBasil as Record<string, unknown> | undefined;
  assertText(mixedBasil?.quantity, "15 g", "RCP_017_MIXED_BASIL_QUANTITY_DRIFT");
  assertText(mixedBasil?.ratio, "กะเพราแดง:กะเพราขาว 1:1", "RCP_017_MIXED_BASIL_RATIO_DRIFT");
  assertText(
    mixedBasil?.kitchenUsage,
    "ผสมรวมก่อนใช้ ไม่แยกชั่งสองชนิดต่อจาน",
    "RCP_017_MIXED_BASIL_USAGE_DRIFT",
  );
  assertText(basilCommon?.side, "RCP-014 พริกน้ำปลา 20 g ใส่ถ้วย 1 oz", "RCP_017_SIDE_DRIFT");
  const basilSauceModes = basilMenuFamily.selectedValue.sauceModes as Record<string, unknown> | undefined;
  assertText(basilSauceModes?.normal, "SRCP-009 ซอสกะเพราเผ็ดปกติ 1 ช้อนโต๊ะ", "RCP_017_NORMAL_SAUCE_DRIFT");
  assertText(basilSauceModes?.mild, "SRCP-009 ซอสกะเพราเผ็ดปกติ 1/2 ช้อนโต๊ะ", "RCP_017_MILD_SAUCE_DRIFT");
  assertText(
    basilSauceModes?.noChili,
    "RCP-015 ซอสอเนกประสงค์ 1 ช้อนโต๊ะ + น้ำตาลทรายไม่ขัดสี 1/2 ช้อนชา",
    "RCP_017_NO_CHILI_SAUCE_DRIFT",
  );
  assertText(basilSauceModes?.retired, "SRCP-008 ซอสกะเพราเผ็ดน้อยเลิกผลิตแล้ว", "RCP_017_RETIRED_SAUCE_DRIFT");
  const basilMenus = basilMenuFamily.selectedValue.menus as Record<string, Record<string, unknown>> | undefined;
  const expectedBasilMenus = [
    ["RCP-017A", "ข้าวกะเพราเนื้อโคขุนสับ", "เนื้อโคขุนสับ 75 g", "ไม่ใส่"],
    ["RCP-017B", "ข้าวกะเพราเนื้อนุ่ม", "RCP-003 เนื้อสดหมักนุ่ม 75 g", "RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ"],
    ["RCP-017C", "ข้าวกะเพราเนื้อตุ๋น", "เนื้อตุ๋น 75 g", "RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ"],
    ["RCP-017D", "ข้าวกะเพราเนื้อน่องลายตุ๋น", "เนื้อน่องลายตุ๋น 75 g", "RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ"],
    ["RCP-017E", "ข้าวกะเพราเสือร้องไห้", "เนื้อเสือร้องไห้ออส 75 g", "RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ"],
  ] as const;
  expectedBasilMenus.forEach(([recipeId, name, protein, stock]) => {
    assertText(basilMenus?.[recipeId]?.name, name, `${recipeId}_NAME_DRIFT`);
    assertText(basilMenus?.[recipeId]?.protein, protein, `${recipeId}_PROTEIN_DRIFT`);
    assertText(basilMenus?.[recipeId]?.stock, stock, `${recipeId}_STOCK_DRIFT`);
  });
  assertText(
    basilMenus?.["RCP-017B"]?.preCook,
    "ลวกน้ำร้อนประมาณ 10 วินาทีและคนไม่ให้เนื้อติดกัน",
    "RCP_017B_PRECOOK_DRIFT",
  );
  assertText(
    basilMenus?.["RCP-017E"]?.preCook,
    "ผัดในกระทะโดยตรง ไม่ย่างก่อน",
    "RCP_017E_PRECOOK_DRIFT",
  );
  const gyudonMain = gyudon.selectedValue.main as Record<string, unknown> | undefined;
  assertText(gyudonMain?.beef, "เนื้อเสือร้องไห้ออส 75 g แบ่งบรรจุถุงสำหรับกิวด้ง", "RCP_019_BEEF_DRIFT");
  assertText(gyudonMain?.cookedJapaneseRice, "180 g", "RCP_019_RICE_DRIFT");
  assertText(gyudonMain?.onion, "30 g", "RCP_019_ONION_DRIFT");
  assertText(gyudonMain?.vegetableOil, "1/2 ช้อนชา", "RCP_019_OIL_DRIFT");
  const gyudonSeasoning = gyudon.selectedValue.seasoning as Array<Record<string, unknown>> | undefined;
  const expectedGyudonSeasoning = [
    ["ซีอิ๊วญี่ปุ่น Kikkoman", "1 ช้อนโต๊ะ"],
    ["มิริน", "1 ช้อนชา"],
    ["ชิโรดาชิ Kikkoman", "1 ช้อนชา"],
    ["ฮอนสึยุ Kikkoman", "1 ช้อนชา"],
    ["สาเกญี่ปุ่น", "1 ช้อนชา"],
    ["น้ำตาลทรายไม่ขัดสี", "1 ช้อนชา"],
    ["น้ำสะอาด", "80 ml"],
    ["ขิงสด", "2 g"],
  ] as const;
  if (!Array.isArray(gyudonSeasoning) || gyudonSeasoning.length !== expectedGyudonSeasoning.length) {
    fail("RCP_019_SEASONING_DRIFT");
  }
  expectedGyudonSeasoning.forEach(([name, quantity], index) => {
    assertText(gyudonSeasoning[index]?.name, name, "RCP_019_SEASONING_IDENTITY_DRIFT");
    assertText(gyudonSeasoning[index]?.quantity, quantity, "RCP_019_SEASONING_QUANTITY_DRIFT");
  });
  const gyudonGarnish = gyudon.selectedValue.garnish as Array<Record<string, unknown>> | undefined;
  const expectedGyudonGarnish = [
    ["ต้นหอมซอย", "1/2 ช้อนชา"],
    ["ขิงดองแดง", "5 g"],
    ["พริกป่นญี่ปุ่น", "2.5 g"],
  ] as const;
  if (!Array.isArray(gyudonGarnish) || gyudonGarnish.length !== expectedGyudonGarnish.length) {
    fail("RCP_019_GARNISH_DRIFT");
  }
  expectedGyudonGarnish.forEach(([name, quantity], index) => {
    assertText(gyudonGarnish[index]?.name, name, "RCP_019_GARNISH_IDENTITY_DRIFT");
    assertText(gyudonGarnish[index]?.quantity, quantity, "RCP_019_GARNISH_QUANTITY_DRIFT");
  });
  assertText(gyudonGarnish[2]?.usage, "โรยหรือแยกเสิร์ฟ ไม่ใส่ลงผัด", "RCP_019_CHILI_USAGE_DRIFT");
  const gyudonMethod = gyudon.selectedValue.method as string[] | undefined;
  if (!Array.isArray(gyudonMethod) || gyudonMethod.length !== 7) fail("RCP_019_METHOD_DRIFT");
  assertText(
    gyudon.selectedValue.service,
    "ราดเนื้อและซอสบนข้าวญี่ปุ่นหุงสุก 180 g โรยต้นหอมซอย 1/2 ช้อนชา วางขิงดองแดง 5 g และให้พริกป่นญี่ปุ่น 2.5 g สำหรับโรยหรือแยกเสิร์ฟ",
    "RCP_019_SERVICE_DRIFT",
  );
  assertText(yumSauce.selectedValue.batch, "505 g", "RCP_020_BATCH_DRIFT");
  assertText(
    yumSauce.selectedValue.batchMeaning,
    "ผลรวมวัตถุดิบตามใบสูตร ไม่ใช่น้ำหนักผลผลิตหลังเคี่ยวที่ชั่งจริง",
    "RCP_020_BATCH_MEANING_DRIFT",
  );
  const yumSauceIngredients = yumSauce.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const expectedYumSauceIngredients = [
    ["น้ำตาลทรายไม่ขัดสี", "100 g"],
    ["น้ำปลาทิพรส", "100 g"],
    ["น้ำตาลมะพร้าว", "55 g"],
    ["น้ำเปล่า", "250 g"],
  ] as const;
  if (!Array.isArray(yumSauceIngredients) || yumSauceIngredients.length !== expectedYumSauceIngredients.length) {
    fail("RCP_020_INGREDIENT_DECISION_DRIFT");
  }
  expectedYumSauceIngredients.forEach(([name, quantity], index) => {
    assertText(yumSauceIngredients[index]?.name, name, "RCP_020_INGREDIENT_IDENTITY_DRIFT");
    assertText(yumSauceIngredients[index]?.quantity, quantity, "RCP_020_INGREDIENT_QUANTITY_DRIFT");
  });
  const yumSauceMethod = yumSauce.selectedValue.method as string[] | undefined;
  if (!Array.isArray(yumSauceMethod) || yumSauceMethod.length !== 3) fail("RCP_020_METHOD_DECISION_DRIFT");
  const shakenDriedBeefBase = shakenDriedBeefRice.selectedValue.base as Record<string, unknown> | undefined;
  assertText(shakenDriedBeefBase?.component, "RCP-020", "RCP_021_YUM_COMPONENT_DRIFT");
  assertText(shakenDriedBeefBase?.quantity, "1 ช้อนโต๊ะ", "RCP_021_YUM_QUANTITY_DRIFT");
  const shakenDriedBeefAdditions = shakenDriedBeefRice.selectedValue.addedAtService as
    Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(shakenDriedBeefAdditions) || shakenDriedBeefAdditions.length !== 2) {
    fail("RCP_021_SERVICE_ADDITION_DRIFT");
  }
  assertText(shakenDriedBeefAdditions[0]?.name, "น้ำมะนาวสด", "RCP_021_LIME_IDENTITY_DRIFT");
  assertText(shakenDriedBeefAdditions[0]?.quantity, "1 ช้อนชา", "RCP_021_LIME_QUANTITY_DRIFT");
  assertText(shakenDriedBeefAdditions[1]?.name, "ผงชูรส", "RCP_021_MSG_IDENTITY_DRIFT");
  assertText(shakenDriedBeefAdditions[1]?.quantity, "ปลายช้อน", "RCP_021_MSG_QUANTITY_DRIFT");
  const shakenDriedBeefMethod = shakenDriedBeefRice.selectedValue.method as string[] | undefined;
  if (!Array.isArray(shakenDriedBeefMethod) || shakenDriedBeefMethod.length !== 2) {
    fail("RCP_021_METHOD_DECISION_DRIFT");
  }
  const shakenDriedBeefPreservedIngredient = shakenDriedBeefRice.selectedValue.preservedIngredient as
    Record<string, unknown> | undefined;
  assertText(shakenDriedBeefPreservedIngredient?.name, "หอมอินเดีย", "RCP_021_ONION_IDENTITY_DRIFT");
  assertText(shakenDriedBeefPreservedIngredient?.quantity, "10 g", "RCP_021_ONION_QUANTITY_DRIFT");
  const shakenDriedBeefChannelService = shakenDriedBeefRice.selectedValue.channelService as
    Record<string, unknown> | undefined;
  if (shakenDriedBeefChannelService === undefined) fail("RCP_021_CHANNEL_SERVICE_REQUIRED");
  assertText(
    shakenDriedBeefChannelService.commonAssembly,
    "จัดข้าว ผัก และเนื้อแดดเดียวบนจานหรือในกล่อง โดยยังไม่ใส่กระเทียมกรอบ",
    "RCP_021_COMMON_ASSEMBLY_DRIFT",
  );
  assertText(
    shakenDriedBeefChannelService.dineIn,
    "ราดน้ำยำที่ผสมแล้วลงบนข้าว และโรยกระเทียมกรอบบนจาน",
    "RCP_021_DINE_IN_SERVICE_DRIFT",
  );
  assertText(
    shakenDriedBeefChannelService.delivery,
    "ใส่น้ำยำที่ผสมแล้วในถ้วยแยก และใส่กระเทียมกรอบในถุงซิปแยก",
    "RCP_021_DELIVERY_SERVICE_DRIFT",
  );
  const refreshingEggSoupIngredients = refreshingEggSoup.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const refreshingEggSoupExpectedIngredients = [
    ["หอมแดง", "2 ลูก"],
    ["มะเขือเทศ", "1/2 ลูก"],
    ["ผักชีไทยและต้นหอม", "15 g รวม"],
    ["พริกแดงจินดา", "ตามระดับความเผ็ด"],
    ["ไข่ไก่", "1 ฟอง"],
    ["คนอร์", "1/2 ช้อนชา"],
    ["น้ำปลา", "1 ช้อนชา"],
    ["ซีอิ๊วขาว", "1 ช้อนชา"],
    ["น้ำตาล", "1/2 ช้อนชา"],
    ["ผงชูรส", "1/2 ช้อนชา"],
    ["น้ำเปล่า", "300 g"],
  ] as const;
  if (refreshingEggSoupIngredients?.length !== refreshingEggSoupExpectedIngredients.length) {
    fail("RCP_025_INGREDIENTS_REQUIRED");
  }
  refreshingEggSoupExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(refreshingEggSoupIngredients[index]?.name, name, `RCP_025_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      refreshingEggSoupIngredients[index]?.quantity,
      quantity,
      `RCP_025_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const refreshingEggSoupMethod = refreshingEggSoup.selectedValue.method as readonly string[] | undefined;
  if (refreshingEggSoupMethod?.length !== 4) fail("RCP_025_METHOD_REQUIRED");
  assertText(
    refreshingEggSoup.selectedValue.yieldState,
    "หนึ่งชุดตามสูตร; ไม่รับรองค่า batch 129 g จากเอกสารต้นทุน",
    "RCP_025_YIELD_STATE_DRIFT",
  );
  const dumplingDipIngredients = dumplingDip.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const dumplingDipExpectedIngredients = [
    ["น้ำจิ้มโอชา", "250 g"],
    ["งาขาวคั่ว", "15 g"],
    ["พริกแห้งคั่วป่นหยาบ", "25 g"],
  ] as const;
  if (dumplingDipIngredients?.length !== dumplingDipExpectedIngredients.length) {
    fail("RCP_024A_INGREDIENTS_REQUIRED");
  }
  dumplingDipExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(dumplingDipIngredients[index]?.name, name, `RCP_024A_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      dumplingDipIngredients[index]?.quantity,
      quantity,
      `RCP_024A_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const dumplingDipMethod = dumplingDip.selectedValue.method as readonly string[] | undefined;
  if (dumplingDipMethod?.length !== 4) fail("RCP_024A_METHOD_REQUIRED");
  assertText(dumplingDip.selectedValue.batch, "290 g (ผลรวมวัตถุดิบ)", "RCP_024A_BATCH_DRIFT");
  const chrysanthemumDrinkIngredients = chrysanthemumDrink.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const chrysanthemumDrinkExpectedIngredients = [
    ["ดอกเก๊กฮวยรวมเม็ดพุด", "1 ถุง"],
    ["น้ำเปล่า", "2 แกลลอน"],
    ["น้ำตาลทรายขาว", "1.4 kg"],
    ["ใบเตย", "1 มัด"],
  ] as const;
  if (chrysanthemumDrinkIngredients?.length !== chrysanthemumDrinkExpectedIngredients.length) {
    fail("RCP_030_INGREDIENTS_REQUIRED");
  }
  chrysanthemumDrinkExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(
      chrysanthemumDrinkIngredients[index]?.name,
      name,
      `RCP_030_INGREDIENT_${index + 1}_NAME_DRIFT`,
    );
    assertText(
      chrysanthemumDrinkIngredients[index]?.quantity,
      quantity,
      `RCP_030_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const chrysanthemumDrinkMethod = chrysanthemumDrink.selectedValue.method as readonly string[] | undefined;
  if (chrysanthemumDrinkMethod?.length !== 3) fail("RCP_030_METHOD_REQUIRED");
  const roselleDrinkIngredients = roselleDrink.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const roselleDrinkExpectedIngredients = [
    ["กระเจี๊ยบแห้ง", "1 ถุง"],
    ["พุทราจีน", "1 ถุง"],
    ["น้ำเปล่า", "2 แกลลอน"],
    ["ใบเตย", "1 มัด"],
    ["น้ำตาลทรายไม่ขัดสี", "1.4 kg"],
    ["เกลือสมุทร", "30 g"],
  ] as const;
  if (roselleDrinkIngredients?.length !== roselleDrinkExpectedIngredients.length) {
    fail("RCP_031_INGREDIENTS_REQUIRED");
  }
  roselleDrinkExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(roselleDrinkIngredients[index]?.name, name, `RCP_031_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      roselleDrinkIngredients[index]?.quantity,
      quantity,
      `RCP_031_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const roselleDrinkMethod = roselleDrink.selectedValue.method as readonly string[] | undefined;
  if (roselleDrinkMethod?.length !== 3) fail("RCP_031_METHOD_REQUIRED");
  const lemongrassDrinkIngredients = lemongrassDrink.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const lemongrassDrinkExpectedIngredients = [
    ["ตะไคร้", "2 ถุง"],
    ["ใบเตย", "1 มัด"],
    ["น้ำเปล่า", "2 แกลลอน"],
    ["น้ำตาลทรายขาว", "1.3 kg"],
  ] as const;
  if (lemongrassDrinkIngredients?.length !== lemongrassDrinkExpectedIngredients.length) {
    fail("RCP_032_INGREDIENTS_REQUIRED");
  }
  lemongrassDrinkExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(
      lemongrassDrinkIngredients[index]?.name,
      name,
      `RCP_032_INGREDIENT_${index + 1}_NAME_DRIFT`,
    );
    assertText(
      lemongrassDrinkIngredients[index]?.quantity,
      quantity,
      `RCP_032_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const lemongrassDrinkMethod = lemongrassDrink.selectedValue.method as readonly string[] | undefined;
  if (lemongrassDrinkMethod?.length !== 3) fail("RCP_032_METHOD_REQUIRED");
  const baelDrinkIngredients = baelDrink.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const baelDrinkExpectedIngredients = [
    ["มะตูมแห้ง", "1 ถุง"],
    ["ใบเตย", "1 มัด"],
    ["น้ำเปล่า", "2 แกลลอน"],
    ["น้ำตาลทรายไม่ขัดสี", "1.4 kg"],
  ] as const;
  if (baelDrinkIngredients?.length !== baelDrinkExpectedIngredients.length) fail("RCP_033_INGREDIENTS_REQUIRED");
  baelDrinkExpectedIngredients.forEach(([name, quantity], index) => {
    assertText(baelDrinkIngredients[index]?.name, name, `RCP_033_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      baelDrinkIngredients[index]?.quantity,
      quantity,
      `RCP_033_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  const baelDrinkMethod = baelDrink.selectedValue.method as readonly string[] | undefined;
  if (baelDrinkMethod?.length !== 3) fail("RCP_033_METHOD_REQUIRED");
  const separateBraiseIngredients = separateBraisedBeefSeasoning.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const separateBraiseExpectedIngredients = [
    ["ซอสลับสำหรับซุป V3", "100 ml", "SRCP-001V2"],
    ["รสดี ผงปรุงรสเนื้อ", "50 g", undefined],
    ["ซีอิ๊วดำ ฉลากส้ม", "15 g", undefined],
    ["น้ำตาลกรวด", "120 g", undefined],
  ] as const;
  if (separateBraiseIngredients?.length !== separateBraiseExpectedIngredients.length) {
    fail("RCP_034_INGREDIENTS_REQUIRED");
  }
  separateBraiseExpectedIngredients.forEach(([name, quantity, componentRecipeId], index) => {
    assertText(separateBraiseIngredients[index]?.name, name, `RCP_034_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      separateBraiseIngredients[index]?.quantity,
      quantity,
      `RCP_034_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
    if (componentRecipeId !== undefined) {
      assertText(
        separateBraiseIngredients[index]?.componentRecipeId,
        componentRecipeId,
        `RCP_034_INGREDIENT_${index + 1}_COMPONENT_DRIFT`,
      );
    }
  });
  const separateBraiseRelationship = separateBraisedBeefSeasoning.selectedValue.usageRelationship as
    Record<string, unknown> | undefined;
  assertText(
    separateBraiseRelationship?.sourceSoup,
    "RCP-002 น้ำซุปก๋วยเตี๋ยว V3",
    "RCP_034_SOUP_RELATIONSHIP_DRIFT",
  );
  assertText(
    separateBraiseRelationship?.pieceTarget,
    "ประมาณ 10 g ต่อชิ้น",
    "RCP_034_PIECE_TARGET_DRIFT",
  );
  assertText(
    separateBraiseRelationship?.proteinQuantity,
    "ตามรอบการผลิต",
    "RCP_034_PROTEIN_QUANTITY_DRIFT",
  );
  assertText(
    separateBraiseRelationship?.soupQuantity,
    "เติมให้ท่วมเนื้อ",
    "RCP_034_SOUP_QUANTITY_DRIFT",
  );
  assertText(separateBraiseRelationship?.equipment, "หม้อหุงข้าว", "RCP_034_EQUIPMENT_DRIFT");
  assertText(
    separateBraiseRelationship?.additionalBraiseTime,
    "ประมาณ 45 นาที",
    "RCP_034_BRAISE_TIME_DRIFT",
  );
  const separateBraiseMethod = separateBraiseRelationship?.method as readonly string[] | undefined;
  if (separateBraiseMethod?.length !== 3) fail("RCP_034_METHOD_REQUIRED");
  assertText(satayMarinade.selectedValue.batchBasis, "เนื้อสะโพกก้อนดิบ 1000 g", "RCP_037_BATCH_BASIS_DRIFT");
  const satayIngredients = satayMarinade.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const expectedSatayIngredients = [
    ["เนื้อสะโพกก้อน (ดิบ)", "1000 g"],
    ["มันเนื้อออสเตรเลีย", "300 g"],
    ["รสดี ผงปรุงรสเนื้อ", "4 ช้อนชา"],
    ["โยเกิร์ต ดัชชี่ รสออริจินัล", "1 ถ้วย"],
    ["ผงเบนลี่", "1 ช้อนชา"],
    ["พริกไทยขาวป่น", "1/2 ช้อนชา"],
    ["ผงกะหรี่ (ปืนไขว้)", "4 ช้อนชา"],
    ["ขมิ้นป่น ตรามือที่ 1", "2 ช้อนชา"],
    ["น้ำเปล่า", "220 g"],
    ["เนยจืด ออร์คิด", "60 g"],
    ["น้ำตาลทรายไม่ขัดสี", "2 ช้อนชา"],
  ] as const;
  if (satayIngredients?.length !== expectedSatayIngredients.length) fail("RCP_037_INGREDIENTS_REQUIRED");
  expectedSatayIngredients.forEach(([name, quantity], index) => {
    assertText(satayIngredients[index]?.name, name, `RCP_037_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(satayIngredients[index]?.quantity, quantity, `RCP_037_INGREDIENT_${index + 1}_QUANTITY_DRIFT`);
  });
  const satayMethod = satayMarinade.selectedValue.method as readonly string[] | undefined;
  if (satayMethod?.length !== 3) fail("RCP_037_METHOD_REQUIRED");
  const ajadIngredients = ajad.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const expectedAjadIngredients = [
    ["น้ำตาลทรายไม่ขัดสี", "200 g"],
    ["น้ำส้มสายชูกลั่น 5%", "150 g"],
    ["น้ำเปล่า", "50 g"],
    ["หอมแขกอินเดีย", "1 ลูก"],
    ["แตงกวา", "1 ลูก"],
    ["พริกชี้ฟ้าแดงเม็ดใหญ่", "1/2 เม็ด"],
    ["พริกชี้ฟ้าเขียวเม็ดใหญ่", "1/2 เม็ด"],
  ] as const;
  if (ajadIngredients?.length !== expectedAjadIngredients.length) fail("RCP_038_INGREDIENTS_REQUIRED");
  expectedAjadIngredients.forEach(([name, quantity], index) => {
    assertText(ajadIngredients[index]?.name, name, `RCP_038_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(ajadIngredients[index]?.quantity, quantity, `RCP_038_INGREDIENT_${index + 1}_QUANTITY_DRIFT`);
  });
  const ajadMethod = ajad.selectedValue.method as readonly string[] | undefined;
  if (ajadMethod?.length !== 3) fail("RCP_038_METHOD_REQUIRED");
  const satayDipIngredients = satayDip.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const expectedSatayDipIngredients = [
    ["ถั่วลิสงลายเสือคั่ว", "80 g"],
    ["ถั่วทองคั่ว", "50 g"],
    ["หอมแขกอินเดียปอกเปลือก", "160 g"],
    ["กระเทียมไทยปอก", "60 g"],
    ["พริกแกงมัสมั่น", "300 g"],
    ["น้ำตาลทรายไม่ขัดสี", "120 g"],
    ["น้ำเปล่า", "500 g"],
    ["กะทิอร่อยดี", "150 g"],
    ["เกลือสมุทร", "5 g"],
    ["ผงชูรส", "5 g"],
    ["น้ำมันถั่วเหลืองสำหรับเจียวหอมและกระเทียม", "1 ทัพพี"],
    ["น้ำมันถั่วเหลืองสำหรับผัดพริกแกง", "1 ช้อนโต๊ะ"],
  ] as const;
  if (satayDipIngredients?.length !== expectedSatayDipIngredients.length) fail("RCP_040_INGREDIENTS_REQUIRED");
  expectedSatayDipIngredients.forEach(([name, quantity], index) => {
    assertText(satayDipIngredients[index]?.name, name, `RCP_040_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(satayDipIngredients[index]?.quantity, quantity, `RCP_040_INGREDIENT_${index + 1}_QUANTITY_DRIFT`);
  });
  assertText(satayDipIngredients[7]?.measurement, "ชั่ง", "RCP_040_COCONUT_MEASUREMENT_DRIFT");
  const satayDipMethod = satayDip.selectedValue.method as readonly string[] | undefined;
  if (satayDipMethod?.length !== 7) fail("RCP_040_METHOD_REQUIRED");
  assertText(sataySet.selectedValue.setSize, "1 ชุด (10 ไม้)", "RCP_041_SET_SIZE_DRIFT");
  const sataySetComponents = sataySet.selectedValue.components as readonly Record<string, unknown>[] | undefined;
  const expectedSataySetComponents = [
    ["หมักเนื้อสะเต๊ะ", "RCP-037", "150 g"],
    ["น้ำจิ้มสะเต๊ะ", "RCP-040", "70 g"],
    ["อาจาด", "RCP-038", "1 เสิร์ฟ"],
  ] as const;
  if (sataySetComponents?.length !== expectedSataySetComponents.length) fail("RCP_041_COMPONENTS_REQUIRED");
  expectedSataySetComponents.forEach(([name, componentRecipeId, quantity], index) => {
    assertText(sataySetComponents[index]?.name, name, `RCP_041_COMPONENT_${index + 1}_NAME_DRIFT`);
    assertText(sataySetComponents[index]?.componentRecipeId, componentRecipeId, `RCP_041_COMPONENT_${index + 1}_RELATIONSHIP_DRIFT`);
    assertText(sataySetComponents[index]?.quantity, quantity, `RCP_041_COMPONENT_${index + 1}_QUANTITY_DRIFT`);
  });
  const braisedTonguePortion = braisedTongueNoodleBowl.selectedValue.portion as Record<string, unknown> | undefined;
  assertText(
    braisedTonguePortion?.braisedTongue,
    "4 ชิ้น ชิ้นละประมาณ 20 g (รวมประมาณ 80 g สุก)",
    "RCP_043_TONGUE_PORTION_DRIFT",
  );
  assertText(braisedTonguePortion?.beefBalls, "3 ลูก", "RCP_043_BEEF_BALL_PORTION_DRIFT");
  const braisedTongueSoup = braisedTonguePortion?.soup as Record<string, unknown> | undefined;
  assertText(braisedTongueSoup?.componentRecipeId, "RCP-002", "RCP_043_SOUP_RELATIONSHIP_DRIFT");
  assertText(braisedTongueSoup?.quantity, "250 ml", "RCP_043_SOUP_QUANTITY_DRIFT");
  assertText(braisedTonguePortion?.standardNoodleKit, "1 ชุด", "RCP_043_STANDARD_KIT_DRIFT");
  const eggFriedRiceIngredients = eggFriedRice.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const expectedEggFriedRiceIngredients = [
    ["ข้าวหอมมะลิหุงสุก", "180 g"],
    ["ไข่ไก่", "1 ฟอง"],
    ["น้ำมันพืช", "1 ช้อนโต๊ะ"],
    ["กระเทียมปั่น", "1 ช้อนชา"],
    ["ผงข้าวผัด", "1 ช้อนโต๊ะ"],
    ["ซีอิ๊วขาว Amoy", "1/2 ช้อนชา"],
    ["ต้นหอมซอย", "1 ช้อนชา"],
  ] as const;
  if (eggFriedRiceIngredients?.length !== expectedEggFriedRiceIngredients.length) {
    fail("RCP_049_INGREDIENTS_REQUIRED");
  }
  expectedEggFriedRiceIngredients.forEach(([name, quantity], index) => {
    assertText(eggFriedRiceIngredients[index]?.name, name, `RCP_049_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(eggFriedRiceIngredients[index]?.quantity, quantity, `RCP_049_INGREDIENT_${index + 1}_QUANTITY_DRIFT`);
  });
  const eggFriedRiceSides = eggFriedRice.selectedValue.sides as readonly Record<string, unknown>[] | undefined;
  if (eggFriedRiceSides?.length !== 3) fail("RCP_049_SIDES_REQUIRED");
  for (const [index, name] of ["แตงกวา", "มะนาว", "พริกน้ำปลา"].entries()) {
    assertText(eggFriedRiceSides[index]?.name, name, `RCP_049_SIDE_${index + 1}_NAME_DRIFT`);
    assertText(eggFriedRiceSides[index]?.quantity, "ยังไม่ยืนยัน", `RCP_049_SIDE_${index + 1}_QUANTITY_DRIFT`);
  }
  const eggFriedRiceMethod = eggFriedRice.selectedValue.method as readonly string[] | undefined;
  if (eggFriedRiceMethod?.length !== 7) fail("RCP_049_METHOD_REQUIRED");
  const friedDriedBeefPortion = friedDriedBeef.selectedValue.portion as Record<string, unknown> | undefined;
  assertText(friedDriedBeefPortion?.componentRecipeId, "RCP-008", "RCP_056_COMPONENT_DRIFT");
  assertText(friedDriedBeefPortion?.quantity, "75 g", "RCP_056_PORTION_DRIFT");
  const friedDriedBeefOil = friedDriedBeef.selectedValue.oil as Record<string, unknown> | undefined;
  assertText(friedDriedBeefOil?.name, "น้ำมันพืช", "RCP_056_OIL_IDENTITY_DRIFT");
  assertText(friedDriedBeefOil?.quantity, "พอทอด", "RCP_056_OIL_QUANTITY_DRIFT");
  assertText(friedDriedBeefOil?.measurementState, "ไม่กำหนดปริมาณ", "RCP_056_OIL_MEASUREMENT_DRIFT");
  assertText(friedDriedBeef.selectedValue.equipment, "กระทะปกติ", "RCP_056_EQUIPMENT_DRIFT");
  const friedDriedBeefMethod = friedDriedBeef.selectedValue.method as readonly string[] | undefined;
  if (friedDriedBeefMethod?.length !== 1) fail("RCP_056_METHOD_REQUIRED");
  assertText(grilledMeatballSet.selectedValue.setSize, "1 ชุด", "RCP_057_SET_SIZE_DRIFT");
  assertText(grilledMeatballSet.selectedValue.skewers, "4 ไม้", "RCP_057_SKEWER_COUNT_DRIFT");
  assertText(grilledMeatballSet.selectedValue.meatballsPerSkewer, "3 ลูก", "RCP_057_PER_SKEWER_DRIFT");
  assertText(grilledMeatballSet.selectedValue.totalMeatballs, "12 ลูก", "RCP_057_TOTAL_MEATBALLS_DRIFT");
  assertText(grilledMeatballSet.selectedValue.equipment, "เตาย่างแก๊สทั่วไป", "RCP_057_EQUIPMENT_DRIFT");
  const grilledMeatballMethod = grilledMeatballSet.selectedValue.method as readonly string[] | undefined;
  if (grilledMeatballMethod?.length !== 2) fail("RCP_057_METHOD_REQUIRED");
  const grilledMeatballDip = grilledMeatballSet.selectedValue.dip as Record<string, unknown> | undefined;
  assertText(grilledMeatballDip?.name, "น้ำจิ้มเกี๊ยว", "RCP_057_DIP_NAME_DRIFT");
  assertText(grilledMeatballDip?.componentRecipeId, "RCP-024A", "RCP_057_DIP_COMPONENT_DRIFT");
  assertText(grilledMeatballDip?.service, "แยกเสิร์ฟ", "RCP_057_DIP_SERVICE_DRIFT");
  assertText(grilledMeatballDip?.quantityState, "ยังไม่ยืนยันปริมาณ", "RCP_057_DIP_QUANTITY_DRIFT");
  assertText(omelet.selectedValue.yield, "1 จาน", "RCP_059_YIELD_DRIFT");
  assertText(omelet.selectedValue.equipment, "กระทะ", "RCP_059_EQUIPMENT_DRIFT");
  const omeletIngredients = omelet.selectedValue.ingredients as readonly Record<string, unknown>[] | undefined;
  const expectedOmeletIngredients = [
    ["ไข่ไก่ ARO เบอร์ 2", "1 ฟอง"],
    ["น้ำปลาทิพรส", "0.5 กรัม"],
    ["ผงชูรส", "0.5 กรัม"],
    ["น้ำมันพืช", "พอทอด"],
  ] as const;
  if (omeletIngredients?.length !== expectedOmeletIngredients.length) fail("RCP_059_INGREDIENTS_REQUIRED");
  expectedOmeletIngredients.forEach(([name, quantity], index) => {
    assertText(omeletIngredients?.[index]?.name, name, `RCP_059_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(omeletIngredients?.[index]?.quantity, quantity, `RCP_059_INGREDIENT_${index + 1}_QUANTITY_DRIFT`);
  });
  assertText(omeletIngredients?.[3]?.measurementState, "ไม่กำหนดปริมาณ", "RCP_059_OIL_MEASUREMENT_DRIFT");
  const omeletMethod = omelet.selectedValue.method as readonly string[] | undefined;
  if (omeletMethod?.length !== 2) fail("RCP_059_METHOD_REQUIRED");
  assertText(koreanSoyPickledEgg.selectedValue.yield, "1 ไข่แดงดอง", "RCP_062_YIELD_DRIFT");
  assertText(koreanSoyPickledEgg.selectedValue.salt, "ไม่ใส่เกลือ", "RCP_062_SALT_DRIFT");
  const pickledEggHandling = koreanSoyPickledEgg.selectedValue.eggHandling as Record<string, unknown> | undefined;
  assertText(
    pickledEggHandling?.input,
    "ไข่ไก่ออร์แกนิก SP-143 จำนวน 1 ฟอง",
    "RCP_062_EGG_INPUT_DRIFT",
  );
  assertText(pickledEggHandling?.usedPart, "ใช้เฉพาะไข่แดง 1 ฟอง", "RCP_062_USED_PART_DRIFT");
  assertText(
    pickledEggHandling?.eggWhiteDispositionState,
    "ยังไม่ยืนยันการใช้หรือการจัดการไข่ขาว",
    "RCP_062_EGG_WHITE_STATE_DRIFT",
  );
  assertText(
    koreanSoyPickledEgg.selectedValue.methodState,
    "ยืนยันการแยกไข่แดงและดอง 30 นาที; อุณหภูมิและการจัดเก็บยังไม่ยืนยัน",
    "RCP_062_METHOD_STATE_DRIFT",
  );
  const pickledEggMethod = koreanSoyPickledEgg.selectedValue.method as readonly string[] | undefined;
  if (pickledEggMethod?.length !== 3) fail("RCP_062_METHOD_REQUIRED");
  const pickledEggIngredients = koreanSoyPickledEgg.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const expectedPickledEggIngredients = [
    ["ไข่ไก่ออร์แกนิก SP-143", "1 ฟอง"],
    ["ซอสเกาหลีสำหรับดอง Purefoods", "20 กรัม"],
  ] as const;
  if (pickledEggIngredients?.length !== expectedPickledEggIngredients.length) {
    fail("RCP_062_INGREDIENTS_REQUIRED");
  }
  expectedPickledEggIngredients.forEach(([name, quantity], index) => {
    assertText(pickledEggIngredients?.[index]?.name, name, `RCP_062_INGREDIENT_${index + 1}_NAME_DRIFT`);
    assertText(
      pickledEggIngredients?.[index]?.quantity,
      quantity,
      `RCP_062_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  assertText(onsenEgg.selectedValue.yield, "1 ฟอง", "RCP_063_YIELD_DRIFT");
  assertText(onsenEgg.selectedValue.salt, "ไม่ใส่เกลือ", "RCP_063_SALT_DRIFT");
  assertText(onsenEgg.selectedValue.equipment, "เครื่องต้มไข่ Seagull", "RCP_063_EQUIPMENT_DRIFT");
  assertText(
    onsenEgg.selectedValue.processControlState,
    "รุ่นเครื่อง ปริมาณน้ำ ชื่อโปรแกรม อุณหภูมิ และเวลาไม่ระบุแยกจากกระบวนการของเครื่อง",
    "RCP_063_PROCESS_CONTROL_DRIFT",
  );
  const onsenEggIngredient = onsenEgg.selectedValue.ingredient as Record<string, unknown> | undefined;
  assertText(onsenEggIngredient?.name, "ไข่ไก่ ARO เบอร์ 2", "RCP_063_INGREDIENT_NAME_DRIFT");
  assertText(onsenEggIngredient?.quantity, "1 ฟอง", "RCP_063_INGREDIENT_QUANTITY_DRIFT");
  const onsenEggMethod = onsenEgg.selectedValue.method as readonly string[] | undefined;
  if (onsenEggMethod?.length !== 1) fail("RCP_063_METHOD_REQUIRED");
  assertText(dryNoodleSauce.selectedValue.ingredientInputTotal, "1425 กรัม", "SRCP_002_INPUT_TOTAL_DRIFT");
  assertText(
    dryNoodleSauce.selectedValue.yieldState,
    "ยังไม่ยืนยันผลผลิตหลังทำ; ไม่ใช้หัวกระดาษ batch 1200 กรัมแทนผลผลิต",
    "SRCP_002_YIELD_STATE_DRIFT",
  );
  assertText(
    dryNoodleSauce.selectedValue.methodState,
    "ยืนยันวิธีเคี่ยวและจุดสิ้นสุด; การพักเย็น การจัดเก็บ และผลผลิตหลังทำยังไม่ยืนยัน",
    "SRCP_002_METHOD_STATE_DRIFT",
  );
  const dryNoodleSauceMethod = dryNoodleSauce.selectedValue.method as readonly string[] | undefined;
  if (dryNoodleSauceMethod?.length !== 4) fail("SRCP_002_METHOD_REQUIRED");
  const dryNoodleSauceIngredients = dryNoodleSauce.selectedValue.ingredients as
    readonly Record<string, unknown>[] | undefined;
  const expectedDryNoodleSauceIngredients = [
    ["น้ำตาลทรายไม่ขัดสี", "450 กรัม"],
    ["โชยุ (ARO)", "180 กรัม"],
    ["ซอสหอยนางรม (ไฮนซ์)", "200 กรัม"],
    ["ซีอิ๊วหวาน", "100 กรัม"],
    ["น้ำส้มสายชูกลั่น 5%", "120 กรัม"],
    ["ฝาเขียว (ภูเขาทอง)", "50 กรัม"],
    ["รสดีก๋วยเตี๋ยวเข้มข้น", "10 กรัม"],
    ["ซีอิ๊วดำ ฉลากส้ม", "300 กรัม"],
    ["ผงชูรส (อายิโนะโมะโต๊ะ)", "15 กรัม"],
  ] as const;
  if (dryNoodleSauceIngredients?.length !== expectedDryNoodleSauceIngredients.length) {
    fail("SRCP_002_INGREDIENTS_REQUIRED");
  }
  expectedDryNoodleSauceIngredients.forEach(([name, quantity], index) => {
    assertText(
      dryNoodleSauceIngredients?.[index]?.name,
      name,
      `SRCP_002_INGREDIENT_${index + 1}_NAME_DRIFT`,
    );
    assertText(
      dryNoodleSauceIngredients?.[index]?.quantity,
      quantity,
      `SRCP_002_INGREDIENT_${index + 1}_QUANTITY_DRIFT`,
    );
  });
  assertText(
    secondSeasoningSoupIntegration.selectedValue.targetRecipeId,
    "RCP-002",
    "SRCP_017_TARGET_RECIPE_DRIFT",
  );
  assertText(
    secondSeasoningSoupIntegration.selectedValue.integrationState,
    "เทชุดปรุงทั้งหมดลงในหม้อน้ำซุป RCP-002; ไม่ใช่ซอสหรือผลผลิตแยก",
    "SRCP_017_INTEGRATION_STATE_DRIFT",
  );
  assertText(
    secondSeasoningSoupIntegration.selectedValue.yieldState,
    "ไม่มีผลผลิตแยก; ใช้ชุดปรุงทั้งหมดกับน้ำซุปหนึ่ง batch",
    "SRCP_017_YIELD_STATE_DRIFT",
  );
  const secondSeasoningMethod = secondSeasoningSoupIntegration.selectedValue.method as
    readonly string[] | undefined;
  if (secondSeasoningMethod?.length !== 2) fail("SRCP_017_METHOD_REQUIRED");
  assertText(
    secondSeasoningMethod[0],
    "ปั่นม้ามตุ๋น 50 กรัม ใบเตย 3 ใบ และข่า 2 แว่นรวมกัน",
    "SRCP_017_BLEND_METHOD_DRIFT",
  );
  assertText(
    secondSeasoningMethod[1],
    "เทส่วนผสมที่ปั่นแล้ว พร้อมซอสถั่วเหลืองคิคโคแมน 20 ml ซอสลับสำหรับซุป V3 150 ml น้ำตาลกรวด 100 กรัม รสดี ผงปรุงรสเนื้อ 70 กรัม และเกลือ 5 กรัม ลงในหม้อน้ำซุป RCP-002",
    "SRCP_017_SOUP_INTEGRATION_METHOD_DRIFT",
  );
  assertText(chiliSaltPowder.selectedValue.ingredientInputTotal, "330 กรัม", "SRCP_018_INPUT_TOTAL_DRIFT");
  assertText(
    chiliSaltPowder.selectedValue.yieldState,
    "ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสม; ไม่อนุมานจากผลรวมวัตถุดิบ 330 กรัม",
    "SRCP_018_YIELD_STATE_DRIFT",
  );
  assertText(
    chiliSaltPowder.selectedValue.storage,
    "ใส่ภาชนะปิดสนิท เก็บที่อุณหภูมิห้อง",
    "SRCP_018_STORAGE_DRIFT",
  );
  assertText(
    chiliSaltPowder.selectedValue.shelfLifeState,
    "ยังไม่ยืนยันอายุการเก็บ",
    "SRCP_018_SHELF_LIFE_DRIFT",
  );
  const chiliSaltPowderMethod = chiliSaltPowder.selectedValue.method as readonly string[] | undefined;
  if (chiliSaltPowderMethod?.length !== 2) fail("SRCP_018_METHOD_REQUIRED");
  assertText(
    chiliSaltPowderMethod[0],
    "ชั่งน้ำตาลทรายไม่ขัดสี 90 กรัม รสดีเนื้อ 120 กรัม ผงชูรส 90 กรัม และเกลือ 30 กรัม แล้วคลุกให้เข้ากันสม่ำเสมอ",
    "SRCP_018_MIX_METHOD_DRIFT",
  );
  assertText(
    chiliSaltPowderMethod[1],
    "ใส่ผงคั่วพริกเกลือลงในภาชนะปิดสนิท แล้วเก็บที่อุณหภูมิห้อง",
    "SRCP_018_STORAGE_METHOD_DRIFT",
  );
  assertText(
    friedGarlicOilRelationship.selectedValue.sourceRecipeId,
    "SRCP-005",
    "SRCP_007_SOURCE_RECIPE_DRIFT",
  );
  assertText(
    friedGarlicOilRelationship.selectedValue.relationship,
    "เป็นน้ำมันที่เหลือจากการทำ SRCP-005 กระเทียมเจียว ไม่ใช่น้ำมันจากกระเทียมกงฟี",
    "SRCP_007_RELATIONSHIP_DRIFT",
  );
  assertText(
    friedGarlicOilRelationship.selectedValue.costPolicy,
    "เป็นผลผลิตร่วมจากรอบผลิตเดียวกัน; ห้ามคิดต้นทุนวัตถุดิบซ้ำให้ SRCP-005 และ SRCP-007",
    "SRCP_007_COST_POLICY_DRIFT",
  );
  assertText(
    friedGarlicOilRelationship.selectedValue.yieldState,
    "ยังไม่ยืนยันปริมาณน้ำมันกระเทียมเจียวที่ได้ต่อรอบ",
    "SRCP_007_YIELD_STATE_DRIFT",
  );
  const retiredRecipes = retiredLegacyPreparations.selectedValue.retiredRecipes as
    readonly Record<string, unknown>[] | undefined;
  if (retiredRecipes?.length !== 2) fail("RETIRED_LEGACY_PREPARATIONS_REQUIRED");
  assertText(retiredRecipes[0]?.recipeId, "RCP-007", "RCP_007_RETIREMENT_ID_DRIFT");
  assertText(retiredRecipes[0]?.supersededBy, "RCP-007B", "RCP_007_SUPERSESSION_DRIFT");
  assertText(retiredRecipes[1]?.recipeId, "SRCP-008", "SRCP_008_RETIREMENT_ID_DRIFT");
  assertText(retiredRecipes[1]?.replacement, "SRCP-009", "SRCP_008_REPLACEMENT_DRIFT");
  assertText(
    retiredLegacyPreparations.selectedValue.mildBasilMode,
    "ใช้ SRCP-009 ซอสกะเพราเผ็ดปกติครึ่งหนึ่งของปริมาณสูตรปกติ",
    "SRCP_008_MILD_MODE_DRIFT",
  );
  assertText(seafoodDip.selectedValue.water, "120 g", "SRCP_016_WATER_DRIFT");
  assertText(
    seafoodDip.selectedValue.correctedMethodStep,
    "พอส่วนผสมทุกอย่างเข้ากัน นำน้ำพริกและกระเทียมที่ปั่นไว้มาเทผสมรวมกัน จากนั้นเติมน้ำต้มสุก 120 กรัม",
    "SRCP_016_METHOD_DRIFT",
  );
  const soupSpiceBagMethod = soupSpiceBag.selectedValue.methodSteps as string[] | undefined;
  if (!Array.isArray(soupSpiceBagMethod) || soupSpiceBagMethod.length !== 9) {
    fail("RCP_007B_METHOD_DRIFT");
  }
  assertText(
    soupSpiceBagMethod[0],
    "สับข่าเหลืองหยาบ แล้วโขลกหยาบ",
    "RCP_007B_GALANGAL_PREP_DRIFT",
  );
  assertText(
    soupSpiceBagMethod[7],
    "ใส่กระเทียมจีน รากผักชี เครื่องเทศที่คั่วไว้ทั้ง 4 ชนิด และเครื่องเทศอื่นทั้งหมดตามสูตรลงในถุงผ้าสำหรับต้ม แล้วมัดปากถุงให้แน่น",
    "RCP_007B_BAG_METHOD_DRIFT",
  );
  assertText(
    soupSpiceBagMethod[8],
    "แบ่งใช้ 1 ถุงต่อหม้อเบอร์ 50; สามารถทำเป็นถุงไว้และเก็บในช่องแช่แข็งได้",
    "RCP_007B_PORTION_STORAGE_DRIFT",
  );
  assertText(
    soupSpiceBag.selectedValue.remainingMethodState,
    "ต้นฉบับไม่ระบุเวลาและอุณหภูมิการคั่ว รวมถึงอายุเก็บในช่องแช่แข็ง",
    "RCP_007B_REMAINING_METHOD_STATE_DRIFT",
  );
  const pickledChiliVinegarMethod = pickledChiliVinegar.selectedValue.methodSteps as string[] | undefined;
  const friedGarlicMethod = friedGarlic.selectedValue.methodSteps as string[] | undefined;
  const stirFriedChiliMethod = stirFriedChili.selectedValue.methodSteps as string[] | undefined;
  const pickledChiliVinegarBatch = pickledChiliVinegar.selectedValue.currentBatch as Record<string, unknown> | undefined;
  const friedGarlicBatch = friedGarlic.selectedValue.currentBatch as Record<string, unknown> | undefined;
  const stirFriedChiliBatch = stirFriedChili.selectedValue.currentBatch as Record<string, unknown> | undefined;
  const pickledChiliVinegarIngredients = pickledChiliVinegarBatch?.ingredients as Array<Record<string, unknown>> | undefined;
  const friedGarlicIngredients = friedGarlicBatch?.ingredients as Array<Record<string, unknown>> | undefined;
  const stirFriedChiliIngredients = stirFriedChiliBatch?.ingredients as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(pickledChiliVinegarMethod) || pickledChiliVinegarMethod.length !== 5) {
    fail("SRCP_004_METHOD_DRIFT");
  }
  if (!Array.isArray(friedGarlicMethod) || friedGarlicMethod.length !== 4) {
    fail("SRCP_005_METHOD_DRIFT");
  }
  if (!Array.isArray(stirFriedChiliMethod) || stirFriedChiliMethod.length !== 8) {
    fail("SRCP_006_METHOD_DRIFT");
  }
  const expectedPickledChiliVinegarIngredients = [
    ["พริกแดงจินดา", "500 g"],
    ["พริกเขียวจินดา", "500 g"],
    ["กระเทียมทั้งเปลือก", "200 g"],
    ["รากผักชี", "50 g"],
    ["น้ำส้มสายชู", "5 L"],
  ] as const;
  const expectedFriedGarlicIngredients = [
    ["กระเทียมจีนทั้งเปลือก", "5 kg"],
    ["น้ำมันปาล์ม", "5000 ml"],
  ] as const;
  const expectedStirFriedChiliIngredients = [
    ["หอมแดงปอกเปลือก", "200 g", null],
    ["กระเทียมจีนปอกเปลือก", "200 g", null],
    ["กะปิ", "30 g", null],
    ["น้ำมะขามเปียก", "200 g", null],
    ["น้ำมันกระเทียมเจียว", "300 g", "SRCP-007"],
    ["พริกป่น", "1 kg", null],
  ] as const;
  if (!Array.isArray(pickledChiliVinegarIngredients) ||
    pickledChiliVinegarIngredients.length !== expectedPickledChiliVinegarIngredients.length ||
    pickledChiliVinegarIngredients.some((ingredient, index) => {
      const expected = expectedPickledChiliVinegarIngredients[index];
      return expected === undefined || ingredient.name !== expected[0] || ingredient.quantity !== expected[1];
    })) fail("SRCP_004_INGREDIENT_DECISION_DRIFT");
  if (!Array.isArray(friedGarlicIngredients) ||
    friedGarlicIngredients.length !== expectedFriedGarlicIngredients.length ||
    friedGarlicIngredients.some((ingredient, index) => {
      const expected = expectedFriedGarlicIngredients[index];
      return expected === undefined || ingredient.name !== expected[0] || ingredient.quantity !== expected[1];
    })) fail("SRCP_005_INGREDIENT_DECISION_DRIFT");
  if (!Array.isArray(stirFriedChiliIngredients) ||
    stirFriedChiliIngredients.length !== expectedStirFriedChiliIngredients.length ||
    stirFriedChiliIngredients.some((ingredient, index) => {
      const expected = expectedStirFriedChiliIngredients[index];
      return expected === undefined || ingredient.name !== expected[0] || ingredient.quantity !== expected[1] ||
        (ingredient.componentRecipeId ?? null) !== expected[2];
    })) fail("SRCP_006_INGREDIENT_DECISION_DRIFT");
  assertText(
    pickledChiliVinegarMethod[4],
    "ปิดฝาและดองไว้ 5 วันก่อนนำมารับประทานหรือใช้งาน",
    "SRCP_004_PICKLE_TIME_DRIFT",
  );
  assertText(
    friedGarlicMethod[3],
    "เมื่อกระเทียมเหลืองและลอยตัวขึ้น ใช้กระชอนตักออกแล้วพักให้สะเด็ดน้ำมัน",
    "SRCP_005_FINISH_DRIFT",
  );
  assertText(
    stirFriedChiliMethod[6],
    "เทพริกป่นลงในกระทะที่มีน้ำมัน เทส่วนผสมที่ปั่นแล้วกลับลงไป และคลุกเคล้าให้เข้ากัน",
    "SRCP_006_MIX_METHOD_DRIFT",
  );
  assertText(
    stirFriedChiliMethod[7],
    "ถ้าส่วนผสมแห้งเกินไป ให้เติมน้ำมันกระเทียมเจียวเพิ่มตามความเหมาะสม โดยยังไม่กำหนดปริมาณ",
    "SRCP_006_FINISH_DRIFT",
  );
  const multipurposeIngredients = multipurposeSauce.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const expectedMultipurposeIngredients = [
    ["ซอสหอยนางรม (แม่ครัว)", "500 g"],
    ["น้ำตาลทรายไม่ขัดสี", "75 g"],
    ["ซอสปรุงรสฝาเขียว (ภูเขาทอง)", "38 g"],
    ["คนอร์ไก่ฮ่องกง", "60 g"],
    ["พริกไทยขาวป่น", "2.5 g"],
    ["เหล้าจีน (ตราเจดีย์)", "25 g"],
    ["ผงชูรส ARO", "50 g"],
  ] as const;
  if (!Array.isArray(multipurposeIngredients) || multipurposeIngredients.length !== expectedMultipurposeIngredients.length) {
    fail("RCP_015_INGREDIENT_DECISION_DRIFT");
  }
  expectedMultipurposeIngredients.forEach(([name, quantity], index) => {
    assertText(multipurposeIngredients[index]?.name, name, "RCP_015_INGREDIENT_IDENTITY_DRIFT");
    assertText(multipurposeIngredients[index]?.quantity, quantity, "RCP_015_INGREDIENT_QUANTITY_DRIFT");
  });
  assertText(multipurposeIngredients[5]?.measurementMethod, "ชั่ง", "RCP_015_WINE_MEASUREMENT_DRIFT");
  const multipurposeMethod = multipurposeSauce.selectedValue.method as string[] | undefined;
  if (!Array.isArray(multipurposeMethod) || multipurposeMethod.length !== 5) fail("RCP_015_METHOD_DECISION_DRIFT");
  const multipurposeStorage = multipurposeSauce.selectedValue.storage as Record<string, unknown> | undefined;
  assertText(multipurposeStorage?.temperature, "0–5°C", "RCP_015_STORAGE_TEMPERATURE_DRIFT");
  assertText(multipurposeStorage?.shelfLife, "ประมาณ 1 เดือนหลังผลิต", "RCP_015_STORAGE_LIFE_DRIFT");
  assertText(multipurposeStorage?.container, "ภาชนะสะอาดปิดสนิท", "RCP_015_STORAGE_CONTAINER_DRIFT");
  const chiliFishSauceIngredients = chiliFishSauce.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const expectedChiliFishSauceIngredients = [
    ["พริกขี้หนู", "60 g"],
    ["กระเทียมจีน", "160 g"],
    ["น้ำปลาทิพรส", "250 g"],
    ["น้ำต้มสุก", "50 ml"],
    ["น้ำมะนาวขวดฟ้าไทย", "15 ml"],
    ["น้ำตาลทรายไม่ขัดสี", "15 g"],
    ["ผงชูรส (อายิโนะโมะโต๊ะ)", "5 g"],
  ] as const;
  if (!Array.isArray(chiliFishSauceIngredients) ||
    chiliFishSauceIngredients.length !== expectedChiliFishSauceIngredients.length) {
    fail("RCP_014_INGREDIENT_DECISION_DRIFT");
  }
  expectedChiliFishSauceIngredients.forEach(([name, quantity], index) => {
    assertText(chiliFishSauceIngredients[index]?.name, name, "RCP_014_INGREDIENT_IDENTITY_DRIFT");
    assertText(chiliFishSauceIngredients[index]?.quantity, quantity, "RCP_014_INGREDIENT_QUANTITY_DRIFT");
  });
  assertText(chiliFishSauceIngredients[2]?.measurementMethod, "ชั่ง", "RCP_014_FISH_SAUCE_MEASUREMENT_DRIFT");
  const chiliFishSauceMethod = chiliFishSauce.selectedValue.method as string[] | undefined;
  if (!Array.isArray(chiliFishSauceMethod) || chiliFishSauceMethod.length !== 4) {
    fail("RCP_014_METHOD_DECISION_DRIFT");
  }
  const expectedTenderBeefIngredients = [
    ["เนื้อสะโพกก้อน (ดิบ)", "1000 g"],
    ["โชยุ (ARO)", "40 ml"],
    ["ซอสหอยนางรม (ไฮนซ์)", "40 g"],
    ["น้ำตาลทรายไม่ขัดสี", "8 g"],
    ["ผงเบนลี่", "1 ซอง"],
    ["น้ำมันปาล์ม", "40 g"],
    ["น้ำแข็ง", "60 ml"],
  ] as const;
  assertText(tenderBeef.selectedValue.batchBasis, "เนื้อสะโพก 1 kg", "RCP_003_BATCH_BASIS_DRIFT");
  if (!Array.isArray(tenderBeefIngredients) || tenderBeefIngredients.length !== expectedTenderBeefIngredients.length) {
    fail("RCP_003_INGREDIENT_DECISION_DRIFT");
  }
  expectedTenderBeefIngredients.forEach(([name, quantity], index) => {
    assertText(tenderBeefIngredients[index]?.name, name, "RCP_003_INGREDIENT_IDENTITY_DRIFT");
    assertText(tenderBeefIngredients[index]?.quantity, quantity, "RCP_003_INGREDIENT_QUANTITY_DRIFT");
  });
  assertText(tenderBeefIngredients[6]?.fallback, "ถ้าไม่มีใช้น้ำเย็น 60 ml", "RCP_003_ICE_FALLBACK_DRIFT");
  const tenderBeefMethod = tenderBeef.selectedValue.method as string[] | undefined;
  if (!Array.isArray(tenderBeefMethod) || tenderBeefMethod.length !== 4) {
    fail("RCP_003_METHOD_DECISION_DRIFT");
  }
  const stockPreparation = beefStock.selectedValue.preparation as Record<string, unknown> | undefined;
  assertText(stockProduct?.name, "ซุปรสเนื้อ ตราคนอร์ 1.5 กิโลกรัม", "RCP_029_PRODUCT_DRIFT");
  assertText(stockProduct?.productCode, "68556265", "RCP_029_PRODUCT_CODE_DRIFT");
  assertText(stockProduct?.cu, "8850144068105", "RCP_029_CU_DRIFT");
  assertText(stockPreparation?.powder, "1 ช้อนโต๊ะพูน ๆ (20 g)", "RCP_029_POWDER_DRIFT");
  assertText(stockPreparation?.boilingWater, "1 L", "RCP_029_WATER_DRIFT");
  const waterfallMeasures = waterfallBeef.selectedValue.stationMeasures as Array<Record<string, unknown>> | undefined;
  const waterfallMain = waterfallBeef.selectedValue.mainComponents as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(waterfallMain) || waterfallMain.length !== 2) fail("RCP_027_MAIN_COMPONENT_DRIFT");
  assertText(waterfallMain[0]?.name, "เนื้อเสือร้องไห้ออส", "RCP_027_BEEF_IDENTITY_DRIFT");
  assertText(waterfallMain[0]?.quantity, "75 g ต่อเสิร์ฟ", "RCP_027_BEEF_QUANTITY_DRIFT");
  assertText(waterfallMain[1]?.name, "ข้าวหอมมะลิหุงสุก", "RCP_027_RICE_IDENTITY_DRIFT");
  assertText(waterfallMain[1]?.quantity, "180 g ต่อเสิร์ฟ", "RCP_027_RICE_QUANTITY_DRIFT");
  assertText(waterfallMain[1]?.costEvidence, "ข้าวหอมมะลิดิบ 80 g", "RCP_027_RICE_COST_DRIFT");
  const waterfallSupporting = waterfallBeef.selectedValue.supportingIngredients as Array<Record<string, unknown>> | undefined;
  const expectedWaterfallSupporting = [
    ["ข้าวคั่ว", "5 g"],
    ["ผักชีฝรั่ง", "5 g"],
    ["พริกป่น", "4 g"],
  ] as const;
  if (!Array.isArray(waterfallSupporting) || waterfallSupporting.length !== expectedWaterfallSupporting.length) {
    fail("RCP_027_SUPPORTING_INGREDIENT_DRIFT");
  }
  expectedWaterfallSupporting.forEach(([name, quantity], index) => {
    assertText(waterfallSupporting[index]?.name, name, "RCP_027_SUPPORTING_IDENTITY_DRIFT");
    assertText(waterfallSupporting[index]?.quantity, quantity, "RCP_027_SUPPORTING_QUANTITY_DRIFT");
  });
  const expectedWaterfallMeasures = [
    ["ผงลาบรสดี", "1 ช้อนชา"],
    ["น้ำปลา", "1 ช้อนชา"],
    ["ผงชูรส", "1/2 ช้อนชา"],
    ["RCP-020 น้ำยำ", "1 ช้อนชา"],
    ["น้ำมะนาวสด", "1 ช้อนชา"],
    ["หอมแดง", "1 หัว"],
    ["น้ำสต๊อกเนื้อที่ผสมแล้ว", "4 ช้อนโต๊ะ"],
  ] as const;
  if (!Array.isArray(waterfallMeasures) || waterfallMeasures.length !== expectedWaterfallMeasures.length) {
    fail("RCP_027_STATION_DECISION_DRIFT");
  }
  expectedWaterfallMeasures.forEach(([name, quantity], index) => {
    assertText(waterfallMeasures[index]?.name, name, "RCP_027_STATION_IDENTITY_DRIFT");
    assertText(waterfallMeasures[index]?.quantity, quantity, "RCP_027_STATION_QUANTITY_DRIFT");
  });
  const waterfallMethod = waterfallBeef.selectedValue.method as string[] | undefined;
  if (!Array.isArray(waterfallMethod) || waterfallMethod.length !== 5) {
    fail("RCP_027_METHOD_DECISION_DRIFT");
  }
  const garlicMeasures = garlicBeef.selectedValue.stationMeasures as Array<Record<string, unknown>> | undefined;
  const expectedGarlicMeasures = [
    ["กระเทียมปั่น", "1 ช้อนโต๊ะ", "15 g"],
    ["น้ำมันพืช", "1 ช้อนโต๊ะ", "15 ml"],
    ["กระเทียมเจียว", "1/2 ช้อนชา", "3 g"],
  ] as const;
  if (!Array.isArray(garlicMeasures) || garlicMeasures.length !== expectedGarlicMeasures.length) {
    fail("RCP_018_STATION_DECISION_DRIFT");
  }
  expectedGarlicMeasures.forEach(([name, quantity, costEvidence], index) => {
    assertText(garlicMeasures[index]?.name, name, "RCP_018_STATION_IDENTITY_DRIFT");
    assertText(garlicMeasures[index]?.quantity, quantity, "RCP_018_STATION_QUANTITY_DRIFT");
    assertText(garlicMeasures[index]?.costEvidence, costEvidence, "RCP_018_STATION_COST_DRIFT");
  });
  const garlicComposition = garlicBeef.selectedValue.menuComposition as Array<Record<string, unknown>> | undefined;
  const expectedGarlicComposition = [
    ["เนื้อตุ๋น (เนื้อชายโครง)", "75 g"],
    ["RCP-015 ซอสอเนกประสงค์", "1/2 ช้อนโต๊ะ"],
    ["แตงกวา", "3 ชิ้น"],
    ["RCP-014 พริกน้ำปลา", "1 ช้อนโต๊ะ"],
  ] as const;
  if (!Array.isArray(garlicComposition) || garlicComposition.length !== expectedGarlicComposition.length) {
    fail("RCP_018_COMPOSITION_DECISION_DRIFT");
  }
  expectedGarlicComposition.forEach(([name, quantity], index) => {
    assertText(garlicComposition[index]?.name, name, "RCP_018_COMPOSITION_IDENTITY_DRIFT");
    assertText(garlicComposition[index]?.quantity, quantity, "RCP_018_COMPOSITION_QUANTITY_DRIFT");
  });
  const garlicMethod = garlicBeef.selectedValue.method as string[] | undefined;
  if (!Array.isArray(garlicMethod) || garlicMethod.length !== 5) fail("RCP_018_METHOD_DECISION_DRIFT");
  const chiliSaltMeasures = chiliSaltBeef.selectedValue.stationMeasures as Array<Record<string, unknown>> | undefined;
  const expectedChiliSaltMeasures = [
    ["พริกแดงจินดา", "1 ช้อนชา", "พริกแดงจินดา"],
    ["ต้นหอมซอย", "1 ช้อนชา", "ต้นหอมซอย"],
    ["กระเทียมปั่น", "1 ช้อนชา", "กระเทียมป่น"],
    ["SRCP-018 ผงคั่วพริกเกลือ", "1 ช้อนโต๊ะ", "ผงคั่วพริกเกลือ"],
  ] as const;
  if (!Array.isArray(chiliSaltMeasures) || chiliSaltMeasures.length !== expectedChiliSaltMeasures.length) {
    fail("RCP_070_STATION_DECISION_DRIFT");
  }
  const chiliSaltTargets = expectedChiliSaltMeasures.map(([name, quantity, baselineName], index) => {
    assertText(chiliSaltMeasures[index]?.name, name, "RCP_070_STATION_IDENTITY_DRIFT");
    assertText(chiliSaltMeasures[index]?.quantity, quantity, "RCP_070_STATION_QUANTITY_DRIFT");
    return rcp070.ingredients.find((line) => line.name === baselineName) ?? fail("RCP_070_BASELINE_LINE_REQUIRED");
  });
  assertText(braisedBeef.selectedValue.yield, "5 ถุง / 5 เสิร์ฟ", "SRCP_019_YIELD_DRIFT");
  assertText(braisedBeef.selectedValue.beef, "375 g", "SRCP_019_BEEF_DRIFT");
  assertText(braisedBeef.selectedValue.pieceTarget, "ประมาณ 10 g ต่อชิ้น", "SRCP_019_PIECE_TARGET_DRIFT");
  const braisedLiquid = braisedBeef.selectedValue.liquidBase as Record<string, unknown> | undefined;
  assertText(braisedLiquid?.retainedRiceCookerBroth, "1 L", "SRCP_019_BROTH_DRIFT");
  assertText(braisedLiquid?.water, "1 L", "SRCP_019_WATER_DRIFT");
  const braisedSeasonings = braisedBeef.selectedValue.seasonings as Array<Record<string, unknown>> | undefined;
  const expectedBraisedSeasonings = [
    ["MAGGI Seasoning Hong Kong", "1 ช้อนโต๊ะ"],
    ["เหล้าจีน", "1 ช้อนโต๊ะ"],
    ["ซีอิ๊วขาว Amoy", "1 ช้อนโต๊ะ"],
    ["น้ำตาลทรายไม่ขัดสี", "1 ช้อนโต๊ะ"],
    ["ผงชูรส", "1 ช้อนโต๊ะ"],
  ] as const;
  if (!Array.isArray(braisedSeasonings) || braisedSeasonings.length !== expectedBraisedSeasonings.length) {
    fail("SRCP_019_SEASONING_DECISION_DRIFT");
  }
  expectedBraisedSeasonings.forEach(([name, quantity], index) => {
    assertText(braisedSeasonings[index]?.name, name, "SRCP_019_SEASONING_IDENTITY_DRIFT");
    assertText(braisedSeasonings[index]?.quantity, quantity, "SRCP_019_SEASONING_QUANTITY_DRIFT");
  });
  const slurry = braisedBeef.selectedValue.slurry as Record<string, unknown> | undefined;
  assertText(slurry?.hongKongTapiocaStarch, "1 ช้อนโต๊ะ", "SRCP_019_TAPIOCA_DRIFT");
  assertText(slurry?.cornstarch, "1 ช้อนโต๊ะ", "SRCP_019_CORNSTARCH_DRIFT");
  assertText(slurry?.water, "120 ml", "SRCP_019_SLURRY_WATER_DRIFT");
  const braisedMethod = braisedBeef.selectedValue.method as string[] | undefined;
  if (!Array.isArray(braisedMethod) || braisedMethod.length !== 9) fail("SRCP_019_METHOD_DECISION_DRIFT");
  const commonService = braisedRiceService.selectedValue.common as string[] | undefined;
  if (!Array.isArray(commonService) || commonService.length !== 3) fail("RCP_071_COMMON_SERVICE_DRIFT");
  assertText(braisedRiceService.selectedValue.delivery, "แยกน้ำเนื้อตุ๋นใส่ถ้วย", "RCP_071_DELIVERY_DRIFT");
  assertText(braisedRiceService.selectedValue.dineIn, "ราดน้ำเนื้อตุ๋นลงบนข้าว", "RCP_071_DINE_IN_DRIFT");
  assertText(braisedRiceService.selectedValue.branchReheat, "ฉีกถุงเทลงหม้อตุ๋น", "RCP_071_BRANCH_REHEAT_DRIFT");
  assertText(braisedRiceService.selectedValue.centralKitchenReheat, "ไมโครเวฟไฟแรง 2 นาทีต่อถุง", "RCP_071_CENTRAL_REHEAT_DRIFT");
  const braisedLines = new Map(srcp019.ingredients.map((line) => [line.name, line]));
  const requiredBraisedLine = (name: string) => braisedLines.get(name) ?? fail("SRCP_019_BASELINE_LINE_REQUIRED");
  const rcp071ComponentLine = rcp071.ingredients.find(({ componentRecipeId }) => componentRecipeId === "SRCP-019") ??
    fail("RCP_071_COMPONENT_LINE_REQUIRED");
  const marinatedBeef = maggiBeef.selectedValue.marinatedBeef as Record<string, unknown> | undefined;
  const marinatedBatch = marinatedBeef?.batch as Record<string, unknown> | undefined;
  const finishingSauce = maggiBeef.selectedValue.finishingSauce as Record<string, unknown> | undefined;
  const finishingBatch = finishingSauce?.batch as Record<string, unknown> | undefined;
  assertText(marinatedBeef?.component, "RCP-035", "RCP_039_MARINATED_COMPONENT_DRIFT");
  assertText(marinatedBeef?.serviceUsage, "75 g ต่อเสิร์ฟ", "RCP_039_MARINATED_USAGE_DRIFT");
  assertText(marinatedBatch?.beef, "1000 g", "RCP_035_BEEF_DRIFT");
  assertText(marinatedBatch?.thaiGreenCapMaggi, "10 ml", "RCP_035_MAGGI_DRIFT");
  assertText(marinatedBatch?.bentleyPowder, "1 ช้อนโต๊ะ", "RCP_035_BENTLEY_DRIFT");
  assertText(finishingSauce?.component, "SRCP-021", "RCP_039_FINISHING_COMPONENT_DRIFT");
  assertText(finishingBatch?.oysterSauceMaeKrua, "150 g", "SRCP_021_OYSTER_SAUCE_DRIFT");
  assertText(finishingBatch?.thaiGreenCapMaggi, "225 ml", "SRCP_021_MAGGI_DRIFT");
  assertText(finishingBatch?.unrefinedSugar, "120 g", "SRCP_021_SUGAR_DRIFT");
  assertText(finishingBatch?.msg, "60 g", "SRCP_021_MSG_DRIFT");
  assertText(finishingBatch?.finalVolume, "600 ml", "SRCP_021_FINAL_VOLUME_DRIFT");
  assertText(finishingSauce?.batchYield, "600 ml / 30 เสิร์ฟ", "SRCP_021_YIELD_DRIFT");
  assertText(finishingSauce?.serviceUsage, "1 ช้อนโต๊ะ + 1 ช้อนชา", "RCP_039_FINISHING_USAGE_DRIFT");
  assertText(finishingSauce?.costEvidence, "20 ml ต่อเสิร์ฟ", "RCP_039_FINISHING_COST_DRIFT");
  const finishingMethod = finishingSauce?.method as string[] | undefined;
  if (!Array.isArray(finishingMethod) || finishingMethod.length !== 6) fail("SRCP_021_METHOD_DECISION_DRIFT");
  assertText(maggiBeef.selectedValue.methodBoundary, "ทอดเนื้อหมักก่อน แล้วใส่ SRCP-021 และคลุกด้วยไฟอ่อนมาก", "RCP_039_METHOD_DRIFT");

  const eggIngredients = egg.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(eggIngredients) || eggIngredients.length !== 3) fail("RCP_026_INGREDIENT_DECISION_DRIFT");
  assertText(eggIngredients[0]?.name, "ไข่ไก่", "RCP_026_EGG_IDENTITY_DRIFT");
  assertText(eggIngredients[0]?.quantity, "2 ฟอง", "RCP_026_EGG_QUANTITY_DRIFT");
  assertText(eggIngredients[1]?.name, "รสดีก๋วยเตี๋ยวเข้มข้น", "RCP_026_SEASONING_IDENTITY_DRIFT");
  assertText(eggIngredients[1]?.quantity, "1/2 ช้อนชา", "RCP_026_SEASONING_QUANTITY_DRIFT");
  assertText(eggIngredients[1]?.costEvidence, "2 g", "RCP_026_SEASONING_COST_DRIFT");
  assertText(eggIngredients[2]?.name, "น้ำมันพืช", "RCP_026_OIL_IDENTITY_DRIFT");
  assertText(eggIngredients[2]?.quantity, "1/2 ช้อนโต๊ะ", "RCP_026_OIL_QUANTITY_DRIFT");

  const stationIngredients = station.selectedValue.ingredients as Array<Record<string, unknown>> | undefined;
  const stationMethod = station.selectedValue.method as string[] | undefined;
  if (!Array.isArray(stationIngredients) || stationIngredients.length !== 3 ||
    !Array.isArray(stationMethod) || stationMethod.length !== 5) fail("RCP_011_STATION_DECISION_DRIFT");

  const requests: V6MigrationRequest[] = [
    approvedRequest({
      proposalId: "rcp-020-primary-stage",
      decision: yumSauce,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-020", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-020-owner-fields",
      decision: yumSauce,
      sourceKind: "origin_yield",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-020",
        patch: {
          yieldText: "batch 505 กรัม (ผลรวมวัตถุดิบ)",
          operationalNotes: [
            "505 กรัมเป็นผลรวมวัตถุดิบตามใบสูตร ไม่ใช่น้ำหนักผลผลิตหลังเคี่ยวที่ชั่งจริง",
            "ห้ามสร้างหรือคำนวณน้ำหนักผลผลิตหลังเคี่ยวเพิ่มจนกว่าจะมีการชั่งจริง",
          ],
          methodDecisionNote: "Owner-confirmed handwritten RCP-020 sheet and 505 g input batch 2026-08-17",
        },
      },
    }),
    ...rcp020ExpectedBaseline.map(([lineId, name, amountText, unitText], index) => approvedRequest({
      proposalId: `rcp-020-ingredient-${index + 1}`,
      decision: yumSauce,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-020",
        lineId,
        patch: {
          name,
          amountText,
          unitText,
          decisionStatus: "owner_confirmed",
          selectedSource: yumSauce.evidenceRefs[0] ?? null,
        },
      },
    })),
    ...yumSauceMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-020-method-${index + 1}`,
      decision: yumSauce,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "RCP-020",
        stepId: rcp020.methodSteps[index]!.stepId,
        patch: { stage: "prep", instruction },
      },
    })),
    approvedRequest({
      proposalId: "rcp-020-remove-lineage-note-step",
      decision: yumSauce,
      sourceKind: "origin_method",
      edit: { type: "method-remove", recipeId: "RCP-020", stepId: rcp020.methodSteps[3]!.stepId },
    }),
    approvedRequest({
      proposalId: "rcp-021-owner-fields",
      decision: shakenDriedBeefRice,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-021",
        patch: {
          operationalNotes: [
            "น้ำมะนาวสดและผงชูรสเป็นเครื่องปรุงที่เติมตอนจัดจาน ไม่ใช่ส่วนผสมของ batch RCP-020",
          ],
          methodDecisionNote: "Owner-confirmed RCP-021 service seasoning order 2026-08-17",
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-021-common-assembly-method",
      decision: shakenDriedBeefRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "RCP-021",
        stepId: rcp021.methodSteps[2]!.stepId,
        patch: {
          stage: "service",
          instruction: String(shakenDriedBeefChannelService.commonAssembly),
        },
      },
    }),
    ...[
      [rcp021YumLine, "น้ำยำ", "1", "ช้อนโต๊ะ", "RCP-020"],
      [rcp021LimeLine, "น้ำมะนาวสด", "1", "ช้อนชา", null],
      [rcp021MsgLine, "ผงชูรส", "ปลายช้อน", "", null],
    ].map(([line, name, amountText, unitText, componentRecipeId], index) => approvedRequest({
      proposalId: `rcp-021-service-ingredient-${index + 1}`,
      decision: shakenDriedBeefRice,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-021",
        lineId: (line as CookbookV6IngredientLine).lineId,
        patch: {
          name: String(name),
          amountText: String(amountText),
          unitText: String(unitText),
          componentRecipeId: componentRecipeId as string | null,
          decisionStatus: "owner_confirmed",
          selectedSource: shakenDriedBeefRice.evidenceRefs[0] ?? null,
        },
      },
    })),
    ...shakenDriedBeefMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-021-service-method-${index + 1}`,
      decision: shakenDriedBeefRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "RCP-021",
        stepId: rcp021.methodSteps[index + 3]!.stepId,
        patch: { stage: "service", instruction },
      },
    })),
    approvedRequest({
      proposalId: "rcp-021-channel-service-method",
      decision: shakenDriedBeefRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "RCP-021",
        stepId: rcp021.methodSteps[5]!.stepId,
        patch: {
          stage: "service",
          instruction: `หน้าร้าน: ${String(shakenDriedBeefChannelService.dineIn)}; เดลิเวอรี: ${String(shakenDriedBeefChannelService.delivery)}`,
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-021-remove-component-lineage-note-step",
      decision: shakenDriedBeefRice,
      sourceKind: "origin_method",
      edit: { type: "method-remove", recipeId: "RCP-021", stepId: rcp021.methodSteps[6]!.stepId },
    }),
    approvedRequest({
      proposalId: "cooked-japanese-rice-primary-stage",
      decision: cookedJapaneseRice,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-primary-work-stage-update",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        stage: "prep",
      },
    }),
    approvedRequest({
      proposalId: "cooked-japanese-rice-owner-fields",
      decision: cookedJapaneseRice,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        patch: {
          yieldText: "",
          operationalNotes: [
            "สูตรปัจจุบันใช้ข้าวญี่ปุ่นพันธุ์ซาซานิชิกิ 500 กรัม น้ำสะอาด 700 กรัม และน้ำมัน 10 กรัม",
            "น้ำมันเลือกใช้น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง",
            "วิธีจัดเก็บ: เก็บในกล่องพลาสติกและแช่ตู้เย็นช่องธรรมดา",
            "ยังไม่บันทึกผลผลิตหลังหุง เพราะยังไม่มีน้ำหนักที่ชั่งจริง",
          ],
          methodDecisionNote: "Owner-confirmed current Japanese-rice formula, four-step method, and storage condition 2026-08-17",
        },
      },
    }),
    ...[
      ["ข้าวญี่ปุ่นหุงสุก:ข้าวสารญี่ปุ่นดิบ", "ข้าวญี่ปุ่นพันธุ์ซาซานิชิกิ", "500", "กรัม"],
      ["ข้าวญี่ปุ่นหุงสุก:น้ำ", "น้ำสะอาด", "700", "กรัม"],
      ["ข้าวญี่ปุ่นหุงสุก:น้ำมันรำข้าว", "น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง", "10", "กรัม"],
    ].map(([lineId, name, amountText, unitText], index) => approvedRequest({
      proposalId: `cooked-japanese-rice-ingredient-${index + 1}`,
      decision: cookedJapaneseRice,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        lineId: lineId!,
        patch: {
          name: name!,
          amountText: amountText!,
          unitText: unitText!,
          decisionStatus: "owner_confirmed",
          selectedSource: cookedJapaneseRice.evidenceRefs[0] ?? null,
        },
      },
    })),
    ...cookedJapaneseRiceMethod.slice(0, 2).map((instruction, index) => approvedRequest({
      proposalId: `cooked-japanese-rice-method-update-${index + 1}`,
      decision: cookedJapaneseRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        stepId: `kitchen-v2-candidate-cooked-japanese-rice-draft-001:prep:${index + 1}`,
        patch: { stage: "prep", instruction },
      },
    })),
    ...cookedJapaneseRiceMethod.slice(2).map((instruction, index) => approvedRequest({
      proposalId: `cooked-japanese-rice-method-add-${index + 3}`,
      decision: cookedJapaneseRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        step: {
          stepId: `owner:cooked-japanese-rice:prep:${index + 3}`,
          stage: "prep",
          instruction,
          order: index + 3,
        },
      },
    })),
    approvedRequest({
      proposalId: "srcp-016-owner-fields",
      decision: seafoodDip,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-016",
        patch: {
          methodDecisionNote: "Owner-confirmed water quantity 120 g; the 100 g instruction text is superseded 2026-08-16",
        },
      },
    }),
    approvedRequest({
      proposalId: "srcp-016-water-method",
      decision: seafoodDip,
      sourceKind: "origin_method",
      edit: {
        type: "method-update",
        recipeId: "SRCP-016",
        stepId: seafoodWaterStep.stepId,
        patch: {
          stage: "prep",
          instruction: String(seafoodDip.selectedValue.correctedMethodStep),
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-007b-owner-fields",
      decision: soupSpiceBag,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-007B",
        patch: {
          methodDecisionNote: "Owner confirmed the complete preparation pattern from source-37008549a3d60cf69417 for the current V3 ingredient list: pound the aromatics, roast the four named spices, bag all listed spices, use one bag per no. 50 pot, and permit frozen bag storage; roast time/temperature and frozen shelf life remain unspecified 2026-08-16",
        },
      },
    }),
    ...soupSpiceBagMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-007b-method-${index + 1}`,
      decision: soupSpiceBag,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-007B",
        step: {
          stepId: `owner:RCP-007B:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
    ...[
      ["SRCP-004", pickledChiliVinegar, pickledChiliVinegarMethod, "Owner-confirmed current kitchen formula and five-day pickling method; original 10 L vinegar formula retained only as separate lineage 2026-08-17"],
      ["SRCP-005", friedGarlic, friedGarlicMethod, "Owner-confirmed current 5 kg garlic / 5000 ml palm-oil production run; original two-bottle oil basis remains unresolved lineage 2026-08-17"],
      ["SRCP-006", stirFriedChili, stirFriedChiliMethod, "Owner-confirmed current formula including 30 g shrimp paste and 300 g SRCP-007 co-product oil; extra oil remains an unquantified adjustment 2026-08-17"],
    ].flatMap(([recipeId, decision, methodSteps, methodDecisionNote]) => [
      approvedRequest({
        proposalId: `${String(recipeId).toLowerCase()}-primary-stage`,
        decision: decision as OwnerRecipeDecision,
        sourceKind: "origin_method",
        edit: { type: "recipe-primary-work-stage-update", recipeId: String(recipeId), stage: "prep" },
      }),
      approvedRequest({
        proposalId: `${String(recipeId).toLowerCase()}-owner-fields`,
        decision: decision as OwnerRecipeDecision,
        sourceKind: "origin_method",
        edit: {
          type: "recipe-update",
          recipeId: String(recipeId),
          patch: {
            methodDecisionNote: String(methodDecisionNote),
            operationalNotes: String(recipeId) === "SRCP-004"
              ? [
                  "สูตรปัจจุบันเป็นข้อมูลจากครัวล่าสุด; สูตรดั้งเดิมเก็บเป็น lineage แยกและไม่ใช้คำนวณปนกัน",
                  "สูตรดั้งเดิมใช้พริกแดงจินดา 1 กิโลกรัม พริกเขียวจินดา 1 กิโลกรัม กระเทียมจีน 400 กรัม รากผักชี 90 กรัม และน้ำส้มสายชูรวม 10 ลิตร",
                  "สูตรดั้งเดิมใช้น้ำส้มสายชูรวม 10 ลิตรโดยใส่ 2 รอบ แต่ยังไม่ยืนยันจังหวะรอบที่สอง",
                  "ห้ามสรุปว่าสูตรปัจจุบันเป็นครึ่งหนึ่งของสูตรดั้งเดิม เพราะปริมาณรากผักชีไม่เป็นสัดส่วนเดียวกัน",
                  "ยังไม่ยืนยันปริมาณผลผลิตหลังปั่นและดอง",
                ]
              : String(recipeId) === "SRCP-005"
                ? [
                    "สูตรปัจจุบันใช้น้ำมันปาล์ม 5000 ml; ครัวเรียกปริมาณนี้ว่า 1 แกลลอน",
                    "สูตรดั้งเดิมระบุน้ำมันปาล์มขนาดธรรมดา 2 ขวด แต่ยังไม่ทราบปริมาตรต่อขวด จึงห้ามคำนวณอัตราขยาย batch",
                  ]
                : [
                    "ทำต่อจากรอบผลิตกระเทียมเจียว โดยใช้น้ำมันกระเทียมเจียว SRCP-007 จำนวน 300 กรัม",
                    "ถ้าพริกผัดแห้ง สามารถเติมน้ำมันกระเทียมเจียวเพิ่มตามความเหมาะสม แต่ยังไม่ยืนยันปริมาณ",
                    "ยังไม่ยืนยันปริมาณผลผลิตหลังผัด",
                  ],
          },
        },
      }),
      ...(methodSteps as string[]).map((instruction, index) => approvedRequest({
        proposalId: `${String(recipeId).toLowerCase()}-method-${index + 1}`,
        decision: decision as OwnerRecipeDecision,
        sourceKind: "origin_method",
        edit: {
          type: "method-add",
          recipeId: String(recipeId),
          step: {
            stepId: `owner:${String(recipeId)}:prep:${index + 1}`,
            stage: "prep",
            instruction,
            order: index + 1,
          },
        },
      })),
    ]),
    ...[
      ["red-chili", "พริกแดงจินดา", "500", "กรัม"],
      ["green-chili", "พริกเขียวจินดา", "500", "กรัม"],
      ["unpeeled-garlic", "กระเทียมทั้งเปลือก", "200", "กรัม"],
      ["coriander-root", "รากผักชี", "50", "กรัม"],
      ["vinegar", "น้ำส้มสายชู", "5", "ลิตร"],
    ].map(([id, name, amountText, unitText]) => addLineRequest({
      proposalId: `srcp-004-${id}`,
      recipeId: "SRCP-004",
      decision: pickledChiliVinegar,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-004:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        decision: pickledChiliVinegar,
      }),
    })),
    ...[
      ["unpeeled-chinese-garlic", "กระเทียมจีนทั้งเปลือก", "5", "กิโลกรัม"],
      ["palm-oil", "น้ำมันปาล์ม", "5000", "ml"],
    ].map(([id, name, amountText, unitText]) => addLineRequest({
      proposalId: `srcp-005-${id}`,
      recipeId: "SRCP-005",
      decision: friedGarlic,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-005:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        decision: friedGarlic,
      }),
    })),
    ...[
      ["peeled-shallot", "หอมแดงปอกเปลือก", "ingredient", "200", "กรัม", null],
      ["peeled-chinese-garlic", "กระเทียมจีนปอกเปลือก", "ingredient", "200", "กรัม", null],
      ["shrimp-paste", "กะปิ", "ingredient", "30", "กรัม", null],
      ["tamarind-water", "น้ำมะขามเปียก", "ingredient", "200", "กรัม", null],
      ["fried-garlic-oil", "น้ำมันกระเทียมเจียว", "prepared_recipe", "300", "กรัม", "SRCP-007"],
      ["chili-powder", "พริกป่น", "ingredient", "1", "กิโลกรัม", null],
    ].map(([id, name, kind, amountText, unitText, componentRecipeId]) => addLineRequest({
      proposalId: `srcp-006-${id}`,
      recipeId: "SRCP-006",
      decision: stirFriedChili,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-006:${id}`,
        name: name!,
        kind: kind as CookbookV6IngredientLine["kind"],
        amountText: amountText!,
        unitText: unitText!,
        componentRecipeId,
        decision: stirFriedChili,
      }),
    })),
    approvedRequest({
      proposalId: "rcp-016-primary-stage",
      decision: friedRicePowder,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-016", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-016-owner-fields",
      decision: friedRicePowder,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-016",
        patch: {
          operationalNotes: [
            "ส่วนผสมตามสูตรรวม 150 กรัม แต่ยังไม่ถือเป็นน้ำหนักผลผลิตหลังปั่นที่ตรวจชั่งแล้ว",
            "เก็บในภาชนะปิดสนิท กันความชื้น วางในที่แห้งไม่โดนแสงแดด และใช้ให้หมดภายใน 1 เดือน",
            "สูตรเมนูต้นทาง RCP-022 และ RCP-049 อ้างการใช้ผงข้าวผัด 10 กรัมต่อจาน; ยังไม่ยกระดับเป็น owner-confirmed usage",
          ],
          methodDecisionNote: "Owner-confirmed current formula, three-step blending method, and dry storage 2026-08-16",
        },
      },
    }),
    ...[
      ["sea-salt", "เกลือสมุทร", "10"],
      ["hong-kong-seasoning", "ผงปรุงรสฮ่องกง", "20"],
      ["aro-msg", "ผงชูรส ARO", "20"],
      ["hong-kong-knorr", "คนอร์ไก่ฮ่องกง", "40"],
      ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "60"],
    ].map(([id, name, amountText]) => addLineRequest({
      proposalId: `rcp-016-${id}`,
      recipeId: "RCP-016",
      decision: friedRicePowder,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-016:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: "กรัม",
        decision: friedRicePowder,
      }),
    })),
    ...friedRicePowderMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-016-method-${index + 1}`,
      decision: friedRicePowder,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-016",
        step: { stepId: `owner:RCP-016:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-015-owner-fields",
      decision: multipurposeSauce,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-015",
        patch: {
          operationalNotes: [
            "เก็บในภาชนะสะอาดปิดสนิท แช่เย็น 0–5°C",
            "อายุใช้งานประมาณ 1 เดือนหลังผลิต",
            "ป้ายผลผลิต 750 กรัมยังไม่อนุมัติ เพราะส่วนผสมที่ยืนยันรวม 750.5 กรัม",
          ],
          methodDecisionNote: "Owner-confirmed current formula, five-step method, and refrigerated storage 2026-08-16",
        },
      },
    }),
    ...[
      ["ซอสหอยนางรม (แม่ครัว)", "500", "กรัม", ""],
      ["น้ำตาลทรายไม่ขัดสี", "75", "กรัม", ""],
      ["ซอสปรุงรสฝาเขียว (ภูเขาทอง)", "38", "กรัม", ""],
      ["คนอร์ไก่ฮ่องกง", "60", "กรัม", ""],
      ["พริกไทยขาวป่น", "2.5", "กรัม", ""],
      ["เหล้าจีน (ตราเจดีย์)", "25", "กรัม", "ชั่ง"],
      ["ผงชูรส ARO", "50", "กรัม", ""],
    ].map(([name, amountText, unitText, servingNote], index) => approvedRequest({
      proposalId: `rcp-015-ingredient-${index + 1}`,
      decision: multipurposeSauce,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-015",
        lineId: rcp015.ingredients[index]!.lineId,
        patch: {
          name: name!,
          amountText: amountText!,
          unitText: unitText!,
          servingNote: servingNote!,
          decisionStatus: "owner_confirmed",
          selectedSource: multipurposeSauce.evidenceRefs[0] ?? null,
        },
      },
    })),
    approvedRequest({
      proposalId: "rcp-014-primary-stage",
      decision: chiliFishSauce,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-014", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-014-owner-fields",
      decision: chiliFishSauce,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-014",
        patch: {
          operationalNotes: [
            "น้ำปลาทิพรส 250 กรัมใช้วิธีชั่ง ไม่ใช่ตวง 250 ml",
            "น้ำต้มสุก 50 ml แก้จากต้นฉบับที่พิมพ์ผิดเป็น 50 ลิตร",
            "ยังไม่อนุมัติป้ายผลผลิต 555 กรัม",
          ],
          methodDecisionNote: "Owner-confirmed current formula and four-step method 2026-08-16",
        },
      },
    }),
    ...[
      ["chili", "พริกขี้หนู", "60", "กรัม", ""],
      ["garlic", "กระเทียมจีน", "160", "กรัม", ""],
      ["fish-sauce", "น้ำปลาทิพรส", "250", "กรัม", "ชั่ง"],
      ["boiled-water", "น้ำต้มสุก", "50", "ml", ""],
      ["lime", "น้ำมะนาวขวดฟ้าไทย", "15", "ml", ""],
      ["sugar", "น้ำตาลทรายไม่ขัดสี", "15", "กรัม", ""],
      ["msg", "ผงชูรส (อายิโนะโมะโต๊ะ)", "5", "กรัม", ""],
    ].map(([id, name, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `rcp-014-${id}`,
      recipeId: "RCP-014",
      decision: chiliFishSauce,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-014:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        servingNote: servingNote!,
        decision: chiliFishSauce,
      }),
    })),
    ...chiliFishSauceMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-014-method-${index + 1}`,
      decision: chiliFishSauce,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-014",
        step: { stepId: `owner:RCP-014:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-008-primary-stage",
      decision: driedBeefVariants,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-008", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-008-owner-fields",
      decision: driedBeefVariants,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-008",
        patch: {
          operationalNotes: [
            "สูตรสำหรับกับแกล้ม ใช้เกลือสมุทร 2 กรัมเพื่อให้ระดับความเค็มต่างจากสูตรข้าวขยำ",
            "ป้าย batch 1000 กรัมอ้างถึงเนื้อดิบตั้งต้น; ยังไม่ยืนยันเป็นน้ำหนักผลผลิตสำเร็จ",
          ],
          methodDecisionNote: "Owner-confirmed intentional salt variant and shared drying method 2026-08-16",
        },
      },
    }),
    ...[
      ["beef", "สันนอก (ดิบ)", "1000"],
      ["rosdee", "รสดีก๋วยเตี๋ยวเข้มข้น", "10"],
      ["sugar", "น้ำตาลทรายไม่ขัดสี", "20"],
      ["msg", "ผงชูรส (อายิโนะโมะโต๊ะ)", "20"],
      ["oyster-sauce", "ซอสหอยนางรม (ไฮนซ์)", "80"],
      ["sea-salt", "เกลือสมุทร", "2"],
      ["black-pepper", "พริกไทยดำเม็ด (ง่วนสูน)", "4"],
    ].map(([id, name, amountText]) => addLineRequest({
      proposalId: `rcp-008-${id}`,
      recipeId: "RCP-008",
      decision: driedBeefVariants,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-008:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: "กรัม",
        decision: driedBeefVariants,
      }),
    })),
    ...driedBeefMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-008-method-${index + 1}`,
      decision: driedBeefVariants,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-008",
        step: { stepId: `owner:RCP-008:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-009-owner-fields",
      decision: driedBeefVariants,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-009",
        patch: {
          operationalNotes: [
            "สูตรสำหรับข้าวขยำ ใช้เกลือสมุทร 4 กรัมเพื่อให้ระดับความเค็มต่างจากสูตรกับแกล้ม",
            "ส่วนผสมและวิธีตากเดิมใน V6 ตรงกับหลักฐานที่เจ้าของยืนยัน จึงคงไว้โดยไม่เขียนทับ",
          ],
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-003-primary-stage",
      decision: tenderBeef,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-003", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-003-owner-fields",
      decision: tenderBeef,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-003",
        patch: {
          operationalNotes: [
            "สูตรปัจจุบันใช้เนื้อสะโพก 1 กิโลกรัมตาม V3",
            "ยอดผลผลิต 1081 กรัมยังไม่ได้รับการยืนยัน จึงไม่บันทึกจาก framework",
          ],
          methodDecisionNote: "Owner-confirmed current one-kilogram formula and four-step preparation method 2026-08-16; yield remains unresolved",
        },
      },
    }),
    ...[
      ["beef", "เนื้อสะโพกก้อน (ดิบ)", "1000", "กรัม"],
      ["shoyu", "โชยุ (ARO)", "40", "ml"],
      ["oyster-sauce", "ซอสหอยนางรม (ไฮนซ์)", "40", "กรัม"],
      ["sugar", "น้ำตาลทรายไม่ขัดสี", "8", "กรัม"],
      ["bentley", "ผงเบนลี่", "1", "ซอง"],
      ["palm-oil", "น้ำมันปาล์ม", "40", "กรัม"],
      ["ice", "น้ำแข็ง", "60", "ml"],
    ].map(([id, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-003-${id}`,
      recipeId: "RCP-003",
      decision: tenderBeef,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-003:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        servingNote: id === "ice" ? "ถ้าไม่มีใช้น้ำเย็น 60 ml" : "",
        decision: tenderBeef,
      }),
    })),
    ...tenderBeefMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-003-method-${index + 1}`,
      decision: tenderBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-003",
        step: { stepId: `owner:RCP-003:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-011-primary-stage",
      decision: station,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-011", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-011-owner-notes",
      decision: composition,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-011",
        patch: {
          operationalNotes: [
            "หน้างานใช้ SRCP-020 จำนวน 2 ช้อนชา (10 ml) ต่อเสิร์ฟ",
            "RCP-026 ไข่ข้นเป็นสูตรแยก ใช้ 1 เสิร์ฟ",
          ],
          methodDecisionNote: "Owner-confirmed station method 2026-08-15",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-011-minced-beef",
      recipeId: "RCP-011",
      decision: composition,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({ lineId: "owner:RCP-011:minced-beef", name: "เนื้อบด", amountText: "75", unitText: "กรัม", decision: composition }),
    }),
    addLineRequest({
      proposalId: "rcp-011-blended-garlic",
      recipeId: "RCP-011",
      decision: station,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({ lineId: "owner:RCP-011:blended-garlic", name: "กระเทียมปั่น", amountText: "1", unitText: "ช้อนชา", decision: station }),
    }),
    addLineRequest({
      proposalId: "rcp-011-seasoning-component",
      recipeId: "RCP-011",
      decision: composition,
      sourceKind: "origin_component",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-011:SRCP-020",
        name: "เครื่องปรุงข้าวเนื้อสับคั่วน้ำปลา (30 เสิร์ฟ)",
        kind: "prepared_recipe",
        componentRecipeId: "SRCP-020",
        amountText: "2",
        unitText: "ช้อนชา",
        servingNote: "10 ml ต่อเสิร์ฟ",
        costBasisText: "10 ml ต่อเสิร์ฟ",
        decision: composition,
      }),
    }),
    ...stationIngredients.slice(1).map((ingredient, index) => addLineRequest({
      proposalId: `rcp-011-chili-${index + 1}`,
      recipeId: "RCP-011",
      decision: station,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: `owner:RCP-011:chili-${index + 1}`,
        name: String(ingredient.name),
        amountText: "1/2",
        unitText: "ช้อนชา",
        costBasisText: String(ingredient.costEvidence),
        decision: station,
      }),
    })),
    addLineRequest({
      proposalId: "rcp-011-soft-egg-component",
      recipeId: "RCP-011",
      decision: composition,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-011:RCP-026",
        name: "ไข่ข้น",
        kind: "prepared_recipe",
        componentRecipeId: "RCP-026",
        amountText: "1",
        unitText: "เสิร์ฟ",
        decision: composition,
      }),
    }),
    ...stationMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-011-method-${index + 1}`,
      decision: station,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-011",
        step: { stepId: `owner:RCP-011:cook:${index + 1}`, stage: "cook", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-026-primary-stage",
      decision: egg,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-026", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-026-owner-fields",
      decision: egg,
      sourceKind: "origin_yield",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-026",
        patch: {
          yieldText: "1 เสิร์ฟ",
          operationalNotes: ["หน้างานใช้รสดีก๋วยเตี๋ยวเข้มข้น 1/2 ช้อนชา; Food Cost ใช้ 2 กรัม"],
          methodDecisionNote: "Owner-confirmed soft egg method 2026-08-15",
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-026-egg",
      decision: egg,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-026",
        lineId: eggLine.lineId,
        patch: { amountText: "2", unitText: "ฟอง", decisionStatus: "owner_confirmed", selectedSource: egg.evidenceRefs[0] ?? null },
      },
    }),
    approvedRequest({
      proposalId: "rcp-026-seasoning",
      decision: egg,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-026",
        lineId: seasoningLine.lineId,
        patch: {
          amountText: "1/2",
          unitText: "ช้อนชา",
          servingNote: "หน้างาน 1/2 ช้อนชา",
          costBasisText: "2 กรัมต่อเสิร์ฟ",
          decisionStatus: "owner_confirmed",
          selectedSource: egg.evidenceRefs[0] ?? null,
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-026-oil",
      recipeId: "RCP-026",
      decision: egg,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({ lineId: "owner:RCP-026:oil", name: "น้ำมันพืช", amountText: "1/2", unitText: "ช้อนโต๊ะ", decision: egg }),
    }),
  ];

  const eggMethod = egg.selectedValue.method as string[] | undefined;
  if (!Array.isArray(eggMethod) || eggMethod.length !== 4) fail("RCP_026_METHOD_DECISION_DRIFT");
  requests.push(...eggMethod.map((instruction, index) => approvedRequest({
    proposalId: `rcp-026-method-${index + 1}`,
    decision: egg,
    sourceKind: "origin_method",
    edit: {
      type: "method-add",
      recipeId: "RCP-026",
      step: { stepId: `owner:RCP-026:cook:${index + 1}`, stage: "cook", instruction, order: index + 1 },
    },
  })));
  requests.push(
    approvedRequest({
      proposalId: "srcp-002-primary-stage",
      decision: dryNoodleSauce,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "SRCP-002", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-062-primary-stage",
      decision: koreanSoyPickledEgg,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-062", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "srcp-020-primary-stage",
      decision: composition,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "SRCP-020", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "srcp-020-owner-fields",
      decision: composition,
      sourceKind: "origin_yield",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-020",
        patch: {
          yieldText: "300 ml / 30 เสิร์ฟ",
          operationalNotes: [
            "เติมน้ำจนปริมาตรรวม 300 ml",
            "หน้างานใช้ 2 ช้อนชา (10 ml) ต่อเสิร์ฟ",
          ],
          methodDecisionNote: "Owner-confirmed formula and preparation method 2026-08-16",
        },
      },
    }),
    ...[
      ["fish-sauce", "น้ำปลา", "150", "กรัม"],
      ["white-sugar", "น้ำตาลทรายขาว", "60", "กรัม"],
      ["dark-soy", "ซีอิ๊วดำ", "30", "กรัม"],
      ["msg", "ผงชูรส", "120", "กรัม"],
      ["water", "น้ำเปล่า", "ตามต้องใช้", ""],
    ].map(([id, name, amountText, unitText]) => addLineRequest({
      proposalId: `srcp-020-${id}`,
      recipeId: "SRCP-020",
      decision: composition,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-020:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        servingNote: id === "water" ? "เติมจนปริมาตรรวม 300 ml" : "",
        decision: composition,
      }),
    })),
    ...seasoningMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-020-method-${index + 1}`,
      decision: composition,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-020",
        step: { stepId: `owner:SRCP-020:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-029-primary-stage",
      decision: beefStock,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-029", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-029-owner-fields",
      decision: beefStock,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-029",
        patch: {
          operationalNotes: [
            "ใช้ซุปรสเนื้อ ตราคนอร์ 1.5 กิโลกรัม รหัสสินค้า 68556265 / CU 8850144068105",
            "1 ช้อนโต๊ะพูน ๆ เท่ากับ 20 กรัมเฉพาะผลิตภัณฑ์นี้ ไม่ใช่ตารางแปลงสากล",
          ],
          methodDecisionNote: "Owner-confirmed product-specific preparation ratio 2026-08-15",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-029-knorr-beef-broth-base",
      recipeId: "RCP-029",
      decision: beefStock,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: "owner:RCP-029:knorr-beef-broth-base",
        name: "ซุปรสเนื้อ ตราคนอร์ 1.5 กิโลกรัม",
        amountText: "1",
        unitText: "ช้อนโต๊ะพูน ๆ",
        costBasisText: "20 กรัม",
        servingNote: "รหัสสินค้า 68556265 / CU 8850144068105",
        decision: beefStock,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-029-boiling-water",
      recipeId: "RCP-029",
      decision: beefStock,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({ lineId: "owner:RCP-029:boiling-water", name: "น้ำเดือด", amountText: "1", unitText: "ลิตร", decision: beefStock }),
    }),
    approvedRequest({
      proposalId: "rcp-029-method-1",
      decision: beefStock,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-029",
        step: {
          stepId: "owner:RCP-029:prep:1",
          stage: "prep",
          instruction: "ละลายซุปรสเนื้อ ตราคนอร์ 1 ช้อนโต๊ะพูน ๆ (20 กรัม) ในน้ำเดือด 1 ลิตร",
          order: 1,
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-027-primary-stage",
      decision: waterfallBeef,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-027", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-027-owner-fields",
      decision: waterfallBeef,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-027",
        patch: {
          operationalNotes: [
            "เนื้อเสือร้องไห้ออส 75 กรัมต่อเสิร์ฟ",
            "หน้างานใช้ข้าวหอมมะลิหุงสุก 180 กรัม; Food Cost ใช้ข้าวดิบ 80 กรัม",
            "ข้าวคั่ว 5 กรัมและผักชีฝรั่ง 5 กรัมเป็นปริมาณรวมสำหรับคลุกและตกแต่ง ไม่ใช่ปริมาณเพิ่มอีกชุด",
          ],
          methodDecisionNote: "Owner-confirmed complete RCP-027 method 2026-08-16",
        },
      },
    }),
    ...[
      ["laab-seasoning", "ผงลาบรสดี", "ingredient", "1", "ช้อนชา", null],
      ["fish-sauce", "น้ำปลา", "ingredient", "1", "ช้อนชา", null],
      ["msg", "ผงชูรส", "ingredient", "1/2", "ช้อนชา", null],
      ["yum-sauce", "น้ำยำ", "prepared_recipe", "1", "ช้อนชา", "RCP-020"],
      ["lime-juice", "น้ำมะนาวสด", "ingredient", "1", "ช้อนชา", null],
      ["shallot", "หอมแดง", "ingredient", "1", "หัว", null],
      ["beef-stock", "น้ำสต๊อกเนื้อ", "prepared_recipe", "4", "ช้อนโต๊ะ", "RCP-029"],
    ].map(([id, name, kind, amountText, unitText, componentRecipeId]) => addLineRequest({
      proposalId: `rcp-027-${id}`,
      recipeId: "RCP-027",
      decision: waterfallBeef,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      workStages: ["cook"],
      line: ownerLine({
        lineId: `owner:RCP-027:${id}`,
        name: name!,
        kind: kind as CookbookV6IngredientLine["kind"],
        componentRecipeId,
        amountText: amountText!,
        unitText: unitText!,
        decision: waterfallBeef,
      }),
    })),
    addLineRequest({
      proposalId: "rcp-027-beef",
      recipeId: "RCP-027",
      decision: waterfallBeef,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-027:beef",
        name: "เนื้อเสือร้องไห้ออส",
        amountText: "75",
        unitText: "กรัม",
        decision: waterfallBeef,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-027-rice",
      recipeId: "RCP-027",
      decision: waterfallBeef,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-027:rice",
        name: "ข้าวหอมมะลิหุงสุก",
        kind: "prepared_recipe",
        componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก",
        amountText: "180",
        unitText: "กรัม",
        costBasisText: "ข้าวหอมมะลิดิบ 80 กรัม",
        decision: waterfallBeef,
      }),
    }),
    ...[
      ["roasted-rice", "ข้าวคั่ว", "5"],
      ["sawtooth-coriander", "ผักชีฝรั่ง", "5"],
      ["chili-powder", "พริกป่น", "4"],
    ].map(([id, name, amountText]) => addLineRequest({
      proposalId: `rcp-027-${id}`,
      recipeId: "RCP-027",
      decision: waterfallBeef,
      sourceKind: "origin_quantity",
      workStages: ["cook", "service"],
      line: ownerLine({
        lineId: `owner:RCP-027:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: "กรัม",
        decision: waterfallBeef,
      }),
    })),
    ...waterfallMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-027-method-${index + 1}`,
      decision: waterfallBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-027",
        step: { stepId: `owner:RCP-027:cook:${index + 1}`, stage: "cook", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-018-primary-stage",
      decision: garlicBeef,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-018", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-018-owner-fields",
      decision: garlicBeef,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-018",
        patch: {
          operationalNotes: [
            "หน้างานใช้หน่วยช้อนตามที่เจ้าของยืนยัน; หน่วยกรัม/ml เก็บเป็น Food Cost",
            "เนื้อตุ๋นใช้เนื้อชายโครง 75 กรัมต่อเสิร์ฟ",
          ],
          methodDecisionNote: "Owner-confirmed complete RCP-018 method 2026-08-16",
        },
      },
    }),
    ...[
      ["blended-garlic", "กระเทียมปั่น", "ingredient", "1", "ช้อนโต๊ะ", "15 g", "cook", null],
      ["oil", "น้ำมันพืช", "ingredient", "1", "ช้อนโต๊ะ", "15 ml", "cook", null],
      ["fried-garlic", "กระเทียมเจียว", "prepared_recipe", "1/2", "ช้อนชา", "3 g", "service", "SRCP-005"],
    ].map(([id, name, kind, amountText, unitText, costBasisText, stage, componentRecipeId]) => addLineRequest({
      proposalId: `rcp-018-${id}`,
      recipeId: "RCP-018",
      decision: garlicBeef,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      workStages: [stage as CookbookV6Stage],
      line: ownerLine({
        lineId: `owner:RCP-018:${id}`,
        name: name!,
        kind: kind as CookbookV6IngredientLine["kind"],
        componentRecipeId,
        amountText: amountText!,
        unitText: unitText!,
        costBasisText: costBasisText!,
        decision: garlicBeef,
      }),
    })),
    ...[
      ["braised-beef", "เนื้อตุ๋น (เนื้อชายโครง)", "ingredient", "75", "กรัม", "cook", null],
      ["all-purpose-sauce", "ซอสอเนกประสงค์", "prepared_recipe", "1/2", "ช้อนโต๊ะ", "cook", "RCP-015"],
      ["cucumber", "แตงกวา", "ingredient", "3", "ชิ้น", "service", null],
      ["chili-fish-sauce", "พริกน้ำปลา", "prepared_recipe", "1", "ช้อนโต๊ะ", "service", "RCP-014"],
    ].map(([id, name, kind, amountText, unitText, stage, componentRecipeId]) => addLineRequest({
      proposalId: `rcp-018-${id}`,
      recipeId: "RCP-018",
      decision: garlicBeef,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      workStages: [stage as CookbookV6Stage],
      line: ownerLine({
        lineId: `owner:RCP-018:${id}`,
        name: name!,
        kind: kind as CookbookV6IngredientLine["kind"],
        componentRecipeId,
        amountText: amountText!,
        unitText: unitText!,
        decision: garlicBeef,
      }),
    })),
    ...garlicMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-018-method-${index + 1}`,
      decision: garlicBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-018",
        step: {
          stepId: `owner:RCP-018:${index < 3 ? "cook" : "service"}:${index + 1}`,
          stage: index < 3 ? "cook" : "service",
          instruction,
          order: index + 1,
        },
      },
    })),
    approvedRequest({
      proposalId: "rcp-070-primary-stage",
      decision: chiliSaltBeef,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-070", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-070-owner-fields",
      decision: chiliSaltBeef,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-070",
        patch: {
          operationalNotes: [
            "หน้างานใช้พริกแดงจินดา ต้นหอมซอย และกระเทียมปั่นอย่างละ 1 ช้อนชา",
            "ใช้ SRCP-018 ผงคั่วพริกเกลือ 1 ช้อนโต๊ะ",
          ],
          methodDecisionNote: "Owner-confirmed station measures and blended-garlic identity 2026-08-15",
        },
      },
    }),
    ...chiliSaltTargets.map((target, index) => {
      const [name, quantity] = expectedChiliSaltMeasures[index]!;
      const [amountText, unitText] = quantity.split(" ");
      return approvedRequest({
        proposalId: `rcp-070-station-${index + 1}`,
        decision: chiliSaltBeef,
        sourceKind: index === 3 ? "origin_component" : "origin_quantity",
        edit: {
          type: "ingredient-update",
          recipeId: "RCP-070",
          lineId: target.lineId,
          patch: {
            name: index === 3 ? "ผงคั่วพริกเกลือ" : name,
            amountText: amountText!,
            unitText: unitText!,
            decisionStatus: "owner_confirmed",
            selectedSource: chiliSaltBeef.evidenceRefs[0] ?? null,
          },
        },
      });
    }),
    approvedRequest({
      proposalId: "srcp-019-primary-stage",
      decision: braisedBeef,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "SRCP-019", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "srcp-019-owner-fields",
      decision: braisedBeef,
      sourceKind: "origin_yield",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-019",
        patch: {
          yieldText: "5 ถุง / 5 เสิร์ฟ",
          operationalNotes: [
            "หนึ่งรอบผลิตแบ่ง 5 ถุง ถุงละ 1 เสิร์ฟ",
            "MAGGI Seasoning Hong Kong เป็นคนละวัตถุดิบกับซอสแม็กกี้ฝาเขียวไทย",
          ],
          methodDecisionNote: "Owner-confirmed complete production sequence 2026-08-15",
        },
      },
    }),
    ...[
      ["เนื้อตุ๋น", "เนื้อตุ๋น", "375", "กรัม", "หั่นชิ้นประมาณ 10 กรัม"],
      ["น้ำซุปในหม้อหุงข้าว", "น้ำซุปจากหม้อหุงข้าว", "1", "ลิตร", ""],
      ["น้ำเปล่า", "น้ำเปล่า", "1", "ลิตร", ""],
      ["แม็กกี้ Seasoning", "MAGGI Seasoning Hong Kong (美極®鮮醬油)", "1", "ช้อนโต๊ะ", ""],
      ["เหล้าจีน", "เหล้าจีน", "1", "ช้อนโต๊ะ", ""],
      ["ซีอิ๊วขาว Amoy", "ซีอิ๊วขาว Amoy", "1", "ช้อนโต๊ะ", ""],
      ["น้ำตาลทรายไม่ขัดสี", "น้ำตาลทรายไม่ขัดสี", "1", "ช้อนโต๊ะ", ""],
      ["ผงชูรส", "ผงชูรส", "1", "ช้อนโต๊ะ", ""],
      ["แป้งมันฮ่องกง", "แป้งมันฮ่องกง", "1", "ช้อนโต๊ะ", ""],
      ["แป้งข้าวโพด", "แป้งข้าวโพด", "1", "ช้อนโต๊ะ", ""],
      ["น้ำสำหรับผสมแป้ง", "น้ำสำหรับผสมแป้ง", "120", "ml", ""],
    ].map(([baselineName, name, amountText, unitText, servingNote], index) => approvedRequest({
      proposalId: `srcp-019-ingredient-${index + 1}`,
      decision: braisedBeef,
      sourceKind: "origin_quantity",
      edit: {
        type: "ingredient-update",
        recipeId: "SRCP-019",
        lineId: requiredBraisedLine(baselineName!).lineId,
        patch: {
          name: name!,
          amountText: amountText!,
          unitText: unitText!,
          servingNote: servingNote!,
          decisionStatus: "owner_confirmed",
          selectedSource: braisedBeef.evidenceRefs[0] ?? null,
        },
      },
    })),
    ...srcp019.methodSteps.map((step, index) => approvedRequest({
      proposalId: `srcp-019-remove-method-${index + 1}`,
      decision: braisedBeef,
      sourceKind: "origin_method",
      edit: { type: "method-remove", recipeId: "SRCP-019", stepId: step.stepId },
    })),
    ...braisedMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-019-method-${index + 1}`,
      decision: braisedBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-019",
        step: { stepId: `owner:SRCP-019:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-071-primary-stage",
      decision: braisedRiceService,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-071", stage: "service" },
    }),
    approvedRequest({
      proposalId: "rcp-071-owner-fields",
      decision: braisedRiceService,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-071",
        patch: {
          operationalNotes: [
            "เดลิเวอรีแยกน้ำเนื้อตุ๋น; หน้าร้านราดน้ำลงบนข้าว",
            "สาขาอุ่นในหม้อตุ๋น; ครัวกลางใช้ไมโครเวฟไฟแรง 2 นาทีต่อถุง",
          ],
          methodDecisionNote: "Owner-confirmed channel and reheating split 2026-08-15",
        },
      },
    }),
    approvedRequest({
      proposalId: "rcp-071-braised-beef-component",
      decision: braisedBeef,
      sourceKind: "origin_component",
      edit: {
        type: "ingredient-update",
        recipeId: "RCP-071",
        lineId: rcp071ComponentLine.lineId,
        patch: {
          amountText: "1",
          unitText: "ถุง",
          servingNote: "1 ถุง = 1 เสิร์ฟ",
          decisionStatus: "owner_confirmed",
          selectedSource: braisedBeef.evidenceRefs[0] ?? null,
        },
      },
    }),
    ...rcp071.methodSteps.map((step, index) => approvedRequest({
      proposalId: `rcp-071-remove-method-${index + 1}`,
      decision: braisedRiceService,
      sourceKind: "origin_method",
      edit: { type: "method-remove", recipeId: "RCP-071", stepId: step.stepId },
    })),
    ...[
      "สาขา/หน้าร้าน: ฉีกถุงเทลงหม้อตุ๋นเพื่ออุ่นหรือพักร้อนก่อนเสิร์ฟ",
      "ครัวกลาง: อุ่นไมโครเวฟไฟแรง 2 นาทีต่อถุง",
      "วางเนื้อตุ๋นบนข้าว",
      "เดลิเวอรี: แยกน้ำเนื้อตุ๋นใส่ถ้วย",
      "หน้าร้าน: ราดน้ำเนื้อตุ๋นลงบนข้าว",
      "โรยผักชีและเสิร์ฟคู่กับน้ำจิ้มซีฟู้ด",
    ].map((instruction, index) => approvedRequest({
      proposalId: `rcp-071-method-${index + 1}`,
      decision: braisedRiceService,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-071",
        step: { stepId: `owner:RCP-071:service:${index + 1}`, stage: "service", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-035-primary-stage",
      decision: maggiBeef,
      sourceKind: "origin_quantity",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-035", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-035-owner-fields",
      decision: maggiBeef,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-035",
        patch: {
          operationalNotes: ["สูตรหมักแยกจาก SRCP-021 ซอสผัดหน้างาน"],
          methodDecisionNote: "Owner-confirmed marination composition 2026-08-15",
        },
      },
    }),
    ...[
      ["beef", "เนื้อวัว", "1000", "กรัม"],
      ["thai-green-cap-maggi", "ซอสแม็กกี้ฝาเขียวไทย", "10", "ml"],
      ["bentley", "ผง Bentley", "1", "ช้อนโต๊ะ"],
    ].map(([id, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-035-${id}`,
      recipeId: "RCP-035",
      decision: maggiBeef,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({ lineId: `owner:RCP-035:${id}`, name: name!, amountText: amountText!, unitText: unitText!, decision: maggiBeef }),
    })),
    approvedRequest({
      proposalId: "srcp-021-primary-stage",
      decision: maggiBeef,
      sourceKind: "origin_yield",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "SRCP-021", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "srcp-021-owner-fields",
      decision: maggiBeef,
      sourceKind: "origin_yield",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-021",
        patch: {
          yieldText: "600 ml / 30 เสิร์ฟ",
          operationalNotes: [
            "หน้างานใช้ 1 ช้อนโต๊ะ + 1 ช้อนชา ต่อเสิร์ฟ",
            "20 ml เก็บสำหรับ Food Cost และ batch control",
            "เติมน้ำจนปริมาตรรวม 600 ml",
          ],
          methodDecisionNote: "Owner-confirmed batch formula, method, yield, and usage 2026-08-16",
        },
      },
    }),
    ...[
      ["oyster-sauce", "ซอสหอยนางรมแม่ครัว", "150", "กรัม", ""],
      ["thai-green-cap-maggi", "ซอสแม็กกี้ฝาเขียว", "225", "ml", ""],
      ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "120", "กรัม", ""],
      ["msg", "ผงชูรส", "60", "กรัม", ""],
      ["water", "น้ำเปล่า", "ตามต้องใช้", "", "เติมจนปริมาตรรวม 600 ml"],
    ].map(([id, name, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `srcp-021-${id}`,
      recipeId: "SRCP-021",
      decision: maggiBeef,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-021:${id}`,
        name: name!,
        amountText: amountText!,
        unitText: unitText!,
        servingNote: servingNote!,
        decision: maggiBeef,
      }),
    })),
    ...finishingMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-021-method-${index + 1}`,
      decision: maggiBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-021",
        step: { stepId: `owner:SRCP-021:prep:${index + 1}`, stage: "prep", instruction, order: index + 1 },
      },
    })),
    approvedRequest({
      proposalId: "rcp-039-primary-stage",
      decision: maggiBeef,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-039", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-039-owner-fields",
      decision: maggiBeef,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-039",
        patch: {
          operationalNotes: [
            "RCP-035 คือเนื้อหมัก; SRCP-021 คือซอสผัดหน้างาน คนละส่วนประกอบ",
            "20 ml เป็น Food Cost; SOP แสดง 1 ช้อนโต๊ะ + 1 ช้อนชา",
          ],
          methodDecisionNote: "Owner-confirmed component boundary 2026-08-15",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-039-marinated-beef",
      recipeId: "RCP-039",
      decision: maggiBeef,
      sourceKind: "origin_component",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-039:RCP-035",
        name: "เนื้อแม็กกี้ (หมัก)",
        kind: "prepared_recipe",
        componentRecipeId: "RCP-035",
        amountText: "75",
        unitText: "กรัม",
        decision: maggiBeef,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-039-finishing-sauce",
      recipeId: "RCP-039",
      decision: maggiBeef,
      sourceKind: "origin_component",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-039:SRCP-021",
        name: "ซอสข้าวเนื้อแม็กกี้ (30 เสิร์ฟ)",
        kind: "prepared_recipe",
        componentRecipeId: "SRCP-021",
        amountText: "1 ช้อนโต๊ะ + 1 ช้อนชา",
        unitText: "",
        costBasisText: "20 ml ต่อเสิร์ฟ",
        decision: maggiBeef,
      }),
    }),
    approvedRequest({
      proposalId: "rcp-039-method-1",
      decision: maggiBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-039",
        step: {
          stepId: "owner:RCP-039:cook:1",
          stage: "cook",
          instruction: "ทอดเนื้อหมักก่อน จากนั้นใส่ SRCP-021 และคลุกด้วยไฟอ่อนมาก",
          order: 1,
        },
      },
    }),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-019-primary-stage",
      decision: gyudon,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-019", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-019-owner-fields",
      decision: gyudon,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-019",
        patch: {
          operationalNotes: [
            "เนื้อเสือร้องไห้ออส 75 กรัมเป็นการแบ่งบรรจุถุงสำหรับกิวด้ง ไม่ใช่สูตรหมักใหม่",
            "ข้าวญี่ปุ่นดิบ 72 กรัมเป็นฐานต้นทุน; หน้างานใช้ข้าวญี่ปุ่นหุงสุก 180 กรัม",
            "พริกป่นญี่ปุ่น 2.5 กรัมใช้สำหรับโรยหรือแยกเสิร์ฟเท่านั้น ไม่ใส่ลงผัด",
          ],
          methodDecisionNote: "Owner-confirmed current gyudon formula, method, and garnish 2026-08-16",
        },
      },
    }),
  );
  const gyudonLines = [
    ["beef", "เนื้อเสือร้องไห้ออส", "75", "กรัม", "ingredient", null, "cook", ""],
    ["oil", "น้ำมันพืช", "1/2", "ช้อนชา", "ingredient", null, "cook", ""],
    ["onion", "หอมหัวใหญ่", "30", "กรัม", "ingredient", null, "cook", ""],
    ["kikkoman", "ซีอิ๊วญี่ปุ่น Kikkoman", "1", "ช้อนโต๊ะ", "ingredient", null, "cook", ""],
    ["mirin", "มิริน", "1", "ช้อนชา", "ingredient", null, "cook", ""],
    ["shirodashi", "ชิโรดาชิ Kikkoman", "1", "ช้อนชา", "ingredient", null, "cook", ""],
    ["hontsuyu", "ฮอนสึยุ Kikkoman", "1", "ช้อนชา", "ingredient", null, "cook", ""],
    ["sake", "สาเกญี่ปุ่น", "1", "ช้อนชา", "ingredient", null, "cook", ""],
    ["sugar", "น้ำตาลทรายไม่ขัดสี", "1", "ช้อนชา", "ingredient", null, "cook", ""],
    ["water", "น้ำสะอาด", "80", "ml", "ingredient", null, "cook", ""],
    ["fresh-ginger", "ขิงสด", "2", "กรัม", "ingredient", null, "cook", ""],
    ["cooked-rice", "ข้าวญี่ปุ่นหุงสุก", "180", "กรัม", "prepared_recipe", "candidate:prepared:ข้าวญี่ปุ่นหุงสุก", "service", ""],
    ["spring-onion", "ต้นหอมซอย", "1/2", "ช้อนชา", "ingredient", null, "service", "โรยหน้า"],
    ["pickled-ginger", "ขิงดองแดง", "5", "กรัม", "ingredient", null, "service", "จัดเสิร์ฟ"],
    ["japanese-chili", "พริกป่นญี่ปุ่น", "2.5", "กรัม", "ingredient", null, "service", "โรยหรือแยกเสิร์ฟ ไม่ใส่ลงผัด"],
  ] as const;
  requests.push(...gyudonLines.map(([id, name, amountText, unitText, kind, componentRecipeId, stage, servingNote]) =>
    addLineRequest({
      proposalId: `rcp-019-${id}`,
      recipeId: "RCP-019",
      decision: gyudon,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      workStages: [stage],
      line: ownerLine({
        lineId: `owner:RCP-019:${id}`,
        name,
        amountText,
        unitText,
        kind,
        componentRecipeId,
        servingNote,
        decision: gyudon,
      }),
    })));
  const gyudonService = gyudon.selectedValue.service as string;
  requests.push(
    ...gyudonMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-019-method-${index + 1}`,
      decision: gyudon,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-019",
        step: {
          stepId: `owner:RCP-019:cook:${index + 1}`,
          stage: "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
    approvedRequest({
      proposalId: "rcp-019-service",
      decision: gyudon,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-019",
        step: {
          stepId: "owner:RCP-019:service:8",
          stage: "service",
          instruction: gyudonService,
          order: 8,
        },
      },
    }),
  );

  const basilConfigurations = [
    {
      recipeId: "RCP-017A",
      name: "ข้าวกะเพราเนื้อโคขุนสับ",
      proteinName: "เนื้อโคขุนสับ",
      proteinComponentRecipeId: null,
      stock: false,
      preCook: null,
    },
    {
      recipeId: "RCP-017B",
      name: "ข้าวกะเพราเนื้อนุ่ม",
      proteinName: "เนื้อสดหมักนุ่ม",
      proteinComponentRecipeId: "RCP-003",
      stock: true,
      preCook: "ลวกเนื้อสดหมักนุ่มในน้ำร้อนประมาณ 10 วินาที พร้อมคนไม่ให้ชิ้นเนื้อติดกัน",
    },
    {
      recipeId: "RCP-017C",
      name: "ข้าวกะเพราเนื้อตุ๋น",
      proteinName: "เนื้อตุ๋น",
      proteinComponentRecipeId: null,
      stock: true,
      preCook: null,
    },
    {
      recipeId: "RCP-017D",
      name: "ข้าวกะเพราเนื้อน่องลายตุ๋น",
      proteinName: "เนื้อน่องลายตุ๋น",
      proteinComponentRecipeId: null,
      stock: true,
      preCook: null,
    },
    {
      recipeId: "RCP-017E",
      name: "ข้าวกะเพราเสือร้องไห้",
      proteinName: "เนื้อเสือร้องไห้ออส",
      proteinComponentRecipeId: null,
      stock: true,
      preCook: null,
    },
  ] as const;

  for (const configuration of basilConfigurations) {
    const { recipeId } = configuration;
    requests.push(
      approvedRequest({
        proposalId: `${recipeId.toLowerCase()}-primary-stage`,
        decision: basilMenuFamily,
        sourceKind: "origin_method",
        edit: { type: "recipe-primary-work-stage-update", recipeId, stage: "cook" },
      }),
      approvedRequest({
        proposalId: `${recipeId.toLowerCase()}-owner-fields`,
        decision: basilMenuFamily,
        sourceKind: "origin_quantity",
        edit: {
          type: "recipe-update",
          recipeId,
          patch: {
            name: configuration.name,
            operationalNotes: [
              "สูตรปกติใช้ SRCP-009 ซอสกะเพราเผ็ดปกติ 1 ช้อนโต๊ะ",
              "เผ็ดน้อยใช้ SRCP-009 เพียง 1/2 ช้อนโต๊ะ; ไม่ผลิต SRCP-008 แล้ว",
              "สูตรไม่ใส่พริกให้แทนด้วย RCP-015 ซอสอเนกประสงค์ 1 ช้อนโต๊ะและน้ำตาลทรายไม่ขัดสี 1/2 ช้อนชา",
              "เสิร์ฟ RCP-014 พริกน้ำปลา 20 กรัมแยกในถ้วย 1 oz",
              ...(recipeId === "RCP-017C" ? ["สูตรปัจจุบันเปลี่ยนจากสามชั้นตุ๋นเป็นเนื้อตุ๋น"] : []),
              ...(recipeId === "RCP-017E" ? ["ผัดเนื้อเสือร้องไห้ในกระทะโดยตรง ไม่ย่างก่อน"] : []),
            ],
            methodDecisionNote: "Owner-confirmed current basil-menu family 2026-08-16",
          },
        },
      }),
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-protein`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: configuration.proteinComponentRecipeId === null ? "origin_quantity" : "origin_component",
        workStages: ["cook"],
        line: ownerLine({
          lineId: `owner:${recipeId}:protein`,
          name: configuration.proteinName,
          kind: configuration.proteinComponentRecipeId === null ? "ingredient" : "prepared_recipe",
          componentRecipeId: configuration.proteinComponentRecipeId,
          amountText: "75",
          unitText: "กรัม",
          decision: basilMenuFamily,
        }),
      }),
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-oil`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_quantity",
        workStages: ["cook"],
        line: ownerLine({
          lineId: `owner:${recipeId}:oil`,
          name: "น้ำมันพืช",
          amountText: "1",
          unitText: "ช้อนชา",
          decision: basilMenuFamily,
        }),
      }),
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-normal-basil-sauce`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_component",
        workStages: ["cook"],
        line: ownerLine({
          lineId: `owner:${recipeId}:SRCP-009`,
          name: "ซอสกะเพรา (เผ็ดปกติ)",
          kind: "prepared_recipe",
          componentRecipeId: "SRCP-009",
          amountText: "1",
          unitText: "ช้อนโต๊ะ",
          servingNote: "สูตรปกติ",
          decision: basilMenuFamily,
        }),
      }),
    );
    if (configuration.stock) {
      requests.push(addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-beef-stock`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_component",
        workStages: ["cook"],
        line: ownerLine({
          lineId: `owner:${recipeId}:RCP-029`,
          name: "น้ำสต๊อกเนื้อ",
          kind: "prepared_recipe",
          componentRecipeId: "RCP-029",
          amountText: "1",
          unitText: "ช้อนโต๊ะ",
          decision: basilMenuFamily,
        }),
      }));
    }
    requests.push(
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-mixed-basil`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_quantity",
        workStages: ["cook"],
        line: ownerLine({
          lineId: `owner:${recipeId}:mixed-basil`,
          name: "ใบกะเพราผสม (แดง–ขาว 1:1)",
          amountText: "15",
          unitText: "กรัม",
          servingNote: "ผสมรวมก่อนใช้ ไม่แยกชั่งสองชนิดต่อจาน",
          decision: basilMenuFamily,
        }),
      }),
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-cooked-rice`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_component",
        workStages: ["service"],
        line: ownerLine({
          lineId: `owner:${recipeId}:cooked-rice`,
          name: "ข้าวหอมมะลิหุงสุก",
          kind: "prepared_recipe",
          componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก",
          amountText: "180",
          unitText: "กรัม",
          decision: basilMenuFamily,
        }),
      }),
      addLineRequest({
        proposalId: `${recipeId.toLowerCase()}-chili-fish-sauce`,
        recipeId,
        decision: basilMenuFamily,
        sourceKind: "origin_component",
        workStages: ["service"],
        line: ownerLine({
          lineId: `owner:${recipeId}:RCP-014`,
          name: "พริกน้ำปลา",
          kind: "prepared_recipe",
          componentRecipeId: "RCP-014",
          amountText: "20",
          unitText: "กรัม",
          servingNote: "แยกใส่ถ้วย 1 oz",
          decision: basilMenuFamily,
        }),
      }),
    );

    const method = [
      ...(configuration.preCook === null ? [] : [configuration.preCook]),
      `ตั้งกระทะ ใส่น้ำมันพืช 1 ช้อนชา แล้วใส่${configuration.proteinName} 75 กรัม ผัดจนเนื้อเริ่มขึ้นขอบเป็นสีเหลือง`,
      "ใส่ SRCP-009 ซอสกะเพราเผ็ดปกติ 1 ช้อนโต๊ะ แล้วผัดให้เข้ากัน",
      configuration.stock
        ? "เติม RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ ใส่ใบกะเพราผสมแดง–ขาว 1:1 จำนวน 15 กรัม แล้วผัดให้เข้ากัน"
        : "ใส่ใบกะเพราผสมแดง–ขาว 1:1 จำนวน 15 กรัม แล้วผัดให้เข้ากันโดยไม่เติมน้ำสต๊อก",
      "ตักราดข้าวหอมมะลิหุงสุก 180 กรัม และเสิร์ฟ RCP-014 พริกน้ำปลา 20 กรัมแยกในถ้วย 1 oz",
    ];
    requests.push(...method.map((instruction, index) => approvedRequest({
      proposalId: `${recipeId.toLowerCase()}-method-${index + 1}`,
      decision: basilMenuFamily,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId,
        step: {
          stepId: `owner:${recipeId}:${index === method.length - 1 ? "service" : "cook"}:${index + 1}`,
          stage: index === method.length - 1 ? "service" : "cook",
          instruction,
          order: index + 1,
        },
      },
    })));
  }

  const refreshingEggSoupLines = [
    ["shallot", "หอมแดง", "2", "ลูก", ""],
    ["tomato", "มะเขือเทศ", "1/2", "ลูก", "หั่น 4 ชิ้น"],
    ["coriander-spring-onion", "ผักชีไทยและต้นหอม", "15", "กรัม", "ปริมาณรวมของผักทั้งสองชนิด"],
    ["red-chili", "พริกแดงจินดา", "0–2", "เม็ด", "ไม่เผ็ด 0 · เผ็ด 1 · เผ็ดมาก 2"],
    ["egg", "ไข่ไก่", "1", "ฟอง", ""],
    ["knorr", "คนอร์", "1/2", "ช้อนชา", ""],
    ["fish-sauce", "น้ำปลา", "1", "ช้อนชา", ""],
    ["light-soy", "ซีอิ๊วขาว", "1", "ช้อนชา", ""],
    ["sugar", "น้ำตาล", "1/2", "ช้อนชา", ""],
    ["msg", "ผงชูรส", "1/2", "ช้อนชา", ""],
    ["water", "น้ำเปล่า", "300", "กรัม", ""],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-025-primary-stage",
      decision: refreshingEggSoup,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-025", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-025-owner-fields",
      decision: refreshingEggSoup,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-025",
        patch: {
          yieldText: "1 ชุดตามสูตร",
          operationalNotes: [
            "ระดับความเผ็ด: ไม่เผ็ดไม่ใส่พริก · เผ็ดใส่พริกแดงจินดา 1 เม็ด · เผ็ดมากใส่ 2 เม็ด",
            "ไม่ใช้ค่า batch 129 กรัมจากเอกสารต้นทุนเป็นน้ำหนักผลผลิต",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-025 formula 2026-08-17",
        },
      },
    }),
    ...refreshingEggSoupLines.map(([suffix, name, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `rcp-025-${suffix}`,
      recipeId: "RCP-025",
      decision: refreshingEggSoup,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: `owner:RCP-025:${suffix}`,
        name,
        amountText,
        unitText,
        servingNote,
        decision: refreshingEggSoup,
      }),
    })),
    ...refreshingEggSoupMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-025-method-${index + 1}`,
      decision: refreshingEggSoup,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-025",
        step: {
          stepId: `owner:RCP-025:cook:${index + 1}`,
          stage: "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const dumplingDipLines = [
    ["ocha-sauce", "น้ำจิ้มโอชา", "250", "กรัม"],
    ["toasted-sesame", "งาขาวคั่ว", "15", "กรัม"],
    ["coarse-chili", "พริกแห้งคั่วป่นหยาบ", "25", "กรัม"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-024a-primary-stage",
      decision: dumplingDip,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-024A", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-024a-owner-fields",
      decision: dumplingDip,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-024A",
        patch: {
          yieldText: "batch 290 กรัม (ผลรวมวัตถุดิบ)",
          operationalNotes: [
            "เก็บในขวดสะอาดปิดฝาสนิท ในตู้เย็นช่องธรรมดา ประมาณ 7 วัน",
            "ตัก 15 กรัมต่อเกี๊ยวทอด 7 ชิ้น และแยกใส่ถ้วยเล็ก",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-024A formula 2026-08-17",
        },
      },
    }),
    ...dumplingDipLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-024a-${suffix}`,
      recipeId: "RCP-024A",
      decision: dumplingDip,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-024A:${suffix}`,
        name,
        amountText,
        unitText,
        decision: dumplingDip,
      }),
    })),
    ...dumplingDipMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-024a-method-${index + 1}`,
      decision: dumplingDip,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-024A",
        step: {
          stepId: `owner:RCP-024A:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const chrysanthemumDrinkLines = [
    ["chrysanthemum-gardenia", "ดอกเก๊กฮวยรวมเม็ดพุด", "1", "ถุง"],
    ["water", "น้ำเปล่า", "2", "แกลลอน"],
    ["white-sugar", "น้ำตาลทรายขาว", "1.4", "กิโลกรัม"],
    ["pandan", "ใบเตย", "1", "มัด"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-030-primary-stage",
      decision: chrysanthemumDrink,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-030", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-030-owner-fields",
      decision: chrysanthemumDrink,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-030",
        patch: {
          name: "น้ำเก๊กฮวย",
          yieldText: "ประมาณ 53 ขวด × 220 ml",
          operationalNotes: [
            "คงหน่วยดอกเก๊กฮวยรวมเม็ดพุด 1 ถุงและน้ำ 2 แกลลอนตามหน้างาน; ห้ามเดาแปลงจนกว่าจะชั่งภาชนะจริง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-030 formula 2026-08-17",
        },
      },
    }),
    ...chrysanthemumDrinkLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-030-${suffix}`,
      recipeId: "RCP-030",
      decision: chrysanthemumDrink,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-030:${suffix}`,
        name,
        amountText,
        unitText,
        decision: chrysanthemumDrink,
      }),
    })),
    ...chrysanthemumDrinkMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-030-method-${index + 1}`,
      decision: chrysanthemumDrink,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-030",
        step: {
          stepId: `owner:RCP-030:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const roselleDrinkLines = [
    ["dried-roselle", "กระเจี๊ยบแห้ง", "1", "ถุง"],
    ["chinese-dates", "พุทราจีน", "1", "ถุง"],
    ["water", "น้ำเปล่า", "2", "แกลลอน"],
    ["pandan", "ใบเตย", "1", "มัด"],
    ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "1.4", "กิโลกรัม"],
    ["sea-salt", "เกลือสมุทร", "30", "กรัม"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-031-primary-stage",
      decision: roselleDrink,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-031", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-031-owner-fields",
      decision: roselleDrink,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-031",
        patch: {
          yieldText: "ประมาณ 53 ขวด × 220 ml",
          operationalNotes: [
            "คงหน่วยกระเจี๊ยบ 1 ถุง พุทราจีน 1 ถุง และน้ำ 2 แกลลอนตามหน้างาน; ห้ามเดาแปลงจนกว่าจะชั่งภาชนะจริง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-031 formula and method 2026-08-17",
        },
      },
    }),
    ...roselleDrinkLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-031-${suffix}`,
      recipeId: "RCP-031",
      decision: roselleDrink,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-031:${suffix}`,
        name,
        amountText,
        unitText,
        decision: roselleDrink,
      }),
    })),
    ...roselleDrinkMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-031-method-${index + 1}`,
      decision: roselleDrink,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-031",
        step: {
          stepId: `owner:RCP-031:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const lemongrassDrinkLines = [
    ["lemongrass", "ตะไคร้", "2", "ถุง"],
    ["pandan", "ใบเตย", "1", "มัด"],
    ["water", "น้ำเปล่า", "2", "แกลลอน"],
    ["white-sugar", "น้ำตาลทรายขาว", "1.3", "กิโลกรัม"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-032-primary-stage",
      decision: lemongrassDrink,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-032", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-032-owner-fields",
      decision: lemongrassDrink,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-032",
        patch: {
          yieldText: "ประมาณ 53 ขวด × 220 ml",
          operationalNotes: [
            "น้ำตาลทรายขาวที่ยืนยันคือ 1.3 กิโลกรัม; ค่า 13 กิโลกรัมในหลักฐานเก่าเป็นค่าที่แพ้",
            "คงหน่วยตะไคร้ 2 ถุงและน้ำ 2 แกลลอนตามหน้างาน; ห้ามเดาแปลงจนกว่าจะชั่งภาชนะจริง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-032 formula and method 2026-08-17",
        },
      },
    }),
    ...lemongrassDrinkLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-032-${suffix}`,
      recipeId: "RCP-032",
      decision: lemongrassDrink,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-032:${suffix}`,
        name,
        amountText,
        unitText,
        decision: lemongrassDrink,
      }),
    })),
    ...lemongrassDrinkMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-032-method-${index + 1}`,
      decision: lemongrassDrink,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-032",
        step: {
          stepId: `owner:RCP-032:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const baelDrinkLines = [
    ["dried-bael", "มะตูมแห้ง", "1", "ถุง"],
    ["pandan", "ใบเตย", "1", "มัด"],
    ["water", "น้ำเปล่า", "2", "แกลลอน"],
    ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "1.4", "กิโลกรัม"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-033-primary-stage",
      decision: baelDrink,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-033", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-033-owner-fields",
      decision: baelDrink,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-033",
        patch: {
          yieldText: "ประมาณ 53 ขวด × 220 ml",
          operationalNotes: [
            "ผลผลิต 53 ขวด × 220 ml เท่ากับ 11660 ml ตามจำนวนบรรจุ",
            "คงหน่วยมะตูม 1 ถุงและน้ำ 2 แกลลอนตามหน้างาน; ห้ามเดาแปลงจนกว่าจะชั่งภาชนะจริง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-033 formula and method 2026-08-17",
        },
      },
    }),
    ...baelDrinkLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-033-${suffix}`,
      recipeId: "RCP-033",
      decision: baelDrink,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-033:${suffix}`,
        name,
        amountText,
        unitText,
        decision: baelDrink,
      }),
    })),
    ...baelDrinkMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-033-method-${index + 1}`,
      decision: baelDrink,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-033",
        step: {
          stepId: `owner:RCP-033:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const separateBraiseLines = [
    ["secret-sauce", "ซอสลับสำหรับซุป V3", "100", "ml", "prepared_recipe", "SRCP-001V2"],
    ["beef-seasoning", "รสดี ผงปรุงรสเนื้อ", "50", "กรัม", "ingredient", null],
    ["dark-soy", "ซีอิ๊วดำ ฉลากส้ม", "15", "กรัม", "ingredient", null],
    ["rock-sugar", "น้ำตาลกรวด", "120", "กรัม", "ingredient", null],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-034-primary-stage",
      decision: separateBraisedBeefSeasoning,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-034", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-034-owner-fields",
      decision: separateBraisedBeefSeasoning,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-034",
        patch: {
          operationalNotes: [
            "RCP-034 เป็นเครื่องปรุงเพิ่มสำหรับตุ๋นสามชั้นแยก ไม่ใช่ SRCP-017 ชุดปรุงรอบ 2 ของน้ำซุป",
            "ใช้สามชั้นที่ผ่านการตุ๋นใน RCP-002 น้ำซุปก๋วยเตี๋ยว V3 แล้วหั่นชิ้นละประมาณ 10 กรัม",
            "ปริมาณสามชั้นใช้ตามรอบผลิต เติมน้ำซุป V3 ให้ท่วมเนื้อ แล้วเติม RCP-034 ทั้งชุด",
            "ตุ๋นต่อในหม้อหุงข้าวประมาณ 45 นาที; คำว่า ‘ประมาณ’ ต้องคงไว้ตามหน้างาน",
            "ห้ามกำหนดน้ำหนักสามชั้นหรือปริมาตรน้ำซุปตายตัวจาก framework",
          ],
          methodDecisionNote: "Owner-confirmed RCP-034 identity, formula, flexible batch sizing, broth-to-cover rule, and approximately 45-minute separate braise 2026-08-17",
        },
      },
    }),
    ...separateBraiseLines.map(([suffix, name, amountText, unitText, kind, componentRecipeId]) =>
      addLineRequest({
        proposalId: `rcp-034-${suffix}`,
        recipeId: "RCP-034",
        decision: separateBraisedBeefSeasoning,
        sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
        workStages: ["prep"],
        line: ownerLine({
          lineId: `owner:RCP-034:${suffix}`,
          name,
          amountText,
          unitText,
          kind,
          componentRecipeId,
          decision: separateBraisedBeefSeasoning,
        }),
      })),
    ...separateBraiseMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-034-method-${index + 1}`,
      decision: separateBraisedBeefSeasoning,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-034",
        step: {
          stepId: `owner:RCP-034:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const satayMarinadeLines = [
    ["beef", "เนื้อสะโพกก้อน (ดิบ)", "1000", "กรัม", ""],
    ["beef-fat", "มันเนื้อออสเตรเลีย", "300", "กรัม", ""],
    ["beef-seasoning", "รสดี ผงปรุงรสเนื้อ", "4", "ช้อนชา", "16 g"],
    ["yogurt", "โยเกิร์ต ดัชชี่ รสออริจินัล", "1", "ถ้วย", "80 g"],
    ["bentley", "ผงเบนลี่", "1", "ช้อนชา", "1 ซอง"],
    ["white-pepper", "พริกไทยขาวป่น", "1/2", "ช้อนชา", "2 g"],
    ["curry-powder", "ผงกะหรี่ (ปืนไขว้)", "4", "ช้อนชา", "16 g"],
    ["turmeric", "ขมิ้นป่น ตรามือที่ 1", "2", "ช้อนชา", "8 g"],
    ["water", "น้ำเปล่า", "220", "กรัม", ""],
    ["butter", "เนยจืด ออร์คิด", "60", "กรัม", ""],
    ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "2", "ช้อนชา", "8 g"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-037-primary-stage",
      decision: satayMarinade,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-037", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-037-owner-fields",
      decision: satayMarinade,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-037",
        patch: {
          operationalNotes: [
            "น้ำเปล่า 220 กรัมมาจากต้นฉบับและเจ้าของยืนยันให้คืนเข้าสูตร; ฐานข้อมูลเดิมตกหล่นบรรทัดนี้",
            "ป้าย batch 1000 กรัมหมายถึงเนื้อสะโพกก้อนดิบตั้งต้น 1000 กรัม ไม่ใช่น้ำหนักผลผลิตหลังหมัก",
            "คงหน่วยช้อนและถ้วยสำหรับ SOP; เก็บกรัมจากฐานข้อมูลเป็นฐาน Food Cost โดยไม่แทนหน่วยหน้างาน",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-037 formula, missing 220 g water restoration, and three-step marinade method 2026-08-17",
        },
      },
    }),
    ...satayMarinadeLines.map(([suffix, name, amountText, unitText, costBasisText]) => addLineRequest({
      proposalId: `rcp-037-${suffix}`,
      recipeId: "RCP-037",
      decision: satayMarinade,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-037:${suffix}`,
        name,
        amountText,
        unitText,
        costBasisText,
        decision: satayMarinade,
      }),
    })),
    ...satayMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-037-method-${index + 1}`,
      decision: satayMarinade,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-037",
        step: {
          stepId: `owner:RCP-037:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const ajadLines = [
    ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "200", "กรัม", ""],
    ["vinegar", "น้ำส้มสายชูกลั่น 5%", "150", "กรัม", ""],
    ["water", "น้ำเปล่า", "50", "กรัม", ""],
    ["onion", "หอมแขกอินเดีย", "1", "ลูก", "ฐานข้อมูลเดิม 150 g"],
    ["cucumber", "แตงกวา", "1", "ลูก", "ฐานข้อมูลเดิม 200 g"],
    ["red-chili", "พริกชี้ฟ้าแดงเม็ดใหญ่", "1/2", "เม็ด", ""],
    ["green-chili", "พริกชี้ฟ้าเขียวเม็ดใหญ่", "1/2", "เม็ด", ""],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-038-primary-stage",
      decision: ajad,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-038", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-038-owner-fields",
      decision: ajad,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-038",
        patch: {
          operationalNotes: [
            "น้ำเปล่า 50 กรัมมาจากต้นฉบับและเจ้าของยืนยันให้คืนเข้าสูตร; ฐานข้อมูลเดิมตกหล่นบรรทัดนี้",
            "ใช้พริกชี้ฟ้าเม็ดใหญ่สีแดงครึ่งเม็ดและสีเขียวครึ่งเม็ด ไม่ใช่พริกแดงอย่างเดียว 60 กรัม",
            "น้ำหนักฐานข้อมูลเดิมของพริก 60 กรัมยังไม่ถูกแบ่งระหว่างสองสี จึงไม่ใช้เป็น Food Cost ของแต่ละสี",
            "ไม่รับป้าย batch 680 กรัมเป็นผลผลิตสำเร็จจนกว่าจะชั่งผลผลิตจริง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-038 formula, restored 50 g water, two-color chili identity, and three-step preparation method 2026-08-17",
        },
      },
    }),
    ...ajadLines.map(([suffix, name, amountText, unitText, costBasisText]) => addLineRequest({
      proposalId: `rcp-038-${suffix}`,
      recipeId: "RCP-038",
      decision: ajad,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-038:${suffix}`,
        name,
        amountText,
        unitText,
        costBasisText,
        decision: ajad,
      }),
    })),
    ...ajadMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-038-method-${index + 1}`,
      decision: ajad,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-038",
        step: {
          stepId: `owner:RCP-038:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const satayDipLines = [
    ["peanut", "ถั่วลิสงลายเสือคั่ว", "80", "กรัม"],
    ["yellow-bean", "ถั่วทองคั่ว", "50", "กรัม"],
    ["onion", "หอมแขกอินเดียปอกเปลือก", "160", "กรัม"],
    ["garlic", "กระเทียมไทยปอก", "60", "กรัม"],
    ["massaman-paste", "พริกแกงมัสมั่น", "300", "กรัม"],
    ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "120", "กรัม"],
    ["water", "น้ำเปล่า", "500", "กรัม"],
    ["coconut-milk", "กะทิอร่อยดี", "150", "กรัม"],
    ["sea-salt", "เกลือสมุทร", "5", "กรัม"],
    ["msg", "ผงชูรส", "5", "กรัม"],
    ["soybean-oil-fry-aromatics", "น้ำมันถั่วเหลืองสำหรับเจียวหอมและกระเทียม", "1", "ทัพพี"],
    ["soybean-oil-fry-curry", "น้ำมันถั่วเหลืองสำหรับผัดพริกแกง", "1", "ช้อนโต๊ะ"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-040-primary-stage",
      decision: satayDip,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-040", stage: "prep" },
    }),
    approvedRequest({
      proposalId: "rcp-040-owner-fields",
      decision: satayDip,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-040",
        patch: {
          operationalNotes: [
            "กะทิอร่อยดี 150 กรัมต้องชั่งตามคำยืนยันของเจ้าของ ไม่ใช้ 150 ml จากฐานข้อมูลที่แปลงหน่วยแล้ว",
            "น้ำมันทั่วไปในต้นฉบับหมายถึงน้ำมันถั่วเหลือง และเก็บเป็นสองบรรทัดตามขั้นตอน: 1 ทัพพีสำหรับเจียวหอมกระเทียม กับ 1 ช้อนโต๊ะสำหรับผัดพริกแกง",
            "ไม่แปลงทัพพีเป็นช้อนหรือกรัมจนกว่าจะมีหลักฐานการตวงของทัพพีที่ใช้จริง",
            "ขั้นตอนสุดท้ายของต้นฉบับจบด้วยคำว่า ‘จากนั้นเบาไฟ’ จึงยังไม่เติมคำสั่งปิดไฟเอง",
            "ไม่รับป้าย batch 1300 กรัมเป็นผลผลิตสำเร็จ เพราะวัตถุดิบที่ชั่งรวมกัน 1430 กรัมก่อนรวมน้ำมัน และยังไม่มีการชั่งผลผลิตหลังปรุง",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-040 page-one formula, soybean-oil identity, weighed 150 g coconut milk, and seven-step method 2026-08-17",
        },
      },
    }),
    ...satayDipLines.map(([suffix, name, amountText, unitText]) => addLineRequest({
      proposalId: `rcp-040-${suffix}`,
      recipeId: "RCP-040",
      decision: satayDip,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-040:${suffix}`,
        name,
        amountText,
        unitText,
        decision: satayDip,
      }),
    })),
    ...satayDipMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-040-method-${index + 1}`,
      decision: satayDip,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-040",
        step: {
          stepId: `owner:RCP-040:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  const sataySetLines = [
    ["marinated-beef", "หมักเนื้อสะเต๊ะ", "RCP-037", "150", "กรัม", "แบ่งเป็นเนื้อสะเต๊ะ 10 ไม้"],
    ["satay-dip", "น้ำจิ้มสะเต๊ะ", "RCP-040", "70", "กรัม", ""],
    ["ajad", "อาจาด", "RCP-038", "1", "เสิร์ฟ", ""],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-041-primary-stage",
      decision: sataySet,
      sourceKind: "origin_component",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-041", stage: "service" },
    }),
    approvedRequest({
      proposalId: "rcp-041-owner-fields",
      decision: sataySet,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-041",
        patch: {
          yieldText: "1 ชุด (10 ไม้)",
          operationalNotes: [
            "หนึ่งชุดใช้หมักเนื้อสะเต๊ะ RCP-037 รวม 150 กรัม แบ่งเป็น 10 ไม้",
            "เสิร์ฟพร้อมน้ำจิ้มสะเต๊ะ RCP-040 จำนวน 70 กรัม และอาจาด RCP-038 จำนวน 1 เสิร์ฟ",
            "ปริมาณน้ำจิ้ม 70 กรัมเป็นปริมาณต่อชุดที่เจ้าของยืนยันโดยตรง ไม่ได้อนุมานจาก batch 1300 กรัมของ RCP-040",
            "อ้าง Recipe Master ทั้งสามรายการโดยตรง ไม่คัดลอกสูตรวัตถุดิบหรือวิธีทำซ้ำ",
            "ยังไม่สร้างขั้นตอนเสียบไม้หรือย่าง เพราะเจ้าของยังไม่ได้ยืนยันวิธีปฏิบัติ",
          ],
          methodDecisionNote: "Owner-confirmed RCP-041 set composition only; skewering and cooking method remain unconfirmed 2026-08-17",
        },
      },
    }),
    ...sataySetLines.map(([suffix, name, componentRecipeId, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `rcp-041-${suffix}`,
      recipeId: "RCP-041",
      decision: sataySet,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: `owner:RCP-041:${suffix}`,
        name,
        kind: "prepared_recipe",
        componentRecipeId,
        amountText,
        unitText,
        servingNote,
        decision: sataySet,
      }),
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-043-primary-stage",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_component",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-043", stage: "service" },
    }),
    approvedRequest({
      proposalId: "rcp-043-owner-fields",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-043",
        patch: {
          yieldText: "1 ชาม",
          operationalNotes: [
            "หนึ่งชามใช้ลิ้นวัวตุ๋นสุก 4 ชิ้น ชิ้นละประมาณ 20 กรัม รวมประมาณ 80 กรัมสุก",
            "ใช้ลูกชิ้นเนื้อ 3 ลูกและน้ำซุป RCP-002 จำนวน 250 ml",
            "ชุดเครื่องก๋วยเตี๋ยวมาตรฐานเป็นองค์ประกอบร่วมของตระกูลก๋วยเตี๋ยว ไม่คัดลอกค่ากรัมจาก Food Cost มาเป็นหน่วย SOP ของ RCP-043",
            "น้ำหนักลูกชิ้นรวม 37.5 กรัมในฐานข้อมูลเดิมยังเป็นหลักฐาน Food Cost เท่านั้น จนกว่าจะผูกสเปกลูกชิ้นต่อแพ็กหรือต่อลูก",
            "ยังไม่สร้างลำดับลวกเส้น อุ่นเนื้อ หรือประกอบชาม เพราะเจ้าของยังไม่ได้ยืนยันวิธีปฏิบัติ",
          ],
          methodDecisionNote: "Owner-confirmed RCP-043 per-bowl composition only; shared noodle-kit station measures and assembly method remain separate decisions 2026-08-17",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-043-braised-tongue",
      recipeId: "RCP-043",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_quantity",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-043:braised-tongue",
        name: "ลิ้นวัวตุ๋น (สุก)",
        amountText: "4",
        unitText: "ชิ้น",
        servingNote: "ชิ้นละประมาณ 20 กรัม",
        costBasisText: "รวมประมาณ 80 g สุก",
        decision: braisedTongueNoodleBowl,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-043-beef-balls",
      recipeId: "RCP-043",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_quantity",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-043:beef-balls",
        name: "ลูกชิ้นเนื้อ",
        amountText: "3",
        unitText: "ลูก",
        decision: braisedTongueNoodleBowl,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-043-soup",
      recipeId: "RCP-043",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-043:RCP-002",
        name: "น้ำซุปก๋วยเตี๋ยว V3",
        kind: "prepared_recipe",
        componentRecipeId: "RCP-002",
        amountText: "250",
        unitText: "ml",
        decision: braisedTongueNoodleBowl,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-043-standard-noodle-kit",
      recipeId: "RCP-043",
      decision: braisedTongueNoodleBowl,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-043:standard-noodle-kit",
        name: "ชุดเครื่องก๋วยเตี๋ยวมาตรฐาน",
        amountText: "1",
        unitText: "ชุด",
        servingNote: "องค์ประกอบร่วม; รอนิยามหน่วยหน้างานแยกจาก Food Cost",
        decision: braisedTongueNoodleBowl,
      }),
    }),
  );

  const eggFriedRiceLines = [
    ["cooked-rice", "ข้าวหอมมะลิหุงสุก", "180", "กรัม", "prepared_recipe", "candidate:prepared:ข้าวหอมมะลิหุงสุก", "", "cook"],
    ["egg", "ไข่ไก่", "1", "ฟอง", "ingredient", null, "", "cook"],
    ["oil", "น้ำมันพืช", "1", "ช้อนโต๊ะ", "ingredient", null, "", "cook"],
    ["blended-garlic", "กระเทียมปั่น", "1", "ช้อนชา", "ingredient", null, "", "cook"],
    ["fried-rice-powder", "ผงข้าวผัด", "1", "ช้อนโต๊ะ", "prepared_recipe", "RCP-016", "10 g", "cook"],
    ["amoy-soy", "ซีอิ๊วขาว Amoy", "1/2", "ช้อนชา", "ingredient", null, "", "cook"],
    ["spring-onion", "ต้นหอมซอย", "1", "ช้อนชา", "ingredient", null, "", "cook"],
    ["cucumber", "แตงกวา", "ยังไม่ยืนยัน", "", "ingredient", null, "", "service"],
    ["lime", "มะนาว", "ยังไม่ยืนยัน", "", "ingredient", null, "", "service"],
    ["chili-fish-sauce", "พริกน้ำปลา", "ยังไม่ยืนยัน", "", "prepared_recipe", "RCP-014", "", "service"],
  ] as const;
  requests.push(
    approvedRequest({
      proposalId: "rcp-049-primary-stage",
      decision: eggFriedRice,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-049", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-049-owner-fields",
      decision: eggFriedRice,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-049",
        patch: {
          yieldText: "1 จาน",
          operationalNotes: [
            "RCP-049 เป็นเจ้าของวิธีข้าวผัดพื้นฐาน; RCP-022 ข้าวผัดพิคานย่าอ้างวิธีร่วมนี้แล้วเพิ่มเฉพาะวิธีเตรียมและจัดวางพิคานย่า",
            "ผงข้าวผัด RCP-016 ใช้ 1 ช้อนโต๊ะที่สถานี และเก็บ 10 กรัมเป็นฐาน Food Cost",
            "ปิดไฟก่อนใส่ต้นหอมซอย 1 ช้อนชา แล้วคลุกด้วยความร้อนคงเหลือ",
            "แตงกวา มะนาว และพริกน้ำปลาได้รับการยืนยันเป็นเครื่องเคียงแล้ว แต่ปริมาณต่อจานยังไม่ยืนยัน",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-049 formula, shared fried-rice procedure ownership, and seven-step cook/service sequence 2026-08-17",
        },
      },
    }),
    ...eggFriedRiceLines.map(([
      suffix,
      name,
      amountText,
      unitText,
      kind,
      componentRecipeId,
      costBasisText,
      stage,
    ]) => addLineRequest({
      proposalId: `rcp-049-${suffix}`,
      recipeId: "RCP-049",
      decision: eggFriedRice,
      sourceKind: componentRecipeId === null ? "origin_quantity" : "origin_component",
      workStages: [stage],
      line: ownerLine({
        lineId: `owner:RCP-049:${suffix}`,
        name,
        amountText,
        unitText,
        kind,
        componentRecipeId,
        costBasisText,
        servingNote: suffix === "spring-onion"
          ? "ปิดไฟแล้วใส่และคลุกด้วยความร้อนคงเหลือ"
          : suffix === "chili-fish-sauce"
          ? "เดลิเวอรีแยกเสิร์ฟ; ปริมาณยังไม่ยืนยัน"
          : "",
        decision: eggFriedRice,
      }),
    })),
    ...eggFriedRiceMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-049-method-${index + 1}`,
      decision: eggFriedRice,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-049",
        step: {
          stepId: `owner:RCP-049:${index === 6 ? "service" : "cook"}:${index + 1}`,
          stage: index === 6 ? "service" : "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-056-primary-stage",
      decision: friedDriedBeef,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-056", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-056-owner-fields",
      decision: friedDriedBeef,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-056",
        patch: {
          yieldText: "1 จาน",
          operationalNotes: [
            "ใช้ RCP-008 เนื้อแดด (กับแกล้ม) 75 กรัมต่อจาน",
            "ทอดในกระทะปกติ ไม่ใช้หม้อทอด",
            "ใส่น้ำมันพืชพอทอดโดยไม่กำหนดปริมาณ; ไม่ใช้ค่า 30 ml ต่อจานจากฐานข้อมูลเดิม",
            "ยังไม่สร้างค่าปริมาณน้ำมันทดแทนเพื่อบังคับให้ Food Cost คำนวณได้",
          ],
          methodDecisionNote: "Owner-confirmed current RCP-056 pan-fry relationship and explicitly unmeasured cooking oil 2026-08-17",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-056-dried-beef-component",
      recipeId: "RCP-056",
      decision: friedDriedBeef,
      sourceKind: "origin_component",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-056:RCP-008",
        name: "เนื้อแดด (กับแกล้ม)",
        kind: "prepared_recipe",
        componentRecipeId: "RCP-008",
        amountText: "75",
        unitText: "กรัม",
        decision: friedDriedBeef,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-056-cooking-oil",
      recipeId: "RCP-056",
      decision: friedDriedBeef,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-056:cooking-oil",
        name: "น้ำมันพืช",
        amountText: "พอทอด",
        unitText: "",
        servingNote: "ไม่กำหนดปริมาณ",
        decision: friedDriedBeef,
      }),
    }),
    approvedRequest({
      proposalId: "rcp-056-method-1",
      decision: friedDriedBeef,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-056",
        step: {
          stepId: "owner:RCP-056:cook:1",
          stage: "cook",
          instruction: friedDriedBeefMethod[0]!,
          order: 1,
        },
      },
    }),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-057-primary-stage",
      decision: grilledMeatballSet,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-057", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-057-owner-fields",
      decision: grilledMeatballSet,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-057",
        patch: {
          yieldText: "1 ชุด (4 ไม้ × 3 ลูก)",
          operationalNotes: [
            "หนึ่งชุดมี 4 ไม้ ไม้ละ 3 ลูก รวม 12 ลูก",
            "ฐานข้อมูลเดิมระบุประมาณ 110 กรัมต่อ 12 ลูก แต่ยังไม่ยืนยันน้ำหนักจริงหรือ specification ต่อลูก จึงไม่ใช้เป็นหน่วย SOP",
            "บั้งลูกชิ้นก่อนนำขึ้นเตาย่างแก๊สทั่วไป",
            "แยกเสิร์ฟ RCP-024A น้ำจิ้มเกี๊ยว; ปริมาณยังไม่ยืนยัน",
            "ยังไม่กำหนดเวลา ความร้อน หรือเกณฑ์สีในการย่าง",
          ],
          methodDecisionNote: "Owner-confirmed RCP-057 portion, scoring, gas-grill equipment, and RCP-024A separate-dip identity; dip quantity and grill process controls remain unconfirmed 2026-08-17",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-057-meatballs",
      recipeId: "RCP-057",
      decision: grilledMeatballSet,
      sourceKind: "origin_quantity",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-057:meatballs",
        name: "ลูกชิ้นเนื้อ",
        amountText: "12",
        unitText: "ลูก",
        servingNote: "4 ไม้ ไม้ละ 3 ลูก",
        decision: grilledMeatballSet,
      }),
    }),
    addLineRequest({
      proposalId: "rcp-057-dumpling-dip-component",
      recipeId: "RCP-057",
      decision: grilledMeatballSet,
      sourceKind: "origin_component",
      workStages: ["service"],
      line: ownerLine({
        lineId: "owner:RCP-057:RCP-024A",
        name: "น้ำจิ้มเกี๊ยว",
        kind: "prepared_recipe",
        componentRecipeId: "RCP-024A",
        amountText: "ยังไม่ยืนยัน",
        unitText: "",
        servingNote: "แยกเสิร์ฟ",
        decision: grilledMeatballSet,
      }),
    }),
    ...grilledMeatballMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-057-method-${index + 1}`,
      decision: grilledMeatballSet,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-057",
        step: {
          stepId: `owner:RCP-057:cook:${index + 1}`,
          stage: "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-059-primary-stage",
      decision: omelet,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-059", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-059-owner-fields",
      decision: omelet,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-059",
        patch: {
          yieldText: "1 จาน",
          operationalNotes: [
            "น้ำมันพืชใช้พอทอดโดยไม่กำหนดปริมาณ; ไม่ใช้ค่า 30 ml ต่อจานจากฐานข้อมูลเดิมเป็นหน่วย SOP",
            "ยังไม่กำหนดเวลา ความร้อน หรือเกณฑ์ความสุกของไข่เจียว",
          ],
          methodDecisionNote: "Owner-confirmed RCP-059 ingredients, pan-fry method, and explicitly unmeasured cooking oil 2026-08-17",
        },
      },
    }),
    ...[
      ["egg", "ไข่ไก่ ARO เบอร์ 2", "1", "ฟอง", ""],
      ["fish-sauce", "น้ำปลาทิพรส", "0.5", "กรัม", ""],
      ["msg", "ผงชูรส", "0.5", "กรัม", ""],
      ["cooking-oil", "น้ำมันพืช", "พอทอด", "", "ไม่กำหนดปริมาณ"],
    ].map(([lineSuffix, name, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `rcp-059-${lineSuffix}`,
      recipeId: "RCP-059",
      decision: omelet,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: `owner:RCP-059:${lineSuffix}`,
        name,
        amountText,
        unitText,
        servingNote,
        decision: omelet,
      }),
    })),
    ...omeletMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-059-method-${index + 1}`,
      decision: omelet,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-059",
        step: {
          stepId: `owner:RCP-059:cook:${index + 1}`,
          stage: "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-062-owner-fields",
      decision: koreanSoyPickledEgg,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-062",
        patch: {
          yieldText: "1 ไข่แดงดอง",
          operationalNotes: [
            "สูตรปัจจุบันไม่ใส่เกลือ",
            "ใช้ไข่ไก่ออร์แกนิก 1 ฟองเป็นวัตถุดิบ แต่ใช้เฉพาะไข่แดง; การใช้หรือการจัดการไข่ขาวยังไม่ยืนยัน",
            "ยืนยันระยะเวลาดอง 30 นาทีแล้ว แต่อุณหภูมิและการจัดเก็บยังไม่ยืนยัน",
          ],
          methodDecisionNote: "Owner-confirmed RCP-062 yolk-only formula and 30-minute covered-pickling method; temperature and storage controls remain unconfirmed 2026-08-17",
        },
      },
    }),
    ...[
      ["organic-egg", "ไข่ไก่ออร์แกนิก SP-143", "1", "ฟอง", "ใช้เฉพาะไข่แดง; การจัดการไข่ขาวยังไม่ยืนยัน"],
      ["purefoods-pickling-sauce", "ซอสเกาหลีสำหรับดอง Purefoods", "20", "กรัม", ""],
    ].map(([lineSuffix, name, amountText, unitText, servingNote]) => addLineRequest({
      proposalId: `rcp-062-${lineSuffix}`,
      recipeId: "RCP-062",
      decision: koreanSoyPickledEgg,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:RCP-062:${lineSuffix}`,
        name,
        amountText,
        unitText,
        servingNote,
        decision: koreanSoyPickledEgg,
      }),
    })),
    ...pickledEggMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-062-method-${index + 1}`,
      decision: koreanSoyPickledEgg,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-062",
        step: {
          stepId: `owner:RCP-062:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-063-primary-stage",
      decision: onsenEgg,
      sourceKind: "origin_method",
      edit: { type: "recipe-primary-work-stage-update", recipeId: "RCP-063", stage: "cook" },
    }),
    approvedRequest({
      proposalId: "rcp-063-owner-fields",
      decision: onsenEgg,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-063",
        patch: {
          yieldText: "1 ฟอง",
          operationalNotes: [
            "ใช้เครื่องต้มไข่ Seagull เป็นตัวควบคุมกระบวนการสำหรับไข่ออนเซ็น",
            "รุ่นเครื่อง ปริมาณน้ำ ชื่อโปรแกรม อุณหภูมิ และเวลาไม่ระบุแยกจากกระบวนการของเครื่อง",
            "สูตรปัจจุบันไม่ใส่เกลือหรือเครื่องปรุงอื่น",
          ],
          methodDecisionNote: "Owner-confirmed RCP-063 one-egg formula and Seagull egg-cooker process; machine-specific controls remain intentionally unspecified 2026-08-17",
        },
      },
    }),
    addLineRequest({
      proposalId: "rcp-063-egg",
      recipeId: "RCP-063",
      decision: onsenEgg,
      sourceKind: "origin_quantity",
      workStages: ["cook"],
      line: ownerLine({
        lineId: "owner:RCP-063:egg",
        name: "ไข่ไก่ ARO เบอร์ 2",
        amountText: "1",
        unitText: "ฟอง",
        decision: onsenEgg,
      }),
    }),
    ...onsenEggMethod.map((instruction, index) => approvedRequest({
      proposalId: `rcp-063-method-${index + 1}`,
      decision: onsenEgg,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "RCP-063",
        step: {
          stepId: `owner:RCP-063:cook:${index + 1}`,
          stage: "cook",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "srcp-002-owner-fields",
      decision: dryNoodleSauce,
      sourceKind: "origin_quantity",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-002",
        patch: {
          operationalNotes: [
            "วัตถุดิบที่ยืนยันรวม 1,425 กรัม",
            "ไม่ใช้หัวกระดาษ batch 1,200 กรัมเป็นผลผลิต เพราะไม่มีหลักฐานการสูญเสียหรือผลผลิตหลังทำ",
            "เคี่ยวไฟอ่อนจนส่วนผสมละลาย ซอสเนียน และเริ่มมีฟองเล็ก ๆ รอบหม้อ จากนั้นเคี่ยวต่อ 2–3 นาที",
            "อย่าให้เดือดพล่านหรือเคี่ยวนานจนซอสข้นมาก",
            "ยังไม่กำหนดการพักเย็นหรือการจัดเก็บ",
          ],
          methodDecisionNote: "Owner-confirmed SRCP-002 nine-line formula and four-step gentle-simmer method; yield, cooling, and storage remain unconfirmed 2026-08-17",
        },
      },
    }),
    ...[
      ["unrefined-sugar", "น้ำตาลทรายไม่ขัดสี", "450"],
      ["aro-shoyu", "โชยุ (ARO)", "180"],
      ["heinz-oyster-sauce", "ซอสหอยนางรม (ไฮนซ์)", "200"],
      ["sweet-soy-sauce", "ซีอิ๊วหวาน", "100"],
      ["distilled-vinegar", "น้ำส้มสายชูกลั่น 5%", "120"],
      ["green-cap-seasoning", "ฝาเขียว (ภูเขาทอง)", "50"],
      ["noodle-seasoning", "รสดีก๋วยเตี๋ยวเข้มข้น", "10"],
      ["orange-label-dark-soy", "ซีอิ๊วดำ ฉลากส้ม", "300"],
      ["ajinomoto-msg", "ผงชูรส (อายิโนะโมะโต๊ะ)", "15"],
    ].map(([lineSuffix, name, amountText]) => addLineRequest({
      proposalId: `srcp-002-${lineSuffix}`,
      recipeId: "SRCP-002",
      decision: dryNoodleSauce,
      sourceKind: "origin_quantity",
      workStages: ["prep"],
      line: ownerLine({
        lineId: `owner:SRCP-002:${lineSuffix}`,
        name,
        amountText,
        unitText: "กรัม",
        decision: dryNoodleSauce,
      }),
    })),
    ...dryNoodleSauceMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-002-method-${index + 1}`,
      decision: dryNoodleSauce,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-002",
        step: {
          stepId: `owner:SRCP-002:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "srcp-017-primary-stage",
      decision: secondSeasoningSoupIntegration,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-primary-work-stage-update",
        recipeId: "SRCP-017",
        stage: "prep",
      },
    }),
    approvedRequest({
      proposalId: "srcp-017-owner-fields",
      decision: secondSeasoningSoupIntegration,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-017",
        patch: {
          yieldText: "ใช้ทั้งหมดกับน้ำซุป RCP-002 จำนวน 1 batch (ไม่มีผลผลิตแยก)",
          operationalNotes: [
            "ม้ามตุ๋น 50 กรัม ใบเตย 3 ใบ และข่า 2 แว่นต้องปั่นรวมกัน",
            "ชุดปรุงทั้งหมดใช้เทลงในหม้อน้ำซุป RCP-002 ไม่ใช่ซอสหรือผลผลิตแยก",
            "ยังไม่กำหนดจังหวะที่เท ระยะเวลาคน หรือจุดสิ้นสุดหลังใส่ชุดปรุง",
          ],
          methodDecisionNote: "Owner-confirmed SRCP-017 blend-and-pour relationship to RCP-002; exact timing and post-addition endpoint remain unconfirmed 2026-08-17",
        },
      },
    }),
    ...secondSeasoningMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-017-method-${index + 1}`,
      decision: secondSeasoningSoupIntegration,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-017",
        step: {
          stepId: `owner:SRCP-017:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "srcp-018-primary-stage",
      decision: chiliSaltPowder,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-primary-work-stage-update",
        recipeId: "SRCP-018",
        stage: "prep",
      },
    }),
    approvedRequest({
      proposalId: "srcp-018-owner-fields",
      decision: chiliSaltPowder,
      sourceKind: "origin_method",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-018",
        patch: {
          operationalNotes: [
            "วัตถุดิบที่ยืนยันรวม 330 กรัม",
            "คลุกส่วนผสมทั้ง 4 รายการให้สม่ำเสมอ แล้วเก็บในภาชนะปิดสนิทที่อุณหภูมิห้อง",
            "ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสมหรืออายุการเก็บ",
          ],
          methodDecisionNote: "Owner-confirmed SRCP-018 mixing and sealed room-temperature storage; final yield and shelf life remain unconfirmed 2026-08-17",
        },
      },
    }),
    ...chiliSaltPowderMethod.map((instruction, index) => approvedRequest({
      proposalId: `srcp-018-method-${index + 1}`,
      decision: chiliSaltPowder,
      sourceKind: "origin_method",
      edit: {
        type: "method-add",
        recipeId: "SRCP-018",
        step: {
          stepId: `owner:SRCP-018:prep:${index + 1}`,
          stage: "prep",
          instruction,
          order: index + 1,
        },
      },
    })),
  );

  requests.push(
    approvedRequest({
      proposalId: "srcp-005-fried-garlic-oil-output",
      decision: friedGarlicOilRelationship,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-005",
        patch: {
          operationalNotes: [
            "การเจียวกระเทียมรอบเดียวให้ผลผลิตร่วมสองรายการ: SRCP-005 กระเทียมเจียว และ SRCP-007 น้ำมันกระเทียมเจียว",
            "ห้ามคิดต้นทุนวัตถุดิบของรอบผลิตซ้ำให้ทั้งสองผลผลิต",
            "ยังไม่ยืนยันปริมาณกระเทียมเจียวและน้ำมันกระเทียมเจียวที่ได้ต่อรอบ",
            "สูตรปัจจุบันใช้น้ำมันปาล์ม 5000 ml; ครัวเรียกปริมาณนี้ว่า 1 แกลลอน",
            "สูตรดั้งเดิมระบุน้ำมันปาล์มขนาดธรรมดา 2 ขวด แต่ยังไม่ทราบปริมาตรต่อขวด จึงห้ามคำนวณอัตราขยาย batch",
          ],
        },
      },
    }),
    approvedRequest({
      proposalId: "srcp-007-fried-garlic-byproduct",
      decision: friedGarlicOilRelationship,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-007",
        patch: {
          operationalNotes: [
            "เป็นน้ำมันที่เหลือจากการทำ SRCP-005 กระเทียมเจียว ไม่ใช่น้ำมันจากกระเทียมกงฟี",
            "ไม่สร้าง BOM หรือวิธีผลิตซ้ำ; อ้างรอบผลิตเดียวกับ SRCP-005",
            "ห้ามคิดต้นทุนวัตถุดิบซ้ำให้ SRCP-005 และ SRCP-007",
            "ยังไม่ยืนยันปริมาณน้ำมันกระเทียมเจียวที่ได้ต่อรอบ",
          ],
          methodDecisionNote: "Owner-confirmed SRCP-007 as the co-product oil from SRCP-005; no duplicate BOM or method, and output quantity remains unconfirmed 2026-08-17",
        },
      },
    }),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-007-retire-legacy-spice-jar",
      decision: retiredLegacyPreparations,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "RCP-007",
        patch: {
          active: false,
          operationalNotes: [
            "สูตรกระปุกเครื่องเทศ 20 กรัมเลิกใช้และถูกแทนด้วย RCP-007B ชุดเครื่องเทศสำหรับซุป V3",
            "เก็บรหัส RCP-007 เพื่อ lineage เท่านั้น ห้ามพิมพ์เป็นสูตรใช้งานปัจจุบัน",
          ],
          methodDecisionNote: "Owner-confirmed RCP-007 as superseded by the current RCP-007B V3 spice bag 2026-08-17",
        },
      },
    }),
    approvedRequest({
      proposalId: "srcp-008-retire-mild-basil-sauce",
      decision: retiredLegacyPreparations,
      sourceKind: "origin_component",
      edit: {
        type: "recipe-update",
        recipeId: "SRCP-008",
        patch: {
          active: false,
          operationalNotes: [
            "ซอสกะเพราเผ็ดน้อยเลิกผลิตแล้ว",
            "เมนูเผ็ดน้อยใช้ SRCP-009 ซอสกะเพราเผ็ดปกติครึ่งหนึ่งของปริมาณสูตรปกติ",
            "เก็บรหัส SRCP-008 เพื่อ lineage เท่านั้น ห้ามผลิตหรือพิมพ์เป็นสูตรใช้งานปัจจุบัน",
          ],
          methodDecisionNote: "Owner-confirmed SRCP-008 as retired; mild basil mode uses half the normal SRCP-009 quantity 2026-08-17",
        },
      },
    }),
  );

  requests.push(
    approvedRequest({
      proposalId: "rcp-007b-resolve-missing-method",
      decision: soupSpiceBag,
      sourceKind: "origin_method",
      edit: {
        type: "blocker-resolve",
        recipeId: "RCP-007B",
        blockerCode: "missing_method",
        resolvedNote: "เจ้าของยืนยันวิธีเตรียมชุดเครื่องเทศ V3 จำนวน 9 ขั้นตอนแล้ว; เวลาและอุณหภูมิการคั่วรวมถึงอายุเก็บยังคงไม่ระบุ",
        resolvedAt: "2026-08-17T00:00:00.000Z",
        resolutionKind: "evidence_supplied",
      },
    }),
    approvedRequest({
      proposalId: "rcp-026-resolve-missing-method",
      decision: egg,
      sourceKind: "origin_method",
      edit: {
        type: "blocker-resolve",
        recipeId: "RCP-026",
        blockerCode: "missing_method",
        resolvedNote: "เจ้าของยืนยันวิธีทำไข่ข้น 4 ขั้นตอนแล้ว",
        resolvedAt: "2026-08-17T00:00:00.000Z",
        resolutionKind: "evidence_supplied",
      },
    }),
    approvedRequest({
      proposalId: "srcp-017-resolve-missing-method",
      decision: secondSeasoningSoupIntegration,
      sourceKind: "origin_method",
      edit: {
        type: "blocker-resolve",
        recipeId: "SRCP-017",
        blockerCode: "missing_method",
        resolvedNote: "เจ้าของยืนยันวิธีทำชุดปรุงรอบ 2 และการเททั้งหมดลงหม้อน้ำซุป RCP-002 แล้ว",
        resolvedAt: "2026-08-17T00:00:00.000Z",
        resolutionKind: "evidence_supplied",
      },
    }),
    approvedRequest({
      proposalId: "srcp-018-resolve-missing-method",
      decision: chiliSaltPowder,
      sourceKind: "origin_method",
      edit: {
        type: "blocker-resolve",
        recipeId: "SRCP-018",
        blockerCode: "missing_method",
        resolvedNote: "เจ้าของยืนยันขั้นตอนคลุกและการเก็บแล้ว; น้ำหนักผลผลิตและอายุเก็บยังไม่ยืนยัน",
        resolvedAt: "2026-08-17T00:00:00.000Z",
        resolutionKind: "evidence_supplied",
      },
    }),
    approvedRequest({
      proposalId: "srcp-018-narrow-unresolved-source-conflict",
      decision: chiliSaltPowder,
      sourceKind: "origin_yield",
      edit: {
        type: "blocker-message-update",
        recipeId: "SRCP-018",
        blockerCode: "unresolved_source_conflict",
        message: "ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสมและอายุการเก็บ",
      },
    }),
    approvedRequest({
      proposalId: "cooked-japanese-rice-narrow-missing-source",
      decision: cookedJapaneseRice,
      sourceKind: "origin_method",
      edit: {
        type: "blocker-message-update",
        recipeId: "candidate:prepared:ข้าวญี่ปุ่นหุงสุก",
        blockerCode: "missing_source",
        message: "ยังไม่ยืนยันโปรแกรมหม้อและน้ำหนักผลผลิตข้าวสุกต่อ batch; เวลา การพัก และการจัดเก็บได้รับการยืนยันแล้ว",
      },
    }),
  );

  const documentRecipeIds = document.recipes.map(({ recipeId }) => recipeId).sort((left, right) =>
    left.localeCompare(right, "en"));
  const taxonomyRecipeIds = new Set(recordRoleTaxonomy.recipeCodes);
  if (documentRecipeIds.some((recipeId) => !taxonomyRecipeIds.has(recipeId))) {
    fail("RECORD_ROLE_TAXONOMY_RECIPE_COVERAGE_DRIFT");
  }
  for (const recipe of document.recipes) {
    const configurationPatch = configurationPatches.get(recipe.recipeId);
    if (configurationPatch !== undefined &&
      (recipe.methodSteps.length > 0 || recipe.yieldText.trim() !== "")) {
      fail(`CONFIGURATION_OWNS_RECIPE_CONTENT:${recipe.recipeId}`);
    }
    requests.push(approvedRequest({
      proposalId: `record-role-${recipe.recipeId}`,
      decision: externalDecisionByRecipeId.get(recipe.recipeId) ?? recordRoleTaxonomy,
      sourceKind: "owner_policy",
      edit: {
        type: "recipe-update",
        recipeId: recipe.recipeId,
        patch: configurationPatch ?? {
          recordRole: "recipe_master",
          configKind: null,
          portionSpec: null,
          variantAxis: null,
          variantValue: "",
          components: [],
        },
      },
    }));
  }

  return requests;
}
