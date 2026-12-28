"use client";

import { useState } from "react";
import { Cloud, FileBarChart, FileUp } from "lucide-react";
import { useIdentity } from "@/features/account/session";
import { canManage } from "@/features/borrow/model";
import ImportWorkspace from "./import-workspace";
import { ReportWorkspace, SheetsWorkspace } from "./admin-data";

export default function DataWorkspace() {
  const user = useIdentity()!;
  const [tab, setTab] = useState("import");
  const [busy, setBusy] = useState(false);
  if (!canManage(user)) return <main className="frame"><h1>Không có quyền quản lý dữ liệu</h1><p className="dx-muted">Liên hệ Admin nếu bạn cần được phân công khu vực.</p></main>;
  const admin = user.role === "ADMIN";
  const tabs = [
    { id: "import", label: "Nhập Excel", Icon: FileUp },
    ...(admin ? [{ id: "sheets", label: "Google Sheets", Icon: Cloud }, { id: "report", label: "Xuất báo cáo", Icon: FileBarChart }] : []),
  ];
  const current = admin ? tab : "import";
  return (
    <main className="frame dx-page">
      <header className="dx-heading"><div><p className="kicker">Kho linh kiện</p><h1>Dữ liệu & báo cáo</h1><p className="dx-muted">Nhập liệu hàng loạt, đồng bộ và xuất dữ liệu kho.</p></div></header>
      {admin && <nav className="dx-tabs" aria-label="Tính năng dữ liệu">
        {tabs.map(({ id, label, Icon }) => <button key={id} aria-current={current === id ? "page" : undefined} disabled={busy} onClick={() => setTab(id)}><Icon size={18} />{label}</button>)}
      </nav>}
      {current === "import" && <ImportWorkspace onBusy={setBusy} />}
      {current === "sheets" && <SheetsWorkspace onBusy={setBusy} />}
      {current === "report" && <ReportWorkspace onBusy={setBusy} />}
    </main>
  );
}
