import { describe, expect, it } from "vitest";
import type { CookbookV6Document, CookbookV6IngredientLine, CookbookV6Recipe } from "../../domain/cookbookV6/types.ts";
import { buildV6MigrationProposal } from "./buildV6MigrationProposal.ts";
import { compileConfirmedOwnerDecisionRequests } from "./compileOwnerDecisionV6Requests.ts";
import { parseOwnerRecipeDecisionSet } from "./ownerRecipeDecisionSet.ts";

const artifacts = import.meta.glob("./owner-decisions/2026-08-15-origin-review-decisions.json", {
  eager: true,
  import: "default",
  query: "?raw",
});
const decisionArtifact = artifacts["./owner-decisions/2026-08-15-origin-review-decisions.json"];
if (typeof decisionArtifact !== "string") throw new Error("OWNER_DECISION_FIXTURE_REQUIRED");

function line(lineId: string, name: string, amountText: string, unitText: string): CookbookV6IngredientLine {
  return {
    lineId,
    name,
    kind: "ingredient",
    amountText,
    unitText,
    sourceDisplayText: unitText === "" ? amountText : `${amountText} ${unitText}`,
    ingredientId: null,
    ingredientSpecificationId: null,
    componentRecipeId: null,
    servingNote: "",
    costBasisText: "",
    decisionStatus: "pending",
    selectedSource: null,
    active: true,
  };
}

function recipe(recipeId: string, name: string, ingredients: CookbookV6IngredientLine[]): CookbookV6Recipe {
  return {
    recipeId,
    code: recipeId,
    name,
    kind: recipeId === "RCP-011" || recipeId === "RCP-064" ||
      recipeId.startsWith("RCP-017") || recipeId.startsWith("RCP-022")
      ? "sellable_menu"
      : "prepared_recipe",
    category: "test",
    active: true,
    reviewState: "waiting_for_owner",
    sourceLocators: [],
    yieldText: "",
    operationalNotes: [],
    methodDecisionNote: "",
    ingredients,
    methodSteps: [],
    blockers: [],
    workDocuments: {},
    parentRecipeIds: [],
    lineage: { source: "catalog", sourceRecipeId: null },
  };
}

function document(): CookbookV6Document {
  const rcp070 = recipe("RCP-070", "เนื้อตุ๋นคั่วพริกเกลือ", [
    line("rcp070:red-chili", "พริกแดงจินดา", "1", "ช้อนชา"),
    line("rcp070:spring-onion", "ต้นหอมซอย", "1", "ช้อนชา"),
    line("rcp070:pepper", "พริกไทยป่น", "1", "กรัม"),
    line("rcp070:garlic", "กระเทียมป่น", "1", "ช้อนชา"),
    line("rcp070:beef", "เนื้อตุ๋น", "75", "กรัม"),
    {
      ...line("rcp070:chili-salt", "ผงคั่วพริกเกลือ", "1", "ช้อนโต๊ะ"),
      kind: "prepared_recipe",
      componentRecipeId: "SRCP-018",
    },
  ]);
  rcp070.methodSteps = [1, 2, 3, 4].map((order) => ({
    stepId: `rcp070:cook:${order}`,
    stage: "cook",
    instruction: `ขั้นตอน ${order}`,
    order,
  }));
  rcp070.workDocuments = {
    cook: {
      stage: "cook",
      scalable: false,
      ingredientLineIds: rcp070.ingredients.map(({ lineId }) => lineId),
      stepIds: rcp070.methodSteps.map(({ stepId }) => stepId),
    },
  };
  const srcp019 = recipe("SRCP-019", "เนื้อตุ๋น (ราดข้าว)", [
    line("srcp019:beef", "เนื้อตุ๋น", "375", "กรัม"),
    {
      ...line("srcp019:broth", "น้ำซุปในหม้อหุงข้าว", "1000", "กรัม"),
      kind: "prepared_recipe",
      componentRecipeId: "RCP-002",
    },
    line("srcp019:water", "น้ำเปล่า", "1000", "กรัม"),
    line("srcp019:maggi", "แม็กกี้ Seasoning", "1", "ช้อนโต๊ะ"),
    line("srcp019:wine", "เหล้าจีน", "1", "ช้อนโต๊ะ"),
    line("srcp019:soy", "ซีอิ๊วขาว Amoy", "1", "ช้อนโต๊ะ"),
    line("srcp019:sugar", "น้ำตาลทรายไม่ขัดสี", "1", "ช้อนโต๊ะ"),
    line("srcp019:msg", "ผงชูรส", "1", "ช้อนโต๊ะ"),
    line("srcp019:tapioca", "แป้งมันฮ่องกง", "1 ช้อนโต๊ะพูนๆ", ""),
    line("srcp019:cornstarch", "แป้งข้าวโพด", "1 ช้อนโต๊ะพูนๆ", ""),
    line("srcp019:slurry-water", "น้ำสำหรับผสมแป้ง", "120", "ml"),
  ]);
  srcp019.methodSteps = [1, 2, 3, 4, 5].map((order) => ({
    stepId: `srcp019:prep:${order}`,
    stage: "prep",
    instruction: `ขั้นตอนเดิม ${order}`,
    order,
  }));
  srcp019.workDocuments = {
    prep: {
      stage: "prep",
      scalable: true,
      ingredientLineIds: srcp019.ingredients.map(({ lineId }) => lineId),
      stepIds: srcp019.methodSteps.map(({ stepId }) => stepId),
    },
  };
  const rcp071 = recipe("RCP-071", "ข้าวหน้าเนื้อตุ๋น", [
    {
      ...line("rcp071:beef", "เนื้อตุ๋น (ราดข้าว)", "75", "กรัม"),
      kind: "prepared_recipe",
      componentRecipeId: "SRCP-019",
    },
    {
      ...line("rcp071:rice", "ข้าวหอมมะลิหุงสุก", "180", "กรัม"),
      kind: "prepared_recipe",
      componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก",
    },
    {
      ...line("rcp071:seafood-sauce", "น้ำจิ้มซีฟู้ด", "30", "กรัม"),
      kind: "prepared_recipe",
      componentRecipeId: "SRCP-016",
    },
    line("rcp071:coriander", "ผักชีไทย", "3", "กรัม"),
  ]);
  rcp071.methodSteps = [1, 2].map((order) => ({
    stepId: `rcp071:service:${order}`,
    stage: "service",
    instruction: `ขั้นตอนเดิม ${order}`,
    order,
  }));
  rcp071.workDocuments = {
    service: {
      stage: "service",
      scalable: false,
      ingredientLineIds: rcp071.ingredients.map(({ lineId }) => lineId),
      stepIds: rcp071.methodSteps.map(({ stepId }) => stepId),
    },
  };
  const rcp009 = recipe("RCP-009", "เนื้อแดด (ข้าวขยำ)", [
    line("rcp009:beef", "สันนอก (ดิบ)", "1000", "กรัม"),
    line("rcp009:rosdee", "รสดีก๋วยเตี๋ยวเข้มข้น", "10", "กรัม"),
    line("rcp009:sugar", "น้ำตาลทรายไม่ขัดสี", "20", "กรัม"),
    line("rcp009:msg", "ผงชูรส (อายิโนะโมะโต๊ะ)", "20", "กรัม"),
    line("rcp009:oyster", "ซอสหอยนางรม (ไฮนซ์)", "80", "กรัม"),
    line("rcp009:salt", "เกลือสมุทร", "4", "กรัม"),
    line("rcp009:pepper", "พริกไทยดำเม็ด (ง่วนสูน)", "4", "กรัม"),
  ]);
  rcp009.methodSteps = [1, 2, 3].map((order) => ({
    stepId: `rcp009:prep:${order}`,
    stage: "prep",
    instruction: `ขั้นตอนเดิม ${order}`,
    order,
  }));
  const rcp015 = recipe("RCP-015", "ซอสอเนกประสงค์", [
    line("rcp015:oyster", "น้ำมันหอย", "แม่ครัว 500", "กรัม"),
    line("rcp015:sugar", "น้ำตาลทราย", "น้ำตาลทรายไม่ขัดสี 75", "กรัม"),
    line("rcp015:green-cap", "ซอสปรุงรสฝาเขียว", "38", "กรัม"),
    line("rcp015:knorr", "คนอร์ไก่ฮ่องกง", "60", "กรัม"),
    line("rcp015:white-pepper", "พริกไทยขาวป่น", "2.5", "กรัม"),
    line("rcp015:wine", "เหล้าจีน", "25", "กรัม"),
    line("rcp015:msg", "ผงชูรส", "50", "กรัม"),
  ]);
  rcp015.methodSteps = [1, 2, 3, 4, 5, 6, 7].map((order) => ({
    stepId: `rcp015:prep:${order}`,
    stage: "prep",
    instruction: `ขั้นตอนเดิม ${order}`,
    order,
  }));
  const cookedJapaneseRice = recipe("candidate:prepared:ข้าวญี่ปุ่นหุงสุก", "ข้าวญี่ปุ่นหุงสุก", [
    line("ข้าวญี่ปุ่นหุงสุก:ข้าวสารญี่ปุ่นดิบ", "ข้าวสารญี่ปุ่นดิบ", "1500", "ml"),
    line("ข้าวญี่ปุ่นหุงสุก:น้ำ", "น้ำ", "2100", "ml"),
    line("ข้าวญี่ปุ่นหุงสุก:น้ำมันรำข้าว", "น้ำมันรำข้าว", "1", "ช้อนโต๊ะ"),
  ]);
  cookedJapaneseRice.methodSteps = [
    "ซาวข้าวโดยเติมน้ำให้ท่วมข้าว แล้วเทน้ำซาวออก ทำซ้ำรวม 2 รอบ",
    "เติมน้ำตามปริมาณที่ระบุในสูตร ใส่น้ำมันรำข้าว 1 ช้อนโต๊ะ แล้วนำไปหุง",
  ].map((instruction, index) => ({
    stepId: `kitchen-v2-candidate-cooked-japanese-rice-draft-001:prep:${index + 1}`,
    stage: "prep",
    instruction,
    order: index + 1,
  }));
  cookedJapaneseRice.workDocuments = {
    prep: {
      stage: "prep",
      scalable: true,
      ingredientLineIds: cookedJapaneseRice.ingredients.map(({ lineId }) => lineId),
      stepIds: cookedJapaneseRice.methodSteps.map(({ stepId }) => stepId),
    },
  };
  cookedJapaneseRice.yieldText = "ข้าวหุงสุก 180 กรัม ต่อข้าวสารดิบ 72 กรัม";
  cookedJapaneseRice.blockers = [{
    code: "missing_source",
    message: "ยังขาดข้อมูล: โปรแกรมหม้อ เวลา การพักข้าว และผลผลิตข้าวสุกต่อแบตช์",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }];
  const srcp016 = recipe("SRCP-016", "น้ำจิ้มซีฟู๊ด", [
    line("น้ำจิ้มซีฟู๊ด:น้ำมะนาว ARO", "น้ำมะนาว ARO", "300", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:น้ำตาลทรายไม่ขัดสี", "น้ำตาลทรายไม่ขัดสี", "120", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:น้ำปลาทิพรส", "น้ำปลาทิพรส", "170", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:ผงชูรส", "ผงชูรส", "30", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:พริกแดงจินดา", "พริกแดงจินดา", "160", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:พริกเขียวจินดา", "พริกเขียวจินดา", "160", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:กระเทียมจีน", "กระเทียมจีน", "250", "กรัม"),
    line("น้ำจิ้มซีฟู๊ด:น้ำเปล่า", "น้ำเปล่า", "120", "กรัม"),
  ]);
  srcp016.methodSteps = [
    "นำพริกและกระเทียมไปปั่นรวมกันให้ละเอียด",
    "หลังจากนั้น เตรียมเครื่องปรุงส่วนผสมทุกอย่างมาผสมรวมกัน และคนให้น้ำตาลทรายไม่ขัดสีละลาย ยกเว้นน้ำเปล่า",
    "พอส่วนผสมทุกอย่างเข้ากัน นำน้ำพริกและกระเทียมที่ปั่นไว้มาเทผสมรวมกัน จากนั้นเติมน้ำต้มสุก 100 กรัม",
  ].map((instruction, index) => ({
    stepId: `kitchen-v2-158-draft-001:prep:${index + 1}`,
    stage: "prep",
    instruction,
    order: index + 1,
  }));
  srcp016.methodDecisionNote = "ต้องยืนยันน้ำเปล่าว่าใช้ 120 กรัมตามรายการ หรือ 100 กรัมตามขั้นตอน";
  const srcp017 = recipe("SRCP-017", "ชุดปรุงรอบ 2 สำหรับซุป V3", [
    line("srcp017:kikkoman", "ซอสถั่วเหลืองคิคโคแมน", "20", "ml"),
    {
      ...line("srcp017:secret-sauce", "ซอสลับสำหรับซุป V3", "150", "ml"),
      kind: "prepared_recipe",
      componentRecipeId: "SRCP-001V2",
    },
    line("srcp017:rock-sugar", "น้ำตาลกรวด", "100", "กรัม"),
    line("srcp017:rosdee-beef", "รสดี ผงปรุงรสเนื้อ", "70", "กรัม"),
    line("srcp017:salt", "เกลือ", "5", "กรัม"),
    line("srcp017:spleen", "ม้ามตุ๋น", "50", "กรัม"),
    line("srcp017:pandan", "ใบเตย", "3", "ใบ"),
    line("srcp017:galangal", "ข่า", "2", "แว่น"),
  ]);
  srcp017.parentRecipeIds = ["RCP-002"];
  srcp017.blockers = [{
    code: "missing_method",
    message: "ลำดับวิธีทำชุดปรุงรอบ 2 เว้นว่างไว้รอเจ้าของเติมภายหลัง",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }];
  const rcp020 = recipe("RCP-020", "น้ำยำ", [
    line("น้ำยำ:น้ำตาลทรายไม่ขัดสี", "น้ำตาลทรายไม่ขัดสี", "100", "กรัม"),
    line("น้ำยำ:น้ำปลาทิพรส", "น้ำปลาทิพรส", "100", "กรัม"),
    line("น้ำยำ:น้ำตาลมะพร้าว", "น้ำตาลมะพร้าว", "55", "กรัม"),
    line("น้ำยำ:น้ำเปล่า", "น้ำเปล่า", "250", "กรัม"),
  ]);
  rcp020.methodSteps = [
    "ใส่น้ำปลาลงหม้อ ตั้งไฟกลาง รอให้เริ่มเดือดปุด ๆ มีกลิ่นหอม",
    "เบาไฟ ใส่น้ำตาล และน้ำเปล่า คนให้น้ำตาลละลาย",
    "เร่งไฟกลาง ให้เดือด · เบาไฟ เคี่ยวต่ออีก 5 นาที",
    "หมายเหตุ: ครัวเขียนมาเอง (ลายมือหน้า 21 · 2026-08-02) · หัวเรื่องครัวกำกับว่า \"(ข้าวขยำเนื้อ)\"",
  ].map((instruction, index) => ({
    stepId: `kitchen-v2-16-draft-001:prep:${index + 1}`,
    stage: "prep",
    instruction,
    order: index + 1,
  }));
  const rcp021 = recipe("RCP-021", "ข้าวขยำเนื้อแดดเดียว", [
    { ...line("ข้าวขยำเนื้อแดดเดียว:เนื้อแดดเดียว", "เนื้อแดดเดียว", "75", "กรัม"), kind: "prepared_recipe", componentRecipeId: "RCP-009" },
    { ...line("ข้าวขยำเนื้อแดดเดียว:ข้าวหอมมะลิ", "ข้าวหอมมะลิหุงสุก", "180", "กรัม"), kind: "prepared_recipe", componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก" },
    line("ข้าวขยำเนื้อแดดเดียว:หอมอินเดีย", "หอมอินเดีย", "10", "กรัม"),
    line("ข้าวขยำเนื้อแดดเดียว:พริกแดงจินดา", "พริกแดงจินดา", "8", "กรัม"),
    line("ข้าวขยำเนื้อแดดเดียว:ผักชีไทย", "ผักชีไทย", "5", "กรัม"),
    line("ข้าวขยำเนื้อแดดเดียว:กระเทียมกรอบ", "กระเทียมกรอบ", "1", "ช้อนโต๊ะ"),
    line("ข้าวขยำเนื้อแดดเดียว:น้ำมะนาวสด", "น้ำมะนาวสด", "1", "ช้อนชา"),
    line("ข้าวขยำเนื้อแดดเดียว:ผงชูรส", "ผงชูรส", "ปลายช้อน", ""),
    { ...line("ข้าวขยำเนื้อแดดเดียว:น้ำยำ", "น้ำยำ", "1", "ช้อนโต๊ะ"), kind: "prepared_recipe", componentRecipeId: "RCP-020" },
  ]);
  rcp021.methodSteps = [
    ["cook", "ก่อนแพ็ค ตัดเนื้อให้เป็นชิ้นพอดีคำ ความยาวประมาณ 1.5 นิ้ว"],
    ["cook", "ทอดเนื้อแดดเดียว แล้วพักไว้"],
    ["service", "ตักข้าวใส่กล่อง นำผักต่างๆ จัดวางไว้รอบๆ กล่อง แล้วโปะเนื้อที่เตรียมไว้ลงไป ยกเว้นกระเทียมกรอบ"],
    ["service", "จากนั้นตักน้ำยำ 1 ช้อนโต๊ะ ใส่ถ้วยสแตนเลสอันเล็ก ใส่น้ำมะนาว 1 ช้อนชา ผงชูรสปลายช้อน"],
    ["service", "คนให้ละลายและเข้ากัน จากนั้นส่งให้คนหน้าบ้านเทใส่ถ้วยน้ำจิ้มพร้อมเสิร์ฟ"],
    ["service", "นำกระเทียมกรอบใส่ถุงซิปแยกให้ลูกค้า"],
    ["service", "(หมายเหตุ: น้ำยำ base ต่อ batch = น้ำตาลทราย 100g · น้ำปลา 100g · น้ำเปล่า 250g · น้ำตาลมะพร้าว 55g)"],
  ].map(([stage, instruction], index) => ({
    stepId: index < 2
      ? `kitchen-v2-37-draft-001:cook:${index + 1}`
      : `kitchen-v2-37-draft-001:service:${index - 1}`,
    stage: stage as "cook" | "service",
    instruction,
    order: index < 2 ? index + 1 : index - 1,
  }));
  const rcp007b = recipe(
    "RCP-007B",
    "ชุดเครื่องเทศสำหรับซุป V3",
    ["อบเชย", "โป๊ยกั๊ก", "พริกไทยดำ", "กระเทียมจีน", "รากผักชี", "ข่าเหลือง", "ซวงเจีย", "ลูกเฉาก๋วย", "ฮ่วยซัว", "เก๋ากี้", "หญ้าหอม"]
      .map((name, index) => line(`rcp007b:${index + 1}`, name, "1", "กรัม")),
  );
  rcp007b.blockers = [{
    code: "missing_method",
    message: "ยังไม่มีวิธีเตรียมชุดเครื่องเทศ V3",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }];
  const rcp026 = recipe("RCP-026", "ไข่ข้น", [
    line("ไข่ข้น:ไข่ไก่", "ไข่ไก่", "2", "ฟอง"),
    line("ไข่ข้น:รสดีก๋วยเตี๋ยวเข้มข้น", "รสดีก๋วยเตี๋ยวเข้มข้น", "ครึ่งช้อนชา (2.5g)", ""),
  ]);
  rcp026.blockers = [{
    code: "missing_method",
    message: "ยังไม่มีวิธีทำไข่ข้นที่เจ้าของหรือครัวยืนยัน",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }];
  const srcp018 = recipe("SRCP-018", "ผงคั่วพริกเกลือ", [
    line("srcp018:sugar", "น้ำตาลทรายไม่ขัดสี", "90", "กรัม"),
    line("srcp018:rosdee", "รสดีเนื้อ", "120", "กรัม"),
    line("srcp018:msg", "ผงชูรส", "90", "กรัม"),
    line("srcp018:salt", "เกลือ", "30", "กรัม"),
  ]);
  srcp018.parentRecipeIds = ["RCP-070"];
  srcp018.blockers = [{
    code: "unresolved_source_conflict",
    message: "ขั้นตอนการผสม การเก็บ และผลผลิตสุดท้าย",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }, {
    code: "missing_method",
    message: "มีสัดส่วนผสมครบ แต่ยังไม่มีขั้นตอนคลุก/เก็บ/ผลผลิต จึงพิมพ์ได้เฉพาะฉบับร่าง",
    resolved: false,
    resolvedNote: "",
    resolvedAt: "",
  }];
  return {
    schemaVersion: "6.0.0",
    generatedAt: "2026-08-15T00:00:00.000Z",
    derivedFrom: { v5Path: "v5.json", v5Sha256: "a".repeat(64), catalogSha256: "b".repeat(64) },
    recipes: [
      recipe("RCP-003", "เนื้อสดหมักนุ่ม", []),
      recipe("RCP-007", "กระปุกเครื่องเทศ [20g]", []),
      rcp007b,
      recipe("RCP-008", "เนื้อแดด (กับแกล้ม)", []),
      rcp009,
      recipe("RCP-011", "ข้าวเนื้อสับคั่วน้ำปลาไข่ข้น", []),
      rcp026,
      recipe("SRCP-020", "เครื่องปรุงข้าวเนื้อสับคั่วน้ำปลา (30 เสิร์ฟ)", []),
      recipe("RCP-029", "น้ำสต๊อกเนื้อ (Beef Stock)", []),
      recipe("RCP-027", "ข้าวน้ำตกเสือแซ่บ", []),
      rcp020,
      rcp021,
      recipe("RCP-024A", "น้ำจิ้มเกี๊ยว", []),
      recipe("RCP-025", "ซุปไข่สดชื่น", []),
      recipe("RCP-030", "น้ำเก็กฮวย", []),
      recipe("RCP-031", "น้ำกระเจี๊ยบ", []),
      recipe("RCP-032", "น้ำตะไคร้", []),
      recipe("RCP-033", "น้ำมะตูม", []),
      recipe("RCP-034", "เครื่องปรุงสามชั้นตุ๋นแยก", []),
      recipe("RCP-018", "เนื้อตุ๋นรวนกระเทียม", []),
      recipe("SRCP-004", "พริกน้ำส้ม", []),
      recipe("SRCP-005", "กระเทียมเจียว", []),
      recipe("SRCP-006", "พริกผัด", []),
      recipe("SRCP-007", "น้ำมันกระเทียมเจียว", []),
      recipe("SRCP-008", "ซอสกะเพรา (เผ็ดน้อย)", []),
      rcp015,
      recipe("RCP-016", "ผงข้าวผัด", []),
      recipe("RCP-017A", "กะเพราเนื้อบด", []),
      recipe("RCP-017B", "กะเพราเนื้อสดหมักนุ่ม", []),
      recipe("RCP-017C", "กะเพราสามชั้นตุ๋น", []),
      recipe("RCP-017D", "กะเพราน่องลายตุ๋น", []),
      recipe("RCP-017E", "กะเพราเสือร้องไห้ออสเตรเลีย", []),
      recipe("RCP-019", "กิวด้ง (ข้าวหน้าเนื้อ)", []),
      recipe("RCP-022", "ข้าวผัดเนื้อพิคานย่า", []),
      recipe("RCP-022-M", "ข้าวผัดเนื้อพิคานย่า (ออส) [GLASS]", []),
      recipe("RCP-014", "พริกน้ำปลา", []),
      rcp070,
      srcp018,
      srcp019,
      rcp071,
      recipe("RCP-002", "น้ำซุป", []),
      recipe("SRCP-001V2", "ซอสลับ (v2)", []),
      srcp017,
      recipe("candidate:prepared:ข้าวหอมมะลิหุงสุก", "ข้าวหอมมะลิหุงสุก", []),
      cookedJapaneseRice,
      srcp016,
      recipe("SRCP-009", "ซอสกะเพรา (เผ็ดปกติ)", []),
      recipe("RCP-035", "เนื้อแม็กกี้ (หมัก)", []),
      recipe("RCP-037", "หมักเนื้อสะเต๊ะ", []),
      recipe("RCP-038", "อาจาด", []),
      recipe("RCP-039", "ข้าวเนื้อแม็กกี้ไข่ดาว", []),
      recipe("RCP-040", "น้ำจิ้มสะเต๊ะ", []),
      recipe("RCP-041", "เนื้อสะเต๊ะ 1 set (10 ไม้)", []),
      recipe("RCP-043", "ก๋วยเตี๋ยวลิ้นวัวตุ๋น", []),
      recipe("RCP-049", "ข้าวผัดไข่", []),
      recipe("RCP-056", "เนื้อแดดเดียวทอด", []),
      recipe("RCP-057", "ลูกชิ้นปิ้งในตำนาน", []),
      recipe("RCP-059", "ไข่เจียว", []),
      recipe("RCP-062", "ไข่ดองซีอิ๊วเกาหลี", []),
      recipe("RCP-063", "ไข่ออนเซ็น", []),
      recipe("RCP-064", "เซ็ตเนื้อสะเต๊ะ", []),
      recipe("SRCP-002", "น้ำซอสก๋วยเตี๋ยวแห้ง", []),
      recipe("SRCP-021", "ซอสข้าวเนื้อแม็กกี้ (30 เสิร์ฟ)", []),
    ],
  };
}

describe("compileConfirmedOwnerDecisionRequests", () => {
  it("compiles the confirmed menu and soft-egg decisions without mutating the baseline", async () => {
    const current = document();
    const before = JSON.stringify(current);
    const requests = compileConfirmedOwnerDecisionRequests({
      document: current,
      decisionSet: parseOwnerRecipeDecisionSet(JSON.parse(decisionArtifact)),
    });
    const proposal = await buildV6MigrationProposal({ document: current, requests });
    const rcp003 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-003")!;
    const rcp008 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-008")!;
    const rcp009 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-009")!;
    const rcp014 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-014")!;
    const rcp015 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-015")!;
    const rcp016 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-016")!;
    const rcp020 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-020")!;
    const rcp021 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-021")!;
    const rcp024a = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-024A")!;
    const rcp025 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-025")!;
    const rcp030 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-030")!;
    const rcp031 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-031")!;
    const rcp032 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-032")!;
    const rcp033 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-033")!;
    const rcp034 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-034")!;
    const rcp037 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-037")!;
    const rcp038 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-038")!;
    const rcp040 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-040")!;
    const rcp041 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-041")!;
    const rcp043 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-043")!;
    const rcp049 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-049")!;
    const rcp056 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-056")!;
    const rcp057 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-057")!;
    const rcp059 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-059")!;
    const rcp062 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-062")!;
    const rcp063 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-063")!;
    const srcp002 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-002")!;
    const srcp017 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-017")!;
    const srcp018 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-018")!;
    const srcp016 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-016")!;
    const rcp007b = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-007B")!;
    const rcp007 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-007")!;
    const srcp004 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-004")!;
    const srcp005 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-005")!;
    const srcp006 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-006")!;
    const srcp007 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-007")!;
    const srcp008 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-008")!;
    const rcp011 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-011")!;
    const rcp026 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-026")!;
    const rcp022m = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-022-M")!;
    const rcp064 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-064")!;

    expect(JSON.stringify(current)).toBe(before);
    expect(proposal.appliedChanges).toHaveLength(640);
    expect(proposal.unresolved).toEqual([]);
    expect(rcp003).toMatchObject({
      recordRole: "recipe_master",
      configKind: null,
      portionSpec: null,
      variantAxis: null,
      variantValue: "",
      components: [],
    });
    expect(rcp022m).toMatchObject({
      recordRole: "menu_config",
      configKind: null,
      portionSpec: null,
      variantAxis: null,
      variantValue: "",
      components: [],
      parentRecipeIds: [],
    });
    expect(rcp064).toMatchObject({
      recordRole: "menu_config",
      configKind: null,
      portionSpec: null,
      variantAxis: null,
      variantValue: "",
      components: [],
      parentRecipeIds: [],
    });
    expect(srcp017.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["ซอสถั่วเหลืองคิคโคแมน", "20", "ml", null],
      ["ซอสลับสำหรับซุป V3", "150", "ml", "SRCP-001V2"],
      ["น้ำตาลกรวด", "100", "กรัม", null],
      ["รสดี ผงปรุงรสเนื้อ", "70", "กรัม", null],
      ["เกลือ", "5", "กรัม", null],
      ["ม้ามตุ๋น", "50", "กรัม", null],
      ["ใบเตย", "3", "ใบ", null],
      ["ข่า", "2", "แว่น", null],
    ]);
    expect(srcp017.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["prep", "ปั่นม้ามตุ๋น 50 กรัม ใบเตย 3 ใบ และข่า 2 แว่นรวมกัน"],
      ["prep", "เทส่วนผสมที่ปั่นแล้ว พร้อมซอสถั่วเหลืองคิคโคแมน 20 ml ซอสลับสำหรับซุป V3 150 ml น้ำตาลกรวด 100 กรัม รสดี ผงปรุงรสเนื้อ 70 กรัม และเกลือ 5 กรัม ลงในหม้อน้ำซุป RCP-002"],
    ]);
    expect(srcp017.operationalNotes).toContain(
      "ชุดปรุงทั้งหมดใช้เทลงในหม้อน้ำซุป RCP-002 ไม่ใช่ซอสหรือผลผลิตแยก",
    );
    expect(srcp017.yieldText).toBe("ใช้ทั้งหมดกับน้ำซุป RCP-002 จำนวน 1 batch (ไม่มีผลผลิตแยก)");
    expect(srcp018.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["น้ำตาลทรายไม่ขัดสี", "90", "กรัม"],
      ["รสดีเนื้อ", "120", "กรัม"],
      ["ผงชูรส", "90", "กรัม"],
      ["เกลือ", "30", "กรัม"],
    ]);
    expect(srcp018.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["prep", "ชั่งน้ำตาลทรายไม่ขัดสี 90 กรัม รสดีเนื้อ 120 กรัม ผงชูรส 90 กรัม และเกลือ 30 กรัม แล้วคลุกให้เข้ากันสม่ำเสมอ"],
      ["prep", "ใส่ผงคั่วพริกเกลือลงในภาชนะปิดสนิท แล้วเก็บที่อุณหภูมิห้อง"],
    ]);
    expect(srcp018.operationalNotes).toContain("ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสมหรืออายุการเก็บ");
    expect(srcp018.yieldText).toBe("");
    expect(rcp007b.blockers.find(({ code }) => code === "missing_method")).toMatchObject({
      resolved: true,
      resolvedNote: "เจ้าของยืนยันวิธีเตรียมชุดเครื่องเทศ V3 จำนวน 9 ขั้นตอนแล้ว; เวลาและอุณหภูมิการคั่วรวมถึงอายุเก็บยังคงไม่ระบุ",
      resolutionKind: "evidence_supplied",
    });
    expect(rcp026.blockers.find(({ code }) => code === "missing_method")).toMatchObject({
      resolved: true,
      resolvedNote: "เจ้าของยืนยันวิธีทำไข่ข้น 4 ขั้นตอนแล้ว",
      resolutionKind: "evidence_supplied",
    });
    expect(srcp017.blockers.find(({ code }) => code === "missing_method")).toMatchObject({
      resolved: true,
      resolvedNote: "เจ้าของยืนยันวิธีทำชุดปรุงรอบ 2 และการเททั้งหมดลงหม้อน้ำซุป RCP-002 แล้ว",
      resolutionKind: "evidence_supplied",
    });
    expect(srcp018.blockers.find(({ code }) => code === "missing_method")).toMatchObject({
      resolved: true,
      resolvedNote: "เจ้าของยืนยันขั้นตอนคลุกและการเก็บแล้ว; น้ำหนักผลผลิตและอายุเก็บยังไม่ยืนยัน",
      resolutionKind: "evidence_supplied",
    });
    expect(srcp018.blockers.find(({ code }) => code === "unresolved_source_conflict")?.resolved).toBe(false);
    expect(srcp018.blockers.find(({ code }) => code === "unresolved_source_conflict")?.message).toBe(
      "ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสมและอายุการเก็บ",
    );
    expect(srcp016.methodDecisionNote).toBe(
      "Owner-confirmed water quantity 120 g; the 100 g instruction text is superseded 2026-08-16",
    );
    expect(srcp016.methodSteps.at(-1)?.instruction).toBe(
      "พอส่วนผสมทุกอย่างเข้ากัน นำน้ำพริกและกระเทียมที่ปั่นไว้มาเทผสมรวมกัน จากนั้นเติมน้ำต้มสุก 120 กรัม",
    );
    expect(rcp007b.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["prep", "สับข่าเหลืองหยาบ แล้วโขลกหยาบ"],
      ["prep", "คั่วข่าเหลืองที่โขลกแล้วจนแห้ง"],
      ["prep", "บุบอบเชยพอหยาบ แล้วคั่วจนหอมโดยไม่ให้ไหม้"],
      ["prep", "คั่วโป๊ยกั๊กจนหอม"],
      ["prep", "คั่วพริกไทยดำเม็ด"],
      ["prep", "โขลกกระเทียมจีนหยาบ"],
      ["prep", "โขลกรากผักชีทั้งรากหยาบ"],
      ["prep", "ใส่กระเทียมจีน รากผักชี เครื่องเทศที่คั่วไว้ทั้ง 4 ชนิด และเครื่องเทศอื่นทั้งหมดตามสูตรลงในถุงผ้าสำหรับต้ม แล้วมัดปากถุงให้แน่น"],
      ["prep", "แบ่งใช้ 1 ถุงต่อหม้อเบอร์ 50; สามารถทำเป็นถุงไว้และเก็บในช่องแช่แข็งได้"],
    ]);
    expect(rcp007b.methodDecisionNote).toContain("roast time/temperature and frozen shelf life remain unspecified");
    expect(srcp004.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "คั่วพริกจินดาแดง พริกจินดาเขียว และกระเทียมทั้งเปลือกจนหอม",
      "ใส่รากผักชี พริก และกระเทียมที่คั่วไว้ลงในเครื่องปั่น",
      "ปั่นส่วนผสมจนละเอียด",
      "ตักใส่โถ แล้วเติมน้ำส้มสายชูให้ท่วมส่วนผสม",
      "ปิดฝาและดองไว้ 5 วันก่อนนำมารับประทานหรือใช้งาน",
    ]);
    expect(srcp004.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["พริกแดงจินดา", "500", "กรัม", null],
      ["พริกเขียวจินดา", "500", "กรัม", null],
      ["กระเทียมทั้งเปลือก", "200", "กรัม", null],
      ["รากผักชี", "50", "กรัม", null],
      ["น้ำส้มสายชู", "5", "ลิตร", null],
    ]);
    expect(srcp004.operationalNotes).toContain(
      "สูตรดั้งเดิมใช้น้ำส้มสายชูรวม 10 ลิตรโดยใส่ 2 รอบ แต่ยังไม่ยืนยันจังหวะรอบที่สอง",
    );
    expect(srcp005.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ปั่นกระเทียมจีนทั้งเปลือก",
      "ตั้งน้ำมันปาล์มให้ร้อน",
      "เมื่อน้ำมันร้อน ใส่กระเทียมแล้วคนตลอดเวลา",
      "เมื่อกระเทียมเหลืองและลอยตัวขึ้น ใช้กระชอนตักออกแล้วพักให้สะเด็ดน้ำมัน",
    ]);
    expect(srcp005.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["กระเทียมจีนทั้งเปลือก", "5", "กิโลกรัม"],
      ["น้ำมันปาล์ม", "5000", "ml"],
    ]);
    expect(srcp005.operationalNotes).toContain(
      "การเจียวกระเทียมรอบเดียวให้ผลผลิตร่วมสองรายการ: SRCP-005 กระเทียมเจียว และ SRCP-007 น้ำมันกระเทียมเจียว",
    );
    expect(srcp007.ingredients).toEqual([]);
    expect(srcp007.methodSteps).toEqual([]);
    expect(srcp007.operationalNotes).toEqual([
      "เป็นน้ำมันที่เหลือจากการทำ SRCP-005 กระเทียมเจียว ไม่ใช่น้ำมันจากกระเทียมกงฟี",
      "ไม่สร้าง BOM หรือวิธีผลิตซ้ำ; อ้างรอบผลิตเดียวกับ SRCP-005",
      "ห้ามคิดต้นทุนวัตถุดิบซ้ำให้ SRCP-005 และ SRCP-007",
      "ยังไม่ยืนยันปริมาณน้ำมันกระเทียมเจียวที่ได้ต่อรอบ",
    ]);
    expect(rcp007.active).toBe(false);
    expect(rcp007.operationalNotes).toContain(
      "สูตรกระปุกเครื่องเทศ 20 กรัมเลิกใช้และถูกแทนด้วย RCP-007B ชุดเครื่องเทศสำหรับซุป V3",
    );
    expect(srcp008.active).toBe(false);
    expect(srcp008.operationalNotes).toContain(
      "เมนูเผ็ดน้อยใช้ SRCP-009 ซอสกะเพราเผ็ดปกติครึ่งหนึ่งของปริมาณสูตรปกติ",
    );
    expect(srcp006.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["หอมแดงปอกเปลือก", "200", "กรัม", null],
      ["กระเทียมจีนปอกเปลือก", "200", "กรัม", null],
      ["กะปิ", "30", "กรัม", null],
      ["น้ำมะขามเปียก", "200", "กรัม", null],
      ["น้ำมันกระเทียมเจียว", "300", "กรัม", "SRCP-007"],
      ["พริกป่น", "1", "กิโลกรัม", null],
    ]);
    expect(srcp006.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ทำพริกผัดต่อทันทีหลังทำกระเทียมเจียว ขณะที่น้ำมันกระเทียมเจียวยังร้อน",
      "ใส่น้ำมันกระเทียมเจียว 300 กรัมลงในกระทะ",
      "ใส่กระเทียมจีนปอกเปลือกและหอมแดงปอกเปลือกลงในกระทะ",
      "ละลายกะปิในน้ำมะขามเปียก",
      "เทส่วนผสมกะปิและน้ำมะขามเปียกลงในกระทะ แล้วตุ๋นกระเทียมกับหอมแดงจนนิ่ม",
      "ตักส่วนผสมทั้งหมดใส่เครื่องปั่นโดยไม่นำน้ำมันไปปั่น แล้วปั่นจนละเอียด",
      "เทพริกป่นลงในกระทะที่มีน้ำมัน เทส่วนผสมที่ปั่นแล้วกลับลงไป และคลุกเคล้าให้เข้ากัน",
      "ถ้าส่วนผสมแห้งเกินไป ให้เติมน้ำมันกระเทียมเจียวเพิ่มตามความเหมาะสม โดยยังไม่กำหนดปริมาณ",
    ]);
    expect(rcp003.yieldText).toBe("");
    expect(rcp003.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["เนื้อสะโพกก้อน (ดิบ)", "1000", "กรัม"],
      ["โชยุ (ARO)", "40", "ml"],
      ["ซอสหอยนางรม (ไฮนซ์)", "40", "กรัม"],
      ["น้ำตาลทรายไม่ขัดสี", "8", "กรัม"],
      ["ผงเบนลี่", "1", "ซอง"],
      ["น้ำมันปาล์ม", "40", "กรัม"],
      ["น้ำแข็ง", "60", "ml"],
    ]);
    expect(rcp003.ingredients.at(-1)?.servingNote).toBe("ถ้าไม่มีใช้น้ำเย็น 60 ml");
    expect(rcp003.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["prep", "คลี่เนื้อสะโพกที่หั่นแล้วไม่ให้ชิ้นเนื้อติดกัน"],
      ["prep", "ใส่โชยุ ซอสหอยนางรม น้ำตาลทรายไม่ขัดสี ผงเบนลี่ น้ำมันปาล์ม และน้ำแข็ง หากไม่มีน้ำแข็งให้ใช้น้ำเย็นแทน"],
      ["prep", "ขยำจนเครื่องปรุงซึมเข้าเนื้อและเนื้อมีลักษณะเนียนนุ่ม"],
      ["prep", "บรรจุถุงละ 1 กิโลกรัม แล้วเก็บรักษาความเย็น"],
    ]);
    expect(rcp008.yieldText).toBe("");
    expect(rcp009.yieldText).toBe("");
    expect(rcp008.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["สันนอก (ดิบ)", "1000", "กรัม"],
      ["รสดีก๋วยเตี๋ยวเข้มข้น", "10", "กรัม"],
      ["น้ำตาลทรายไม่ขัดสี", "20", "กรัม"],
      ["ผงชูรส (อายิโนะโมะโต๊ะ)", "20", "กรัม"],
      ["ซอสหอยนางรม (ไฮนซ์)", "80", "กรัม"],
      ["เกลือสมุทร", "2", "กรัม"],
      ["พริกไทยดำเม็ด (ง่วนสูน)", "4", "กรัม"],
    ]);
    expect(rcp009.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["สันนอก (ดิบ)", "1000", "กรัม"],
      ["รสดีก๋วยเตี๋ยวเข้มข้น", "10", "กรัม"],
      ["น้ำตาลทรายไม่ขัดสี", "20", "กรัม"],
      ["ผงชูรส (อายิโนะโมะโต๊ะ)", "20", "กรัม"],
      ["ซอสหอยนางรม (ไฮนซ์)", "80", "กรัม"],
      ["เกลือสมุทร", "4", "กรัม"],
      ["พริกไทยดำเม็ด (ง่วนสูน)", "4", "กรัม"],
    ]);
    expect(rcp008.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "หมักเนื้อตามสูตร 1 ชั่วโมง",
      "หากแดดแรง ตาก 1 ชั่วโมง จากนั้นกลับด้านและตากต่ออีก 30 นาที",
      "หากแดดไม่แรง ตากต่อเนื่อง 3 ชั่วโมงโดยไม่ต้องกลับด้าน",
    ]);
    expect(rcp009.methodSteps).toHaveLength(3);
    expect(rcp014.yieldText).toBe("");
    expect(rcp014.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["พริกขี้หนู", "60", "กรัม", ""],
      ["กระเทียมจีน", "160", "กรัม", ""],
      ["น้ำปลาทิพรส", "250", "กรัม", "ชั่ง"],
      ["น้ำต้มสุก", "50", "ml", ""],
      ["น้ำมะนาวขวดฟ้าไทย", "15", "ml", ""],
      ["น้ำตาลทรายไม่ขัดสี", "15", "กรัม", ""],
      ["ผงชูรส (อายิโนะโมะโต๊ะ)", "5", "กรัม", ""],
    ]);
    expect(rcp014.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "หั่นพริกขี้หนูและกระเทียมจีนเป็นชิ้นบาง ๆ",
      "ใส่น้ำมะนาวขวดฟ้าไทย ผงชูรส และน้ำตาลทรายไม่ขัดสี แล้วคลุกจนน้ำตาลและผงชูรสละลาย",
      "เทน้ำปลาทิพรสและน้ำต้มสุกลงโหล แล้วคนให้เข้ากัน",
      "ใส่พริกขี้หนูและกระเทียมจีนที่คลุกเครื่องปรุงไว้ลงในโหล แล้วคนให้เข้ากัน",
    ]);
    expect(rcp015.yieldText).toBe("");
    expect(rcp015.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["ซอสหอยนางรม (แม่ครัว)", "500", "กรัม", ""],
      ["น้ำตาลทรายไม่ขัดสี", "75", "กรัม", ""],
      ["ซอสปรุงรสฝาเขียว (ภูเขาทอง)", "38", "กรัม", ""],
      ["คนอร์ไก่ฮ่องกง", "60", "กรัม", ""],
      ["พริกไทยขาวป่น", "2.5", "กรัม", ""],
      ["เหล้าจีน (ตราเจดีย์)", "25", "กรัม", "ชั่ง"],
      ["ผงชูรส ARO", "50", "กรัม", ""],
    ]);
    expect(rcp015.methodSteps).toHaveLength(7);
    expect(rcp015.operationalNotes).toContain("อายุใช้งานประมาณ 1 เดือนหลังผลิต");
    expect(rcp016.yieldText).toBe("");
    expect(rcp016.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["เกลือสมุทร", "10", "กรัม"],
      ["ผงปรุงรสฮ่องกง", "20", "กรัม"],
      ["ผงชูรส ARO", "20", "กรัม"],
      ["คนอร์ไก่ฮ่องกง", "40", "กรัม"],
      ["น้ำตาลทรายไม่ขัดสี", "60", "กรัม"],
    ]);
    expect(rcp016.methodSteps).toHaveLength(3);
    expect(rcp020.yieldText).toBe("batch 505 กรัม (ผลรวมวัตถุดิบ)");
    expect(rcp020.ingredients.map(({ name, amountText, unitText, decisionStatus }) =>
      [name, amountText, unitText, decisionStatus])).toEqual([
      ["น้ำตาลทรายไม่ขัดสี", "100", "กรัม", "owner_confirmed"],
      ["น้ำปลาทิพรส", "100", "กรัม", "owner_confirmed"],
      ["น้ำตาลมะพร้าว", "55", "กรัม", "owner_confirmed"],
      ["น้ำเปล่า", "250", "กรัม", "owner_confirmed"],
    ]);
    expect(rcp020.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ใส่น้ำปลาลงหม้อ ตั้งไฟกลาง รอให้เริ่มเดือดปุด ๆ และมีกลิ่นหอม",
      "เบาไฟ ใส่น้ำตาลและน้ำเปล่า คนให้น้ำตาลละลาย",
      "เร่งไฟกลางให้เดือด แล้วเบาไฟเคี่ยวต่ออีก 5 นาที",
    ]);
    expect(rcp020.operationalNotes).toContain(
      "505 กรัมเป็นผลรวมวัตถุดิบตามใบสูตร ไม่ใช่น้ำหนักผลผลิตหลังเคี่ยวที่ชั่งจริง",
    );
    expect(rcp021.ingredients.filter(({ lineId }) => [
      "ข้าวขยำเนื้อแดดเดียว:น้ำยำ",
      "ข้าวขยำเนื้อแดดเดียว:น้ำมะนาวสด",
      "ข้าวขยำเนื้อแดดเดียว:ผงชูรส",
    ].includes(lineId)).map(({ name, amountText, unitText, componentRecipeId, decisionStatus }) =>
      [name, amountText, unitText, componentRecipeId, decisionStatus])).toEqual([
      ["น้ำมะนาวสด", "1", "ช้อนชา", null, "owner_confirmed"],
      ["ผงชูรส", "ปลายช้อน", "", null, "owner_confirmed"],
      ["น้ำยำ", "1", "ช้อนโต๊ะ", "RCP-020", "owner_confirmed"],
    ]);
    expect(rcp021.methodSteps.slice(2).map(({ instruction }) => instruction)).toEqual([
      "จัดข้าว ผัก และเนื้อแดดเดียวบนจานหรือในกล่อง โดยยังไม่ใส่กระเทียมกรอบ",
      "ตัก RCP-020 น้ำยำ 1 ช้อนโต๊ะ แล้วเติมน้ำมะนาวสด 1 ช้อนชาและผงชูรสปลายช้อน",
      "คนให้ละลายและเข้ากันก่อนนำไปจัดเสิร์ฟกับข้าวขยำเนื้อแดดเดียว",
      "หน้าร้าน: ราดน้ำยำที่ผสมแล้วลงบนข้าว และโรยกระเทียมกรอบบนจาน; เดลิเวอรี: ใส่น้ำยำที่ผสมแล้วในถ้วยแยก และใส่กระเทียมกรอบในถุงซิปแยก",
    ]);
    expect(rcp025.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["หอมแดง", "2", "ลูก", ""],
      ["มะเขือเทศ", "1/2", "ลูก", "หั่น 4 ชิ้น"],
      ["ผักชีไทยและต้นหอม", "15", "กรัม", "ปริมาณรวมของผักทั้งสองชนิด"],
      ["พริกแดงจินดา", "0–2", "เม็ด", "ไม่เผ็ด 0 · เผ็ด 1 · เผ็ดมาก 2"],
      ["ไข่ไก่", "1", "ฟอง", ""],
      ["คนอร์", "1/2", "ช้อนชา", ""],
      ["น้ำปลา", "1", "ช้อนชา", ""],
      ["ซีอิ๊วขาว", "1", "ช้อนชา", ""],
      ["น้ำตาล", "1/2", "ช้อนชา", ""],
      ["ผงชูรส", "1/2", "ช้อนชา", ""],
      ["น้ำเปล่า", "300", "กรัม", ""],
    ]);
    expect(rcp025.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "เติมน้ำเปล่าลงหม้อ เปิดไฟแรงจนเดือด ใส่คนอร์ แล้วใส่หอมแดง",
      "ใส่น้ำปลา ซีอิ๊วขาว น้ำตาล ผงชูรส และพริกแดงจินดาตามระดับความเผ็ด แล้วใส่มะเขือเทศ",
      "ลดไฟก่อนใส่ไข่ จากนั้นเปิดไฟแรงกลับขึ้นมา แล้วค่อย ๆ ใช้ทัพพีตะล่อมไข่ไม่ให้แตก",
      "ใส่ผักชีไทยและต้นหอม ต้มจนไข่สุก แล้วตักใส่ภาชนะสำหรับเสิร์ฟ",
    ]);
    expect(rcp025.operationalNotes).toContain("ไม่ใช้ค่า batch 129 กรัมจากเอกสารต้นทุนเป็นน้ำหนักผลผลิต");
    expect(rcp024a.yieldText).toBe("batch 290 กรัม (ผลรวมวัตถุดิบ)");
    expect(rcp024a.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["น้ำจิ้มโอชา", "250", "กรัม"],
      ["งาขาวคั่ว", "15", "กรัม"],
      ["พริกแห้งคั่วป่นหยาบ", "25", "กรัม"],
    ]);
    expect(rcp024a.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "คั่วงาขาวด้วยไฟอ่อนจนมีกลิ่นหอม แล้วตักแยกพักไว้",
      "คั่วพริกแห้งด้วยไฟอ่อนจนมีกลิ่นหอม แล้วตำหรือปั่นให้หยาบ",
      "ใส่พริกแห้งคั่วป่นหยาบและงาขาวคั่วลงในน้ำจิ้มโอชา แล้วคนให้เข้ากัน",
      "ชิมให้ได้ความเผ็ดและกลิ่นหอมตามต้องการ",
    ]);
    expect(rcp024a.operationalNotes).toContain(
      "เก็บในขวดสะอาดปิดฝาสนิท ในตู้เย็นช่องธรรมดา ประมาณ 7 วัน",
    );
    expect(rcp030.name).toBe("น้ำเก๊กฮวย");
    expect(rcp030.yieldText).toBe("ประมาณ 53 ขวด × 220 ml");
    expect(rcp030.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["ดอกเก๊กฮวยรวมเม็ดพุด", "1", "ถุง"],
      ["น้ำเปล่า", "2", "แกลลอน"],
      ["น้ำตาลทรายขาว", "1.4", "กิโลกรัม"],
      ["ใบเตย", "1", "มัด"],
    ]);
    expect(rcp030.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งน้ำ ใส่ใบเตย และเมื่อน้ำใกล้เดือดให้ใส่ดอกเก๊กฮวยรวมเม็ดพุด",
      "เมื่อน้ำเดือด ลดไฟ ปิดฝา และต้มต่อ 15 นาที",
      "ใส่น้ำตาลทรายขาว คนให้ละลาย ชิม แล้วปิดไฟ",
    ]);
    expect(rcp031.yieldText).toBe("ประมาณ 53 ขวด × 220 ml");
    expect(rcp031.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["กระเจี๊ยบแห้ง", "1", "ถุง"],
      ["พุทราจีน", "1", "ถุง"],
      ["น้ำเปล่า", "2", "แกลลอน"],
      ["ใบเตย", "1", "มัด"],
      ["น้ำตาลทรายไม่ขัดสี", "1.4", "กิโลกรัม"],
      ["เกลือสมุทร", "30", "กรัม"],
    ]);
    expect(rcp031.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งน้ำพร้อมใบเตย เมื่อน้ำใกล้เดือดให้ใส่พุทราจีน แล้วต้ม 10 นาที",
      "ใส่กระเจี๊ยบ รอให้น้ำเดือด ลดเป็นไฟกลาง แล้วต้มต่อ 15 นาที",
      "ใส่น้ำตาลทรายไม่ขัดสีและเกลือสมุทร คนให้ละลาย ชิม แล้วปิดไฟ",
    ]);
    expect(rcp032.yieldText).toBe("ประมาณ 53 ขวด × 220 ml");
    expect(rcp032.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["ตะไคร้", "2", "ถุง"],
      ["ใบเตย", "1", "มัด"],
      ["น้ำเปล่า", "2", "แกลลอน"],
      ["น้ำตาลทรายขาว", "1.3", "กิโลกรัม"],
    ]);
    expect(rcp032.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งน้ำพร้อมใบเตย เมื่อน้ำใกล้เดือดให้ใส่ตะไคร้",
      "รอให้น้ำเดือด ลดเป็นไฟกลาง แล้วต้มต่อ 15 นาที",
      "ใส่น้ำตาลทรายขาว คนให้ละลาย ชิม ปล่อยให้เดือดอีกครั้ง แล้วปิดไฟ",
    ]);
    expect(rcp032.operationalNotes).toContain(
      "น้ำตาลทรายขาวที่ยืนยันคือ 1.3 กิโลกรัม; ค่า 13 กิโลกรัมในหลักฐานเก่าเป็นค่าที่แพ้",
    );
    expect(rcp033.yieldText).toBe("ประมาณ 53 ขวด × 220 ml");
    expect(rcp033.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["มะตูมแห้ง", "1", "ถุง"],
      ["ใบเตย", "1", "มัด"],
      ["น้ำเปล่า", "2", "แกลลอน"],
      ["น้ำตาลทรายไม่ขัดสี", "1.4", "กิโลกรัม"],
    ]);
    expect(rcp033.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งน้ำพร้อมใบเตย เมื่อน้ำใกล้เดือดให้ใส่มะตูมแห้ง",
      "รอให้น้ำเดือด ลดเป็นไฟกลาง แล้วต้มต่อ 30 นาทีจนมะตูมแตก",
      "ใส่น้ำตาลทรายไม่ขัดสี คนให้ละลาย เร่งไฟให้น้ำเดือด แล้วปิดไฟ",
    ]);
    expect(rcp034.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["ซอสลับสำหรับซุป V3", "100", "ml", "SRCP-001V2"],
      ["รสดี ผงปรุงรสเนื้อ", "50", "กรัม", null],
      ["ซีอิ๊วดำ ฉลากส้ม", "15", "กรัม", null],
      ["น้ำตาลกรวด", "120", "กรัม", null],
    ]);
    expect(rcp034.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "นำสามชั้นที่ตุ๋นในน้ำซุปก๋วยเตี๋ยว V3 มาหั่นเป็นชิ้น ชิ้นละประมาณ 10 กรัม",
      "ใส่สามชั้นที่หั่นแล้วลงหม้อหุงข้าว แล้วเติมน้ำซุปก๋วยเตี๋ยว V3 ให้ท่วมเนื้อ",
      "เติม RCP-034 ทั้งชุด แล้วตุ๋นต่อในหม้อหุงข้าวประมาณ 45 นาที",
    ]);
    expect(rcp034.operationalNotes).toContain(
      "RCP-034 เป็นเครื่องปรุงเพิ่มสำหรับตุ๋นสามชั้นแยก ไม่ใช่ SRCP-017 ชุดปรุงรอบ 2 ของน้ำซุป",
    );
    expect(rcp034.operationalNotes).toContain(
      "ปริมาณสามชั้นใช้ตามรอบผลิต เติมน้ำซุป V3 ให้ท่วมเนื้อ แล้วเติม RCP-034 ทั้งชุด",
    );
    expect(rcp034.operationalNotes).toContain(
      "ตุ๋นต่อในหม้อหุงข้าวประมาณ 45 นาที; คำว่า ‘ประมาณ’ ต้องคงไว้ตามหน้างาน",
    );
    expect(rcp037.ingredients.map(({ name, amountText, unitText, costBasisText }) =>
      [name, amountText, unitText, costBasisText])).toEqual([
      ["เนื้อสะโพกก้อน (ดิบ)", "1000", "กรัม", ""],
      ["มันเนื้อออสเตรเลีย", "300", "กรัม", ""],
      ["รสดี ผงปรุงรสเนื้อ", "4", "ช้อนชา", "16 g"],
      ["โยเกิร์ต ดัชชี่ รสออริจินัล", "1", "ถ้วย", "80 g"],
      ["ผงเบนลี่", "1", "ช้อนชา", "1 ซอง"],
      ["พริกไทยขาวป่น", "1/2", "ช้อนชา", "2 g"],
      ["ผงกะหรี่ (ปืนไขว้)", "4", "ช้อนชา", "16 g"],
      ["ขมิ้นป่น ตรามือที่ 1", "2", "ช้อนชา", "8 g"],
      ["น้ำเปล่า", "220", "กรัม", ""],
      ["เนยจืด ออร์คิด", "60", "กรัม", ""],
      ["น้ำตาลทรายไม่ขัดสี", "2", "ช้อนชา", "8 g"],
    ]);
    expect(rcp037.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "นำเนยจืดไปอุ่นในไมโครเวฟจนละลาย",
      "เทส่วนผสมทั้งหมดรวมกัน แล้วคนให้เป็นเนื้อเดียวกัน",
      "นำเนื้อและมันเนื้อออสเตรเลียลงคลุกกับส่วนผสมให้ทั่วและเข้าเนื้อ",
    ]);
    expect(rcp037.operationalNotes).toContain(
      "น้ำเปล่า 220 กรัมมาจากต้นฉบับและเจ้าของยืนยันให้คืนเข้าสูตร; ฐานข้อมูลเดิมตกหล่นบรรทัดนี้",
    );
    expect(rcp038.ingredients.map(({ name, amountText, unitText, costBasisText }) =>
      [name, amountText, unitText, costBasisText])).toEqual([
      ["น้ำตาลทรายไม่ขัดสี", "200", "กรัม", ""],
      ["น้ำส้มสายชูกลั่น 5%", "150", "กรัม", ""],
      ["น้ำเปล่า", "50", "กรัม", ""],
      ["หอมแขกอินเดีย", "1", "ลูก", "ฐานข้อมูลเดิม 150 g"],
      ["แตงกวา", "1", "ลูก", "ฐานข้อมูลเดิม 200 g"],
      ["พริกชี้ฟ้าแดงเม็ดใหญ่", "1/2", "เม็ด", ""],
      ["พริกชี้ฟ้าเขียวเม็ดใหญ่", "1/2", "เม็ด", ""],
    ]);
    expect(rcp038.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งหม้อไฟอ่อน ใส่น้ำตาลทรายไม่ขัดสีและน้ำเปล่า 50 กรัม",
      "คนจนน้ำตาลเริ่มละลาย ใส่น้ำส้มสายชู ใช้ไฟกลางจนเดือด แล้วลดไฟอ่อนต้มต่อ 5 นาที จากนั้นปิดไฟ",
      "หั่นหอมแขกอินเดียและแตงกวาเป็นชิ้นหนา แล้วเตรียมพริกชี้ฟ้าเม็ดใหญ่สีแดงครึ่งเม็ดและสีเขียวครึ่งเม็ด",
    ]);
    expect(rcp038.operationalNotes).toContain(
      "ใช้พริกชี้ฟ้าเม็ดใหญ่สีแดงครึ่งเม็ดและสีเขียวครึ่งเม็ด ไม่ใช่พริกแดงอย่างเดียว 60 กรัม",
    );
    expect(rcp040.ingredients.map(({ name, amountText, unitText }) =>
      [name, amountText, unitText])).toEqual([
      ["ถั่วลิสงลายเสือคั่ว", "80", "กรัม"],
      ["ถั่วทองคั่ว", "50", "กรัม"],
      ["หอมแขกอินเดียปอกเปลือก", "160", "กรัม"],
      ["กระเทียมไทยปอก", "60", "กรัม"],
      ["พริกแกงมัสมั่น", "300", "กรัม"],
      ["น้ำตาลทรายไม่ขัดสี", "120", "กรัม"],
      ["น้ำเปล่า", "500", "กรัม"],
      ["กะทิอร่อยดี", "150", "กรัม"],
      ["เกลือสมุทร", "5", "กรัม"],
      ["ผงชูรส", "5", "กรัม"],
      ["น้ำมันถั่วเหลืองสำหรับเจียวหอมและกระเทียม", "1", "ทัพพี"],
      ["น้ำมันถั่วเหลืองสำหรับผัดพริกแกง", "1", "ช้อนโต๊ะ"],
    ]);
    expect(rcp040.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "หั่นหอมแขกอินเดียและกระเทียมไทยเป็นชิ้นไม่บางมาก เจียวด้วยน้ำมันถั่วเหลือง 1 ทัพพีจนหอมและนุ่ม แล้วปั่นให้ละเอียด",
      "คั่วถั่วลิสงลายเสือและถั่วทองแยกกัน",
      "ตำถั่วทองให้ละเอียด และตำถั่วลิสงให้หยาบ",
      "ตั้งกระทะไฟอ่อน ใส่น้ำมันถั่วเหลือง 1 ช้อนโต๊ะ ผัดพริกแกงมัสมั่นจนเข้าที่ แล้วใส่หอมและกระเทียมที่ปั่นไว้ คนให้เข้ากัน",
      "เติมกะทิครึ่งหนึ่งรอบขอบกระทะ แล้วใส่ถั่วและเครื่องปรุงที่เหลือลงไป",
      "เร่งเป็นไฟกลาง คนให้เข้ากัน เติมกะทิที่เหลือรอบขอบกระทะ แล้วเติมน้ำทีละครึ่ง",
      "ลดเป็นไฟอ่อน รอให้เดือด 5 นาที; ต้นฉบับจบด้วยข้อความ ‘จากนั้นเบาไฟ’ โดยยังไม่ระบุขั้นตอนปิดไฟ",
    ]);
    expect(rcp040.operationalNotes).toContain(
      "กะทิอร่อยดี 150 กรัมต้องชั่งตามคำยืนยันของเจ้าของ ไม่ใช้ 150 ml จากฐานข้อมูลที่แปลงหน่วยแล้ว",
    );
    expect(rcp041.yieldText).toBe("1 ชุด (10 ไม้)");
    expect(rcp041.ingredients.map(({ name, kind, componentRecipeId, amountText, unitText, servingNote }) =>
      [name, kind, componentRecipeId, amountText, unitText, servingNote])).toEqual([
      ["หมักเนื้อสะเต๊ะ", "prepared_recipe", "RCP-037", "150", "กรัม", "แบ่งเป็นเนื้อสะเต๊ะ 10 ไม้"],
      ["น้ำจิ้มสะเต๊ะ", "prepared_recipe", "RCP-040", "70", "กรัม", ""],
      ["อาจาด", "prepared_recipe", "RCP-038", "1", "เสิร์ฟ", ""],
    ]);
    expect(rcp041.methodSteps).toEqual([]);
    expect(rcp041.operationalNotes).toContain(
      "ปริมาณน้ำจิ้ม 70 กรัมเป็นปริมาณต่อชุดที่เจ้าของยืนยันโดยตรง ไม่ได้อนุมานจาก batch 1300 กรัมของ RCP-040",
    );
    expect(rcp043.yieldText).toBe("1 ชาม");
    expect(rcp043.ingredients.map(({ name, kind, componentRecipeId, amountText, unitText, servingNote, costBasisText }) =>
      [name, kind, componentRecipeId, amountText, unitText, servingNote, costBasisText])).toEqual([
      ["ลิ้นวัวตุ๋น (สุก)", "ingredient", null, "4", "ชิ้น", "ชิ้นละประมาณ 20 กรัม", "รวมประมาณ 80 g สุก"],
      ["ลูกชิ้นเนื้อ", "ingredient", null, "3", "ลูก", "", ""],
      ["น้ำซุปก๋วยเตี๋ยว V3", "prepared_recipe", "RCP-002", "250", "ml", "", ""],
      ["ชุดเครื่องก๋วยเตี๋ยวมาตรฐาน", "ingredient", null, "1", "ชุด", "องค์ประกอบร่วม; รอนิยามหน่วยหน้างานแยกจาก Food Cost", ""],
    ]);
    expect(rcp043.methodSteps).toEqual([]);
    expect(rcp043.operationalNotes).toContain(
      "ชุดเครื่องก๋วยเตี๋ยวมาตรฐานเป็นองค์ประกอบร่วมของตระกูลก๋วยเตี๋ยว ไม่คัดลอกค่ากรัมจาก Food Cost มาเป็นหน่วย SOP ของ RCP-043",
    );
    expect(rcp049.yieldText).toBe("1 จาน");
    expect(rcp049.ingredients.map(({ name, componentRecipeId, amountText, unitText, costBasisText }) =>
      [name, componentRecipeId, amountText, unitText, costBasisText])).toEqual([
      ["ข้าวหอมมะลิหุงสุก", "candidate:prepared:ข้าวหอมมะลิหุงสุก", "180", "กรัม", ""],
      ["ไข่ไก่", null, "1", "ฟอง", ""],
      ["น้ำมันพืช", null, "1", "ช้อนโต๊ะ", ""],
      ["กระเทียมปั่น", null, "1", "ช้อนชา", ""],
      ["ผงข้าวผัด", "RCP-016", "1", "ช้อนโต๊ะ", "10 g"],
      ["ซีอิ๊วขาว Amoy", null, "1/2", "ช้อนชา", ""],
      ["ต้นหอมซอย", null, "1", "ช้อนชา", ""],
      ["แตงกวา", null, "ยังไม่ยืนยัน", "", ""],
      ["มะนาว", null, "ยังไม่ยืนยัน", "", ""],
      ["พริกน้ำปลา", "RCP-014", "ยังไม่ยืนยัน", "", ""],
    ]);
    expect(rcp049.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["cook", "ตั้งกระทะสำหรับผัดข้าว ใส่น้ำมันพืช 1 ช้อนโต๊ะ"],
      ["cook", "ใส่กระเทียมปั่น 1 ช้อนชา แล้วผัดจนหอม"],
      ["cook", "ใส่ไข่ไก่ 1 ฟอง แล้วขยี้ให้สุก"],
      ["cook", "ใส่ข้าวหอมมะลิหุงสุก 180 กรัมและผงข้าวผัด RCP-016 จำนวน 1 ช้อนโต๊ะ แล้วผัดให้ทั่ว"],
      ["cook", "ราดซีอิ๊วขาว Amoy 1/2 ช้อนชาที่ขอบกระทะ แล้วผัดจนข้าวแห้ง"],
      ["cook", "ปิดไฟ ใส่ต้นหอมซอย 1 ช้อนชา แล้วคลุกด้วยความร้อนคงเหลือ"],
      ["service", "ตักใส่จานและเสิร์ฟพร้อมแตงกวา มะนาว และพริกน้ำปลา; ปริมาณเครื่องเคียงยังไม่ยืนยัน"],
    ]);
    expect(rcp049.operationalNotes).toContain(
      "RCP-049 เป็นเจ้าของวิธีข้าวผัดพื้นฐาน; RCP-022 ข้าวผัดพิคานย่าอ้างวิธีร่วมนี้แล้วเพิ่มเฉพาะวิธีเตรียมและจัดวางพิคานย่า",
    );
    expect(rcp056.yieldText).toBe("1 จาน");
    expect(rcp056.ingredients.map(({ name, componentRecipeId, amountText, unitText, servingNote }) =>
      [name, componentRecipeId, amountText, unitText, servingNote])).toEqual([
      ["เนื้อแดด (กับแกล้ม)", "RCP-008", "75", "กรัม", ""],
      ["น้ำมันพืช", null, "พอทอด", "", "ไม่กำหนดปริมาณ"],
    ]);
    expect(rcp056.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตั้งกระทะปกติ ใส่น้ำมันพืชพอสำหรับทอดโดยไม่กำหนดปริมาณ แล้วทอด RCP-008 เนื้อแดด 75 กรัมจนได้สีเหลืองตามต้องการ",
    ]);
    expect(rcp056.operationalNotes).toContain(
      "ใส่น้ำมันพืชพอทอดโดยไม่กำหนดปริมาณ; ไม่ใช้ค่า 30 ml ต่อจานจากฐานข้อมูลเดิม",
    );
    expect(rcp057.yieldText).toBe("1 ชุด (4 ไม้ × 3 ลูก)");
    expect(rcp057.ingredients.map(({ name, componentRecipeId, amountText, unitText, servingNote }) =>
      [name, componentRecipeId, amountText, unitText, servingNote])).toEqual([
      ["ลูกชิ้นเนื้อ", null, "12", "ลูก", "4 ไม้ ไม้ละ 3 ลูก"],
      ["น้ำจิ้มเกี๊ยว", "RCP-024A", "ยังไม่ยืนยัน", "", "แยกเสิร์ฟ"],
    ]);
    expect(rcp057.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "บั้งลูกชิ้นที่เสียบไม้แล้วก่อนย่าง",
      "นำลูกชิ้นขึ้นเตาย่างแก๊สทั่วไป แล้วย่างจนพร้อมเสิร์ฟ; ยังไม่กำหนดเวลา ความร้อน หรือเกณฑ์สี",
    ]);
    expect(rcp057.operationalNotes).toContain(
      "แยกเสิร์ฟ RCP-024A น้ำจิ้มเกี๊ยว; ปริมาณยังไม่ยืนยัน",
    );
    expect(rcp059.yieldText).toBe("1 จาน");
    expect(rcp059.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["ไข่ไก่ ARO เบอร์ 2", "1", "ฟอง", ""],
      ["น้ำปลาทิพรส", "0.5", "กรัม", ""],
      ["ผงชูรส", "0.5", "กรัม", ""],
      ["น้ำมันพืช", "พอทอด", "", "ไม่กำหนดปริมาณ"],
    ]);
    expect(rcp059.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ตอกไข่ไก่ 1 ฟอง ใส่น้ำปลาทิพรส 0.5 กรัมและผงชูรส 0.5 กรัม แล้วตีให้เข้ากัน",
      "ตั้งกระทะ ใส่น้ำมันพืชพอทอดโดยไม่กำหนดปริมาณ เทไข่ลงทอดจนพร้อมเสิร์ฟ",
    ]);
    expect(rcp059.operationalNotes).toContain(
      "น้ำมันพืชใช้พอทอดโดยไม่กำหนดปริมาณ; ไม่ใช้ค่า 30 ml ต่อจานจากฐานข้อมูลเดิมเป็นหน่วย SOP",
    );
    expect(rcp062.yieldText).toBe("1 ไข่แดงดอง");
    expect(rcp062.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["ไข่ไก่ออร์แกนิก SP-143", "1", "ฟอง", "ใช้เฉพาะไข่แดง; การจัดการไข่ขาวยังไม่ยืนยัน"],
      ["ซอสเกาหลีสำหรับดอง Purefoods", "20", "กรัม", ""],
    ]);
    expect(rcp062.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "แยกไข่ไก่ออร์แกนิก 1 ฟอง ใช้เฉพาะไข่แดง",
      "ใส่ไข่แดงลงในซอสเกาหลีสำหรับดอง Purefoods 20 กรัม",
      "ปิดฝาภาชนะ แล้วดองไว้ 30 นาที",
    ]);
    expect(rcp062.operationalNotes).toContain(
      "ยืนยันระยะเวลาดอง 30 นาทีแล้ว แต่อุณหภูมิและการจัดเก็บยังไม่ยืนยัน",
    );
    expect(rcp063.yieldText).toBe("1 ฟอง");
    expect(rcp063.ingredients.map(({ name, amountText, unitText }) =>
      [name, amountText, unitText])).toEqual([
      ["ไข่ไก่ ARO เบอร์ 2", "1", "ฟอง"],
    ]);
    expect(rcp063.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "นำไข่ไก่ ARO เบอร์ 2 จำนวน 1 ฟองเข้าเครื่องต้มไข่ Seagull แล้วทำตามกระบวนการของเครื่องสำหรับไข่ออนเซ็นจนจบ",
    ]);
    expect(rcp063.operationalNotes).toContain(
      "รุ่นเครื่อง ปริมาณน้ำ ชื่อโปรแกรม อุณหภูมิ และเวลาไม่ระบุแยกจากกระบวนการของเครื่อง",
    );
    expect(srcp002.yieldText).toBe("");
    expect(srcp002.ingredients.map(({ name, amountText, unitText }) =>
      [name, amountText, unitText])).toEqual([
      ["น้ำตาลทรายไม่ขัดสี", "450", "กรัม"],
      ["โชยุ (ARO)", "180", "กรัม"],
      ["ซอสหอยนางรม (ไฮนซ์)", "200", "กรัม"],
      ["ซีอิ๊วหวาน", "100", "กรัม"],
      ["น้ำส้มสายชูกลั่น 5%", "120", "กรัม"],
      ["ฝาเขียว (ภูเขาทอง)", "50", "กรัม"],
      ["รสดีก๋วยเตี๋ยวเข้มข้น", "10", "กรัม"],
      ["ซีอิ๊วดำ ฉลากส้ม", "300", "กรัม"],
      ["ผงชูรส (อายิโนะโมะโต๊ะ)", "15", "กรัม"],
    ]);
    expect(srcp002.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "ใส่ส่วนผสมทั้ง 9 รายการลงหม้อ แล้วคนให้กระจายก่อนเปิดไฟ",
      "เปิดไฟอ่อน และคนก้นหม้อกับขอบหม้อเรื่อย ๆ เพื่อป้องกันน้ำตาลไหม้",
      "เคี่ยวจนส่วนผสมละลายหมด ซอสเนียน และเริ่มมีฟองเล็ก ๆ รอบหม้อโดยไม่ให้เดือดพล่าน",
      "เคี่ยวต่อ 2–3 นาที แล้วปิดไฟ",
    ]);
    expect(srcp002.operationalNotes).toContain(
      "ไม่ใช้หัวกระดาษ batch 1,200 กรัมเป็นผลผลิต เพราะไม่มีหลักฐานการสูญเสียหรือผลผลิตหลังทำ",
    );
    const cookedJapaneseRice = proposal.proposedDocument.recipes.find(({ recipeId }) =>
      recipeId === "candidate:prepared:ข้าวญี่ปุ่นหุงสุก")!;
    expect(cookedJapaneseRice.yieldText).toBe("");
    expect(cookedJapaneseRice.ingredients.map(({ name, amountText, unitText }) =>
      [name, amountText, unitText])).toEqual([
      ["ข้าวญี่ปุ่นพันธุ์ซาซานิชิกิ", "500", "กรัม"],
      ["น้ำสะอาด", "700", "กรัม"],
      ["น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง", "10", "กรัม"],
    ]);
    expect(cookedJapaneseRice.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "นำข้าวมาซาวหรือล้างข้าว 6–8 รอบ",
      "เมื่อล้างข้าวเสร็จ ใส่น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง 10 กรัม แล้วคลุกเคล้าให้เข้ากัน จากนั้นเติมน้ำสะอาด 700 กรัม และพักทิ้งไว้ 10 นาทีก่อนนำไปหุง",
      "เมื่อครบเวลาพัก นำข้าวไปหุง 35 นาที",
      "เมื่อหุงครบเวลา ใช้ไม้พายซุยข้าวเพื่อไม่ให้ข้าวแฉะเกินไป จากนั้นพักไว้ในหม้อ",
    ]);
    expect(cookedJapaneseRice.operationalNotes).toContain(
      "วิธีจัดเก็บ: เก็บในกล่องพลาสติกและแช่ตู้เย็นช่องธรรมดา",
    );
    expect(cookedJapaneseRice.blockers.find(({ code }) => code === "missing_source")?.message).toBe(
      "ยังไม่ยืนยันโปรแกรมหม้อและน้ำหนักผลผลิตข้าวสุกต่อ batch; เวลา การพัก และการจัดเก็บได้รับการยืนยันแล้ว",
    );
    const basilMenus = ["RCP-017A", "RCP-017B", "RCP-017C", "RCP-017D", "RCP-017E"]
      .map((recipeId) => proposal.proposedDocument.recipes.find((recipe) => recipe.recipeId === recipeId)!);
    expect(basilMenus.map(({ name }) => name)).toEqual([
      "ข้าวกะเพราเนื้อโคขุนสับ",
      "ข้าวกะเพราเนื้อนุ่ม",
      "ข้าวกะเพราเนื้อตุ๋น",
      "ข้าวกะเพราเนื้อน่องลายตุ๋น",
      "ข้าวกะเพราเสือร้องไห้",
    ]);
    for (const basilMenu of basilMenus) {
      expect(basilMenu.ingredients.find(({ componentRecipeId }) =>
        componentRecipeId === "candidate:prepared:ข้าวหอมมะลิหุงสุก")).toMatchObject({
        amountText: "180",
        unitText: "กรัม",
      });
      expect(basilMenu.ingredients.find(({ componentRecipeId }) => componentRecipeId === "RCP-014"))
        .toMatchObject({ amountText: "20", unitText: "กรัม", servingNote: "แยกใส่ถ้วย 1 oz" });
      expect(basilMenu.ingredients.find(({ componentRecipeId }) => componentRecipeId === "SRCP-009"))
        .toMatchObject({ amountText: "1", unitText: "ช้อนโต๊ะ", servingNote: "สูตรปกติ" });
      expect(basilMenu.ingredients.find(({ name }) => name === "ใบกะเพราผสม (แดง–ขาว 1:1)"))
        .toMatchObject({
          amountText: "15",
          unitText: "กรัม",
          servingNote: "ผสมรวมก่อนใช้ ไม่แยกชั่งสองชนิดต่อจาน",
        });
    }
    expect(basilMenus[0]?.ingredients.some(({ componentRecipeId }) => componentRecipeId === "RCP-029")).toBe(false);
    for (const basilMenu of basilMenus.slice(1)) {
      expect(basilMenu.ingredients.find(({ componentRecipeId }) => componentRecipeId === "RCP-029"))
        .toMatchObject({ amountText: "1", unitText: "ช้อนโต๊ะ" });
    }
    expect(basilMenus[1]?.ingredients.find(({ componentRecipeId }) => componentRecipeId === "RCP-003"))
      .toMatchObject({ amountText: "75", unitText: "กรัม" });
    expect(basilMenus[1]?.methodSteps[0]?.instruction).toContain("ลวกเนื้อสดหมักนุ่ม");
    expect(basilMenus[2]?.operationalNotes).toContain("สูตรปัจจุบันเปลี่ยนจากสามชั้นตุ๋นเป็นเนื้อตุ๋น");
    expect(basilMenus[4]?.operationalNotes).toContain("ผัดเนื้อเสือร้องไห้ในกระทะโดยตรง ไม่ย่างก่อน");
    const rcp019 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-019")!;
    expect(rcp019.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["เนื้อเสือร้องไห้ออส", "75", "กรัม", null],
      ["น้ำมันพืช", "1/2", "ช้อนชา", null],
      ["หอมหัวใหญ่", "30", "กรัม", null],
      ["ซีอิ๊วญี่ปุ่น Kikkoman", "1", "ช้อนโต๊ะ", null],
      ["มิริน", "1", "ช้อนชา", null],
      ["ชิโรดาชิ Kikkoman", "1", "ช้อนชา", null],
      ["ฮอนสึยุ Kikkoman", "1", "ช้อนชา", null],
      ["สาเกญี่ปุ่น", "1", "ช้อนชา", null],
      ["น้ำตาลทรายไม่ขัดสี", "1", "ช้อนชา", null],
      ["น้ำสะอาด", "80", "ml", null],
      ["ขิงสด", "2", "กรัม", null],
      ["ข้าวญี่ปุ่นหุงสุก", "180", "กรัม", "candidate:prepared:ข้าวญี่ปุ่นหุงสุก"],
      ["ต้นหอมซอย", "1/2", "ช้อนชา", null],
      ["ขิงดองแดง", "5", "กรัม", null],
      ["พริกป่นญี่ปุ่น", "2.5", "กรัม", null],
    ]);
    expect(rcp019.ingredients.at(-1)?.servingNote).toBe("โรยหรือแยกเสิร์ฟ ไม่ใส่ลงผัด");
    expect(rcp019.methodSteps).toHaveLength(8);
    expect(rcp019.methodSteps[0]?.instruction).toContain("น้ำมันพืช 1/2 ช้อนชา");
    expect(rcp019.methodSteps.at(-1)).toMatchObject({ stage: "service" });
    expect(["RCP-022", "RCP-022-M"].map((recipeId) => {
      const recipe = proposal.proposedDocument.recipes.find((candidate) => candidate.recipeId === recipeId)!;
      return [recipe.name, recipe.ingredients.length, recipe.methodSteps.length];
    })).toEqual([
      ["ข้าวผัดเนื้อพิคานย่า", 0, 0],
      ["ข้าวผัดเนื้อพิคานย่า (ออส) [GLASS]", 0, 0],
    ]);
    expect(rcp011.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["เนื้อบด", "75", "กรัม", null],
      ["กระเทียมปั่น", "1", "ช้อนชา", null],
      ["เครื่องปรุงข้าวเนื้อสับคั่วน้ำปลา (30 เสิร์ฟ)", "2", "ช้อนชา", "SRCP-020"],
      ["พริกแดงจินดา", "1/2", "ช้อนชา", null],
      ["พริกเขียวจินดา", "1/2", "ช้อนชา", null],
      ["ไข่ข้น", "1", "เสิร์ฟ", "RCP-026"],
    ]);
    expect(rcp011.methodSteps).toHaveLength(5);
    expect(rcp011.workDocuments.cook?.ingredientLineIds).toHaveLength(5);
    expect(rcp011.workDocuments.service?.ingredientLineIds).toEqual(["owner:RCP-011:RCP-026"]);
    expect(rcp026.yieldText).toBe("1 เสิร์ฟ");
    expect(rcp026.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["ไข่ไก่", "2", "ฟอง"],
      ["รสดีก๋วยเตี๋ยวเข้มข้น", "1/2", "ช้อนชา"],
      ["น้ำมันพืช", "1/2", "ช้อนโต๊ะ"],
    ]);
    expect(rcp026.ingredients[1]).toMatchObject({
      servingNote: "หน้างาน 1/2 ช้อนชา",
      costBasisText: "2 กรัมต่อเสิร์ฟ",
      decisionStatus: "owner_confirmed",
    });
    expect(rcp026.methodSteps).toHaveLength(4);
    const srcp020 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-020")!;
    expect(srcp020.yieldText).toBe("300 ml / 30 เสิร์ฟ");
    expect(srcp020.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["น้ำปลา", "150", "กรัม"],
      ["น้ำตาลทรายขาว", "60", "กรัม"],
      ["ซีอิ๊วดำ", "30", "กรัม"],
      ["ผงชูรส", "120", "กรัม"],
      ["น้ำเปล่า", "ตามต้องใช้", ""],
    ]);
    expect(srcp020.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["prep", "ชั่งน้ำปลา น้ำตาลทรายขาว ซีอิ๊วดำ และผงชูรสลงภาชนะตวง"],
      ["prep", "คนจนน้ำตาลและผงชูรสละลายหมด หากไม่ละลายให้อุ่นไฟอ่อนโดยห้ามเดือด"],
      ["prep", "เติมน้ำเปล่าจนปริมาตรรวม 300 ml แล้วคนให้เข้ากัน"],
      ["prep", "ใส่ขวด ปิดฝา และติดวันที่ผสม"],
      ["prep", "เขย่าขวดก่อนตักใช้ทุกครั้ง"],
    ]);
    const rcp029 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-029")!;
    expect(rcp029.ingredients.map(({ name, amountText, unitText, costBasisText }) =>
      [name, amountText, unitText, costBasisText])).toEqual([
      ["ซุปรสเนื้อ ตราคนอร์ 1.5 กิโลกรัม", "1", "ช้อนโต๊ะพูน ๆ", "20 กรัม"],
      ["น้ำเดือด", "1", "ลิตร", ""],
    ]);
    expect(rcp029.methodSteps[0]?.instruction).toContain("น้ำเดือด 1 ลิตร");
    const rcp027 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-027")!;
    expect(rcp027.ingredients.map(({ name, amountText, unitText, componentRecipeId }) =>
      [name, amountText, unitText, componentRecipeId])).toEqual([
      ["ผงลาบรสดี", "1", "ช้อนชา", null],
      ["น้ำปลา", "1", "ช้อนชา", null],
      ["ผงชูรส", "1/2", "ช้อนชา", null],
      ["น้ำยำ", "1", "ช้อนชา", "RCP-020"],
      ["น้ำมะนาวสด", "1", "ช้อนชา", null],
      ["หอมแดง", "1", "หัว", null],
      ["น้ำสต๊อกเนื้อ", "4", "ช้อนโต๊ะ", "RCP-029"],
      ["เนื้อเสือร้องไห้ออส", "75", "กรัม", null],
      ["ข้าวหอมมะลิหุงสุก", "180", "กรัม", "candidate:prepared:ข้าวหอมมะลิหุงสุก"],
      ["ข้าวคั่ว", "5", "กรัม", null],
      ["ผักชีฝรั่ง", "5", "กรัม", null],
      ["พริกป่น", "4", "กรัม", null],
    ]);
    expect(rcp027.methodSteps.map(({ stage, instruction }) => [stage, instruction])).toEqual([
      ["cook", "หั่นเนื้อเสือร้องไห้ออสที่สไลซ์มาแล้วเป็นชิ้นพอดีคำ แล้วนำไปย่างจนสุก"],
      ["cook", "ต้มน้ำสต๊อกเนื้อที่ผสมแล้ว 4 ช้อนโต๊ะให้เดือด แล้วเทลงอ่างผสม"],
      ["cook", "ใส่เนื้อย่าง ผงลาบรสดี น้ำปลา ผงชูรส RCP-020 น้ำยำ น้ำมะนาวสด และพริกป่น แล้วคลุกให้เข้ากัน"],
      ["cook", "ใส่หอมแดง ผักชีฝรั่ง และข้าวคั่ว โดยแบ่งผักชีฝรั่งและข้าวคั่วบางส่วนจากปริมาณรวมไว้ตกแต่ง แล้วคลุกเบา ๆ"],
      ["cook", "ตักราดบนข้าวหอมมะลิหุงสุก 180 กรัม แล้วตกแต่งด้วยผักชีฝรั่งและข้าวคั่วที่แบ่งไว้"],
    ]);
    const rcp018 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-018")!;
    expect(rcp018.ingredients.map(({ name, amountText, unitText, componentRecipeId, costBasisText }) =>
      [name, amountText, unitText, componentRecipeId, costBasisText])).toEqual([
      ["กระเทียมปั่น", "1", "ช้อนโต๊ะ", null, "15 g"],
      ["น้ำมันพืช", "1", "ช้อนโต๊ะ", null, "15 ml"],
      ["กระเทียมเจียว", "1/2", "ช้อนชา", "SRCP-005", "3 g"],
      ["เนื้อตุ๋น (เนื้อชายโครง)", "75", "กรัม", null, ""],
      ["ซอสอเนกประสงค์", "1/2", "ช้อนโต๊ะ", "RCP-015", ""],
      ["แตงกวา", "3", "ชิ้น", null, ""],
      ["พริกน้ำปลา", "1", "ช้อนโต๊ะ", "RCP-014", ""],
    ]);
    expect(rcp018.methodSteps).toHaveLength(5);
    const rcp070 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-070")!;
    expect(rcp070.ingredients.find(({ lineId }) => lineId === "rcp070:garlic")).toMatchObject({
      name: "กระเทียมปั่น",
      amountText: "1",
      unitText: "ช้อนชา",
    });
    expect(rcp070.ingredients.find(({ lineId }) => lineId === "rcp070:chili-salt")).toMatchObject({
      name: "ผงคั่วพริกเกลือ",
      amountText: "1",
      unitText: "ช้อนโต๊ะ",
      componentRecipeId: "SRCP-018",
    });
    const srcp019 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-019")!;
    expect(srcp019.yieldText).toBe("5 ถุง / 5 เสิร์ฟ");
    expect(srcp019.ingredients.find(({ lineId }) => lineId === "srcp019:maggi")).toMatchObject({
      name: "MAGGI Seasoning Hong Kong (美極®鮮醬油)",
      amountText: "1",
      unitText: "ช้อนโต๊ะ",
    });
    expect(srcp019.ingredients.find(({ lineId }) => lineId === "srcp019:tapioca")).toMatchObject({
      amountText: "1",
      unitText: "ช้อนโต๊ะ",
    });
    expect(srcp019.methodSteps).toHaveLength(9);
    expect(srcp019.methodSteps.at(-1)?.instruction).toBe("แบ่งบรรจุ 5 ถุงสำหรับ 5 เสิร์ฟ");
    const rcp071 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-071")!;
    expect(rcp071.ingredients.find(({ componentRecipeId }) => componentRecipeId === "SRCP-019")).toMatchObject({
      amountText: "1",
      unitText: "ถุง",
      servingNote: "1 ถุง = 1 เสิร์ฟ",
    });
    expect(rcp071.methodSteps.map(({ instruction }) => instruction)).toEqual([
      "สาขา/หน้าร้าน: ฉีกถุงเทลงหม้อตุ๋นเพื่ออุ่นหรือพักร้อนก่อนเสิร์ฟ",
      "ครัวกลาง: อุ่นไมโครเวฟไฟแรง 2 นาทีต่อถุง",
      "วางเนื้อตุ๋นบนข้าว",
      "เดลิเวอรี: แยกน้ำเนื้อตุ๋นใส่ถ้วย",
      "หน้าร้าน: ราดน้ำเนื้อตุ๋นลงบนข้าว",
      "โรยผักชีและเสิร์ฟคู่กับน้ำจิ้มซีฟู้ด",
    ]);
    const rcp035 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-035")!;
    expect(rcp035.ingredients.map(({ name, amountText, unitText }) => [name, amountText, unitText])).toEqual([
      ["เนื้อวัว", "1000", "กรัม"],
      ["ซอสแม็กกี้ฝาเขียวไทย", "10", "ml"],
      ["ผง Bentley", "1", "ช้อนโต๊ะ"],
    ]);
    const srcp021 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "SRCP-021")!;
    expect(srcp021.yieldText).toBe("600 ml / 30 เสิร์ฟ");
    expect(srcp021.ingredients.map(({ name, amountText, unitText, servingNote }) =>
      [name, amountText, unitText, servingNote])).toEqual([
      ["ซอสหอยนางรมแม่ครัว", "150", "กรัม", ""],
      ["ซอสแม็กกี้ฝาเขียว", "225", "ml", ""],
      ["น้ำตาลทรายไม่ขัดสี", "120", "กรัม", ""],
      ["ผงชูรส", "60", "กรัม", ""],
      ["น้ำเปล่า", "ตามต้องใช้", "", "เติมจนปริมาตรรวม 600 ml"],
    ]);
    expect(srcp021.methodSteps).toHaveLength(6);
    expect(srcp021.methodSteps.at(-1)?.instruction).toBe(
      "ตรวจล็อตแรกให้ได้ 600 ml หรือ 30 เสิร์ฟ หากเหลือหรือขาดให้ปรับเฉพาะปริมาณน้ำ",
    );
    const rcp039 = proposal.proposedDocument.recipes.find(({ recipeId }) => recipeId === "RCP-039")!;
    expect(rcp039.ingredients.map(({ componentRecipeId, amountText, unitText, costBasisText }) =>
      [componentRecipeId, amountText, unitText, costBasisText])).toEqual([
      ["RCP-035", "75", "กรัม", ""],
      ["SRCP-021", "1 ช้อนโต๊ะ + 1 ช้อนชา", "", "20 ml ต่อเสิร์ฟ"],
    ]);
  });

  it("fails closed when the target V6 recipe has drifted", () => {
    const current = document();
    current.recipes.find(({ recipeId }) => recipeId === "RCP-011")!
      .ingredients.push(line("unexpected", "ของใหม่", "1", "กรัม"));
    expect(() => compileConfirmedOwnerDecisionRequests({
      document: current,
      decisionSet: parseOwnerRecipeDecisionSet(JSON.parse(decisionArtifact)),
    })).toThrow("RCP_011_BASELINE_DRIFT");
  });
});
