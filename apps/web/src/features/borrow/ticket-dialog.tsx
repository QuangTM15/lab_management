"use client";
import { useRef, useState } from "react";
import { CheckCheck } from "lucide-react";
import { call, date, message } from "../account/api";
import { useIdentity } from "../account/session";
import { Dialog } from "../inventory/inventory-dialogs";
import { due, labels, onLoan, remaining, today, type Ticket } from "./model";

type Action =
  | "APPROVE"
  | "APPROVE_HANDOVER"
  | "HANDOVER"
  | "REJECT"
  | "CANCEL"
  | "RETURN";
const captions = { returned: "Trả tốt", damaged: "Hỏng", lost: "Mất" };
type Count = keyof typeof captions;
function defaults(t: Ticket) {
  return t.items.map((i) => ({
    itemId: i.id,
    returned: remaining(i),
    damaged: 0,
    lost: 0,
  }));
}
export default function TicketDialog({
  ticket: t,
  manage,
  close,
  updated,
}: {
  ticket: Ticket;
  manage: boolean;
  close: () => void;
  updated: (t: Ticket) => void;
}) {
  const user = useIdentity()!;
  const own = t.requester.id === user.id,
    review = manage && !own,
    assigned = review && (t.canProcess ?? t.approver?.id === user.id);
  const pending = t.status === "PENDING",
    approved = t.status === "APPROVED";
  const receive = assigned && onLoan(t);
  const expired = t.dueDate.slice(0, 10) < today();
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [rows, setRows] = useState(() => defaults(t));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false),
    last = useRef({ body: "", id: "" });
  const totals = rows.map((row) => row.returned + row.damaged + row.lost);
  const invalid = rows.some(
    (row, i) =>
      totals[i] > remaining(t.items[i]) ||
      [row.returned, row.damaged, row.lost].some(
        (v) => !Number.isSafeInteger(v) || v < 0,
      ),
  );
  const issue = rows.some((row) => row.damaged || row.lost);
  const outstanding =
    t.items.reduce((s, i) => s + remaining(i), 0) -
    totals.reduce((s, v) => s + v, 0);
  const canCancel = (own || assigned) && (approved || pending);
  const canAct = receive || canCancel || (review && pending);
  function edit(index: number, k: Count, v: number) {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, [k]: v } : row)),
    );
  }
  async function act(action: Action) {
    if (lock.current) return;
    const body = {
      action,
      note: note.trim(),
      ...(action === "RETURN" ? { items: rows } : {}),
    };
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const key = JSON.stringify(body);
      if (key !== last.current.body)
        last.current = { body: key, id: crypto.randomUUID() };
      const result = await call<Ticket>("/borrow/" + t.id + "/action", {
        ...body,
        operationId: last.current.id,
      });
      updated(result);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <Dialog
      title={"Phiếu " + t.code}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="loan-form">
        <div className="split">
          <span className="tag" data-state={t.status}>
            {labels[t.status]}
          </span>
          <strong>Hạn {due(t)}</strong>
        </div>
        <div>
          <strong>
            {t.requester.name} · {t.zone.name}
          </strong>
          <p>{t.purpose}</p>
          {t.approver && <small>Người duyệt · {t.approver.name}</small>}
          {assigned && t.approver?.id !== user.id && <small>Admin xử lý thay người duyệt không còn quyền.</small>}
        </div>
        <fieldset disabled={busy}>
          {confirm ? (
            <div className="confirm-step">
              <h3
                tabIndex={-1}
                ref={(node) => {
                  if (node) node.focus();
                }}
              >
                {confirm === "RETURN"
                  ? "Kiểm tra số lượng trả"
                  : labels[confirm] + " phiếu này?"}
              </h3>
              {t.items.map((item, i) => (
                <div key={item.id} className="loan-item">
                  <strong>{item.name}</strong>
                  {confirm === "RETURN" ? (
                    <p>
                      Trả tốt {rows[i].returned} · Hỏng {rows[i].damaged} · Mất{" "}
                      {rows[i].lost} · Còn {remaining(item) - totals[i]}
                    </p>
                  ) : (
                    <p>
                      {item.quantity} {item.unit}
                    </p>
                  )}
                </div>
              ))}
              {confirm === "RETURN" && (
                <b>
                  {outstanding === 0
                    ? "Phiếu sẽ được đóng."
                    : "Phiếu vẫn mở để nhận số còn lại."}
                </b>
              )}
              {note.trim() && <p>{note.trim()}</p>}
              {error && <p role="alert">{error}</p>}
              <div className="actions">
                <button
                  className="btn"
                  onClick={() => {
                    setConfirm(null);
                    setError("");
                  }}
                >
                  Quay lại
                </button>
                <button
                  className={
                    confirm === "RETURN" ? "btn receive" : "btn strong"
                  }
                  onClick={() => act(confirm)}
                >
                  {busy
                    ? "Đang lưu…"
                    : confirm === "RETURN"
                      ? "Lưu kết quả trả đồ"
                      : "Xác nhận"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {t.items.map((item, i) => (
                <div className="loan-item" key={item.id}>
                  <div className="split">
                    <strong>{item.name}</strong>
                    <span>
                      {item.quantity} {item.unit}
                    </span>
                  </div>
                  {item.returned + item.damaged + item.lost > 0 && (
                    <small>
                      Đã trả tốt {item.returned} · Hỏng {item.damaged} · Mất{" "}
                      {item.lost} · Còn {remaining(item)}
                    </small>
                  )}
                  {receive && advanced && remaining(item) > 0 && (
                    <div className="quantities">
                      {(Object.keys(captions) as Count[]).map((k) => (
                        <label key={k}>
                          {captions[k]}
                          <input
                            aria-label={captions[k] + " " + item.name}
                            type="number"
                            min={0}
                            max={remaining(item)}
                            value={Number.isNaN(rows[i][k]) ? "" : rows[i][k]}
                            onChange={(e) => edit(i, k, e.target.valueAsNumber)}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {receive && (
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={advanced}
                    onChange={(e) => {
                      setAdvanced(e.target.checked);
                      setRows(defaults(t));
                    }}
                  />
                  Trả một phần, hỏng hoặc mất
                </label>
              )}
              {receive && (
                <p>
                  {invalid
                    ? "Kiểm tra lại số lượng từng dòng."
                    : outstanding
                      ? "Sau lần trả này còn " +
                        outstanding +
                        " đơn vị chưa trả. Phiếu vẫn mở."
                      : "Sẽ đóng phiếu sau khi xác nhận."}
                </p>
              )}
              {review && !assigned && (approved || onLoan(t)) && (
                <p>Người duyệt phụ trách bàn giao và xác nhận trả đồ.</p>
              )}
              {expired && (approved || pending) && (
                <p>Đã qua hạn trả. Không thể duyệt hoặc bàn giao.</p>
              )}
              {canAct && (
                <label>
                  Ghi chú {issue ? "*" : ""}
                  <textarea
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      pending && review
                        ? "Cần lý do khi từ chối"
                        : issue
                          ? "Nhập lý do hỏng hoặc mất"
                          : "Không bắt buộc"
                    }
                  />
                </label>
              )}

              <div className="actions">
                {review && pending && (
                  <>
                    <button
                      className="btn strong"
                      disabled={expired}
                      onClick={() => setConfirm("APPROVE_HANDOVER")}
                    >
                      Duyệt & giao đồ
                    </button>
                    <button
                      className="btn"
                      disabled={expired}
                      onClick={() => setConfirm("APPROVE")}
                    >
                      Duyệt trước
                    </button>
                    <button
                      className="btn danger"
                      disabled={!note.trim()}
                      onClick={() => setConfirm("REJECT")}
                    >
                      Từ chối
                    </button>
                  </>
                )}
                {assigned && approved && (
                  <button
                    className="btn strong"
                    disabled={expired}
                    onClick={() => setConfirm("HANDOVER")}
                  >
                    Xác nhận bàn giao
                  </button>
                )}
                {canCancel && (
                  <button
                    className="btn danger"
                    onClick={() => setConfirm("CANCEL")}
                  >
                    Hủy phiếu
                  </button>
                )}
                {receive && (
                  <button
                    className="btn receive"
                    disabled={
                      invalid ||
                      !totals.some(Boolean) ||
                      (issue && !note.trim())
                    }
                    onClick={() => setConfirm("RETURN")}
                  >
                    <CheckCheck size={18} />
                    Xác nhận trả đồ
                  </button>
                )}
              </div>
            </>
          )}
        </fieldset>
        <details>
          <summary>Lịch sử xử lý ({t.events.length})</summary>
          {t.events.map((e) => (
            <div key={e.id} className="loan-item">
              <strong>
                {labels[e.action] ?? e.action} · {e.actor.name}
              </strong>
              <small>{date(e.createdAt)}</small>
              {e.note && <p>{e.note}</p>}
            </div>
          ))}
        </details>
      </div>
    </Dialog>
  );
}
