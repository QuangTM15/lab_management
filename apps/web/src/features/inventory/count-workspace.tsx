"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Search,
  Save,
  X,
} from "lucide-react";
import { ModuleNav } from "@/components/layout/module-nav";
import { useIdentity } from "@/features/account/session";
import {
  manageApi,
  errorMessage,
  type ManageOptions,
  type Stock,
} from "./manage-api";
import {
  submitCount,
  type CountResult,
} from "./count-api";

const MAX_QUANTITY = 2147483647;
const BATCH_LIMIT = 100;

type Draft = {
  actual: string;
  note: string;
};

type Drafts = Record<string, Draft>;

const zoneLabel = (code: string) =>
  code === "TOOLS" ? "Dụng cụ" : `Khu ${code}`;

const formatNumber = (value: number | null) =>
  value === null
    ? "Chưa kiểm kê"
    : value.toLocaleString("vi-VN");

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

function validQuantity(value: string) {
  return (
    value.trim() !== "" &&
    Number.isInteger(Number(value)) &&
    Number(value) >= 0 &&
    Number(value) <= MAX_QUANTITY
  );
}

function formatDate(value: string | null) {
  if (!value) return "Chưa kiểm kê";

  return new Date(value).toLocaleString("vi-VN");
}

export default function CountWorkspace({
  initialZone,
}: {
  initialZone: string;
}) {
  const user = useIdentity();
  const authorized =
    user?.role === "ADMIN" || user?.role === "MANAGER";

  const userId = user?.id;
  const role = user?.role;

  const [options, setOptions] =
    useState<ManageOptions | null>(null);
  const [zoneId, setZoneId] = useState("");
  const [items, setItems] = useState<Stock[]>([]);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [retry, setRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] =
    useState<CountResult | null>(null);

  const submitLock = useRef(false);

  useEffect(() => {
    if (!authorized || !userId) return;

    const controller = new AbortController();

    manageApi
      .options(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;

        const zone =
          data.zones.find((item) => item.code === initialZone) ??
          data.zones[0];

        setOptions(data);
        setOptionsError("");
        setZoneId(zone?.id ?? "");

        if (!zone) setLoading(false);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setOptionsError(errorMessage(e));
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [authorized, userId, role, initialZone, retry]);

  useEffect(() => {
    if (!zoneId || !authorized) return;

    const controller = new AbortController();

    async function load() {
      try {
        const all: Stock[] = [];
        const seen = new Set<string>();
        let page = 1;

        while (!controller.signal.aborted) {
          const data = await manageApi.list(
            zoneId,
            "",
            page,
            100,
            controller.signal,
          );

          for (const item of data.items) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              all.push(item);
            }
          }

          if (
            data.items.length === 0 ||
            page * data.limit >= data.total
          ) {
            break;
          }

          page++;
        }

        if (!controller.signal.aborted) {
          setItems(all);
          setError("");
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(errorMessage(e));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [zoneId, refresh, authorized, userId, role]);

  const zone = options?.zones.find(
    (item) => item.id === zoneId,
  );

  const normalizedQuery = normalize(query);

  const visible = items.filter((item) => {
    const text = normalize([
      item.component.name,
      item.component.model,
      item.component.specs,
      item.component.category.name,
      item.location,
    ].filter(Boolean).join(" "));

    return normalizedQuery
      .split(/\s+/)
      .every((word) => text.includes(word));
  });

  const entered = items.filter(
    (item) => drafts[item.id]?.actual.trim(),
  );

  const selected = entered.filter((item) =>
    validQuantity(drafts[item.id].actual),
  );

  const invalidCount = entered.length - selected.length;

  const matched = selected.filter(
    (item) =>
      item.available !== null &&
      Number(drafts[item.id].actual) === item.available,
  ).length;

  const initialized = selected.filter(
    (item) => item.available === null,
  ).length;

  const adjusted = selected.length - matched - initialized;

  const missingReason = selected.filter((item) =>
    item.available !== null &&
    Number(drafts[item.id].actual) !== item.available &&
    !drafts[item.id].note.trim() &&
    !note.trim(),
  ).length;

  const dirty = Object.values(drafts).some(
    (draft) => draft.actual.trim() || draft.note.trim(),
  ) || !!note.trim();

  const canSave =
    !loading &&
    !busy &&
    !error &&
    selected.length > 0 &&
    selected.length <= BATCH_LIMIT &&
    invalidCount === 0 &&
    missingReason === 0;

  function changeDraft(
    id: string,
    key: keyof Draft,
    value: string,
  ) {
    setDrafts((previous) => ({
      ...previous,
      [id]: {
        actual: previous[id]?.actual ?? "",
        note: previous[id]?.note ?? "",
        [key]: value,
      },
    }));
  }

  function discardAllowed() {
    return !dirty || window.confirm(
      "Bạn có dữ liệu kiểm kê chưa lưu. Bạn có muốn bỏ dữ liệu này không?",
    );
  }

  function resetDrafts() {
    setDrafts({});
    setNote("");
    setConfirming(false);
  }

  function changeZone(id: string) {
    if (id === zoneId || busy || !discardAllowed()) return;

    resetDrafts();
    setItems([]);
    setZoneId(id);
    setQuery("");
    setLoading(true);
    setError("");
    setResult(null);
  }

  function reload() {
    if (busy || !discardAllowed()) return;

    resetDrafts();
    setLoading(true);
    setError("");
    setResult(null);
    setRefresh((value) => value + 1);
  }

  async function save() {
    if (
      !zone ||
      !canSave ||
      !confirming ||
      submitLock.current
    ) {
      return;
    }

    submitLock.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await submitCount({
        zoneId: zone.id,
        note: note.trim() || undefined,
        items: selected.map((item) => ({
          inventoryId: item.id,
          expectedAvailable: item.available,
          expectedUpdatedAt: item.updatedAt,
          actualAvailable: Number(drafts[item.id].actual),
          note: drafts[item.id].note.trim() || undefined,
        })),
      });

      const updated = new Map(
        response.items.map((item) => [
          item.inventoryId,
          item,
        ]),
      );

      setItems((previous) =>
        previous.map((item) => {
          const change = updated.get(item.id);

          return change
            ? {
                ...item,
                available: change.after,
                lastCountedAt: change.countedAt,
                updatedAt: change.updatedAt,
              }
            : item;
        }),
      );

      resetDrafts();
      setResult(response);
    } catch (e) {
      setError(errorMessage(e));
      setConfirming(false);
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }

  if (!authorized) {
    return (
      <main className="frame im-page">
        <div className="im-notice" role="alert">
          Bạn không có quyền kiểm kê kho.
        </div>
        <Link href="/inventory" className="im-button">
          Quay lại tra cứu
        </Link>
      </main>
    );
  }

  if (optionsError) {
    return (
      <main className="frame im-page">
        <div className="im-notice" role="alert">
          {optionsError}
        </div>
        <button
          className="im-button"
          onClick={() => {
            setOptionsError("");
            setLoading(true);
            setRetry((value) => value + 1);
          }}
        >
          Thử lại
        </button>
      </main>
    );
  }

  if (!options) {
    return (
      <main className="frame im-page">
        <p>Đang tải quyền kiểm kê...</p>
      </main>
    );
  }

  if (!zone) {
    return (
      <main className="frame im-page">
        <div className="im-notice" role="alert">
          Bạn chưa được phân công khu vực kiểm kê.
        </div>
        <Link href="/inventory" className="im-button">
          Quay lại tra cứu
        </Link>
      </main>
    );
  }

  return (
    <>
      <div className="frame module-inventory">
        <ModuleNav module="inventory" zone={zone.code} />
      </div>

      <main className="frame im-page">
        <section className="im-heading">
          <div>
            <span className="im-eyebrow">
              <ClipboardCheck size={16} />
              KIỂM KÊ KHO
            </span>
            <h1>Kiểm kê linh kiện</h1>
            <p>
              Xác nhận số lượng thực tế và điều chỉnh
              chênh lệch tồn kho.
            </p>
          </div>
          <button
            type="button"
            className="im-button"
            disabled={loading || busy || confirming}
            onClick={reload}
          >
            <RefreshCw size={17} />
            Làm mới
          </button>
        </section>

        <section className="im-zone-panel">
          <div className="im-zone-list">
            {options.zones.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={zoneId === item.id}
                disabled={busy || confirming}
                onClick={() => changeZone(item.id)}
              >
                {zoneLabel(item.code)}
              </button>
            ))}
          </div>
          <div className="im-zone-description">
            <strong>{zone.name}</strong>
          </div>
        </section>

        <section className="ic-stats">
          <div className="ic-stat">
            <span>Tổng linh kiện</span>
            <strong>{items.length}</strong>
          </div>
          <div className="ic-stat">
            <span>Đã nhập kiểm kê</span>
            <strong>{selected.length}</strong>
          </div>
          <div className="ic-stat ic-positive">
            <span>Khớp tồn kho</span>
            <strong>{matched}</strong>
          </div>
          <div className="ic-stat ic-warning">
            <span>Chênh lệch</span>
            <strong>{adjusted}</strong>
          </div>
          <div className="ic-stat">
            <span>Kiểm kê lần đầu</span>
            <strong>{initialized}</strong>
          </div>
        </section>

        {error && (
          <div className="im-notice" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <section className="ic-success">
            <CheckCircle2 size={23} />
            <div>
              <strong>Kiểm kê thành công</strong>
              <p>
                Đã lưu {result.total} linh kiện:
                {" "}{result.matched} khớp,
                {" "}{result.adjusted} điều chỉnh,
                {" "}{result.initialized} kiểm kê lần đầu.
              </p>
              <small>{formatDate(result.countedAt)}</small>
            </div>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={() => setResult(null)}
            >
              <X size={18} />
            </button>
          </section>
        )}

        <section className="im-catalog">
          <div className="im-toolbar">
            <div className="im-search">
              <Search size={19} />
              <input
                aria-label="Tìm linh kiện kiểm kê"
                placeholder="Tìm linh kiện cần kiểm kê..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => setQuery("")}
                >
                  <X size={17} />
                </button>
              )}
            </div>
          </div>

          <div className="im-result-info">
            <span>
              Hiển thị {visible.length}/{items.length} linh kiện
            </span>
            <span>Để trống nếu chưa kiểm kê</span>
          </div>

          {loading ? (
            <div className="im-empty">
              <span className="im-spinner im-spinner-large" />
              Đang tải danh sách kiểm kê...
            </div>
          ) : !visible.length ? (
            <div className="im-empty">
              <ClipboardCheck size={32} />
              <strong>Không tìm thấy linh kiện</strong>
            </div>
          ) : (
            <div className="im-table-scroll">
              <table className="im-table ic-table">
                <thead>
                  <tr>
                    <th>Linh kiện</th>
                    <th>Hệ thống</th>
                    <th>Thực tế</th>
                    <th>Chênh lệch</th>
                    <th>Lý do / Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => {
                    const draft = drafts[item.id];
                    const actual = draft?.actual ?? "";
                    const valid = validQuantity(actual);

                    const difference =
                      valid && item.available !== null
                        ? Number(actual) - item.available
                        : null;

                    const changed =
                      valid &&
                      difference !== null &&
                      difference !== 0;

                    const invalid = actual !== "" && !valid;

                    return (
                      <tr
                        key={item.id}
                        className={
                          changed
                            ? "ic-row-changed"
                            : valid
                              ? "ic-row-counted"
                              : ""
                        }
                      >
                        <td>
                          <strong>{item.component.name}</strong>
                          <small>
                            {item.component.model ||
                              item.component.category.name}
                          </small>
                          <small>
                            Kiểm kê: {formatDate(item.lastCountedAt)}
                          </small>
                        </td>
                        <td>
                          <span className="im-quantity">
                            {formatNumber(item.available)}
                          </span>
                          <small>{item.component.unit}</small>
                        </td>
                        <td>
                          <input
                            className={`ic-input ic-quantity-input ${
                              invalid ? "ic-invalid" : ""
                            }`}
                            type="number"
                            min={0}
                            max={MAX_QUANTITY}
                            step={1}
                            value={actual}
                            placeholder="—"
                            disabled={busy || confirming}
                            aria-label={`Số lượng thực tế ${item.component.name}`}
                            onChange={(e) =>
                              changeDraft(
                                item.id,
                                "actual",
                                e.target.value,
                              )
                            }
                          />
                        </td>
                        <td>
                          {!valid ? (
                            <span className="im-unknown">—</span>
                          ) : item.available === null ? (
                            <span className="ic-difference ic-neutral">
                              Lần đầu
                            </span>
                          ) : (
                            <span
                              className={`ic-difference ${
                                difference === 0
                                  ? "ic-neutral"
                                  : difference! > 0
                                    ? "ic-positive"
                                    : "ic-negative"
                              }`}
                            >
                              {difference! > 0 ? "+" : ""}
                              {difference}
                            </span>
                          )}
                        </td>
                        <td>
                          <input
                            className="ic-input ic-note-input"
                            maxLength={2000}
                            value={draft?.note ?? ""}
                            placeholder={
                              changed
                                ? "Nhập lý do..."
                                : "Không bắt buộc"
                            }
                            disabled={busy || confirming}
                            aria-label={`Ghi chú ${item.component.name}`}
                            onChange={(e) =>
                              changeDraft(
                                item.id,
                                "note",
                                e.target.value,
                              )
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ic-save-panel">
          <label className="im-field">
            <span>Ghi chú chung của đợt kiểm kê</span>
            <textarea
              rows={2}
              maxLength={2000}
              value={note}
              disabled={busy || confirming}
              placeholder="Ví dụ: Kiểm kê định kỳ cuối học kỳ..."
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {invalidCount > 0 && (
            <div className="im-notice">
              Có {invalidCount} số lượng không hợp lệ.
            </div>
          )}

          {missingReason > 0 && (
            <div className="im-notice">
              Cần nhập lý do cho {missingReason} linh kiện
              có chênh lệch.
            </div>
          )}

          {selected.length > BATCH_LIMIT && (
            <div className="im-notice">
              Mỗi lần chỉ được lưu tối đa {BATCH_LIMIT}
              {" "}linh kiện.
            </div>
          )}

          {confirming && (
            <div className="ic-confirm">
              <strong>Xác nhận kết quả kiểm kê</strong>
              <p>
                Số lượng tồn kho của {selected.length}
                {" "}linh kiện sẽ được cập nhật theo số lượng
                thực tế đã nhập.
              </p>
              <p>
                {matched} khớp · {adjusted} điều chỉnh ·
                {" "}{initialized} kiểm kê lần đầu.
              </p>
            </div>
          )}

          <div className="ic-save-actions">
            <span className="im-hint">
              {selected.length} linh kiện được chọn kiểm kê
            </span>

            <div className="ic-action-buttons">
              <button
                type="button"
                className="im-button"
                disabled={busy}
                onClick={() => {
                  if (confirming) {
                    setConfirming(false);
                  } else if (discardAllowed()) {
                    resetDrafts();
                  }
                }}
              >
                {confirming ? "Quay lại" : "Xóa dữ liệu nhập"}
              </button>

              <button
                type="button"
                className="im-button im-primary"
                disabled={!canSave}
                onClick={() => {
                  if (confirming) {
                    void save();
                  } else {
                    setConfirming(true);
                  }
                }}
              >
                <Save size={17} />
                {busy
                  ? "Đang lưu..."
                  : confirming
                    ? "Xác nhận và lưu"
                    : "Lưu kiểm kê"}
              </button>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}