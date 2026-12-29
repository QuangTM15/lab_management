"use client";
import { useState } from "react";
export const majors = ["SE", "AI", "IC", "AS", "IA", "IS", "OTHER"];
export const majorLabel = (value: string | null) => value === "OTHER" ? "Khác" : value;
export function MemberFields({ initialType, initialMajor, initialCohort, onType, fixedType = false }: {
  initialType?: string | null;
  initialMajor?: string | null;
  initialCohort?: string | null;
  onType?: (value: string) => void;
  fixedType?: boolean;
}) {
  const [type, setType] = useState(initialType || "");
  return <>
    <label>Đối tượng *
      {fixedType && type && <input type="hidden" name="memberType" value={type} />}
      <select name={fixedType && type ? undefined : "memberType"} disabled={fixedType && !!type} required value={type} onChange={e => { setType(e.target.value); onType?.(e.target.value); }}>
        <option value="">Chọn đối tượng</option>
        <option value="STUDENT">Sinh viên</option>
        <option value="TEACHER">Giảng viên</option>
      </select>
    </label>
    {type === "STUDENT" && <>
      <label>Chuyên ngành *
        <select name="major" required defaultValue={initialMajor && majors.includes(initialMajor) ? initialMajor : ""}>
          <option value="">Chọn chuyên ngành</option>
          {majors.map(m => <option key={m} value={m}>{majorLabel(m)}</option>)}
        </select>
      </label>
      <label>Khóa (không bắt buộc)
        <input name="cohort" placeholder="VD: 20A" maxLength={3} pattern="[0-9]{2}[A-Z]" defaultValue={initialCohort || ""} onChange={e => { e.target.value = e.target.value.toUpperCase().replace(/\s/g, ""); }} />
      </label>
    </>}
  </>;
}
