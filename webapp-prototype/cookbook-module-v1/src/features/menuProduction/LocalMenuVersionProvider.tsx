import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  approveMenuVersion,
  createMenuVersionDraft,
  publishMenuVersion,
  scheduleMenuVersion,
  submitMenuVersionForReview,
  withdrawMenuVersionReview,
  type MenuVersion,
  type MenuVersionItem,
  type PublishedMenuSnapshot,
} from "../../domain/menuProduction/menuVersion.ts";
import {
  LocalMenuVersionStore,
  type KeyValueStorage,
  type LocalMenuVersionDocument,
} from "../../data/menuProduction/LocalMenuVersionStore.ts";
import type { ApprovedSalesItemPriceProjection } from "../../domain/pricing/priceSet.ts";

const LOCAL_ACTOR_ID = "owner-local-evaluation";

const LOCAL_PRINT_FIXTURE_ITEMS = [
  ["local-evaluation-rice-002", "เมนูข้าว", "ข้าวเนื้อตุ๋นรวนกระเทียม", "กระเทียมเจียวและน้ำจิ้มข่า", "179"],
  ["local-evaluation-rice-003", "เมนูข้าว", "ข้าวกะเพราเนื้อโคขุนสับ", "พริกน้ำปลาเดลิเวอรีแยกเสิร์ฟ", "169"],
  ["local-evaluation-rice-004", "เมนูข้าว", "ข้าวคลุกกะเพราเนื้อพิคานย่า", "กะเพราสองสายพันธุ์และเนื้อพิคานย่า", "229"],
  ["local-evaluation-rice-005", "เมนูข้าว", "ข้าวเนื้อสับคั่วน้ำปลา ไข่ข้น", "ไข่ข้นสองฟองและแตงกวา", "189"],
  ["local-evaluation-rice-006", "เมนูข้าว", "ข้าวผัดเนื้อพิคานย่า", "ต้นหอม แตงกวา มะนาว และพริกน้ำปลา", "219"],
  ["local-evaluation-rice-007", "เมนูข้าว", "ข้าวหน้าเนื้อพิคานย่ายากินิกุ", "น้ำจิ้มซีฟู้ดแยกเสิร์ฟ", "239"],
  ["local-evaluation-rice-008", "เมนูข้าว", "ข้าวหน้าเนื้อกิวด้ง", "ต้นหอม ขิงดอง และพริกป่นญี่ปุ่น", "199"],
  ["local-evaluation-side-001", "ของทานเล่น", "เกี๊ยวทอดเนื้อสับ", "น้ำจิ้มเกี๊ยวแยกเสิร์ฟ", "89"],
  ["local-evaluation-steak-001", "ของทานเล่น", "สเต๊กเนื้อพิคานย่า", "เสิร์ฟพร้อมน้ำจิ้มข่า", "299"],
] as const;

function readyEvaluationItem(
  input: {
    readonly salesItemId: string;
    readonly categoryId: string;
    readonly displayOrder: number;
    readonly customerName: string;
    readonly customerDescription: string;
    readonly customerPriceText: string;
  },
): MenuVersionItem {
  return {
    ...input,
    recipeRevisionId: `${input.salesItemId}-recipe-revision`,
    priceSetId: `${input.salesItemId}-price-set`,
    salesItemPriceId: `${input.salesItemId}-sales-item-price`,
    imageAssetId: null,
    readiness: {
      recipeRevision: "approved",
      foodCostCoverage: "explicitly_bounded",
      salesConfiguration: "approved",
      price: "approved",
      kitchenSop: "complete",
      allergenReview: "approved",
      storageReview: "not_applicable",
      shelfLifeReview: "approved",
      customerCopy: "ready",
      customerImage: "not_applicable",
    },
  };
}

function localEvaluationItems(
  approvedPrice: ApprovedSalesItemPriceProjection | null,
): readonly MenuVersionItem[] {
  return [
  {
    salesItemId: "sales-item-local-evaluation",
    recipeRevisionId: approvedPrice?.recipeRevisionRef ?? "local-evaluation-revision-001",
    priceSetId: approvedPrice?.priceSetId ?? "",
    salesItemPriceId: approvedPrice?.salesItemPriceId ?? "",
    categoryId: "เมนูข้าว",
    displayOrder: 1,
    customerName: "ข้าวหน้าเนื้อตุ๋น",
    customerDescription: "รายการสำหรับทดสอบขั้นตอนผลิตเมนูเท่านั้น",
    imageAssetId: null,
    customerPriceText: approvedPrice?.customerPriceText ?? "0",
    readiness: {
      recipeRevision: "approved",
      foodCostCoverage: "explicitly_bounded",
      salesConfiguration: "approved",
      price: approvedPrice === null ? "missing" : "approved",
      kitchenSop: "complete",
      allergenReview: "approved",
      storageReview: "approved",
      shelfLifeReview: "approved",
      customerCopy: "ready",
      customerImage: "not_applicable",
    },
  },
  ...LOCAL_PRINT_FIXTURE_ITEMS.map(([
    salesItemId,
    categoryId,
    customerName,
    customerDescription,
    customerPriceText,
  ], index) => readyEvaluationItem({
    salesItemId,
    categoryId,
    displayOrder: index + 2,
    customerName,
    customerDescription,
    customerPriceText,
  })),
  ];
}

function createLocalEvaluationDraft(
  occurredAt: string,
  approvedPrice: ApprovedSalesItemPriceProjection | null,
): MenuVersion {
  return createMenuVersionDraft({
    menuVersionId: "local-evaluation-menu",
    versionNumber: 1,
    title: "ตัวอย่างเมนูขาย",
    layoutTemplateId: "customer-a4-local-evaluation",
    items: localEvaluationItems(approvedPrice),
    actorId: LOCAL_ACTOR_ID,
    occurredAt,
  });
}

interface LocalMenuVersionContextValue {
  version: MenuVersion;
  snapshot: PublishedMenuSnapshot | null;
  persistenceStatus: "memory" | "new" | "restored" | "saved" | "rejected";
  startFromApprovedPrice(price: ApprovedSalesItemPriceProjection): void;
  submitForReview(): void;
  withdrawReview(): void;
  approve(): void;
  schedule(): void;
  publish(): void;
  reset(): void;
}

const LocalMenuVersionContext = createContext<LocalMenuVersionContextValue | null>(null);

export function LocalMenuVersionProvider({
  children,
  clock = () => new Date().toISOString(),
  storage,
  initialApprovedPrice = null,
}: {
  children: ReactNode;
  clock?: () => string;
  storage?: KeyValueStorage | null;
  initialApprovedPrice?: ApprovedSalesItemPriceProjection | null;
}) {
  const store = useMemo(() => {
    const target = storage === undefined
      ? (typeof window === "undefined" ? null : window.localStorage)
      : storage;
    return target === null ? null : new LocalMenuVersionStore(target);
  }, [storage]);
  const [record, setRecord] = useState<{
    document: LocalMenuVersionDocument;
    persistenceStatus: LocalMenuVersionContextValue["persistenceStatus"];
  }>(() => {
    if (store !== null) {
      try {
        const restored = store.load();
        if (restored !== null) return { document: restored, persistenceStatus: "restored" };
      } catch {
        return {
          document: { schemaVersion: "2.0.0", menuVersion: createLocalEvaluationDraft(clock(), initialApprovedPrice), publishedSnapshot: null },
          persistenceStatus: "rejected",
        };
      }
    }
    return {
      document: { schemaVersion: "2.0.0", menuVersion: createLocalEvaluationDraft(clock(), initialApprovedPrice), publishedSnapshot: null },
      persistenceStatus: store === null ? "memory" : "new",
    };
  });
  const version = record.document.menuVersion;
  const snapshot = record.document.publishedSnapshot;

  const commit = useCallback((menuVersion: MenuVersion, publishedSnapshot: PublishedMenuSnapshot | null): void => {
    const document: LocalMenuVersionDocument = { schemaVersion: "2.0.0", menuVersion, publishedSnapshot };
    store?.save(document);
    setRecord({ document, persistenceStatus: store === null ? "memory" : "saved" });
  }, [store]);

  const value = useMemo<LocalMenuVersionContextValue>(() => ({
    version,
    snapshot,
    persistenceStatus: record.persistenceStatus,
    startFromApprovedPrice(price) {
      if (price.salesItemId !== "sales-item-local-evaluation") throw new Error("LOCAL_PRICE_SALES_ITEM_MISMATCH");
      const occurredAt = clock();
      commit(createLocalEvaluationDraft(occurredAt, price), null);
    },
    submitForReview() {
      commit(submitMenuVersionForReview(version, LOCAL_ACTOR_ID, clock()), snapshot);
    },
    withdrawReview() {
      commit(withdrawMenuVersionReview(version, LOCAL_ACTOR_ID, clock()), snapshot);
    },
    approve() {
      commit(approveMenuVersion(version, LOCAL_ACTOR_ID, clock()), snapshot);
    },
    schedule() {
      const occurredAt = clock();
      commit(scheduleMenuVersion(version, LOCAL_ACTOR_ID, occurredAt, occurredAt), snapshot);
    },
    publish() {
      const occurredAt = clock();
      const result = publishMenuVersion(version, LOCAL_ACTOR_ID, occurredAt);
      commit(result.menuVersion, result.snapshot);
    },
    reset() {
      const occurredAt = clock();
      const document: LocalMenuVersionDocument = {
        schemaVersion: "2.0.0",
        menuVersion: createLocalEvaluationDraft(occurredAt, initialApprovedPrice),
        publishedSnapshot: null,
      };
      store?.clear();
      store?.save(document);
      setRecord({ document, persistenceStatus: store === null ? "memory" : "saved" });
    },
  }), [clock, commit, initialApprovedPrice, record.persistenceStatus, snapshot, store, version]);

  return <LocalMenuVersionContext.Provider value={value}>{children}</LocalMenuVersionContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLocalMenuVersion(): LocalMenuVersionContextValue {
  const context = useContext(LocalMenuVersionContext);
  if (context === null) throw new Error("LOCAL_MENU_VERSION_PROVIDER_REQUIRED");
  return context;
}
