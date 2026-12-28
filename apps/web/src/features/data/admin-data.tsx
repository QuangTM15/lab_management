"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, Cloud, Download, ExternalLink, FileBarChart, FileSpreadsheet, Link2, LoaderCircle, RefreshCw, Settings2 } from "lucide-react";
import { Dialog } from "@/features/inventory/inventory-dialogs";
import { dataCall, download, errorMessage, type SheetStatus } from "./api";

const labels: Record<string, string> = { READY: "Sẵn sàng", SYNCING: "Đang đồng bộ", SUCCESS: "Đã đồng bộ", FAILED: "Cần kiểm tra" };
const formatTime = (date: string) => new Date(date).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const sheetLink = (id: string) => "https://docs.google.com/spreadsheets/d/" + id + "/edit";

export function SheetsWorkspace({ onBusy }: { onBusy: (value: boolean) => void }) {
  const [status, setStatus] = useState<SheetStatus | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let alive = true;
    dataCall<SheetStatus>("/sheets").then((value) => {
      if (alive) { setStatus(value); setUrl(value.setting ? sheetLink(value.setting.spreadsheetId) : ""); }
    }).catch((e) => { if (alive) setError(errorMessage(e)); });
    return () => { alive = false; };
  }, []);

  function working(value: string) { setBusy(value); onBusy(!!value); }
  async function save() {
    working("save"); setError(""); setSuccess("");
    try {
      const result = await dataCall<SheetStatus>("/sheets/config", { url });
      setStatus(result);
      if (result.setting) setUrl(sheetLink(result.setting.spreadsheetId));
      setSuccess("Đã kiểm tra mẫu và lưu bảng tính đích.");
    } catch (e) { setError(errorMessage(e)); }
    finally { working(""); }
  }
  async function reload() {
    working("reload"); setError("");
    try { const value = await dataCall<SheetStatus>("/sheets"); setStatus(value); }
    catch (e) { setError(errorMessage(e)); }
    finally { working(""); }
  }
  async function sync() {
    if (!status?.setting) return;
    working("sync"); setError(""); setSuccess("");
    try {
      const result = await dataCall<{ rows: number; syncedAt: string }>("/sheets/sync", {
        spreadsheetId: status.setting.spreadsheetId, confirm: true,
      });
      setSuccess(`Đồng bộ thành công ${result.rows} dòng dữ liệu.`);
    } catch (e) { setError(errorMessage(e)); }
    finally {
      try { setStatus(await dataCall<SheetStatus>("/sheets")); } catch { /* Keep the operation result visible. */ }
      working(""); setConfirm(false);
    }
  }

  const setting = status?.setting;
  const running = setting?.syncState === "SYNCING";
  return (
    <div className="dx-stack">
      <section className="dx-card">
        <div className="dx-section-head"><span className="dx-icon green"><Cloud /></span><div><h2>Đồng bộ Google Sheets</h2><p>PostgreSQL là nguồn dữ liệu chính của Lab.</p></div></div>
        <div className="dx-direction">
          <span><span className="dx-icon blue"><Settings2 /></span><strong>Lab Management</strong><small>Dữ liệu trên web</small></span>
          <ArrowRight size={24} />
          <span><span className="dx-icon green"><FileSpreadsheet /></span><strong>Google Sheets</strong><small>Bảng tính đích</small></span>
        </div>
        {!status?.serviceEmail && status && <div className="dx-notice warning"><AlertCircle size={19} />
          Chưa cấu hình service account Google trên máy chủ. Thiết lập file JSON riêng trước khi kết nối.</div>}
        {status?.serviceEmail && <div className="dx-service"><span>Chia sẻ bảng tính cho service account với quyền Editor</span><code>{status.serviceEmail}</code></div>}
        <form className="dx-config" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="dx-field"><span>Đường dẫn Google Sheets</span><input type="url" required placeholder="https://docs.google.com/spreadsheets/d/…/edit"
            value={url} disabled={!!busy || running} onChange={(e) => setUrl(e.target.value)} /></label>
          <button className="im-button" type="submit" disabled={!url || !!busy || running || !status?.serviceEmail}>{busy === "save" ? <LoaderCircle className="dx-spin" size={17} /> : <Link2 size={17} />} Kiểm tra và lưu</button>
        </form>
        <p className="dx-muted">Bảng tính phải là Google Sheets gốc với 5 tab kho và tab nhật ký theo mẫu của Lab. Không sửa ngược dữ liệu trên web.</p>
      </section>
      {setting && <section className="dx-card">
        <div className="dx-section-head"><span className="dx-icon blue"><FileSpreadsheet /></span><div><h2>{setting.title}</h2><p>Bảng tính đang được cấu hình</p></div><a className="dx-open" href={sheetLink(setting.spreadsheetId)} target="_blank" rel="noopener noreferrer">Mở bảng <ExternalLink size={16} /></a></div>
        <div className="dx-sheet-details"><div><span>Trạng thái</span><strong className={"dx-tag " + (setting.syncState === "SUCCESS" ? "green" : setting.syncState === "FAILED" || running ? "amber" : "blue")}>{labels[setting.syncState] ?? setting.syncState}</strong></div>
          <div><span>Đồng bộ gần nhất</span><strong>{setting.syncedAt ? formatTime(setting.syncedAt) : "Chưa đồng bộ"}</strong></div>
          <div><span>Số dòng lần gần nhất</span><strong>{setting.syncedRows ?? "—"}</strong></div></div>
        <div className="dx-hint"><AlertCircle size={18} /><span>Đồng bộ sẽ thay thế dữ liệu từ hàng 5 trở đi ở 5 tab kho và nhật ký mượn trả, kể cả xóa các dòng cũ dư thừa. Tiêu đề và định dạng được giữ nguyên. Nhật ký có tên người mượn và người duyệt; chỉ dùng bảng nội bộ có quyền phù hợp.</span></div>
        <div className="dx-actions"><button className="im-button" disabled={!!busy} onClick={() => void reload()}><RefreshCw size={17} /> Làm mới trạng thái</button>
          <button className="im-button im-primary" disabled={!!busy || running || !status?.serviceEmail} onClick={() => setConfirm(true)}>
            {busy === "sync" ? <LoaderCircle className="dx-spin" size={17} /> : <RefreshCw size={17} />} Đồng bộ ngay</button></div>
      </section>}
      {error && <div className="dx-notice error" role="alert"><AlertCircle size={18} />{error}</div>}
      {success && <div className="dx-notice success" role="status"><CheckCircle2 size={18} />{success}</div>}
      {confirm && <Dialog title="Ghi đè dữ liệu Google Sheets?" onClose={busy ? () => {} : () => setConfirm(false)}>
        <div className="dx-confirm"><p>Đồng bộ dữ liệu hiện tại của web sang <strong>{setting?.title}</strong>. Các dữ liệu cũ trong vùng được quản lý sẽ bị thay thế. Hãy chắc chắn đây là bảng tính đúng và đã có bản sao dự phòng nếu cần.</p>
          <div className="dx-actions"><button className="im-button" disabled={!!busy} onClick={() => setConfirm(false)}>Hủy</button>
            <button className="im-button im-primary" disabled={!!busy} onClick={() => void sync()}>{busy ? <LoaderCircle className="dx-spin" size={17} /> : <RefreshCw size={17} />} Xác nhận đồng bộ</button></div></div>
      </Dialog>}
    </div>
  );
}

const reportTypes = [
  ["INVENTORY", "Kho linh kiện", "Nhập kho, kiểm kê, chỉnh sửa, lưu trữ"],
  ["BORROW", "Mượn trả", "Duyệt, bàn giao, xác nhận trả đồ"],
  ["ACCOUNT", "Tài khoản", "Phê duyệt, phân quyền, thay đổi hồ sơ"],
  ["DATA", "Dữ liệu", "Nhập Excel, xuất báo cáo, đồng bộ"],
  ["SECURITY", "Bảo mật", "Sự kiện đăng nhập và bảo mật"],
] as const;

export function ReportWorkspace({ onBusy }: { onBusy: (value: boolean) => void }) {
  const [from, setFrom] = useState(() => today().slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const [types, setTypes] = useState<string[]>(["INVENTORY", "BORROW"]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  async function run(kind: "catalog" | "report") {
    setBusy(kind); onBusy(true); setError(""); setSuccess("");
    try {
      if (kind === "catalog") await download("/export", `lab-inventory-${today()}.xlsx`);
      else await download("/report", `lab-report-${from}-${to}.xlsx`, { from, to, types });
      setSuccess("File Excel đã được tạo.");
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(""); onBusy(false); }
  }
  return (
    <div className="dx-stack">
      <section className="dx-card">
        <div className="dx-section-head"><span className="dx-icon green"><FileSpreadsheet /></span><div><h2>Xuất dữ liệu kho</h2><p>File Excel theo đúng mẫu Lab, gồm tồn kho đang hoạt động và nhật ký mượn trả.</p></div></div>
        <div className="dx-export-line"><div className="dx-format"><FileSpreadsheet /><div><strong>Excel (.xlsx)</strong><small>5 khu vực · Nhật ký mượn trả</small></div></div>
          <button className="im-button im-primary" disabled={!!busy} onClick={() => void run("catalog")}>{busy === "catalog" ? <LoaderCircle className="dx-spin" size={17} /> : <Download size={17} />} Xuất danh mục</button></div>
      </section>
      <section className="dx-card">
        <div className="dx-section-head"><span className="dx-icon blue"><FileBarChart /></span><div><h2>Báo cáo hoạt động</h2><p>Chọn khoảng thời gian và các loại hoạt động cần báo cáo.</p></div></div>
        <form className="dx-report" onSubmit={(e) => { e.preventDefault(); void run("report"); }}>
          <div className="dx-date-grid">
            <label className="dx-field"><span><CalendarDays size={16} /> Từ ngày</span><input type="date" value={from} max={to} required onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="dx-field"><span><CalendarDays size={16} /> Đến ngày</span><input type="date" value={to} min={from} max={today()} required onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <div className="dx-split"><strong>Loại hoạt động</strong><button className="dx-retry" type="button" onClick={() => setTypes(types.length === reportTypes.length ? [] : reportTypes.map(([id]) => id))}>{types.length === reportTypes.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}</button></div>
          <div className="dx-type-grid">{reportTypes.map(([id, label, detail]) => (
            <label key={id} className="dx-type" data-checked={types.includes(id)}><input type="checkbox" checked={types.includes(id)} onChange={(e) => setTypes((previous) => e.target.checked ? [...previous, id] : previous.filter((t) => t !== id))} />
              <span><strong>{label}</strong><small>{detail}</small></span></label>
          ))}</div>
          <div className="dx-actions"><button type="submit" className="im-button im-primary" disabled={!!busy || !types.length || !from || !to || from > to}>{busy === "report" ? <LoaderCircle className="dx-spin" size={17} /> : <Download size={17} />} Xuất báo cáo Excel</button></div>
        </form>
      </section>
      {error && <div className="dx-notice error" role="alert"><AlertCircle size={18} />{error}</div>}
      {success && <div className="dx-notice success" role="status"><CheckCircle2 size={18} />{success}</div>}
    </div>
  );
}
