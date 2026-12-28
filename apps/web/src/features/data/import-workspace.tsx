"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, Check, CheckCircle2, FileSpreadsheet, FileUp, LoaderCircle, Pencil, RotateCcw, Upload, X } from "lucide-react";
import { Dialog } from "@/features/inventory/inventory-dialogs";
import { manageApi, type ManageOptions } from "@/features/inventory/manage-api";
import { dataCall, errorMessage, readFile, type Candidate, type ImportRow, type Preview, type Receipt, type Reviewed } from "./api";

const fields: { key: Exclude<keyof ImportRow, "row">; label: string; required?: boolean; wide?: boolean }[] = [
  { key: "name", label: "Tên linh kiện", required: true, wide: true },
  { key: "category", label: "Phân nhóm", required: true },
  { key: "unit", label: "Đơn vị tính", required: true },
  { key: "quantity", label: "Số lượng bổ sung" },
  { key: "condition", label: "Tình trạng" },
  { key: "location", label: "Vị trí lưu trữ", wide: true },
  { key: "legacyCode", label: "Mã trên Excel" },
  { key: "model", label: "Hãng / Model" },
  { key: "price", label: "Đơn giá tham khảo (đ)" },
  { key: "datasheet", label: "Link tra cứu" },
  { key: "specs", label: "Thông số / Phụ kiện", wide: true },
  { key: "description", label: "Mô tả", wide: true },
  { key: "note", label: "Ghi chú", wide: true },
];

function actionLabel(candidate: Candidate) {
  return candidate.archived ? "Khôi phục + nhập" : candidate.inventoryId ? "Cộng tồn kho" : "Thêm vào khu";
}

function Decision({ item, decision, onChange, onEdit }: {
  item: Reviewed; decision: string; onChange: (value: string) => void; onEdit: () => void;
}) {
  const row = item.data;
  const candidate = item.candidates.find((c) => c.componentId === decision);
  return (
    <tr>
      <td className="dx-row-number">{row.row}</td>
      <td className="dx-item-cell">
        <strong>{row.name || "Chưa có tên"}</strong>
        <small>{[row.category, row.model, row.specs].filter(Boolean).join(" · ") || "Chưa có thông tin phân nhóm"}</small>
        {item.duplicate && <span className="dx-tag amber">Trùng trong file</span>}
        {item.issues.length > 0 && <span className="dx-row-error">{item.issues.join(" · ")}</span>}
      </td>
      <td><strong>{row.quantity || "Chưa kiểm kê"}</strong><small>{row.unit || "—"}</small></td>
      <td className="dx-place-cell">{row.location || "—"}<small>{row.condition || "—"}</small></td>
      <td className="dx-decision-cell">
        <select aria-label={`Xử lý dòng ${row.row}`} value={decision} onChange={(e) => onChange(e.target.value)}>
          <option value="">Chọn cách xử lý</option>
          <option value="SKIP">Bỏ qua dòng này</option>
          {!item.candidates.some((c) => c.exact) && <option value="CREATE" disabled={!!item.issues.length}>Tạo linh kiện mới</option>}
          {item.candidates.map((c) => <option key={c.componentId} value={c.componentId} disabled={!!c.reason && !c.reason.startsWith("Đơn vị khác") || !!item.issues.length}>
            {actionLabel(c)}: {c.name}{c.model ? " · " + c.model : ""}{c.reason?.startsWith("Đơn vị khác") ? ` — Đối chiếu đơn vị (${c.unit})` : c.reason ? " — " + c.reason : ""}
          </option>)}
        </select>
        {candidate ? (
          <div className="dx-match">
            <span className={"dx-tag " + (candidate.archived ? "amber" : "green")}>{actionLabel(candidate)}</span>
            <strong>{candidate.name}</strong>
            <small>{[candidate.category, candidate.model, candidate.specs, candidate.location].filter(Boolean).join(" · ")}</small>
            {candidate.inventoryId && candidate.available !== null && (
              <small>Tồn hiện tại: {candidate.available} {candidate.unit} · Sau nhập: {candidate.available + Number(row.quantity)}</small>
            )}
          </div>
        ) : decision === "CREATE" ? (
          <small className="dx-tag green">Tạo mới</small>
        ) : decision === "SKIP" ? (
          <small className="dx-tag muted">Không nhập</small>
        ) : item.candidates.length ? (
          <small className="dx-amber">Có {item.candidates.length} linh kiện tương tự. Kiểm tra tên và thông số.</small>
        ) : <small>Không tìm thấy linh kiện tương tự.</small>}
      </td>
      <td><button className="im-icon" title="Chỉnh sửa dữ liệu" aria-label={`Chỉnh sửa dòng ${row.row}`} onClick={onEdit}><Pencil size={16} /></button></td>
    </tr>
  );
}

function MatchEditor({ row, candidate, busy, close, save }: {
  row: ImportRow; candidate: Candidate; busy: boolean; close: () => void; save: (row: ImportRow) => Promise<void>;
}) {
  const [quantity, setQuantity] = useState(row.quantity);
  const [confirmed, setConfirmed] = useState(false);
  const amount = Number(quantity);
  const valid = quantity.trim() !== "" && Number.isInteger(amount) && amount > 0 && amount <= 2147483647 && (candidate.available ?? 0) + amount <= 2147483647;
  return <Dialog title="Đối chiếu linh kiện" onClose={busy ? () => {} : close}>
    <form className="dx-editor" onSubmit={(e) => { e.preventDefault(); if (valid && confirmed) void save({ ...row, unit: candidate.unit, quantity }); }}>
      <div className="dx-fields">
        <div><small>Trong Excel</small><p><strong>{row.name}</strong></p><p>{row.quantity || "Chưa kiểm kê"} {row.unit}</p></div>
        <div><small>Trong kho</small><p><strong>{candidate.name}</strong></p><p>{candidate.model} · {candidate.unit}</p></div>
        <label className="wide"><span>Số lượng bổ sung ({candidate.unit})</span><input type="number" min={1} max={2147483647} step={1} required value={quantity} onChange={(e) => { setQuantity(e.target.value); setConfirmed(false); }} /></label>
      </div>
      <div className="dx-summary"><div><span>Hiện tại</span><strong>{candidate.available ?? (candidate.inventoryId ? "Chưa kiểm kê" : 0)}</strong></div><div><span>Bổ sung</span><strong>{valid ? amount : "—"}</strong></div><div><span>Sau nhập</span><strong>{valid && (candidate.available !== null || !candidate.inventoryId) ? (candidate.available ?? 0) + amount : "—"}</strong></div></div>
      <label className="dx-type"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><span>Xác nhận cùng linh kiện và số lượng đã quy đổi đúng đơn vị.</span></label>
      <div className="dx-actions"><button type="button" className="im-button" disabled={busy} onClick={close}>Hủy</button><button className="im-button im-primary" disabled={busy || !valid || !confirmed}>Xác nhận đối chiếu</button></div>
    </form>
  </Dialog>;
}

function RowEditor({ row, zone, categories, close, save, busy }: {
  row: ImportRow; zone: string; categories: string[]; close: () => void;
  save: (row: ImportRow) => Promise<void>; busy: boolean;
}) {
  const [data, setData] = useState(row);
  return (
    <Dialog title={`Chỉnh sửa dòng ${row.row}`} onClose={busy ? () => {} : close}>
      <form className="dx-editor" onSubmit={(e) => { e.preventDefault(); void save(data); }}>
        <p className="dx-muted">Chỉnh thông tin nhập kho, sau đó hệ thống sẽ đối chiếu lại linh kiện.</p>
        <div className="dx-fields">
          {fields.map(({ key, label, required, wide }) => {
            const must = required || (key === "condition" && zone !== "A");
            return (
              <label className={wide ? "wide" : undefined} key={key}>
                <span>{label}{must ? " *" : ""}</span>
                {["description", "specs", "note"].includes(key) ? (
                  <textarea rows={2} value={data[key]} onChange={(e) => setData({ ...data, [key]: e.target.value })} />
                ) : (
                  <input required={must} list={key === "category" ? "dx-categories" : undefined}
                    value={data[key]} inputMode={key === "quantity" || key === "price" ? "numeric" : undefined}
                    onChange={(e) => setData({ ...data, [key]: e.target.value })} />
                )}
              </label>
            );
          })}
          <datalist id="dx-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="dx-actions"><button type="button" className="im-button" onClick={close} disabled={busy}>Hủy</button>
          <button className="im-button im-primary" type="submit" disabled={busy}>{busy ? <LoaderCircle className="dx-spin" size={17} /> : <Check size={17} />} Kiểm tra lại</button></div>
      </form>
    </Dialog>
  );
}

export default function ImportWorkspace({ onBusy }: { onBusy: (busy: boolean) => void }) {
  const [options, setOptions] = useState<ManageOptions | null>(null);
  const [zone, setZone] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [decisions, setDecisions] = useState<Record<number, string>>({});
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [editing, setEditing] = useState<ImportRow | null>(null);
  const [matching, setMatching] = useState<{ row: ImportRow; candidate: Candidate } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    manageApi.options(controller.signal).then((data) => {
      setOptions(data);
      setZone(data.zones[0]?.id ?? "");
    }).catch((e) => { if (!controller.signal.aborted) setNotice(errorMessage(e)); });
    return () => controller.abort();
  }, []);

  function working(value: boolean) { setBusy(value); onBusy(value); }
  function clear() {
    setPreview(null); setReceipt(null); setDecisions({}); setPage(1); setFilter("all"); setNotice("");
  }
  function selectFile(value: File | null) { setFile(value); clear(); }
  function applyPreview(data: Preview, old?: Record<number, string>, edited?: number) {
    setPreview(data);
    setDecisions(Object.fromEntries(data.rows.map((r) => {
      const previous = old?.[r.data.row];
      const usable = previous === "SKIP" || (!r.issues.length && (
        previous === "CREATE" && !r.candidates.some((c) => c.exact) ||
        r.candidates.some((c) => c.componentId === previous && !c.reason)
      ));
      return [r.data.row, r.data.row !== edited && usable ? (previous ?? r.defaultAction) : r.defaultAction];
    })));
  }

  async function analyze() {
    if (!file || !zone) return;
    working(true); setNotice(""); setPreview(null); setReceipt(null);
    try {
      const data = await dataCall<Preview>("/import/preview", { zoneId: zone, fileName: file.name, file: await readFile(file) });
      applyPreview(data);
      setPage(1); setFilter("all");
      requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { setNotice(errorMessage(e)); }
    finally { working(false); }
  }

  async function revise(row: ImportRow, target?: string) {
    if (!preview) return;
    working(true); setNotice("");
    try {
      const data = await dataCall<Preview>("/import/revise", { draftId: preview.draftId, version: preview.version, row });
      applyPreview(data, decisions, row.row);
      if (target && data.rows.some((r) => r.data.row === row.row && !r.issues.length && r.candidates.some((c) => c.componentId === target && !c.reason))) {
        setDecisions((old) => ({ ...old, [row.row]: target }));
      }
      setEditing(null); setMatching(null);
    } catch (e) { setNotice(errorMessage(e)); setEditing(null); }
    finally { working(false); }
  }

  const selected = preview?.rows.filter((r) => decisions[r.data.row] && decisions[r.data.row] !== "SKIP") ?? [];
  const skipped = preview?.rows.filter((r) => decisions[r.data.row] === "SKIP").length ?? 0;
  const remaining = (preview?.rows.length ?? 0) - selected.length - skipped;
  const unsafe = selected.some((r) => r.issues.length ||
    (decisions[r.data.row] === "CREATE" && r.candidates.some((c) => c.exact)) ||
    r.candidates.some((c) => c.componentId === decisions[r.data.row] && c.reason));
  const chosenCandidates = selected.map((r) => decisions[r.data.row]).filter((a) => a !== "CREATE");
  const duplicateSelected = new Set(chosenCandidates).size !== chosenCandidates.length ||
    selected.some((r, i) => selected.slice(0, i).some((s) =>
      [s.data.name, s.data.model, s.data.specs, s.data.category].map((x) => x.trim().toLocaleLowerCase("vi")).join("|") ===
      [r.data.name, r.data.model, r.data.specs, r.data.category].map((x) => x.trim().toLocaleLowerCase("vi")).join("|")));
  const visible = preview?.rows.filter((r) => filter === "all" ||
    (filter === "review" ? !decisions[r.data.row] || r.issues.length || r.duplicate : decisions[r.data.row] === "SKIP")) ?? [];
  const pages = Math.max(1, Math.ceil(visible.length / 15));
  const currentPage = Math.min(page, pages);

  async function commit() {
    if (!preview || remaining || !selected.length || unsafe || duplicateSelected) return;
    working(true); setNotice("");
    try {
      const data = await dataCall<Receipt>("/import/commit", {
        draftId: preview.draftId, version: preview.version,
        decisions: preview.rows.map((r) => {
          const value = decisions[r.data.row];
          return { row: r.data.row, action: value === "CREATE" || value === "SKIP" ? value : "USE",
            ...(value === "CREATE" || value === "SKIP" ? {} : { componentId: value }) };
        }),
      });
      setReceipt(data); setPreview(null); setFile(null);
      if (input.current) input.current.value = "";
    } catch (e) { setNotice(errorMessage(e)); }
    finally { working(false); setConfirm(false); }
  }

  return (
    <div className="dx-stack">
      <section className="dx-card">
        <div className="dx-section-head"><span className="dx-icon green"><FileUp /></span><div><h2>Nhập kho từ Excel</h2><p>Chọn khu vực và tải file theo mẫu đang sử dụng tại Lab.</p></div></div>
        <div className="dx-upload-grid">
          <label className="dx-field"><span>Khu vực nhập kho</span>
            <select disabled={busy || !options} value={zone} onChange={(e) => { setZone(e.target.value); clear(); }}>
              {!options && <option>Đang tải khu vực…</option>}
              {options?.zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}
            </select>
          </label>
          <div className="dx-drop" data-file={!!file} onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (!busy) selectFile(e.dataTransfer.files[0] ?? null); }}>
            <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="dx-file-input" aria-label="Chọn file Excel" disabled={busy} onChange={(e) => selectFile(e.target.files?.[0] ?? null)} />
            <FileSpreadsheet size={25} />
            <div><strong>{file ? file.name : "Chọn hoặc kéo thả file Excel"}</strong><small>{file ? (file.size / 1024).toFixed(0) + " KB" : ".xlsx · tối đa 2 MB"}</small></div>
            {file && <button type="button" disabled={busy} className="im-icon dx-clear-file" aria-label="Bỏ file" onClick={() => { selectFile(null); if (input.current) input.current.value = ""; }}><X size={15} /></button>}
          </div>
          <button className="im-button im-primary" disabled={!file || !zone || busy} onClick={() => void analyze()}>
            {busy && !preview ? <LoaderCircle className="dx-spin" size={18} /> : <ArrowRight size={18} />} Kiểm tra file
          </button>
        </div>

      </section>
      {notice && <div role="alert" className="dx-notice error"><AlertCircle size={19} />{notice}</div>}
      {receipt && <section className="dx-card dx-success" role="status">
        <span className="dx-icon green"><CheckCircle2 /></span><div><h2>Nhập kho thành công</h2><p>{receipt.applied} dòng đã được cập nhật, {receipt.skipped} dòng bỏ qua.</p>
          <div className="dx-tags"><span className="dx-tag green">Tạo mới: {receipt.created}</span><span className="dx-tag blue">Thêm khu: {receipt.attached}</span><span className="dx-tag blue">Cộng tồn: {receipt.added}</span><span className="dx-tag amber">Khôi phục: {receipt.restored}</span></div>
        </div>
      </section>}
      {preview && <section className="dx-card dx-review" ref={results}>
        <div className="dx-section-head"><span className="dx-icon blue"><FileSpreadsheet /></span><div><h2>Xem trước · Khu {preview.zoneCode}</h2><p>{preview.fileName} · {preview.rows.length} dòng{preview.examples ? ` · Bỏ qua ${preview.examples} dòng ví dụ` : ""}</p></div></div>
        <div className="dx-summary">
          <div><span>Tổng dòng</span><strong>{preview.rows.length}</strong></div>
          <div className="green"><span>Được chọn</span><strong>{selected.length}</strong></div>
          <div className="amber"><span>Chưa chọn</span><strong>{remaining}</strong></div>
          <div><span>Bỏ qua</span><strong>{skipped}</strong></div>
        </div>
        <div className="dx-review-toolbar">
          <div className="dx-pills" aria-label="Lọc kết quả">
            {[["all", "Tất cả"], ["review", "Cần kiểm tra"], ["skip", "Bỏ qua"]].map(([key, title]) => (
              <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setPage(1); }}>{title}</button>
            ))}
          </div>
          <button className="im-button" disabled={busy || !remaining} onClick={() => setDecisions((old) => ({
            ...old, ...Object.fromEntries(preview.rows.filter((r) => !old[r.data.row]).map((r) => [r.data.row, "SKIP"])),
          }))}>Bỏ qua dòng chưa chọn</button>
        </div>
        <div className="dx-table-scroll">
          <table className="dx-table"><thead><tr><th>Dòng</th><th>Linh kiện</th><th>Số lượng</th><th>Vị trí / tình trạng</th><th>Đối chiếu và xử lý</th><th><span className="sr-only">Sửa</span></th></tr></thead>
            <tbody>{visible.slice((currentPage - 1) * 15, currentPage * 15).map((r) => (
              <Decision key={r.data.row} item={r} decision={decisions[r.data.row] ?? ""}
                onChange={(value) => {
                  const candidate = r.candidates.find((c) => c.componentId === value);
                  if (candidate?.reason?.startsWith("Đơn vị khác")) setMatching({ row: r.data, candidate });
                  else setDecisions((old) => ({ ...old, [r.data.row]: value }));
                }} onEdit={() => setEditing(r.data)} />
            ))}</tbody>
          </table>
          {!visible.length && <p className="dx-empty">Không có dòng nào trong bộ lọc này.</p>}
        </div>
        <div className="dx-pagination"><span>{visible.length} dòng · Trang {currentPage}/{pages}</span>
          <button className="im-button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Trước</button>
          <button className="im-button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Sau</button></div>
        {(duplicateSelected || unsafe) && <div className="dx-notice error"><AlertCircle size={17} />Chỉnh các dòng không hợp lệ hoặc chỉ chọn một dòng cho mỗi linh kiện.</div>}
        <div className="dx-commit-bar"><span className="dx-muted">Tồn kho chỉ thay đổi khi xác nhận nhập.</span><button className="im-button im-primary"
          disabled={busy || !!remaining || !selected.length || unsafe || duplicateSelected} onClick={() => setConfirm(true)}><Upload size={17} /> Nhập {selected.length} dòng</button></div>
      </section>}
      {editing && preview && <RowEditor row={editing} zone={preview.zoneCode} categories={options?.categories.map((c) => c.name) ?? []}
        close={() => setEditing(null)} save={revise} busy={busy} />}
      {matching && <MatchEditor key={matching.row.row} {...matching} busy={busy} close={() => setMatching(null)} save={(row) => revise(row, matching.candidate.componentId)} />}
      {confirm && <Dialog title="Xác nhận nhập kho" onClose={busy ? () => {} : () => setConfirm(false)}>
        <div className="dx-confirm"><p>Hệ thống sẽ nhập <strong>{selected.length} dòng</strong> vào khu <strong>{preview?.zoneCode}</strong>, bỏ qua {skipped} dòng. Các mục đã chọn sẽ được cộng số lượng, tạo mới hoặc khôi phục theo từng dòng.</p>
          <div className="dx-hint"><AlertCircle size={18} />Nội dung tab này sẽ được đánh dấu đã nhập để tránh cộng trùng. Hãy kiểm tra kỹ trước khi tiếp tục.</div>
          <div className="dx-actions"><button className="im-button" disabled={busy} onClick={() => setConfirm(false)}>Quay lại</button>
            <button className="im-button im-primary" disabled={busy} onClick={() => void commit()}>{busy ? <LoaderCircle className="dx-spin" size={18} /> : <CheckCircle2 size={18} />} Xác nhận nhập</button></div></div>
      </Dialog>}
      {!preview && !receipt && !busy && file && notice && <button className="dx-retry" onClick={() => void analyze()}><RotateCcw size={15} /> Kiểm tra lại</button>}
    </div>
  );
}
