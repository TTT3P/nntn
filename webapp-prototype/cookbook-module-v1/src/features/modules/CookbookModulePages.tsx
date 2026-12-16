import { Link } from "react-router-dom";
import {
  resolveCookbookCapabilities,
  type CookbookCapability,
  type CookbookCapabilityStatus,
} from "../../config/cookbookCapabilities.ts";
import { resolveCookbookRuntime, type CookbookRuntime } from "../../config/cookbookRuntime.ts";
import {
  useOptionalManagedCommercialFoundation,
  type ManagedCommercialFoundationContextValue,
} from "../branches/ManagedCommercialFoundationContext.ts";
import { ManagedCommercialFoundationEditor } from "../branches/ManagedCommercialFoundationEditor.tsx";
import { useOptionalManagedSalesCatalog } from "../salesCatalog/ManagedSalesCatalogContext.ts";

type ModulePageProps = {
  id: string;
  title: string;
  description: string;
  sectionTitle: string;
  emptyTitle: string;
  emptyText: string;
  actionLabel: string;
  actionTo: string;
};

function ModulePage({ id, title, description, sectionTitle, emptyTitle, emptyText, actionLabel, actionTo }: ModulePageProps) {
  return <section className="module-page" aria-labelledby={id}>
    <header className="page-heading"><div><h1 id={id}>{title}</h1><p>{description}</p></div></header>
    <section className="module-page__workspace" aria-labelledby={`${id}-section`}>
      <div className="section-heading"><div><h2 id={`${id}-section`}>{sectionTitle}</h2><p>พื้นที่นี้พร้อมสำหรับเชื่อมข้อมูลเมื่อเริ่มใช้งานส่วนนี้</p></div></div>
      <div className="module-empty"><span aria-hidden="true">◇</span><h3>{emptyTitle}</h3><p>{emptyText}</p><Link className="button-link" to={actionTo}>{actionLabel}</Link></div>
    </section>
  </section>;
}

export function MeasurementKnowledgePage() {
  return <ModulePage id="measurement-title" title="Measurement Knowledge" description="มาตรฐานหน่วย ภาชนะ และวิธีตวงที่ใช้ร่วมกันในครัว" sectionTitle="มาตรฐานการตวง" emptyTitle="ยังไม่มีรายการมาตรฐาน" emptyText="เมื่อกำหนดมาตรฐานแล้ว สูตรยังคงแสดงข้อความต้นฉบับ และใช้ข้อมูลนี้เป็นความรู้ประกอบเท่านั้น" actionLabel="ดูสูตรอาหาร" actionTo="/recipes" />;
}

const RUNTIME_LABELS: Record<CookbookRuntime["mode"], string> = {
  "fixture-demo": "Static Preview",
  "local-filesystem": "Local Tracer",
  "managed-owner": "Managed Owner",
  "managed-kitchen": "Managed Kitchen",
};

const STATUS_LABELS: Record<CookbookCapabilityStatus, string> = {
  available: "พร้อมในโหมดนี้",
  "requires-integration": "รอเชื่อมระบบจริง",
  unavailable: "ไม่เปิดในโหมดนี้",
};

const FOUNDATION_ISSUE_LABELS = {
  MISSING_ACTIVE_OWNER: "ยังไม่ยืนยันสิทธิ์เจ้าของ",
  MISSING_ACTIVE_BRANCH: "ต้องเพิ่มสาขา",
  MISSING_ACTIVE_CHANNEL: "ต้องเพิ่มช่องทาง",
} as const;

function foundationReadinessLabel(readiness: ManagedCommercialFoundationContextValue["readiness"]): string {
  return readiness?.ready === true
    ? "ข้อมูลพื้นฐานพร้อม"
    : readiness?.issues.map(({ code }) => FOUNDATION_ISSUE_LABELS[code]).join(" · ")
      ?? "ข้อมูลพื้นฐานยังไม่พร้อม";
}

function FoundationSummaryCard({ branchCount, channelCount, readinessLabel, stale }: { readonly branchCount: number; readonly channelCount: number; readonly readinessLabel: string; readonly stale: boolean }) {
  return <section className="settings-foundation" aria-labelledby="settings-foundation-title">
    <div>
      <h2 id="settings-foundation-title">ข้อมูลสาขาและช่องทาง</h2>
      <p className="settings-foundation__facts">{branchCount} สาขา · {channelCount} ช่องทาง</p>
      <p className="settings-foundation__state">{readinessLabel}</p>
      {stale ? <p className="settings-foundation__warning" role="alert">แสดงข้อมูลล่าสุดที่เปิดได้อยู่ การตรวจข้อมูลใหม่ยังไม่สำเร็จ</p> : null}
    </div>
  </section>;
}

function LoadedCommercialFoundationStatus({ foundation }: { readonly foundation: ManagedCommercialFoundationContextValue & { readonly snapshot: NonNullable<ManagedCommercialFoundationContextValue["snapshot"]> } }) {
  return <>
    <FoundationSummaryCard branchCount={foundation.snapshot.branches.length} channelCount={foundation.snapshot.channels.length} readinessLabel={foundationReadinessLabel(foundation.readiness)} stale={foundation.errorCode !== null} />
    <ManagedCommercialFoundationEditor />
  </>;
}

function UnloadedCommercialFoundationStatus({ foundation }: { readonly foundation: ManagedCommercialFoundationContextValue }) {
  return <section className="settings-foundation" aria-labelledby="settings-foundation-title">
    <div>
      <h2 id="settings-foundation-title">ข้อมูลสาขาและช่องทาง</h2>
      {foundation.phase === "loading" ? <p role="status">กำลังตรวจข้อมูลสาขาและช่องทาง…</p> : <p role="alert">เปิดข้อมูลสาขาและช่องทางไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่</p>}
    </div>
    {foundation.errorCode === null ? null : <button className="button-link" onClick={() => void foundation.refresh()} type="button">ลองใหม่</button>}
  </section>;
}

function ManagedCommercialFoundationStatus() {
  const foundation = useOptionalManagedCommercialFoundation();
  if (foundation === null) return null;
  if (foundation.snapshot === null) return <UnloadedCommercialFoundationStatus foundation={foundation} />;
  return <LoadedCommercialFoundationStatus foundation={{ ...foundation, snapshot: foundation.snapshot }} />;
}

function SalesCatalogRetryButton({
  disabled,
  onRetry,
}: {
  readonly disabled: boolean;
  readonly onRetry: () => void;
}) {
  return <button className="button-link" disabled={disabled} onClick={onRetry} type="button">
    ลองใหม่
  </button>;
}

function ManagedSalesCatalogStatus() {
  const catalog = useOptionalManagedSalesCatalog();
  if (catalog === null) return null;
  const retryButton = catalog.errorCode === null ? null : (
    <SalesCatalogRetryButton
      disabled={catalog.phase === "loading"}
      onRetry={() => void catalog.refresh()}
    />
  );
  if (catalog.items === null) {
    return <section className="settings-foundation" aria-labelledby="settings-sales-catalog-title">
      <div>
        <h2 id="settings-sales-catalog-title">รายการขายกลาง</h2>
        {catalog.phase === "loading" ? (
          <p role="status">กำลังตรวจรายการขายกลาง…</p>
        ) : (
          <p role="alert">เปิดรายการขายกลางไม่ได้ ตรวจการเข้าสู่ระบบแล้วลองใหม่</p>
        )}
      </div>
      {retryButton}
    </section>;
  }
  const approvedCount = catalog.items.filter(({ state }) => state === "approved").length;
  return <section className="settings-foundation" aria-labelledby="settings-sales-catalog-title">
    <div>
      <h2 id="settings-sales-catalog-title">รายการขายกลาง</h2>
      <p className="settings-foundation__facts">
        {catalog.items.length} รายการขายกลาง · อนุมัติแล้ว {approvedCount}
      </p>
      <p className="settings-foundation__state">
        {catalog.items.length === 0 ? "ยังไม่มีรายการขายกลาง" : "เชื่อมรายการขายกลางแล้ว"}
      </p>
      {catalog.errorCode === null ? null : (
        <p className="settings-foundation__warning" role="alert">
          แสดงรายการล่าสุดที่เปิดได้อยู่ การตรวจข้อมูลใหม่ยังไม่สำเร็จ
        </p>
      )}
    </div>
    {retryButton}
  </section>;
}

export function CookbookSettingsPage({
  runtime = resolveCookbookRuntime("local-filesystem"),
  capabilities: suppliedCapabilities,
}: {
  runtime?: CookbookRuntime;
  capabilities?: readonly CookbookCapability[];
}) {
  const capabilities = suppliedCapabilities ?? resolveCookbookCapabilities(runtime);
  return <section className="module-page" aria-labelledby="settings-title">
    <header className="page-heading"><div><h1 id="settings-title">ตั้งค่า Cookbook</h1><p>ดูโหมดข้อมูลและขอบเขต workflow ที่เปิดใช้อยู่</p></div></header>
    <section className="module-page__workspace settings-readiness" aria-labelledby="settings-runtime-title">
      <ManagedCommercialFoundationStatus />
      <ManagedSalesCatalogStatus />
      <div className="section-heading"><div><h2 id="settings-runtime-title">ความพร้อมของระบบ</h2><p>สถานะนี้บอกเฉพาะ capability ที่เปิดใน runtime ปัจจุบัน ไม่ใช่การอนุมัติขึ้น production</p></div><span className="settings-readiness__runtime">{RUNTIME_LABELS[runtime.mode]}</span></div>
      <ul className="settings-readiness__list">
        {capabilities.map((capability) => <li key={capability.capabilityId}>
          <div><strong>{capability.label}</strong><p>{capability.detail}</p></div>
          <span className={`settings-readiness__status settings-readiness__status--${capability.status}`}>{STATUS_LABELS[capability.status]}</span>
        </li>)}
      </ul>
      <footer className="settings-readiness__note"><strong>ขอบเขต Production Integration</strong><p>การเชื่อม identity, provider, สาขา/ช่องทางจริง, backup/restore และ deploy ยังต้องผ่าน release gate แยกก่อนใช้งานจริง</p><Link className="button-link" to="/home">กลับไปภาพรวม</Link></footer>
    </section>
  </section>;
}
