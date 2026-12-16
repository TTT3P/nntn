import { describe, expect, test, vi } from "vitest";
import {
  approveMenuVersion,
  createMenuVersionDraft,
  publishMenuVersion,
  scheduleMenuVersion,
  submitMenuVersionForReview,
  withdrawMenuVersionReview,
  type MenuVersion,
  type MenuVersionItem,
} from "../../domain/menuProduction/menuVersion.ts";
import type {
  CommercialTable,
  SupabaseCommercialTransport,
} from "./SupabaseCommercialFoundationClient.ts";
import {
  SupabaseMenuVersionClient,
  SupabaseMenuVersionError,
} from "./SupabaseMenuVersionClient.ts";

const ids = {
  menu: "018f3f98-1111-7222-8333-123456789abc",
  actor: "018f3f98-2222-7333-8444-123456789abc",
  sales: "018f3f98-3333-7444-8555-123456789abc",
  priceSet: "018f3f98-4444-7555-8666-123456789abc",
  salesPrice: "018f3f98-5555-7666-8777-123456789abc",
};

function item(): MenuVersionItem {
  return {
    salesItemId: ids.sales,
    recipeRevisionId: "recipe-revision-7",
    priceSetId: ids.priceSet,
    salesItemPriceId: ids.salesPrice,
    categoryId: "rice",
    displayOrder: 1,
    customerName: "ข้าวหน้าเนื้อ",
    customerDescription: null,
    imageAssetId: null,
    customerPriceText: "189",
    readiness: {
      recipeRevision: "approved",
      foodCostCoverage: "complete",
      salesConfiguration: "approved",
      price: "approved",
      kitchenSop: "complete",
      allergenReview: "approved",
      storageReview: "approved",
      shelfLifeReview: "approved",
      customerCopy: "ready",
      customerImage: "not_applicable",
    },
  };
}

function itemDetail(value: MenuVersionItem) {
  return {
    sales_item_id: value.salesItemId,
    recipe_revision_ref: value.recipeRevisionId,
    price_set_id: value.priceSetId,
    sales_item_price_id: value.salesItemPriceId,
    category_id: value.categoryId,
    display_order: value.displayOrder,
    customer_name: value.customerName,
    customer_description: value.customerDescription,
    image_asset_ref: value.imageAssetId,
    customer_price_text: value.customerPriceText,
    readiness: value.readiness,
  };
}

function detail(version: MenuVersion) {
  return {
    state: version.state,
    title: version.title,
    layout_template_id: version.layoutTemplateId,
    effective_at: version.effectiveAt,
    published_at: version.publishedAt,
    retired_at: version.retiredAt,
    items: version.items.map(itemDetail),
  };
}

function publishedFixture() {
  const draft = createMenuVersionDraft({
    menuVersionId: ids.menu,
    versionNumber: 7,
    title: "เมนูหน้าร้าน",
    layoutTemplateId: "a4-portrait-v1",
    items: [item()],
    actorId: ids.actor,
    occurredAt: "2026-08-18T01:00:00.000Z",
  });
  const review = submitMenuVersionForReview(draft, ids.actor, "2026-08-18T01:00:00.001Z");
  const approved = approveMenuVersion(review, ids.actor, "2026-08-18T01:00:00.002Z");
  const scheduled = scheduleMenuVersion(
    approved,
    ids.actor,
    "2026-08-18T01:00:00.003Z",
    "2026-08-18T01:00:00.004Z",
  );
  const published = publishMenuVersion(scheduled, ids.actor, "2026-08-18T01:00:00.004Z");
  const states = [draft, review, approved, scheduled, published.menuVersion];
  const authorities = ["automation", "automation", "owner", "owner", "owner"] as const;
  return {
    document: published,
    rows: {
      menu_version: [{
        id: ids.menu,
        version_number: 7,
        state: "published",
        title: "เมนูหน้าร้าน",
        layout_template_id: "a4-portrait-v1",
        effective_at: "2026-08-18T01:00:00.004+00:00",
        published_at: "2026-08-18T01:00:00.004+00:00",
        retired_at: null,
        revision: 5,
        created_at: "2026-08-18T01:00:00+00:00",
        updated_at: "2026-08-18T01:00:00.004+00:00",
      }],
      menu_version_item: [{
        menu_version_id: ids.menu,
        ...itemDetail(item()),
      }],
      menu_version_audit: states.map((state, index) => ({
        id: index + 1,
        menu_version_id: ids.menu,
        action: state.auditTrail.at(-1)!.action,
        actor: ids.actor,
        authority: authorities[index],
        at: state.auditTrail.at(-1)!.occurredAt.replace("Z", "+00:00"),
        revision: index + 1,
        detail: detail(state),
      })),
      menu_publication: [{
        menu_version_id: ids.menu,
        snapshot: published.snapshot,
        published_at: "2026-08-18T01:00:00.004+00:00",
      }],
    } satisfies Partial<Record<CommercialTable, unknown>>,
  };
}

function transport(data: Partial<Record<CommercialTable, unknown>>): SupabaseCommercialTransport {
  return {
    select: vi.fn(async (table: CommercialTable) => ({ data: data[table] ?? [], error: null })),
    rpc: vi.fn(async () => ({ data: ids.menu, error: null })),
  };
}

describe("SupabaseMenuVersionClient", () => {
  test("replays a published lifecycle and validates the frozen customer-safe snapshot", async () => {
    const fixture = publishedFixture();
    const client = new SupabaseMenuVersionClient(transport(fixture.rows));

    const loaded = await client.load();

    expect(loaded.versions).toHaveLength(1);
    expect(loaded.versions[0]).toMatchObject({
      menuVersionId: ids.menu,
      state: "published",
      revision: 5,
      createdAt: "2026-08-18T01:00:00.000Z",
      updatedAt: "2026-08-18T01:00:00.004Z",
    });
    expect(loaded.publications).toEqual([fixture.document.snapshot]);
    expect(JSON.stringify(loaded.publications)).not.toMatch(/readiness|cost|overhead|margin/iu);
  });

  test("normalizes Postgres timestamps inside audit detail before comparing business facts", async () => {
    const fixture = publishedFixture();
    const audit = structuredClone(fixture.rows.menu_version_audit) as Record<string, unknown>[];
    for (const row of audit) {
      const facts = row.detail as Record<string, unknown>;
      for (const key of ["effective_at", "published_at", "retired_at"] as const) {
        if (typeof facts[key] === "string") facts[key] = facts[key].replace("Z", "+00:00");
      }
    }
    const client = new SupabaseMenuVersionClient(transport({ ...fixture.rows, menu_version_audit: audit }));

    await expect(client.load()).resolves.toMatchObject({ versions: [{ state: "published" }] });
  });

  test("rejects an owner-only transition recorded as automation", async () => {
    const fixture = publishedFixture();
    const audit = structuredClone(fixture.rows.menu_version_audit) as Record<string, unknown>[];
    audit[2]!.authority = "automation";
    const client = new SupabaseMenuVersionClient(transport({ ...fixture.rows, menu_version_audit: audit }));

    await expect(client.load()).rejects.toEqual(
      new SupabaseMenuVersionError("MENU_VERSION_INVALID_RESPONSE"),
    );
  });

  test("rejects sub-millisecond timestamps before normalization can hide equality", async () => {
    const fixture = publishedFixture();
    const audit = structuredClone(fixture.rows.menu_version_audit) as Record<string, unknown>[];
    audit[1]!.at = "2026-08-18T01:00:00.001123+00:00";
    const client = new SupabaseMenuVersionClient(transport({ ...fixture.rows, menu_version_audit: audit }));

    await expect(client.load()).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_RESPONSE" });
  });

  test("rejects calendar-overflow timestamps instead of silently normalizing them", async () => {
    const fixture = publishedFixture();
    const rows = structuredClone(fixture.rows);
    (rows.menu_version as Record<string, unknown>[])[0]!.created_at =
      "2026-02-30T01:00:00.000+00:00";
    const client = new SupabaseMenuVersionClient(transport(rows));

    await expect(client.load()).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_RESPONSE" });
  });

  test("rejects audit details that do not preserve all business facts", async () => {
    const fixture = publishedFixture();
    const audit = structuredClone(fixture.rows.menu_version_audit) as Record<string, unknown>[];
    (audit[2]!.detail as Record<string, unknown>).title = "ชื่อถูกแก้ย้อนหลัง";
    const client = new SupabaseMenuVersionClient(transport({ ...fixture.rows, menu_version_audit: audit }));

    await expect(client.load()).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_RESPONSE" });
  });

  test("rejects non-price customer text in an otherwise coherent response", async () => {
    const fixture = publishedFixture();
    const rows = structuredClone(fixture.rows);
    (rows.menu_version_item as Record<string, unknown>[])[0]!.customer_price_text = "ฟรี";
    const audit = rows.menu_version_audit as Record<string, unknown>[];
    for (const row of audit) {
      const facts = row.detail as { items: Record<string, unknown>[] };
      facts.items[0]!.customer_price_text = "ฟรี";
    }
    const client = new SupabaseMenuVersionClient(transport(rows));

    await expect(client.load()).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_RESPONSE" });
  });

  test("rejects duplicate Sales Items in audit detail before lifecycle replay", async () => {
    const fixture = publishedFixture();
    const rows = structuredClone(fixture.rows);
    const audit = rows.menu_version_audit as Record<string, unknown>[];
    const firstDetail = audit[0]!.detail as { items: Record<string, unknown>[] };
    firstDetail.items.push(structuredClone(firstDetail.items[0]!));
    const client = new SupabaseMenuVersionClient(transport(rows));

    await expect(client.load()).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_RESPONSE" });
  });

  test("sends business input and expected revision only", async () => {
    const gateway = transport({});
    const client = new SupabaseMenuVersionClient(gateway);

    await client.execute({
      kind: "replace_draft",
      menuVersionId: ids.menu,
      expectedRevision: 2,
      title: "เมนูใหม่",
      layoutTemplateId: "a4-v2",
      items: [item()],
    });

    expect(gateway.rpc).toHaveBeenCalledWith("rpc_menu_version_replace_draft", {
      p_id: ids.menu,
      p_expected_revision: 2,
      p_title: "เมนูใหม่",
      p_layout_template_id: "a4-v2",
      p_items: [itemDetail(item())],
    });
    expect(JSON.stringify(vi.mocked(gateway.rpc).mock.calls[0])).not.toMatch(/actor|authority|occurred/iu);
  });

  test("maps review withdrawal and accepts its immutable audit replay", async () => {
    const review = submitMenuVersionForReview(
      createMenuVersionDraft({
        menuVersionId: ids.menu,
        versionNumber: 1,
        title: "เมนูหน้าร้าน",
        layoutTemplateId: "a4-v1",
        items: [item()],
        actorId: ids.actor,
        occurredAt: "2026-08-18T01:00:00.000Z",
      }),
      ids.actor,
      "2026-08-18T01:00:00.001Z",
    );
    const withdrawn = withdrawMenuVersionReview(review, ids.actor, "2026-08-18T01:00:00.002Z");
    const rows = {
      menu_version: [{
        id: ids.menu, version_number: 1, state: "draft", title: withdrawn.title,
        layout_template_id: withdrawn.layoutTemplateId, effective_at: null,
        published_at: null, retired_at: null, revision: 3,
        created_at: "2026-08-18T01:00:00.000+00:00",
        updated_at: "2026-08-18T01:00:00.002+00:00",
      }],
      menu_version_item: [{ menu_version_id: ids.menu, ...itemDetail(item()) }],
      menu_version_audit: [review.auditTrail[0], review.auditTrail[1], withdrawn.auditTrail[2]]
        .map((audit, index) => ({
          id: index + 1,
          menu_version_id: ids.menu,
          action: audit!.action,
          actor: ids.actor,
          authority: "automation",
          at: audit!.occurredAt.replace("Z", "+00:00"),
          revision: index + 1,
          detail: detail(index === 0 ? { ...review, state: "draft", auditTrail: [review.auditTrail[0]!] }
            : index === 1 ? review : withdrawn),
        })),
      menu_publication: [],
    } satisfies Partial<Record<CommercialTable, unknown>>;
    const gateway = transport(rows);
    const client = new SupabaseMenuVersionClient(gateway);

    await client.execute({ kind: "withdraw_review", menuVersionId: ids.menu, expectedRevision: 2 });
    expect(gateway.rpc).toHaveBeenCalledWith("rpc_menu_version_withdraw_review", {
      p_id: ids.menu,
      p_expected_revision: 2,
    });
    await expect(client.load()).resolves.toMatchObject({ versions: [{ state: "draft", revision: 3 }] });
  });

  test("allows an empty draft while leaving the review gate fail-closed", async () => {
    const gateway = transport({});
    const client = new SupabaseMenuVersionClient(gateway);

    await client.execute({
      kind: "create",
      title: "เมนูที่กำลังร่าง",
      layoutTemplateId: "a4-v1",
      items: [],
    });

    expect(gateway.rpc).toHaveBeenCalledWith("rpc_menu_version_create", {
      p_title: "เมนูที่กำลังร่าง",
      p_layout_template_id: "a4-v1",
      p_items: [],
    });
  });

  test("fails closed with a named input error for a malformed runtime item", async () => {
    const client = new SupabaseMenuVersionClient(transport({}));

    await expect(client.execute({
      kind: "create",
      title: "เมนูที่กำลังร่าง",
      layoutTemplateId: "a4-v1",
      items: [null] as unknown as readonly MenuVersionItem[],
    })).rejects.toMatchObject({ code: "MENU_VERSION_INVALID_INPUT" });
  });

  test("maps stable server errors without retrying", async () => {
    const gateway = transport({});
    vi.mocked(gateway.rpc).mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "cookbook_commercial: menu version not ready" },
    });
    const client = new SupabaseMenuVersionClient(gateway);

    await expect(client.execute({
      kind: "approve",
      menuVersionId: ids.menu,
      expectedRevision: 2,
    })).rejects.toMatchObject({ code: "MENU_VERSION_NOT_READY" });
    expect(gateway.rpc).toHaveBeenCalledOnce();
  });
});
