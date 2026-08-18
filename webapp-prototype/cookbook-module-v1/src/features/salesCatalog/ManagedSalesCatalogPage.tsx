import { useMemo, useState, type FormEvent } from "react";
import {
  evaluateSalesItemApprovalReadiness,
  type SalesItem,
  type SalesItemRecipeEvidence,
} from "../../domain/sales/salesCatalog.ts";
import type { CookbookV6Recipe } from "../../domain/cookbookV6/types.ts";
import { useOptionalCookbookDocument } from "../cookbook/CookbookDocumentProvider.tsx";
import { useManagedSalesCatalog } from "./ManagedSalesCatalogContext.ts";
import "./managed-sales-catalog.css";

const STATE_LABELS = {
  draft: "แบบร่าง",
  approved: "อนุมัติแล้ว",
  retired: "เลิกใช้แล้ว",
} as const;

interface CreationFeedback {
  readonly kind: "success" | "error";
  readonly message: string;
}

function recipeEvidence(
  item: SalesItem,
  recipesById: ReadonlyMap<string, CookbookV6Recipe>,
): SalesItemRecipeEvidence {
  const master = recipesById.get(item.recipeMasterRef);
  const isConfigurationForItem = (recipe: CookbookV6Recipe): boolean => (
    recipe.recordRole === "menu_config"
      && recipe.parentRecipeIds.includes(item.recipeMasterRef)
  );
  const configurations = [...recipesById.values()].filter(isConfigurationForItem);
  const configurationRequired = configurations.length > 0;
  const configuration = item.recipeConfigurationRef === null
    ? null
    : recipesById.get(item.recipeConfigurationRef) ?? null;
  const configurationResolved = !configurationRequired
    ? item.recipeConfigurationRef === null
    : configuration !== null && isConfigurationForItem(configuration);
  return {
    recipeMasterRef: item.recipeMasterRef,
    masterResolved: master?.recordRole === "recipe_master",
    configurationRequired,
    recipeConfigurationRef: item.recipeConfigurationRef,
    configurationResolved,
  };
}

function CatalogItemCard({ item, recipesById, actionsDisabled }: {
  readonly item: SalesItem;
  readonly recipesById: ReadonlyMap<string, CookbookV6Recipe>;
  readonly actionsDisabled: boolean;
}) {
  const catalog = useManagedSalesCatalog();
  const evidence = recipeEvidence(item, recipesById);
  const canApprove = evaluateSalesItemApprovalReadiness(item, evidence).ready;
  const [error, setError] = useState<string | null>(null);

  async function act(action: () => Promise<void>): Promise<void> {
    setError(null);
    try {
      await action();
    } catch {
      setError("ทำรายการไม่สำเร็จ ข้อมูลอาจถูกแก้จากหน้าต่างอื่น กรุณาลองใหม่");
    }
  }

  return <article className="managed-sales-catalog__item">
    <header><div><strong>{item.customerName}</strong><small>{item.code}</small></div><span>{STATE_LABELS[item.state]}</span></header>
    {item.description !== null && <p>{item.description}</p>}
    <dl>
      <div><dt>Recipe Master</dt><dd>{item.recipeMasterRef}</dd></div>
      <div><dt>Configuration</dt><dd>{item.recipeConfigurationRef ?? "ไม่ใช้"}</dd></div>
      <div><dt>Revision</dt><dd>{item.revision}</dd></div>
    </dl>
    {item.state === "draft" && !canApprove && <p className="managed-sales-catalog__warning" role="status">ยังอนุมัติไม่ได้: {evidence.masterResolved ? "ไม่พบ Recipe Configuration" : "ไม่พบ Recipe Master"}</p>}
    {error !== null && <p className="managed-sales-catalog__error" role="alert">{error}</p>}
    <footer>
      {item.state === "draft" && <button disabled={actionsDisabled || !canApprove} type="button" onClick={() => void act(() => catalog.approve({ salesItemId: item.salesItemId, expectedRevision: item.revision, evidence }))}>เจ้าของอนุมัติ</button>}
      {(item.state === "approved" || item.state === "retired") && <button disabled={actionsDisabled} type="button" onClick={() => void act(() => catalog.reopen({ salesItemId: item.salesItemId, expectedRevision: item.revision }))}>เปิดเป็นแบบร่าง</button>}
      {item.state !== "retired" && <button className="button-link--secondary" disabled={actionsDisabled} type="button" onClick={() => void act(() => catalog.retire({ salesItemId: item.salesItemId, expectedRevision: item.revision }))}>เลิกใช้</button>}
    </footer>
  </article>;
}

function StaleCatalogNotice() {
  const catalog = useManagedSalesCatalog();
  return <aside className="managed-sales-catalog__stale" aria-label="ข้อมูลอาจไม่เป็นปัจจุบัน">
    <p role="alert"><strong>ข้อมูลอาจไม่เป็นปัจจุบัน</strong> กำลังแสดงข้อมูลล่าสุดที่เคยโหลดได้ กรุณาโหลดใหม่ก่อนทำรายการ</p>
    <button disabled={catalog.operation !== "idle"} type="button" onClick={() => void catalog.refresh()}>โหลดข้อมูลใหม่</button>
  </aside>;
}

function SalesItemCreationSection({ recipesById, actionsDisabled }: {
  readonly recipesById: ReadonlyMap<string, CookbookV6Recipe>;
  readonly actionsDisabled: boolean;
}) {
  const catalog = useManagedSalesCatalog();
  const [form, setForm] = useState({ code: "", customerName: "", description: "", recipeMasterRef: "", recipeConfigurationRef: "" });
  const [feedback, setFeedback] = useState<CreationFeedback | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFeedback(null);
    try {
      await catalog.create({
        code: form.code,
        customerName: form.customerName,
        description: form.description.trim() === "" ? null : form.description,
        recipeMasterRef: form.recipeMasterRef,
        recipeConfigurationRef: form.recipeConfigurationRef.trim() === "" ? null : form.recipeConfigurationRef,
      });
      setForm({ code: "", customerName: "", description: "", recipeMasterRef: "", recipeConfigurationRef: "" });
      setFeedback({ kind: "success", message: "สร้าง Sales Item แบบร่างแล้ว" });
    } catch {
      setFeedback({ kind: "error", message: "สร้าง Sales Item ไม่สำเร็จ ตรวจรหัสและ Recipe reference แล้วลองใหม่" });
    }
  }

  return <section className="managed-sales-catalog__create" aria-labelledby="managed-sales-catalog-create-title">
      <h2 id="managed-sales-catalog-create-title">สร้าง Sales Item</h2>
      <form onSubmit={(event) => void submit(event)}>
        <label><span>รหัสคงที่</span><input required pattern="[A-Za-z0-9][A-Za-z0-9_-]*" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label>
        <label><span>ชื่อที่ลูกค้าเห็น</span><input required value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} /></label>
        <label><span>Recipe Master ID</span><input required list="managed-recipe-master-ids" value={form.recipeMasterRef} onChange={(event) => setForm({ ...form, recipeMasterRef: event.target.value })} /></label>
        <label><span>Recipe Configuration ID (ถ้ามี)</span><input list="managed-recipe-master-ids" value={form.recipeConfigurationRef} onChange={(event) => setForm({ ...form, recipeConfigurationRef: event.target.value })} /></label>
        <label className="managed-sales-catalog__description"><span>คำอธิบายลูกค้า (ถ้ามี)</span><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <button disabled={actionsDisabled} type="submit">สร้างแบบร่าง</button>
      </form>
      <datalist id="managed-recipe-master-ids">{[...recipesById.keys()].map((recipeId) => <option key={recipeId} value={recipeId} />)}</datalist>
      {feedback !== null && <p className={feedback.kind === "error" ? "managed-sales-catalog__error" : undefined} role={feedback.kind === "error" ? "alert" : "status"}>{feedback.message}</p>}
  </section>;
}

export function ManagedSalesCatalogPage() {
  const catalog = useManagedSalesCatalog();
  const cookbook = useOptionalCookbookDocument();
  const recipesById = useMemo(() => new Map(
    cookbook?.document.recipes.filter(({ active }) => active).map((recipe) => [recipe.recipeId, recipe]) ?? [],
  ), [cookbook]);
  if (catalog.items === null) return <section className="module-empty"><h1>รายการขายกลาง</h1><p role={catalog.phase === "loading" ? "status" : "alert"}>{catalog.phase === "loading" ? "กำลังโหลด Sales Catalog…" : "เปิด Sales Catalog ไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่"}</p>{catalog.phase === "error" && <button disabled={catalog.operation !== "idle"} type="button" onClick={() => void catalog.refresh()}>ลองใหม่</button>}</section>;
  const actionsDisabled = catalog.operation !== "idle" || catalog.errorCode !== null;
  return <section className="managed-sales-catalog" aria-labelledby="managed-sales-catalog-title">
    <header className="page-heading"><div><h1 id="managed-sales-catalog-title">รายการขายกลาง</h1><p>เชื่อมชื่อที่ลูกค้าเห็นเข้ากับ Recipe Master โดยไม่ผูกสาขา ช่องทาง หรือต้นทุนไว้ในรายการนี้</p></div><span>{catalog.items.length} รายการ</span></header>
    {catalog.errorCode !== null && <StaleCatalogNotice />}
    <SalesItemCreationSection recipesById={recipesById} actionsDisabled={actionsDisabled} />
    <section className="managed-sales-catalog__list" aria-labelledby="managed-sales-catalog-list-title"><h2 id="managed-sales-catalog-list-title">Sales Items</h2>{catalog.items.length === 0 ? <div className="module-empty"><h3>ยังไม่มีรายการขายกลาง</h3><p>สร้างรายการแรกจาก Recipe Master ด้านบน</p></div> : <div>{catalog.items.map((item) => <CatalogItemCard key={item.salesItemId} item={item} recipesById={recipesById} actionsDisabled={actionsDisabled} />)}</div>}</section>
  </section>;
}
