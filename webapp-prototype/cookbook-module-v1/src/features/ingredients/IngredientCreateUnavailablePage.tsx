import { Link, useSearchParams } from "react-router-dom";

function safeReturnTo(value: string | null): string {
  return value !== null && value.startsWith("/recipes/") && value.endsWith("/edit")
    ? value
    : "/recipes?mode=manage";
}

export function IngredientCreateUnavailablePage() {
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get("returnTo"));
  return <section className="content-panel">
    <h1>การเพิ่มทะเบียนวัตถุดิบยังไม่เปิดใช้</h1>
    <p>กลับไปเลือกวัตถุดิบที่มีในทะเบียนก่อน รายการที่พิมพ์ค้นหาจะยังไม่ถูกสร้างหรือบันทึก</p>
    <Link className="button-link button-link--primary" to={returnTo}>กลับไปแก้สูตร</Link>
  </section>;
}
