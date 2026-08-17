import { Link } from "react-router-dom";
import {
  resolveCookbookCapabilities,
  type CookbookCapability,
  type CookbookCapabilityStatus,
} from "../../config/cookbookCapabilities.ts";
import { resolveCookbookRuntime, type CookbookRuntime } from "../../config/cookbookRuntime.ts";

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
