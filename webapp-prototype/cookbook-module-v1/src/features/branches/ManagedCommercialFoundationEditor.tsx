import { useState, type FormEvent } from "react";
import type { CommercialBranch, CommercialChannel } from "../../domain/sales/commercialFoundation.ts";
import { useManagedCommercialFoundation } from "./ManagedCommercialFoundationContext.ts";
import "./managed-commercial-foundation.css";

interface CreateIdentityFormProps {
  readonly kindLabel: string;
  readonly codeLabel: string;
  readonly nameLabel: string;
  readonly submitLabel: string;
  readonly disabled: boolean;
  readonly onCreate: (code: string, displayName: string) => Promise<boolean>;
}

function CreateIdentityForm(props: CreateIdentityFormProps) {
  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!await props.onCreate(code.trim(), displayName.trim())) return;
    setCode("");
    setDisplayName("");
  }
  return <form className="managed-foundation__create" onSubmit={(event) => void submit(event)}>
    <h3>{props.kindLabel}</h3>
    <label><span>{props.codeLabel}</span><input required maxLength={64} pattern="[A-Za-z0-9](?:[A-Za-z0-9_-]*[A-Za-z0-9])?" value={code} disabled={props.disabled} onChange={(event) => setCode(event.target.value)} /></label>
    <label><span>{props.nameLabel}</span><input required maxLength={160} value={displayName} disabled={props.disabled} onChange={(event) => setDisplayName(event.target.value)} /></label>
    <button type="submit" disabled={props.disabled || code.trim() === "" || displayName.trim() === ""}>{props.submitLabel}</button>
  </form>;
}

interface IdentityCardProps {
  readonly kindLabel: string;
  readonly code: string;
  readonly displayName: string;
  readonly revision: number;
  readonly disabled: boolean;
  readonly onSave: (displayName: string) => Promise<boolean>;
}

function IdentityCard(props: IdentityCardProps) {
  const [displayName, setDisplayName] = useState(props.displayName);
  const normalizedName = displayName.trim();
  return <article className="managed-foundation__identity" aria-label={`${props.kindLabel} ${props.code}`}>
    <header><div><strong>{props.code}</strong><span>revision {props.revision}</span></div><small>รหัสถาวร</small></header>
    <form onSubmit={(event) => { event.preventDefault(); void props.onSave(normalizedName); }}>
      <label><span>{`ชื่อแสดงผล${props.kindLabel} ${props.code}`}</span><input required maxLength={160} value={displayName} disabled={props.disabled} onChange={(event) => setDisplayName(event.target.value)} /></label>
      <button type="submit" disabled={props.disabled || normalizedName === "" || normalizedName === props.displayName}>{`บันทึกชื่อ${props.kindLabel} ${props.code}`}</button>
    </form>
  </article>;
}

function branchCard(branch: CommercialBranch, disabled: boolean, save: (name: string) => Promise<boolean>) {
  return <IdentityCard key={`${branch.branchId}:${branch.revision}`} kindLabel="สาขา" code={branch.branchCode} displayName={branch.displayName} revision={branch.revision} disabled={disabled} onSave={save} />;
}

function channelCard(channel: CommercialChannel, disabled: boolean, save: (name: string) => Promise<boolean>) {
  return <IdentityCard key={`${channel.channelId}:${channel.revision}`} kindLabel="ช่องทาง" code={channel.channelCode} displayName={channel.displayName} revision={channel.revision} disabled={disabled} onSave={save} />;
}

export function ManagedCommercialFoundationEditor() {
  const foundation = useManagedCommercialFoundation();
  const [message, setMessage] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  if (foundation.snapshot === null) return null;
  const mutationsDisabled = foundation.operation !== "idle" || foundation.errorCode !== null;
  async function run(action: () => Promise<void>, successMessage: string): Promise<boolean> {
    try {
      await action();
      setActionFailed(false);
      setMessage(successMessage);
      return true;
    } catch {
      setActionFailed(true);
      setMessage(null);
      return false;
    }
  }
  return <section className="managed-foundation" aria-labelledby="managed-foundation-editor-title" aria-busy={foundation.operation !== "idle"}>
    <div className="section-heading"><div><h2 id="managed-foundation-editor-title">จัดการสาขาและช่องทางกลาง</h2><p>สร้าง identity กลางก่อนนำไปเลือกเมนู ตั้งราคา หรือกำหนดค่าธรรมเนียม</p></div></div>
    {foundation.errorCode === null ? null : <div className="managed-foundation__stale" role="alert"><p><strong>ข้อมูลอาจไม่เป็นปัจจุบัน</strong> ปิดการแก้ไขไว้จนกว่าจะโหลดข้อมูลล่าสุดสำเร็จ</p><button type="button" disabled={foundation.operation !== "idle"} onClick={() => void foundation.refresh()}>โหลดข้อมูลใหม่</button></div>}
    {message === null ? null : <p className="managed-foundation__message" role="status">{message}</p>}
    {actionFailed ? <p className="managed-foundation__error" role="alert">บันทึกไม่ได้ โหลดข้อมูลล่าสุดแล้วลองอีกครั้ง</p> : null}
    <div className="managed-foundation__create-grid">
      <CreateIdentityForm kindLabel="เพิ่มสาขา" codeLabel="รหัสสาขาใหม่" nameLabel="ชื่อสาขาใหม่" submitLabel="เพิ่มสาขา" disabled={mutationsDisabled} onCreate={(code, name) => run(() => foundation.upsertBranch({ branchId: null, branchCode: code, displayName: name, expectedRevision: null }), "เพิ่มสาขาแล้ว")} />
      <CreateIdentityForm kindLabel="เพิ่มช่องทาง" codeLabel="รหัสช่องทางใหม่" nameLabel="ชื่อช่องทางใหม่" submitLabel="เพิ่มช่องทาง" disabled={mutationsDisabled} onCreate={(code, name) => run(() => foundation.upsertChannel({ channelId: null, channelCode: code, displayName: name, expectedRevision: null }), "เพิ่มช่องทางแล้ว")} />
    </div>
    <div className="managed-foundation__collections">
      <section aria-labelledby="managed-branches-title"><h3 id="managed-branches-title">สาขา {foundation.snapshot.branches.length} รายการ</h3><div>{foundation.snapshot.branches.map((branch) => branchCard(branch, mutationsDisabled, (name) => run(() => foundation.upsertBranch({ branchId: branch.branchId, branchCode: branch.branchCode, displayName: name, expectedRevision: branch.revision }), `บันทึกชื่อสาขา ${branch.branchCode} แล้ว`)))}</div></section>
      <section aria-labelledby="managed-channels-title"><h3 id="managed-channels-title">ช่องทาง {foundation.snapshot.channels.length} รายการ</h3><div>{foundation.snapshot.channels.map((channel) => channelCard(channel, mutationsDisabled, (name) => run(() => foundation.upsertChannel({ channelId: channel.channelId, channelCode: channel.channelCode, displayName: name, expectedRevision: channel.revision }), `บันทึกชื่อช่องทาง ${channel.channelCode} แล้ว`)))}</div></section>
    </div>
  </section>;
}
