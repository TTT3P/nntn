import { describe, expect, it } from "vitest";
import { parseOwnerRecipeDecisionSet } from "./ownerRecipeDecisionSet.ts";

const artifacts = import.meta.glob("./owner-decisions/2026-08-15-origin-review-decisions.json", {
  eager: true,
  import: "default",
  query: "?raw",
});
const decisionArtifact = artifacts[
  "./owner-decisions/2026-08-15-origin-review-decisions.json"
];
if (typeof decisionArtifact !== "string") throw new Error("OWNER_DECISION_FIXTURE_REQUIRED");

describe("parseOwnerRecipeDecisionSet", () => {
  it("accepts the source-led owner review artifact without granting write authority", () => {
    const parsed = parseOwnerRecipeDecisionSet(JSON.parse(decisionArtifact));

    expect(parsed.decisionSetId).toBe("owner-origin-review-decisions-2026-08-15");
    expect(parsed.decisions).toHaveLength(61);
    expect(parsed.policy).toEqual({
      sourceLed: true,
      dryRunOnly: true,
      v6Mutation: false,
      databaseWrite: false,
      publication: false,
      deployment: false,
    });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-v6-record-role-taxonomy")?.selectedValue)
      .toMatchObject({
        taxonomy: {
          recordRoles: ["recipe_master", "menu_config"],
          configKinds: ["size", "portion", "set", "variant", "costing_aggregate", null],
          branchInCookbook: false,
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-glass-branch-records-to-sales-layer")?.selectedValue)
      .toMatchObject({
        integrationState: "deferred_external_sales_layer",
        deferredRecipeIds: ["RCP-022-M", "RCP-023-M", "RCP-055-M", "RCP-069-M"],
        recordRole: "menu_config",
        configKind: null,
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-034-separate-braised-beef-seasoning")?.selectedValue)
      .toMatchObject({
        identity: "เครื่องปรุงเพิ่มสำหรับตุ๋นสามชั้นแยกจากหม้อน้ำซุปก๋วยเตี๋ยว V3",
        ingredients: [
          { name: "ซอสลับสำหรับซุป V3", componentRecipeId: "SRCP-001V2", quantity: "100 ml" },
          { name: "รสดี ผงปรุงรสเนื้อ", quantity: "50 g" },
          { name: "ซีอิ๊วดำ ฉลากส้ม", quantity: "15 g" },
          { name: "น้ำตาลกรวด", quantity: "120 g" },
        ],
        usageRelationship: {
          sourceSoup: "RCP-002 น้ำซุปก๋วยเตี๋ยว V3",
          proteinQuantity: "ตามรอบการผลิต",
          pieceTarget: "ประมาณ 10 g ต่อชิ้น",
          soupQuantity: "เติมให้ท่วมเนื้อ",
          equipment: "หม้อหุงข้าว",
          additionalBraiseTime: "ประมาณ 45 นาที",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-037-current-satay-marinade")?.selectedValue)
      .toMatchObject({
        batchBasis: "เนื้อสะโพกก้อนดิบ 1000 g",
        ingredients: expect.arrayContaining([
          { name: "น้ำเปล่า", quantity: "220 g" },
          { name: "เนยจืด ออร์คิด", quantity: "60 g" },
        ]),
        yieldState: "ป้าย batch 1000 g หมายถึงฐานเนื้อดิบ 1000 g ไม่ใช่น้ำหนักผลผลิตหลังหมัก",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-038-current-ajad")?.selectedValue)
      .toMatchObject({
        ingredients: expect.arrayContaining([
          { name: "น้ำเปล่า", quantity: "50 g" },
          { name: "พริกชี้ฟ้าแดงเม็ดใหญ่", quantity: "1/2 เม็ด" },
          { name: "พริกชี้ฟ้าเขียวเม็ดใหญ่", quantity: "1/2 เม็ด" },
        ]),
        yieldState: "ไม่รับป้าย batch 680 g เป็นน้ำหนักผลผลิต เพราะยอดวัตถุดิบและหน่วยผักสดไม่รองรับ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-040-current-satay-dip")?.selectedValue)
      .toMatchObject({
        ingredients: expect.arrayContaining([
          { name: "กะทิอร่อยดี", quantity: "150 g", measurement: "ชั่ง" },
          { name: "น้ำมันถั่วเหลืองสำหรับเจียวหอมและกระเทียม", quantity: "1 ทัพพี" },
          { name: "น้ำมันถั่วเหลืองสำหรับผัดพริกแกง", quantity: "1 ช้อนโต๊ะ" },
        ]),
        yieldState: "ไม่รับป้าย batch 1300 g เป็นน้ำหนักผลผลิต เพราะวัตถุดิบที่ชั่งรวมกัน 1430 g ก่อนรวมน้ำมัน และยังไม่มีการชั่งผลผลิตหลังปรุง",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-041-current-satay-set")?.selectedValue)
      .toMatchObject({
        setSize: "1 ชุด (10 ไม้)",
        components: [
          { name: "หมักเนื้อสะเต๊ะ", componentRecipeId: "RCP-037", quantity: "150 g" },
          { name: "น้ำจิ้มสะเต๊ะ", componentRecipeId: "RCP-040", quantity: "70 g" },
          { name: "อาจาด", componentRecipeId: "RCP-038", quantity: "1 เสิร์ฟ" },
        ],
        methodState: "ยังไม่ยืนยันวิธีเสียบไม้และย่าง จึงยังไม่สร้างขั้นตอนจากการคาดเดา",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-043-current-braised-tongue-noodle-bowl")?.selectedValue)
      .toMatchObject({
        portion: {
          braisedTongue: "4 ชิ้น ชิ้นละประมาณ 20 g (รวมประมาณ 80 g สุก)",
          beefBalls: "3 ลูก",
          soup: { componentRecipeId: "RCP-002", quantity: "250 ml" },
          standardNoodleKit: "1 ชุด",
        },
        methodState: "ยืนยันองค์ประกอบต่อชามแล้ว แต่ยังไม่ยืนยันลำดับลวกเส้น อุ่นเนื้อ และประกอบชาม จึงยังไม่สร้างขั้นตอน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-044-to-047-braised-beef-noodle-size-configuration")?.selectedValue)
      .toMatchObject({
        canonicalRecipe: {
          identity: "ก๋วยเตี๋ยวเนื้อตุ๋น",
          rule: "ใช้ Recipe Master และวิธีประกอบร่วมหนึ่งชุด; ขนาดเนื้อเป็น Recipe Configuration/Sales Item choice ไม่ใช่สูตรครัวคนละสูตร",
        },
        sharedComposition: {
          soup: { componentRecipeId: "RCP-002", quantity: "250 ml" },
          standardNoodleKit: "1 ชุด",
        },
        sizeOptions: [
          { size: "S", legacyRecipeCode: "RCP-044", braisedBeefPieces: "3 ชิ้น", costBasis: "90 g รวม; ฐานเดิมเฉลี่ย 30 g ต่อชิ้น" },
          { size: "M", legacyRecipeCode: "RCP-045", braisedBeefPieces: "5 ชิ้น", costBasis: "150 g รวม; ฐานเดิมเฉลี่ย 30 g ต่อชิ้น" },
          { size: "L", legacyRecipeCode: "RCP-046", braisedBeefPieces: "6 ชิ้น", costBasis: "180 g รวม; ฐานเดิมเฉลี่ย 30 g ต่อชิ้น" },
          { size: "XL", legacyRecipeCode: "RCP-047", braisedBeefPieces: "8 ชิ้น", costBasis: "240 g รวม; ฐานเดิมเฉลี่ย 30 g ต่อชิ้น" },
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-048-braised-beef-broth-bowl-configuration")?.selectedValue)
      .toMatchObject({
        canonicalRecipe: "ก๋วยเตี๋ยวเนื้อตุ๋น",
        configuration: {
          mode: "เกาเหลา / ไม่ใส่เส้น",
          proteinSize: "M",
          braisedBeefPieces: "5 ชิ้น",
          costBasis: "150 g รวม; ฐานเดิมเฉลี่ย 30 g ต่อชิ้น",
          soup: { componentRecipeId: "RCP-002", quantity: "250 ml" },
          noodle: "ไม่ใส่",
          vegetables: "ชุดผักสำหรับเกาเหลา",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-049-current-egg-fried-rice")?.selectedValue)
      .toMatchObject({
        ingredients: expect.arrayContaining([
          { name: "ข้าวหอมมะลิหุงสุก", componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก", quantity: "180 g" },
          { name: "ผงข้าวผัด", componentRecipeId: "RCP-016", quantity: "1 ช้อนโต๊ะ", costBasis: "10 g" },
          { name: "ต้นหอมซอย", quantity: "1 ช้อนชา", usage: "ปิดไฟแล้วใส่และคลุกด้วยความร้อนคงเหลือ" },
        ]),
        sides: [
          { name: "แตงกวา", quantity: "ยังไม่ยืนยัน" },
          { name: "มะนาว", quantity: "ยังไม่ยืนยัน" },
          { name: "พริกน้ำปลา", componentRecipeId: "RCP-014", quantity: "ยังไม่ยืนยัน", delivery: "แยกเสิร์ฟ" },
        ],
        yield: "1 จาน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-051-gyudon-onsen-egg-sales-configuration")?.selectedValue)
      .toMatchObject({
        canonicalRecipe: { componentRecipeId: "RCP-019", quantity: "1 จาน" },
        addOn: { componentRecipeId: "RCP-063", name: "ไข่ออนเซ็น", quantity: "1 ฟอง" },
        salesItemPolicy: "RCP-051 เป็นรายการขายหรือ configuration ที่ระบุ RCP-019 + RCP-063 อย่างแน่นอนเพื่อคำนวณต้นทุนและราคา โดยไม่สร้าง Recipe Master หรือ SOP กิวด้งซ้ำ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-052-to-054-basil-side-dish-configurations")?.selectedValue)
      .toMatchObject({
        configurations: [
          { legacyRecipeCode: "RCP-052", baseRecipeCode: "RCP-017A", protein: "เนื้อโคขุนสับ 150 g" },
          {
            legacyRecipeCode: "RCP-053",
            baseRecipeCode: "RCP-017C",
            protein: "เนื้อตุ๋นปัจจุบัน 150 g",
            supersedes: "สามชั้นดิบ 200 g ในฐานข้อมูลเดิม",
          },
          { legacyRecipeCode: "RCP-054", baseRecipeCode: "RCP-017B", protein: "RCP-003 เนื้อสดหมักนุ่ม 150 g" },
        ],
        confirmedOverrides: {
          cookedRice: "ไม่ใส่",
          proteinQuantity: "150 g",
          normalBasilSauce: "SRCP-009 จำนวน 2 ช้อนโต๊ะ",
        },
        unconfirmedSauceModes: "ยังไม่อนุมานปริมาณเผ็ดน้อยหรือไม่ใส่พริกสำหรับ configuration กับข้าวจากสัดส่วนสูตรปกติ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-056-current-fried-dried-beef")?.selectedValue)
      .toMatchObject({
        portion: { componentRecipeId: "RCP-008", quantity: "75 g" },
        oil: { name: "น้ำมันพืช", quantity: "พอทอด", measurementState: "ไม่กำหนดปริมาณ" },
        equipment: "กระทะปกติ",
        yield: "1 จาน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-057-current-grilled-meatball-set-portion")?.selectedValue)
      .toMatchObject({
        setSize: "1 ชุด",
        skewers: "4 ไม้",
        meatballsPerSkewer: "3 ลูก",
        totalMeatballs: "12 ลูก",
        ingredient: { name: "ลูกชิ้นเนื้อ", quantity: "12 ลูก" },
        equipment: "เตาย่างแก๊สทั่วไป",
        method: [
          "บั้งลูกชิ้นที่เสียบไม้แล้วก่อนย่าง",
          "นำลูกชิ้นขึ้นเตาย่างแก๊สทั่วไป แล้วย่างจนพร้อมเสิร์ฟ; ยังไม่กำหนดเวลา ความร้อน หรือเกณฑ์สี",
        ],
        dip: {
          name: "น้ำจิ้มเกี๊ยว",
          componentRecipeId: "RCP-024A",
          service: "แยกเสิร์ฟ",
          quantityState: "ยังไม่ยืนยันปริมาณ",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-059-current-omelet")?.selectedValue)
      .toMatchObject({
        yield: "1 จาน",
        ingredients: [
          { name: "ไข่ไก่ ARO เบอร์ 2", quantity: "1 ฟอง" },
          { name: "น้ำปลาทิพรส", quantity: "0.5 กรัม" },
          { name: "ผงชูรส", quantity: "0.5 กรัม" },
          { name: "น้ำมันพืช", quantity: "พอทอด", measurementState: "ไม่กำหนดปริมาณ" },
        ],
        equipment: "กระทะ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-current-egg-recipes-no-salt-policy")?.selectedValue)
      .toMatchObject({
        scope: "สูตรไข่ที่ใช้อยู่ใน Cookbook ปัจจุบัน",
        saltPolicy: "ไม่ใส่เกลือ",
        legacyRowsSuperseded: [
          "RCP-060 เกลือสมุทร 1 g",
          "RCP-061 เกลือสมุทร 1 g",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-060-061-fried-egg-doneness-configuration")?.selectedValue)
      .toMatchObject({
        recipeMasterPolicy: "ไข่ดาวหนึ่ง Recipe Master และหนึ่ง SOP",
        sharedFormula: {
          egg: "ไข่ไก่ ARO เบอร์ 2 จำนวน 1 ฟอง",
          oil: "น้ำมันพืชพอทอดโดยไม่กำหนดปริมาณ",
          salt: "ไม่ใส่เกลือ",
        },
        donenessOptions: [
          { legacyRecipeCode: "RCP-060", label: "ไข่แดงเยิ้ม" },
          { legacyRecipeCode: "RCP-061", label: "ไข่แดงสุก" },
        ],
        configurationPolicy: "ระดับความสุกเป็นตัวเลือกของรายการขายหรือการผลิต ไม่ใช่ Recipe Master แยก",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-062-current-korean-soy-pickled-egg")?.selectedValue)
      .toMatchObject({
        yield: "1 ไข่แดงดอง",
        ingredients: [
          { name: "ไข่ไก่ออร์แกนิก SP-143", quantity: "1 ฟอง" },
          { name: "ซอสเกาหลีสำหรับดอง Purefoods", quantity: "20 กรัม" },
        ],
        salt: "ไม่ใส่เกลือ",
        eggHandling: {
          input: "ไข่ไก่ออร์แกนิก SP-143 จำนวน 1 ฟอง",
          usedPart: "ใช้เฉพาะไข่แดง 1 ฟอง",
          eggWhiteDispositionState: "ยังไม่ยืนยันการใช้หรือการจัดการไข่ขาว",
        },
        method: [
          "แยกไข่ไก่ออร์แกนิก 1 ฟอง ใช้เฉพาะไข่แดง",
          "ใส่ไข่แดงลงในซอสเกาหลีสำหรับดอง Purefoods 20 กรัม",
          "ปิดฝาภาชนะ แล้วดองไว้ 30 นาที",
        ],
        methodState: "ยืนยันการแยกไข่แดงและดอง 30 นาที; อุณหภูมิและการจัดเก็บยังไม่ยืนยัน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-063-current-onsen-egg")?.selectedValue)
      .toMatchObject({
        yield: "1 ฟอง",
        ingredient: { name: "ไข่ไก่ ARO เบอร์ 2", quantity: "1 ฟอง" },
        salt: "ไม่ใส่เกลือ",
        equipment: "เครื่องต้มไข่ Seagull",
        method: [
          "นำไข่ไก่ ARO เบอร์ 2 จำนวน 1 ฟองเข้าเครื่องต้มไข่ Seagull แล้วทำตามกระบวนการของเครื่องสำหรับไข่ออนเซ็นจนจบ",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-064-to-066-promotion-skip-policy")?.selectedValue)
      .toMatchObject({
        classification: "sales_promotion_configuration",
        recipeMasterPolicy: "ไม่สร้าง Recipe Master หรือ SOP สำหรับรายการโปรโมชัน",
        scopeState: "owner_confirmed_skip",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-068-cooked-jasmine-rice-sales-configuration")?.selectedValue)
      .toMatchObject({
        salesItem: {
          legacyRecipeCode: "RCP-068",
          name: "ข้าวหอมมะลิขายแยก",
          componentRecipeId: "candidate:prepared:ข้าวหอมมะลิหุงสุก",
          quantity: "200 กรัมสุก",
        },
        recipeMasterPolicy: "ใช้ Recipe Master ข้าวหอมมะลิหุงสุกเดิม ไม่สร้างสูตรหุงหรือ SOP ซ้ำ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-srcp-002-current-dry-noodle-sauce")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "450 กรัม" },
          { name: "โชยุ (ARO)", quantity: "180 กรัม" },
          { name: "ซอสหอยนางรม (ไฮนซ์)", quantity: "200 กรัม" },
          { name: "ซีอิ๊วหวาน", quantity: "100 กรัม" },
          { name: "น้ำส้มสายชูกลั่น 5%", quantity: "120 กรัม" },
          { name: "ฝาเขียว (ภูเขาทอง)", quantity: "50 กรัม" },
          { name: "รสดีก๋วยเตี๋ยวเข้มข้น", quantity: "10 กรัม" },
          { name: "ซีอิ๊วดำ ฉลากส้ม", quantity: "300 กรัม" },
          { name: "ผงชูรส (อายิโนะโมะโต๊ะ)", quantity: "15 กรัม" },
        ],
        ingredientInputTotal: "1425 กรัม",
        yieldState: "ยังไม่ยืนยันผลผลิตหลังทำ; ไม่ใช้หัวกระดาษ batch 1200 กรัมแทนผลผลิต",
        method: [
          "ใส่ส่วนผสมทั้ง 9 รายการลงหม้อ แล้วคนให้กระจายก่อนเปิดไฟ",
          "เปิดไฟอ่อน และคนก้นหม้อกับขอบหม้อเรื่อย ๆ เพื่อป้องกันน้ำตาลไหม้",
          "เคี่ยวจนส่วนผสมละลายหมด ซอสเนียน และเริ่มมีฟองเล็ก ๆ รอบหม้อโดยไม่ให้เดือดพล่าน",
          "เคี่ยวต่อ 2–3 นาที แล้วปิดไฟ",
        ],
        methodState: "ยืนยันวิธีเคี่ยวและจุดสิ้นสุด; การพักเย็น การจัดเก็บ และผลผลิตหลังทำยังไม่ยืนยัน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-022-current-picanha-fried-rice-family")?.selectedValue)
      .toMatchObject({
        identity: {
          canonicalRecipes: [
            { recipeCode: "RCP-022", name: "ข้าวผัดเนื้อพิคานย่า" },
            { recipeCode: "RCP-023", name: "ข้าวคลุกกะเพราเนื้อพิคานย่า" },
            { recipeCode: "RCP-055", name: "สเต๊กเนื้อพิคานย่า" },
            { recipeCode: "RCP-069", name: "ข้าวหน้าเนื้อพิคานย่ายากินิกุ" },
          ],
          legacyMirrors: [
            { legacyCode: "RCP-022-M", canonicalRecipeCode: "RCP-022" },
            { legacyCode: "RCP-023-M", canonicalRecipeCode: "RCP-023" },
            { legacyCode: "RCP-055-M", canonicalRecipeCode: "RCP-055" },
            { legacyCode: "RCP-069-M", canonicalRecipeCode: "RCP-069" },
          ],
        },
        recipeConfiguration: {
          proteinOrigin: ["พิคานย่าไทย", "พิคานย่าออส"],
          proteinSize: ["100 g", "200 g"],
          rule: "ตัวเลือกต้องระบุวัตถุดิบและปริมาณที่แน่นอนเพื่อคำนวณต้นทุน แต่ไม่ทำสำเนาวิธีทำ",
        },
        sharedProcedurePolicy: "เก็บวิธีซับ จี่ วัดอุณหภูมิ พัก และหั่นพิคานย่าเป็นวิธีปฏิบัติร่วมหนึ่งชุด; SOP ของแต่ละจานอ้างวิธีร่วมและเก็บเฉพาะขั้นตอนประกอบจานของตน",
        picanhaFinishModes: {
          servedOnRice: "ระหว่างกลับเนื้อ ราดน้ำมันกระเทียม 1 ช้อนโต๊ะลงบนเนื้อ; ไม่ใช้กระเทียมกงฟีเป็นกลีบ",
          steakPlate: "ใส่น้ำมันกระเทียม 1 ช้อนโต๊ะและกระเทียมกงฟี 3–5 กลีบลงกระทะเพื่ออุ่น แล้วจัดเสิร์ฟคู่สเต๊ก; ถ้ากลีบใหญ่และสวยใช้ 3 กลีบ",
        },
        salesItemPolicy: "รายการขายผูก Recipe Master เดียวกับตัวเลือกชนิดและขนาดเนื้อที่แน่นอน จึงตั้งชื่อ ต้นทุน และราคาแยกได้โดยไม่คัดลอก SOP",
        branchPolicy: "สาขาเลือก Sales Item ที่ขายและพิมพ์ชุด SOP ที่ตัดสูตรซ้ำแล้ว; สาขาไม่เป็นส่วนหนึ่งของอัตลักษณ์สูตร",
        componentRecipes: {
          "candidate:prepared:กระเทียมจีนกงฟี": {
            batchState: "ไม่กำหนดน้ำหนัก batch; ทำตามจำนวนกระเทียมที่ต้องใช้ในรอบนั้น",
            ingredients: [
              { name: "กระเทียมจีน", quantity: "ตามรอบการผลิต" },
              { name: "น้ำมันรำข้าว", quantity: "ราดให้ท่วมกระเทียม" },
              { name: "โรสแมรี่", quantity: "3–4 กิ่งต่อรอบ" },
            ],
            method: [
              "ใส่กระเทียมจีนลงภาชนะสำหรับตุ๋น",
              "ราดน้ำมันรำข้าวให้ท่วมกระเทียม แล้วใส่โรสแมรี่ 3–4 กิ่ง",
              "ตุ๋นด้วยไฟอ่อน 6–7 นาที",
            ],
            outputs: {
              garlicCloves: "กระเทียมกงฟี 3–5 กลีบต่อจาน; ถ้ากลีบใหญ่และสวยใช้ 3 กลีบ",
              garlicOil: "น้ำมันกระเทียม 1 ช้อนโต๊ะต่อจาน",
              relationship: "เป็นผลผลิตร่วมจากรอบกงฟีเดียวกัน; ห้ามคิดต้นทุนวัตถุดิบ batch ซ้ำให้แต่ละผลผลิต",
            },
            yieldState: "ยังไม่ได้กำหนดผลผลิตต่อรอบ",
            storage: {
              shelfLife: "ใช้ให้หมดภายใน 2 วันหลังผลิต",
              container: "ภาชนะใส่อาหารสะอาดมีฝาปิด เช่น กล่องพลาสติกหรือแก้ว; ไม่บังคับชนิดภาชนะ",
              temperature: "ตู้เย็นช่องธรรมดา",
              condition: "เก็บกระเทียมให้จมอยู่ในน้ำมันตลอดเวลา",
            },
            serviceHandling: "ตักปริมาณที่จะใช้จากตู้เย็นแล้วนำลงกระทะในขั้นตอนปรุงได้เลย; ไม่ต้องต้มกระเทียมซ้ำแยกต่างหาก",
          },
        },
        dishPolicies: {
          "RCP-022": {
            picanhaFinishMode: "servedOnRice",
          },
          "RCP-023": {
            picanhaFinishMode: "servedOnRice",
            cookedJasmineRice: "180 g ต่อจาน",
            basil: {
              mixedQuantity: "20 g",
              ratio: "กะเพราแดง:กะเพราขาว 1:1",
              kitchenUsage: "ตักจากกะเพราที่ผสมรวมแล้ว ไม่แยกชั่งสองชนิดต่อจาน",
            },
            riceMethod: [
              "ตั้งกระทะ ใส่น้ำมันพืช 1 ช้อนชาและรอให้ร้อน",
              "ใส่ข้าวหอมมะลิหุงสุก 180 กรัมแล้วผัดให้กระจายทั่ว",
              "ใส่ซอสตามระดับความเผ็ดที่เลือกแล้วผัดให้เคลือบข้าว",
              "ใส่ใบกะเพราผสมแดง–ขาว 1:1 จำนวน 20 กรัม ผัดเร็ว ๆ ให้ใบสลดและมีกลิ่นหอม",
              "ปิดไฟแล้วตักข้าวคลุกกะเพราใส่จาน",
            ],
            service: "วางพิคานย่าที่จี่ พัก และหั่นแล้วด้านข้างข้าวคลุกกะเพรา เสิร์ฟ RCP-014 พริกน้ำปลา 20 g แยกในถ้วย 1 oz โดยไม่ใส่แตงกวา",
            sauceModes: {
              normal: "SRCP-009 ซอสกะเพราเผ็ดปกติ 1 ช้อนโต๊ะ",
              mild: "SRCP-009 ซอสกะเพราเผ็ดปกติ 1/2 ช้อนโต๊ะ",
              noChili: "RCP-015 ซอสอเนกประสงค์ 1 ช้อนโต๊ะ + น้ำตาลทรายไม่ขัดสี 1/2 ช้อนชา",
              retired: "SRCP-008 ซอสกะเพราเผ็ดน้อยเลิกผลิตแล้ว",
            },
          },
          "RCP-055": {
            picanhaFinishMode: "steakPlate",
            garlicConfit: {
              name: "กระเทียมจีนกงฟี",
              componentRecipeId: "candidate:prepared:กระเทียมจีนกงฟี",
              garlicCloves: "3–5 กลีบ; ถ้ากลีบใหญ่และสวยใช้ 3 กลีบ",
              garlicOil: "1 ช้อนโต๊ะ",
            },
            galangalDip: {
              name: "น้ำจิ้มข่า",
              quantity: "20 g",
              container: "ถ้วย 1 oz",
              service: "แยกเสิร์ฟ",
            },
            service: "อุ่นน้ำมันกระเทียม 1 ช้อนโต๊ะและกระเทียมจีนกงฟี 3–5 กลีบในกระทะ (ถ้ากลีบใหญ่และสวยใช้ 3 กลีบ) แล้วจัดพร้อมพิคานย่าที่จี่ พัก และหั่น กับน้ำจิ้มข่า 20 g แยกในถ้วย 1 oz",
          },
          "RCP-069": {
            picanhaFinishMode: "servedOnRice",
            cookedJapaneseRice: "180 g ต่อจาน",
            stirFriedVegetables: {
              componentRecipeId: "SRCP-015",
              quantity: "1 ชุดตามสูตร",
              placement: "วางข้างพิคานย่าบนข้าว",
              vegetables: [
                { name: "กะหล่ำปลี", quantity: "25 g" },
                { name: "แครอทหั่นเส้น", quantity: "25 g" },
              ],
              preCookLabel: "ลวกผักด้วยไมโครเวฟ",
              preCookMethod: [
                "ใส่กะหล่ำปลีและแครอทลงในภาชนะ เติมน้ำสะอาดให้พอท่วมผัก",
                "นำเข้าไมโครเวฟไฟสูง 2 นาที จากนั้นเทน้ำทิ้งและพักให้สะเด็ดน้ำก่อนนำไปผัด",
              ],
              stirFrySeasoning: [
                { name: "น้ำมันถั่วเหลือง", quantity: "1 ช้อนชา" },
                { name: "RCP-015 ซอสอเนกประสงค์", quantity: "1 ช้อนชา" },
                { name: "โชยุ", quantity: "1 g" },
                { name: "น้ำมันงา", quantity: "1 g" },
                { name: "งาขาวคั่ว", quantity: "1 g" },
              ],
            },
            seafoodDip: {
              quantity: "20 g",
              container: "ถ้วย 1 oz",
              service: "แยกเสิร์ฟ",
            },
            yakinikuSauce: {
              componentRecipeId: "SRCP-014",
              quantity: "3 ช้อนโต๊ะ",
              usage: "ราดให้ทั่วพิคานย่าและผัก",
              water: "100 g ต่อสูตรผลิต",
            },
          },
        },
        sizeOptions: {
          protein: ["100 g", "200 g"],
          rule: "เปลี่ยนเฉพาะปริมาณเนื้อ; ข้าว ไข่ เครื่องปรุง และเครื่องเคียงคงเดิม",
        },
        donenessTable: {
          columns: ["ระดับความสุก", "ยกออกจากกระทะ", "เป้าหมายหลังพัก 3 นาที"],
          rows: [
            ["Rare", "48–50°C", "50–52°C"],
            ["Medium rare", "50–52°C", "52–55°C"],
            ["Medium", "56–58°C", "58–60°C"],
            ["Medium well", "60–62°C", "อย่างน้อย 63°C"],
            ["Well done", "68–70°C", "อย่างน้อย 71°C"],
          ],
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-016-water-quantity")?.selectedValue)
      .toEqual({
        water: "120 g",
        correctedMethodStep: "พอส่วนผสมทุกอย่างเข้ากัน นำน้ำพริกและกระเทียมที่ปั่นไว้มาเทผสมรวมกัน จากนั้นเติมน้ำต้มสุก 120 กรัม",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-007b-spice-bag-method")?.selectedValue)
      .toEqual({
        methodSteps: [
          "สับข่าเหลืองหยาบ แล้วโขลกหยาบ",
          "คั่วข่าเหลืองที่โขลกแล้วจนแห้ง",
          "บุบอบเชยพอหยาบ แล้วคั่วจนหอมโดยไม่ให้ไหม้",
          "คั่วโป๊ยกั๊กจนหอม",
          "คั่วพริกไทยดำเม็ด",
          "โขลกกระเทียมจีนหยาบ",
          "โขลกรากผักชีทั้งรากหยาบ",
          "ใส่กระเทียมจีน รากผักชี เครื่องเทศที่คั่วไว้ทั้ง 4 ชนิด และเครื่องเทศอื่นทั้งหมดตามสูตรลงในถุงผ้าสำหรับต้ม แล้วมัดปากถุงให้แน่น",
          "แบ่งใช้ 1 ถุงต่อหม้อเบอร์ 50; สามารถทำเป็นถุงไว้และเก็บในช่องแช่แข็งได้",
        ],
        remainingMethodState: "ต้นฉบับไม่ระบุเวลาและอุณหภูมิการคั่ว รวมถึงอายุเก็บในช่องแช่แข็ง",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-004-origin-method")?.selectedValue)
      .toMatchObject({
        methodSteps: [
          "คั่วพริกจินดาแดง พริกจินดาเขียว และกระเทียมทั้งเปลือกจนหอม",
          "ใส่รากผักชี พริก และกระเทียมที่คั่วไว้ลงในเครื่องปั่น",
          "ปั่นส่วนผสมจนละเอียด",
          "ตักใส่โถ แล้วเติมน้ำส้มสายชูให้ท่วมส่วนผสม",
          "ปิดฝาและดองไว้ 5 วันก่อนนำมารับประทานหรือใช้งาน",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-005-origin-method")?.selectedValue)
      .toMatchObject({
        methodSteps: [
          "ปั่นกระเทียมจีนทั้งเปลือก",
          "ตั้งน้ำมันปาล์มให้ร้อน",
          "เมื่อน้ำมันร้อน ใส่กระเทียมแล้วคนตลอดเวลา",
          "เมื่อกระเทียมเหลืองและลอยตัวขึ้น ใช้กระชอนตักออกแล้วพักให้สะเด็ดน้ำมัน",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-006-origin-method")?.selectedValue)
      .toMatchObject({
        methodSteps: [
          "ทำพริกผัดต่อทันทีหลังทำกระเทียมเจียว ขณะที่น้ำมันกระเทียมเจียวยังร้อน",
          "ใส่น้ำมันกระเทียมเจียว 300 กรัมลงในกระทะ",
          "ใส่กระเทียมจีนปอกเปลือกและหอมแดงปอกเปลือกลงในกระทะ",
          "ละลายกะปิในน้ำมะขามเปียก",
          "เทส่วนผสมกะปิและน้ำมะขามเปียกลงในกระทะ แล้วตุ๋นกระเทียมกับหอมแดงจนนิ่ม",
          "ตักส่วนผสมทั้งหมดใส่เครื่องปั่นโดยไม่นำน้ำมันไปปั่น แล้วปั่นจนละเอียด",
          "เทพริกป่นลงในกระทะที่มีน้ำมัน เทส่วนผสมที่ปั่นแล้วกลับลงไป และคลุกเคล้าให้เข้ากัน",
          "ถ้าส่วนผสมแห้งเกินไป ให้เติมน้ำมันกระเทียมเจียวเพิ่มตามความเหมาะสม โดยยังไม่กำหนดปริมาณ",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-15-srcp-019-five-serving-production")?.selectedValue)
      .toMatchObject({
        yield: "5 ถุง / 5 เสิร์ฟ",
        pieceTarget: "ประมาณ 10 g ต่อชิ้น",
        method: [
          "หั่นเนื้อตุ๋น 375 กรัมเป็นชิ้นประมาณ 10 กรัม",
          "ใส่น้ำซุปจากหม้อหุงข้าว 1 ลิตรและน้ำเปล่า 1 ลิตรลงหม้อ",
          "ใส่เนื้อแล้วตุ๋นต่อ 45 นาที",
          "ใส่ซีอิ๊วขาว Amoy, MAGGI Seasoning Hong Kong, น้ำตาลทรายไม่ขัดสี และผงชูรสอย่างละ 1 ช้อนโต๊ะ แล้วคนให้เข้ากัน",
          "เร่งไฟจนเดือดแล้วใส่เหล้าจีน 1 ช้อนโต๊ะ",
          "ผสมแป้งมันฮ่องกง 1 ช้อนโต๊ะและแป้งข้าวโพด 1 ช้อนโต๊ะกับน้ำ 120 ml",
          "ขณะน้ำเดือด ค่อย ๆ เติมน้ำแป้งและคนตลอดเวลา",
          "เมื่อข้นแล้วลดเป็นไฟกลางค่อนอ่อนและตุ๋นต่อ 5 นาที",
          "แบ่งบรรจุ 5 ถุงสำหรับ 5 เสิร์ฟ",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-15-rcp-039-distinct-maggi-components")?.selectedValue)
      .toMatchObject({
        marinatedBeef: { component: "RCP-035", serviceUsage: "75 g ต่อเสิร์ฟ" },
        finishingSauce: {
          component: "SRCP-021",
          batch: {
            oysterSauceMaeKrua: "150 g",
            thaiGreenCapMaggi: "225 ml",
            unrefinedSugar: "120 g",
            msg: "60 g",
            finalVolume: "600 ml",
          },
          serviceUsage: "1 ช้อนโต๊ะ + 1 ช้อนชา",
          method: [
            "ชั่งหรือตวงซอสหอยนางรมแม่ครัว ซอสแม็กกี้ฝาเขียว น้ำตาลทรายไม่ขัดสี และผงชูรสลงภาชนะตวง",
            "คนจนน้ำตาลและผงชูรสละลายหมด หากไม่ละลายให้อุ่นไฟอ่อนโดยห้ามเดือด",
            "เติมน้ำเปล่าจนปริมาตรรวม 600 ml แล้วคนให้เข้ากัน",
            "ใส่ขวด ปิดฝา และติดวันที่ผสม",
            "เขย่าขวดก่อนตักใช้ทุกครั้ง",
            "ตรวจล็อตแรกให้ได้ 600 ml หรือ 30 เสิร์ฟ หากเหลือหรือขาดให้ปรับเฉพาะปริมาณน้ำ",
          ],
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-15-rcp-011-current-composition")?.selectedValue)
      .toMatchObject({
        menuComposition: {
          mincedBeef: "75 g ต่อเสิร์ฟ",
          softEggComponent: "RCP-026 จำนวน 1 เสิร์ฟ",
        },
        method: [
          "ชั่งน้ำปลา น้ำตาลทรายขาว ซีอิ๊วดำ และผงชูรสลงภาชนะตวง",
          "คนจนน้ำตาลและผงชูรสละลายหมด หากไม่ละลายให้อุ่นไฟอ่อนโดยห้ามเดือด",
          "เติมน้ำเปล่าจนปริมาตรรวม 300 ml แล้วคนให้เข้ากัน",
          "ใส่ขวด ปิดฝา และติดวันที่ผสม",
          "เขย่าขวดก่อนตักใช้ทุกครั้ง",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-008-009-intentional-salt-variants")?.selectedValue)
      .toMatchObject({
        sharedBatchBasis: "เนื้อสันนอกดิบ 1000 g ต่อสูตร",
        variants: {
          "RCP-008": { usage: "เนื้อแดด (กับแกล้ม)", seaSalt: "2 g" },
          "RCP-009": { usage: "เนื้อแดด (ข้าวขยำ)", seaSalt: "4 g" },
        },
        sharedMethod: [
          "หมักเนื้อตามสูตร 1 ชั่วโมง",
          "หากแดดแรง ตาก 1 ชั่วโมง จากนั้นกลับด้านและตากต่ออีก 30 นาที",
          "หากแดดไม่แรง ตากต่อเนื่อง 3 ชั่วโมงโดยไม่ต้องกลับด้าน",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-003-current-one-kilogram-formula")?.selectedValue)
      .toMatchObject({
        batchBasis: "เนื้อสะโพก 1 kg",
        ingredients: [
          { name: "เนื้อสะโพกก้อน (ดิบ)", quantity: "1000 g" },
          { name: "โชยุ (ARO)", quantity: "40 ml" },
          { name: "ซอสหอยนางรม (ไฮนซ์)", quantity: "40 g" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "8 g" },
          { name: "ผงเบนลี่", quantity: "1 ซอง" },
          { name: "น้ำมันปาล์ม", quantity: "40 g" },
          { name: "น้ำแข็ง", quantity: "60 ml", fallback: "ถ้าไม่มีใช้น้ำเย็น 60 ml" },
        ],
        method: [
          "คลี่เนื้อสะโพกที่หั่นแล้วไม่ให้ชิ้นเนื้อติดกัน",
          "ใส่โชยุ ซอสหอยนางรม น้ำตาลทรายไม่ขัดสี ผงเบนลี่ น้ำมันปาล์ม และน้ำแข็ง หากไม่มีน้ำแข็งให้ใช้น้ำเย็นแทน",
          "ขยำจนเครื่องปรุงซึมเข้าเนื้อและเนื้อมีลักษณะเนียนนุ่ม",
          "บรรจุถุงละ 1 กิโลกรัม แล้วเก็บรักษาความเย็น",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-014-current-fish-sauce-formula")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "พริกขี้หนู", quantity: "60 g" },
          { name: "กระเทียมจีน", quantity: "160 g" },
          { name: "น้ำปลาทิพรส", quantity: "250 g", measurementMethod: "ชั่ง" },
          { name: "น้ำต้มสุก", quantity: "50 ml" },
          { name: "น้ำมะนาวขวดฟ้าไทย", quantity: "15 ml" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "15 g" },
          { name: "ผงชูรส (อายิโนะโมะโต๊ะ)", quantity: "5 g" },
        ],
        method: [
          "หั่นพริกขี้หนูและกระเทียมจีนเป็นชิ้นบาง ๆ",
          "ใส่น้ำมะนาวขวดฟ้าไทย ผงชูรส และน้ำตาลทรายไม่ขัดสี แล้วคลุกจนน้ำตาลและผงชูรสละลาย",
          "เทน้ำปลาทิพรสและน้ำต้มสุกลงโหล แล้วคนให้เข้ากัน",
          "ใส่พริกขี้หนูและกระเทียมจีนที่คลุกเครื่องปรุงไว้ลงในโหล แล้วคนให้เข้ากัน",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-020-current-batch")?.selectedValue)
      .toMatchObject({
        batch: "505 g",
        batchMeaning: "ผลรวมวัตถุดิบตามใบสูตร ไม่ใช่น้ำหนักผลผลิตหลังเคี่ยวที่ชั่งจริง",
        ingredients: [
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "100 g" },
          { name: "น้ำปลาทิพรส", quantity: "100 g" },
          { name: "น้ำตาลมะพร้าว", quantity: "55 g" },
          { name: "น้ำเปล่า", quantity: "250 g" },
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-021-service-seasoning")?.selectedValue)
      .toMatchObject({
        base: { component: "RCP-020", quantity: "1 ช้อนโต๊ะ" },
        addedAtService: [
          { name: "น้ำมะนาวสด", quantity: "1 ช้อนชา" },
          { name: "ผงชูรส", quantity: "ปลายช้อน" },
        ],
        preservedIngredient: { name: "หอมอินเดีย", quantity: "10 g" },
        channelService: {
          commonAssembly: "จัดข้าว ผัก และเนื้อแดดเดียวบนจานหรือในกล่อง โดยยังไม่ใส่กระเทียมกรอบ",
          dineIn: "ราดน้ำยำที่ผสมแล้วลงบนข้าว และโรยกระเทียมกรอบบนจาน",
          delivery: "ใส่น้ำยำที่ผสมแล้วในถ้วยแยก และใส่กระเทียมกรอบในถุงซิปแยก",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-058-dumpling-system")?.selectedValue)
      .toMatchObject({
        identity: {
          canonicalSellable: { recipeCode: "RCP-058", name: "เกี๊ยวทอดเนื้อสับ" },
          legacyAlias: { recipeCode: "RCP-024", canonicalRecipeCode: "RCP-058" },
          dip: { recipeCode: "RCP-024A", name: "น้ำจิ้มเกี๊ยว" },
          filling: {
            recipeId: "candidate:prepared:ไส้เกี๊ยวเนื้อสับ",
            kind: "prepared_recipe",
          },
        },
        fillingBatch: {
          ingredients: [
            { name: "เนื้อวัวบดละเอียด", quantity: "100 g" },
            { name: "รสดี", quantity: "3 g" },
            { name: "ผงชูรส", quantity: "2 g" },
            { name: "ผงหมักเนื้อ Bentley", quantity: "1/2 ช้อนชา" },
            { name: "น้ำแข็งก้อนเล็ก", quantity: "3 ก้อน" },
          ],
          storage: {
            refrigerated: "ตู้เย็นช่องธรรมดา ไม่เกิน 2 วัน",
            frozen: "ไม่เกิน 1 สัปดาห์",
          },
        },
        sellableAssembly: {
          wrappers: "7 แผ่น",
          filling: "14 g รวมทั้ง 7 ชิ้น (ประมาณ 2 g ต่อแผ่น)",
          dip: "RCP-024A น้ำจิ้มเกี๊ยว 15 g แยกถ้วยเล็ก",
        },
        fryerOil: {
          classification: "shared_process_consumable",
          instruction: "น้ำมันอยู่ในหม้อทอดและใช้หมุนเวียนหลายออเดอร์; ไม่ตวง 30 ml ต่อชุด",
        },
        deferredRecipeIds: ["RCP-058"],
        integrationState: "deferred_missing_recipe_master",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-025-current-soup")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "หอมแดง", quantity: "2 ลูก" },
          { name: "มะเขือเทศ", quantity: "1/2 ลูก", preparation: "หั่น 4 ชิ้น" },
          { name: "ผักชีไทยและต้นหอม", quantity: "15 g รวม" },
          {
            name: "พริกแดงจินดา",
            quantity: "ตามระดับความเผ็ด",
            levels: { none: "0 เม็ด", spicy: "1 เม็ด", verySpicy: "2 เม็ด" },
          },
          { name: "ไข่ไก่", quantity: "1 ฟอง" },
          { name: "คนอร์", quantity: "1/2 ช้อนชา" },
          { name: "น้ำปลา", quantity: "1 ช้อนชา" },
          { name: "ซีอิ๊วขาว", quantity: "1 ช้อนชา" },
          { name: "น้ำตาล", quantity: "1/2 ช้อนชา" },
          { name: "ผงชูรส", quantity: "1/2 ช้อนชา" },
          { name: "น้ำเปล่า", quantity: "300 g" },
        ],
        heatLevels: {
          none: "พริกแดงจินดา 0 เม็ด",
          spicy: "พริกแดงจินดา 1 เม็ด",
          verySpicy: "พริกแดงจินดา 2 เม็ด",
        },
        yieldState: "หนึ่งชุดตามสูตร; ไม่รับรองค่า batch 129 g จากเอกสารต้นทุน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-024a-current-dumpling-dip")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "น้ำจิ้มโอชา", quantity: "250 g" },
          { name: "งาขาวคั่ว", quantity: "15 g" },
          { name: "พริกแห้งคั่วป่นหยาบ", quantity: "25 g" },
        ],
        batch: "290 g (ผลรวมวัตถุดิบ)",
        storage: {
          container: "ขวดสะอาดปิดฝาสนิท",
          temperature: "ตู้เย็นช่องธรรมดา",
          shelfLife: "ประมาณ 7 วัน",
        },
        serving: "15 g ต่อเกี๊ยวทอด 7 ชิ้น แยกถ้วยเล็ก",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-030-current-chrysanthemum-drink")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "ดอกเก๊กฮวยรวมเม็ดพุด", quantity: "1 ถุง" },
          { name: "น้ำเปล่า", quantity: "2 แกลลอน" },
          { name: "น้ำตาลทรายขาว", quantity: "1.4 kg" },
          { name: "ใบเตย", quantity: "1 มัด" },
        ],
        yield: { quantity: "ประมาณ 53 ขวด", container: "ขวดพลาสติก 220 ml" },
        unitPolicy: "คงหน่วย 1 ถุงและ 2 แกลลอนตามหน้างานจนกว่าจะมีน้ำหนักหรือปริมาตรที่ชั่งยืนยัน",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-031-current-roselle-drink")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "กระเจี๊ยบแห้ง", quantity: "1 ถุง" },
          { name: "พุทราจีน", quantity: "1 ถุง" },
          { name: "น้ำเปล่า", quantity: "2 แกลลอน" },
          { name: "ใบเตย", quantity: "1 มัด" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "1.4 kg" },
          { name: "เกลือสมุทร", quantity: "30 g" },
        ],
        yield: { quantity: "ประมาณ 53 ขวด", container: "ขวดพลาสติก 220 ml" },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-032-current-lemongrass-drink")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "ตะไคร้", quantity: "2 ถุง" },
          { name: "ใบเตย", quantity: "1 มัด" },
          { name: "น้ำเปล่า", quantity: "2 แกลลอน" },
          { name: "น้ำตาลทรายขาว", quantity: "1.3 kg" },
        ],
        yield: { quantity: "ประมาณ 53 ขวด", container: "ขวดพลาสติก 220 ml" },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-rcp-033-current-bael-drink")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "มะตูมแห้ง", quantity: "1 ถุง" },
          { name: "ใบเตย", quantity: "1 มัด" },
          { name: "น้ำเปล่า", quantity: "2 แกลลอน" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "1.4 kg" },
        ],
        yield: {
          quantity: "ประมาณ 53 ขวด",
          container: "ขวดพลาสติก 220 ml",
          equivalent: "11660 ml ตามจำนวนขวด",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-015-current-multipurpose-sauce")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "ซอสหอยนางรม (แม่ครัว)", quantity: "500 g" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "75 g" },
          { name: "ซอสปรุงรสฝาเขียว (ภูเขาทอง)", quantity: "38 g" },
          { name: "คนอร์ไก่ฮ่องกง", quantity: "60 g" },
          { name: "พริกไทยขาวป่น", quantity: "2.5 g" },
          { name: "เหล้าจีน (ตราเจดีย์)", quantity: "25 g", measurementMethod: "ชั่ง" },
          { name: "ผงชูรส ARO", quantity: "50 g" },
        ],
        storage: {
          temperature: "0–5°C",
          shelfLife: "ประมาณ 1 เดือนหลังผลิต",
          container: "ภาชนะสะอาดปิดสนิท",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-016-current-fried-rice-powder")?.selectedValue)
      .toMatchObject({
        ingredients: [
          { name: "เกลือสมุทร", quantity: "10 g" },
          { name: "ผงปรุงรสฮ่องกง", quantity: "20 g" },
          { name: "ผงชูรส ARO", quantity: "20 g" },
          { name: "คนอร์ไก่ฮ่องกง", quantity: "40 g" },
          { name: "น้ำตาลทรายไม่ขัดสี", quantity: "60 g" },
        ],
        formulaWeight: "150 g",
        storage: {
          shelfLife: "ใช้ให้หมดภายใน 1 เดือนหลังผลิต",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-cooked-japanese-rice-current-formula")?.selectedValue)
      .toMatchObject({
        batch: {
          rice: "500 g",
          water: "700 g",
          oil: "10 g",
          oilChoice: "น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง",
        },
        method: [
          "นำข้าวมาซาวหรือล้างข้าว 6–8 รอบ",
          "เมื่อล้างข้าวเสร็จ ใส่น้ำมันรำข้าวหรือน้ำมันถั่วเหลือง 10 กรัม แล้วคลุกเคล้าให้เข้ากัน จากนั้นเติมน้ำสะอาด 700 กรัม และพักทิ้งไว้ 10 นาทีก่อนนำไปหุง",
          "เมื่อครบเวลาพัก นำข้าวไปหุง 35 นาที",
          "เมื่อหุงครบเวลา ใช้ไม้พายซุยข้าวเพื่อไม่ให้ข้าวแฉะเกินไป จากนั้นพักไว้ในหม้อ",
        ],
        storage: {
          container: "กล่องพลาสติก",
          condition: "แช่ตู้เย็นช่องธรรมดา",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-017-current-basil-menu-family")?.selectedValue)
      .toMatchObject({
        common: {
          cookedJasmineRice: "180 g ต่อจาน",
          vegetableOil: "1 ช้อนชา",
          mixedBasil: {
            quantity: "15 g",
            ratio: "กะเพราแดง:กะเพราขาว 1:1",
            kitchenUsage: "ผสมรวมก่อนใช้ ไม่แยกชั่งสองชนิดต่อจาน",
            purchasingExample: "ซื้อวันละอย่างละครึ่งกิโลกรัม",
          },
          side: "RCP-014 พริกน้ำปลา 20 g ใส่ถ้วย 1 oz",
        },
        sauceModes: {
          normal: "SRCP-009 ซอสกะเพราเผ็ดปกติ 1 ช้อนโต๊ะ",
          mild: "SRCP-009 ซอสกะเพราเผ็ดปกติ 1/2 ช้อนโต๊ะ",
          noChili: "RCP-015 ซอสอเนกประสงค์ 1 ช้อนโต๊ะ + น้ำตาลทรายไม่ขัดสี 1/2 ช้อนชา",
          retired: "SRCP-008 ซอสกะเพราเผ็ดน้อยเลิกผลิตแล้ว",
        },
        menus: {
          "RCP-017A": { name: "ข้าวกะเพราเนื้อโคขุนสับ", stock: "ไม่ใส่" },
          "RCP-017C": { name: "ข้าวกะเพราเนื้อตุ๋น", protein: "เนื้อตุ๋น 75 g" },
          "RCP-017E": {
            name: "ข้าวกะเพราเสือร้องไห้",
            preCook: "ผัดในกระทะโดยตรง ไม่ย่างก่อน",
            stock: "RCP-029 น้ำสต๊อกเนื้อ 1 ช้อนโต๊ะ",
          },
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-rcp-019-current-gyudon")?.selectedValue)
      .toMatchObject({
        main: {
          beef: "เนื้อเสือร้องไห้ออส 75 g แบ่งบรรจุถุงสำหรับกิวด้ง",
          cookedJapaneseRice: "180 g",
          vegetableOil: "1/2 ช้อนชา",
        },
        garnish: [
          { name: "ต้นหอมซอย", quantity: "1/2 ช้อนชา" },
          { name: "ขิงดองแดง", quantity: "5 g" },
          { name: "พริกป่นญี่ปุ่น", quantity: "2.5 g", usage: "โรยหรือแยกเสิร์ฟ ไม่ใส่ลงผัด" },
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-15-rcp-018-service-measures")?.selectedValue)
      .toMatchObject({
        menuComposition: [
          { name: "เนื้อตุ๋น (เนื้อชายโครง)", quantity: "75 g" },
          { name: "RCP-015 ซอสอเนกประสงค์", quantity: "1/2 ช้อนโต๊ะ" },
          { name: "แตงกวา", quantity: "3 ชิ้น" },
          { name: "RCP-014 พริกน้ำปลา", quantity: "1 ช้อนโต๊ะ" },
        ],
        method: [
          "ตั้งกระทะไฟกลาง ใส่น้ำมันพืช 1 ช้อนโต๊ะ แล้วทอดเนื้อตุ๋น 75 กรัมจนเริ่มมีสีเข้ม",
          "ใส่กระเทียมปั่น 1 ช้อนโต๊ะ แล้วผัดจนสุกเหลืองและมีกลิ่นหอม",
          "ใส่ RCP-015 ซอสอเนกประสงค์ 1/2 ช้อนโต๊ะ แล้วผัดจนซอสเคลือบเนื้อและแห้งดี",
          "ตักใส่จานแล้วโรยกระเทียมเจียว 1/2 ช้อนชา",
          "เสิร์ฟพร้อมแตงกวา 3 ชิ้นและ RCP-014 พริกน้ำปลา 1 ช้อนโต๊ะ",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-15-rcp-027-station-measures")?.selectedValue)
      .toMatchObject({
        mainComponents: [
          { name: "เนื้อเสือร้องไห้ออส", quantity: "75 g ต่อเสิร์ฟ" },
          {
            name: "ข้าวหอมมะลิหุงสุก",
            quantity: "180 g ต่อเสิร์ฟ",
            costEvidence: "ข้าวหอมมะลิดิบ 80 g",
          },
        ],
        supportingIngredients: [
          { name: "ข้าวคั่ว", quantity: "5 g" },
          { name: "ผักชีฝรั่ง", quantity: "5 g" },
          { name: "พริกป่น", quantity: "4 g" },
        ],
        method: [
          "หั่นเนื้อเสือร้องไห้ออสที่สไลซ์มาแล้วเป็นชิ้นพอดีคำ แล้วนำไปย่างจนสุก",
          "ต้มน้ำสต๊อกเนื้อที่ผสมแล้ว 4 ช้อนโต๊ะให้เดือด แล้วเทลงอ่างผสม",
          "ใส่เนื้อย่าง ผงลาบรสดี น้ำปลา ผงชูรส RCP-020 น้ำยำ น้ำมะนาวสด และพริกป่น แล้วคลุกให้เข้ากัน",
          "ใส่หอมแดง ผักชีฝรั่ง และข้าวคั่ว โดยแบ่งผักชีฝรั่งและข้าวคั่วบางส่วนจากปริมาณรวมไว้ตกแต่ง แล้วคลุกเบา ๆ",
          "ตักราดบนข้าวหอมมะลิหุงสุก 180 กรัม แล้วตกแต่งด้วยผักชีฝรั่งและข้าวคั่วที่แบ่งไว้",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-srcp-017-second-seasoning-soup-integration")?.selectedValue)
      .toMatchObject({
        targetRecipeId: "RCP-002",
        integrationState: "เทชุดปรุงทั้งหมดลงในหม้อน้ำซุป RCP-002; ไม่ใช่ซอสหรือผลผลิตแยก",
        yieldState: "ไม่มีผลผลิตแยก; ใช้ชุดปรุงทั้งหมดกับน้ำซุปหนึ่ง batch",
        method: [
          "ปั่นม้ามตุ๋น 50 กรัม ใบเตย 3 ใบ และข่า 2 แว่นรวมกัน",
          "เทส่วนผสมที่ปั่นแล้ว พร้อมซอสถั่วเหลืองคิคโคแมน 20 ml ซอสลับสำหรับซุป V3 150 ml น้ำตาลกรวด 100 กรัม รสดี ผงปรุงรสเนื้อ 70 กรัม และเกลือ 5 กรัม ลงในหม้อน้ำซุป RCP-002",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-srcp-018-current-mixing-and-storage")?.selectedValue)
      .toMatchObject({
        ingredientInputTotal: "330 กรัม",
        storage: "ใส่ภาชนะปิดสนิท เก็บที่อุณหภูมิห้อง",
        shelfLifeState: "ยังไม่ยืนยันอายุการเก็บ",
        yieldState: "ยังไม่ยืนยันน้ำหนักผลผลิตหลังผสม; ไม่อนุมานจากผลรวมวัตถุดิบ 330 กรัม",
        method: [
          "ชั่งน้ำตาลทรายไม่ขัดสี 90 กรัม รสดีเนื้อ 120 กรัม ผงชูรส 90 กรัม และเกลือ 30 กรัม แล้วคลุกให้เข้ากันสม่ำเสมอ",
          "ใส่ผงคั่วพริกเกลือลงในภาชนะปิดสนิท แล้วเก็บที่อุณหภูมิห้อง",
        ],
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-srcp-007-fried-garlic-byproduct")?.selectedValue)
      .toMatchObject({
        sourceRecipeId: "SRCP-005",
        relationship: "เป็นน้ำมันที่เหลือจากการทำ SRCP-005 กระเทียมเจียว ไม่ใช่น้ำมันจากกระเทียมกงฟี",
        recipePolicy: "SRCP-007 ไม่มี BOM หรือวิธีผลิตซ้ำ; อ้างรอบผลิตเดียวกับ SRCP-005",
        costPolicy: "เป็นผลผลิตร่วมจากรอบผลิตเดียวกัน; ห้ามคิดต้นทุนวัตถุดิบซ้ำให้ SRCP-005 และ SRCP-007",
        yieldState: "ยังไม่ยืนยันปริมาณน้ำมันกระเทียมเจียวที่ได้ต่อรอบ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-004-origin-method")?.selectedValue)
      .toMatchObject({
        currentBatch: {
          ingredients: [
            { name: "พริกแดงจินดา", quantity: "500 g" },
            { name: "พริกเขียวจินดา", quantity: "500 g" },
            { name: "กระเทียมทั้งเปลือก", quantity: "200 g" },
            { name: "รากผักชี", quantity: "50 g" },
            { name: "น้ำส้มสายชู", quantity: "5 L" },
          ],
        },
        originalLineage: {
          ingredients: [
            { name: "พริกแดงจินดา", quantity: "1 kg" },
            { name: "พริกเขียวจินดา", quantity: "1 kg" },
            { name: "กระเทียมจีน", quantity: "400 g" },
            { name: "รากผักชี", quantity: "90 g" },
            { name: "น้ำส้มสายชู", quantity: "10 L", addition: "ใส่ 2 รอบ" },
          ],
          comparisonState: "ห้ามสรุปว่าสูตรปัจจุบันเป็นครึ่งหนึ่งของสูตรดั้งเดิม เพราะปริมาณรากผักชีไม่เป็นสัดส่วนเดียวกัน",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-005-origin-method")?.selectedValue)
      .toMatchObject({
        currentBatch: {
          ingredients: [
            { name: "กระเทียมจีนทั้งเปลือก", quantity: "5 kg" },
            { name: "น้ำมันปาล์ม", quantity: "5000 ml" },
          ],
        },
        originalLineage: {
          palmOil: "น้ำมันปาล์มขนาดธรรมดา 2 ขวด",
          volumeState: "ยังไม่ทราบปริมาตรต่อขวด จึงห้ามคำนวณอัตราขยาย batch",
        },
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-16-srcp-006-origin-method")?.selectedValue)
      .toMatchObject({
        currentBatch: {
          ingredients: [
            { name: "หอมแดงปอกเปลือก", quantity: "200 g" },
            { name: "กระเทียมจีนปอกเปลือก", quantity: "200 g" },
            { name: "กะปิ", quantity: "30 g" },
            { name: "น้ำมะขามเปียก", quantity: "200 g" },
            { name: "น้ำมันกระเทียมเจียว", quantity: "300 g", componentRecipeId: "SRCP-007" },
            { name: "พริกป่น", quantity: "1 kg" },
          ],
        },
        adjustment: "ถ้าแห้งสามารถเติมน้ำมันกระเทียมเจียวเพิ่มได้ โดยยังไม่ยืนยันปริมาณ",
      });
    expect(parsed.decisions.find(({ decisionId }) =>
      decisionId === "owner-2026-08-17-retired-legacy-preparations")?.selectedValue)
      .toMatchObject({
        retiredRecipes: [
          { recipeId: "RCP-007", supersededBy: "RCP-007B" },
          { recipeId: "SRCP-008", replacement: "SRCP-009" },
        ],
        mildBasilMode: "ใช้ SRCP-009 ซอสกะเพราเผ็ดปกติครึ่งหนึ่งของปริมาณสูตรปกติ",
      });
  });

  it("fails closed if an artifact grants database authority", () => {
    expect(() => parseOwnerRecipeDecisionSet({
      schemaVersion: "cookbook-owner-recipe-decisions-v1",
      decisionSetId: "unsafe",
      policy: {
        sourceLed: true,
        dryRunOnly: true,
        v6Mutation: false,
        databaseWrite: true,
        publication: false,
        deployment: false,
      },
      decisions: [{}],
    })).toThrow("OWNER_DECISION_POLICY_MUST_FAIL_CLOSED");
  });

  it("rejects duplicate decision ids", () => {
    const parsed = JSON.parse(decisionArtifact) as {
      decisions: unknown[];
    };
    parsed.decisions.push(structuredClone(parsed.decisions[0]));
    expect(() => parseOwnerRecipeDecisionSet(parsed)).toThrow("DUPLICATE_OWNER_DECISION_ID");
  });
});
