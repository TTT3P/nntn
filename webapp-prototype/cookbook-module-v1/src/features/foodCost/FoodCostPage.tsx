import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { CookbookV6Document } from "../../domain/cookbookV6/types.ts";
import { calculateRecipeFoodCost } from "../../domain/foodCost/calculateRecipeFoodCost.ts";
import { projectCurrentFoodCostInputs } from "../../domain/foodCost/projectCurrentFoodCost.ts";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types.ts";
import { useCookbookDocument } from "../cookbook/CookbookDocumentProvider.tsx";
import { useIngredientMaster } from "../ingredients/IngredientMasterProvider.tsx";
import { buildFoodCostRecipeViews, type FoodCostRecipeView } from "./foodCostPresentation.ts";
import "./food-cost.css";

type FoodCostFilter = "all" | "complete" | "partial" | "stale";

function foodCostRecipePath(recipeId: string, search: string): string {
  const path = `/food-cost/${encodeURIComponent(recipeId)}`;
  return search === "" ? path : `${path}?${search}`;
}

function money(value: string | null): string {
  return value === null ? "—" : `฿${value}`;
}

function RecipeButton({ view, selected, select }: {
  view: FoodCostRecipeView;
  selected: boolean;
  select(): void;
}) {
  return <li><button type="button" aria-pressed={selected} onClick={select}>
    <span><strong>{view.name}</strong><small>{view.code ?? "ไม่มีรหัส"} · {view.category || "ยังไม่จัดหมวด"}</small></span>
    <span className={`food-cost-status food-cost-status--${view.state}`}>{view.statusLabel}</span>
    <span><strong>{money(view.knownCostSubtotalThb)}</strong><small>ยอดต้นทุนที่รู้แล้ว</small></span>
    <span><strong>{view.coverageLabel}</strong>{view.hasStalePrice && <small>ราคาเก่า</small>}</span>
  </button></li>;
}

function RecipeDetail({ view }: { view: FoodCostRecipeView }) {
  return <section className="food-cost-detail" aria-label={`รายละเอียดต้นทุน ${view.name}`}>
    <header>
      <div><p>{view.code ?? "สูตรอาหาร"}</p><h2>{view.name}</h2><span className={`food-cost-status food-cost-status--${view.state}`}>{view.statusLabel}</span></div>
      <nav aria-label="ทางลัดของสูตร">
        <Link className="food-cost-link" to={`/recipes/${encodeURIComponent(view.recipeId)}`}>เปิดสูตร{view.name}</Link>
        <Link className="button-link" to={`/recipes/${encodeURIComponent(view.recipeId)}/edit`}>แก้ไขสูตร</Link>
      </nav>
    </header>
    <div className="food-cost-detail__summary">
      <p><span>ยอดต้นทุนที่รู้แล้ว</span><strong>{money(view.knownCostSubtotalThb)}</strong></p>
      <p><span>ความครอบคลุม</span><strong>{view.coverageLabel}</strong></p>
      {view.completeBatchCostThb !== null && <p><span>ต้นทุนรวมต่อสูตร</span><strong>{money(view.completeBatchCostThb)}</strong></p>}
      {view.portionCostThb !== null && <p><span>ต้นทุนต่อที่</span><strong>{money(view.portionCostThb)}</strong></p>}
    </div>
    {view.warningLabel !== null && <p className="food-cost-warning" role="status">{view.warningLabel}</p>}
    <section aria-labelledby="food-cost-lines-title">
      <div className="section-heading"><div><h3 id="food-cost-lines-title">รายการในสูตร</h3><p>รายการที่ข้อมูลยังไม่ครบไม่ถูกนับเป็นศูนย์</p></div></div>
      {view.lines.length === 0 ? <div className="module-empty"><h3>ยังไม่มีรายการวัตถุดิบ</h3><p>สูตรยังใช้งานส่วนอื่นได้ และเติมวัตถุดิบภายหลังได้</p></div> : <ul className="food-cost-lines">
        {view.lines.map((line) => <li key={line.lineId}>
          <span><strong>{line.name}</strong><small>{line.quantityLabel || "ยังไม่ระบุปริมาณ"}</small></span>
          {line.state === "ready"
            ? <span><strong>{money(line.costThb)}</strong>{line.hasStalePrice && <small>ราคาเก่ากว่า 30 วัน</small>}</span>
            : <span className="food-cost-lines__missing"><strong>ยังคำนวณไม่ได้</strong><small>{line.explanation}</small></span>}
        </li>)}
      </ul>}
    </section>
    {(view.foodCostPercent !== null || view.grossMarginPerPortionThb !== null) && <section className="food-cost-profit" aria-label="วิเคราะห์ราคาขาย">
      <h3>วิเคราะห์ราคาขาย</h3>
      {view.foodCostPercent !== null && <p><span>Food Cost</span><strong>{view.foodCostPercent}%</strong></p>}
      {view.grossMarginPerPortionThb !== null && <p><span>กำไรขั้นต้นต่อที่</span><strong>{money(view.grossMarginPerPortionThb)}</strong></p>}
    </section>}
  </section>;
}

export function FoodCostWorkspace({ document, ingredientMaster, snapshotAt }: {
  document: CookbookV6Document;
  ingredientMaster: IngredientMasterSnapshot;
  snapshotAt: string;
}) {
  const navigate = useNavigate();
  const { recipeId: routeRecipeId } = useParams<{ recipeId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const views = useMemo(() => {
    const inputs = projectCurrentFoodCostInputs(document, ingredientMaster, snapshotAt);
    const projections = inputs.recipes.map(({ recipeId }) => calculateRecipeFoodCost({ recipeId, ...inputs }));
    return buildFoodCostRecipeViews(document.recipes, projections);
  }, [document, ingredientMaster, snapshotAt]);
  const query = searchParams.get("q") ?? "";
  const requestedFilter = searchParams.get("status");
  const filter: FoodCostFilter = requestedFilter === "complete" || requestedFilter === "partial" || requestedFilter === "stale"
    ? requestedFilter
    : "all";
  const normalizedQuery = query.trim().toLocaleLowerCase("th");
  const filtered = views.filter((view) => {
    const matchesQuery = normalizedQuery === "" || `${view.name} ${view.code ?? ""}`.toLocaleLowerCase("th").includes(normalizedQuery);
    const matchesFilter = filter === "all" || filter === view.state || (filter === "stale" && view.hasStalePrice);
    return matchesQuery && matchesFilter;
  });
  const routeExists = routeRecipeId === undefined || views.some(({ recipeId }) => recipeId === routeRecipeId);
  const selected = routeExists
    ? filtered.find(({ recipeId }) => recipeId === routeRecipeId) ?? (routeRecipeId === undefined ? filtered[0] ?? null : null)
    : null;
  const currentSearch = searchParams.toString();

  function updateSearchParam(key: "q" | "status", value: string, replace: boolean): void {
    const next = new URLSearchParams(searchParams);
    if (value === "" || value === "all") next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace });
  }

  useEffect(() => {
    const firstVisible = filtered[0];
    if (firstVisible === undefined || !routeExists) return;
    if (routeRecipeId === undefined || !filtered.some(({ recipeId }) => recipeId === routeRecipeId)) {
      navigate(foodCostRecipePath(firstVisible.recipeId, currentSearch), { replace: true });
    }
  }, [filtered, navigate, routeExists, routeRecipeId, currentSearch]);

  return <section className="food-cost-page" aria-labelledby="food-cost-title">
    <header className="page-heading"><div><h1 id="food-cost-title">ต้นทุนสูตร</h1><p>ดูต้นทุนที่คำนวณได้ และเติมหลักฐานที่ขาดภายหลังโดยไม่ปิดกั้นงานครัว</p></div></header>
    <div className="food-cost-workspace">
      <aside className="food-cost-browser" aria-label="รายการต้นทุนสูตร">
        <div className="food-cost-toolbar">
          <label>ค้นหาสูตร<input type="search" value={query} onChange={(event) => updateSearchParam("q", event.target.value, true)} /></label>
          <label>สถานะต้นทุน<select value={filter} onChange={(event) => updateSearchParam("status", event.target.value, false)}>
            <option value="all">ทั้งหมด</option><option value="complete">คำนวณครบ</option><option value="partial">ยังขาดข้อมูล</option><option value="stale">ราคาเก่า</option>
          </select></label>
        </div>
        <p className="food-cost-browser__count" role="status">พบ {filtered.length} สูตร</p>
        {filtered.length === 0 ? <div className="module-empty"><h3>ไม่พบสูตรที่ค้นหา</h3><p>ลองเปลี่ยนคำค้นหาหรือสถานะต้นทุน</p></div> : <ul className="food-cost-recipes">
          {filtered.map((view) => <RecipeButton key={view.recipeId} view={view} selected={selected?.recipeId === view.recipeId} select={() => navigate(foodCostRecipePath(view.recipeId, currentSearch))} />)}
        </ul>}
      </aside>
      {!routeExists ? <div className="module-empty"><h2>ไม่พบสูตรต้นทุนนี้</h2><p>รหัสสูตรในลิงก์อาจถูกเปลี่ยนหรือไม่มีอยู่ใน Cookbook ปัจจุบัน</p><Link className="button-link" to="/food-cost">กลับไปต้นทุนสูตร</Link></div>
        : selected === null ? <div className="module-empty"><h2>{views.length === 0 ? "ยังไม่มีสูตรสำหรับคำนวณ" : "เลือกสูตรจากรายการ"}</h2><p>{views.length === 0 ? "เพิ่มวัตถุดิบในสูตรก่อน แล้วกลับมาดูต้นทุนได้ภายหลัง" : "เปลี่ยนคำค้นหาหรือตัวกรองเพื่อเปิดรายละเอียดต้นทุน"}</p><Link className="button-link" to="/recipes?mode=manage">จัดการสูตร</Link></div>
          : <RecipeDetail view={selected} />}
    </div>
  </section>;
}

export function FoodCostPage() {
  const cookbook = useCookbookDocument();
  const ingredientMaster = useIngredientMaster();
  const [snapshotAt] = useState(() => new Date().toISOString());
  if (ingredientMaster.state === "loading") return <p role="status">กำลังเปิดข้อมูลต้นทุน…</p>;
  if (ingredientMaster.state === "error") return <section className="module-empty"><h1>เปิดหลักฐานต้นทุนไม่ได้</h1><p>สูตรและใบงานยังใช้งานได้ตามปกติ กรุณาลองเปิดหน้านี้ใหม่อีกครั้ง</p><Link className="button-link" to="/recipes">เปิดสูตรอาหาร</Link></section>;
  if (ingredientMaster.state === "missing" || ingredientMaster.snapshot === null) return <section className="module-empty"><h1>ยังไม่มีหลักฐานต้นทุน</h1><p>สูตรและใบงานยังใช้งานได้ตามปกติ เมื่อเชื่อมทะเบียนวัตถุดิบแล้วจึงกลับมาคำนวณได้</p><Link className="button-link" to="/recipes">เปิดสูตรอาหาร</Link></section>;
  return <FoodCostWorkspace document={cookbook.document} ingredientMaster={ingredientMaster.snapshot} snapshotAt={snapshotAt} />;
}
