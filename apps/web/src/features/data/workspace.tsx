"use client";
import { useIdentity } from "@/features/account/session";
import { canManage } from "@/features/borrow/model";
import ImportWorkspace from "./import-workspace";
import { ReportWorkspace, SheetsWorkspace } from "./admin-data";
const ignoreBusy = () => {};
export default function DataWorkspace({ section = "import" }: { section?: "import" | "sheets" | "report" }) {
  const user = useIdentity()!;
  if (!canManage(user) || (section !== "import" && user.role !== "ADMIN")) return <main className="frame"><h1>Không có quyền truy cập</h1></main>;
  const title = section === "import" ? "Nhập Excel" : section === "sheets" ? "Google Sheets" : "Báo cáo hệ thống";
  return <main className="frame dx-page"><header className="dx-heading"><h1>{title}</h1></header>
    {section === "import" && <ImportWorkspace onBusy={ignoreBusy} />}
    {section === "sheets" && <SheetsWorkspace onBusy={ignoreBusy} />}
    {section === "report" && <ReportWorkspace onBusy={ignoreBusy} />}
  </main>;
}
