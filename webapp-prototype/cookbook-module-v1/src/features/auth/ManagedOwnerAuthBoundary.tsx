import { useState, type FormEvent, type ReactNode } from "react";
import { useManagedOwnerSession } from "./ManagedOwnerSessionContext.ts";
import "./managed-owner-auth.css";

export function ManagedOwnerAuthBoundary({ children }: { readonly children: ReactNode }) {
  const session = useManagedOwnerSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (session.phase === "checking") {
    return <main className="managed-auth" aria-labelledby="managed-auth-title">
      <section><p className="managed-auth__eyebrow">NNTN Cookbook</p><h1 id="managed-auth-title">กำลังตรวจการเข้าสู่ระบบ</h1><p role="status">กำลังเชื่อมบัญชีเจ้าของกับ Cookbook…</p></section>
    </main>;
  }

  if (session.phase === "authenticated") {
    return <>{children}<aside className="managed-session" aria-label="บัญชีที่เข้าสู่ระบบ"><span>{session.identity?.email ?? "บัญชีเจ้าของ"}</span><button disabled={session.operation !== "idle"} type="button" onClick={() => void session.signOut()}>ออกจากระบบ</button></aside></>;
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void session.signIn(email.trim(), password).catch(() => undefined);
  }

  return <main className="managed-auth" aria-labelledby="managed-auth-title">
    <section>
      <p className="managed-auth__eyebrow">NNTN Cookbook · Managed Owner</p>
      <h1 id="managed-auth-title">เข้าสู่ระบบเจ้าของ</h1>
      <p>ใช้บัญชีที่ได้รับสิทธิ์ใน Cookbook เท่านั้น ระบบจะตรวจสิทธิ์ซ้ำที่ฐานข้อมูลทุกครั้ง</p>
      {session.errorCode !== null && <p className="managed-auth__error" role="alert">{session.errorCode === "AUTH_INVALID_CREDENTIALS" ? "อีเมลหรือรหัสผ่านไม่ถูกต้อง" : "เชื่อมระบบเข้าสู่ระบบไม่ได้ กรุณาลองใหม่"}</p>}
      <form onSubmit={submit}>
        <label><span>อีเมล</span><input autoComplete="username" inputMode="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label><span>รหัสผ่าน</span><input autoComplete="current-password" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <button disabled={session.operation !== "idle" || email.trim() === "" || password === ""} type="submit">{session.operation === "signing-in" ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}</button>
      </form>
    </section>
  </main>;
}
