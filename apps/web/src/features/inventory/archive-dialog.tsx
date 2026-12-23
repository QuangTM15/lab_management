"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  AlertCircle,
} from "lucide-react";
import { Dialog } from "./inventory-dialogs";
import {
  manageApi,
  errorMessage,
  type Stock,
} from "./manage-api";

type Props = {
  item: Stock;
  onClose: () => void;
  onComplete: (message: string) => void;
};

export default function ArchiveDialog({
  item,
  onClose,
  onComplete,
}: Props) {
  const restoring = !item.active;
  const action = restoring ? "Khôi phục" : "Lưu trữ";
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);

  const valid =
    note.trim().length > 0 &&
    note.trim().length <= 2000 &&
    (restoring || item.available === 0);

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (!valid || locked.current) return;

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      if (restoring) {
        await manageApi.restore(
          item.id,
          note.trim(),
          item.updatedAt,
        );
      } else {
        await manageApi.archive(
          item.id,
          note.trim(),
          item.updatedAt,
        );
      }

      onComplete(
        restoring
          ? "Đã khôi phục linh kiện."
          : "Đã lưu trữ linh kiện.",
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (!locked.current) onClose();
  }

  return (
    <Dialog
      title={`${action} linh kiện`}
      onClose={close}
    >
      <form className="im-form" onSubmit={submit}>
        <div className="im-summary">
          <strong>{item.component.name}</strong>
          <span>{item.zone.name}</span>
          <span>
            Tồn kho: {item.available ?? "Chưa kiểm kê"}{" "}
            {item.component.unit}
          </span>
        </div>

        <div className="im-archive-info">
          {restoring ? (
            <ArchiveRestore size={22} />
          ) : (
            <Archive size={22} />
          )}

          <div>
            <strong>
              {restoring
                ? "Đưa linh kiện trở lại kho"
                : "Ẩn linh kiện khỏi kho hoạt động"}
            </strong>
            <p>
              {restoring
                ? "Linh kiện sẽ xuất hiện trở lại trong tra cứu và kiểm kê. Số lượng tồn kho không thay đổi."
                : "Linh kiện sẽ không xuất hiện trong tra cứu và kiểm kê. Dữ liệu và lịch sử vẫn được giữ nguyên."}
            </p>
          </div>
        </div>

        {!restoring && item.available !== 0 && (
          <div className="im-notice" role="alert">
            <AlertCircle size={18} />
            <span>
              Chỉ được lưu trữ khi tồn kho bằng 0.
            </span>
          </div>
        )}

        <label className="im-field">
          <span>Lý do {action.toLowerCase()} *</span>
          <textarea
            rows={4}
            required
            maxLength={2000}
            disabled={busy}
            value={note}
            placeholder={
              restoring
                ? "Ví dụ: Tiếp tục sử dụng linh kiện..."
                : "Ví dụ: Không còn sử dụng linh kiện..."
            }
            onChange={(e) => setNote(e.target.value)}
          />
          <small className="im-hint">
            {note.length}/2000 ký tự
          </small>
        </label>

        {error && (
          <div className="im-notice" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <div className="im-form-actions">
          <button
            type="button"
            className="im-button"
            disabled={busy}
            onClick={close}
          >
            Hủy
          </button>

          <button
            type="submit"
            className="im-button im-primary"
            disabled={!valid || busy}
          >
            {busy ? "Đang xử lý..." : `Xác nhận ${action.toLowerCase()}`}
          </button>
        </div>
      </form>
    </Dialog>
  );
}