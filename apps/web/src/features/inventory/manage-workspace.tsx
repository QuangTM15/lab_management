"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Plus,
  Search,
  Pencil,
  PackagePlus,
  RefreshCw,
  Boxes,
  MapPin,
  AlertCircle,
  CheckCircle2,
  X,
  Archive,
  ArchiveRestore,
} from "lucide-react";

import Pagination from "@/components/ui/pagination";
import { useIdentity } from "@/features/account/session";
import { Dialog } from "./inventory-dialogs";
import ArchiveDialog from "./archive-dialog";
import {
  manageApi,
  errorMessage,
  type ManageOptions,
  type ManageListing,
  type Stock,
  type Suggestion,
  type ComponentInput,
  type StockDetails,
  type Zone,
} from "./manage-api";

const MAX_QUANTITY = 2147483647;
const SUGGEST_DELAY = 500;
const SEARCH_DELAY = 450;

const zoneLabel = (code: string) =>
  code === "TOOLS" ? "Dụng cụ" : `Khu ${code}`;
const nullable = (value: string) => value.trim() || null;

function amount(value: number | null, unit: string) {
  return value === null
    ? "Chưa kiểm kê"
    : `${value.toLocaleString("vi-VN")} ${unit}`;
}

type Modal =
  | { kind: "create" }
  | { kind: "receive"; item: Stock }
  | { kind: "stock"; item: Stock }
  | { kind: "component"; item: Stock };

type Complete = (message: string) => void;
type InventoryState = "active" | "archived";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="im-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Notice({
  children,
  success = false,
}: {
  children: ReactNode;
  success?: boolean;
}) {
  return (
    <div
      className={`im-notice ${success ? "is-success" : ""}`}
      role={success ? "status" : "alert"}
    >
      {success ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
      <span>{children}</span>
    </div>
  );
}

function FormActions({
  busy,
  disabled = false,
  label = "Lưu thay đổi",
  onClose,
}: {
  busy: boolean;
  disabled?: boolean;
  label?: string;
  onClose: () => void;
}) {
  return (
    <div className="im-form-actions">
      <button
        type="button"
        className="im-button"
        onClick={onClose}
        disabled={busy}
      >
        Hủy
      </button>
      <button
        type="submit"
        className="im-button im-primary"
        disabled={busy || disabled}
      >
        {busy ? "Đang xử lý..." : label}
      </button>
    </div>
  );
}

function ComponentFields({
  value,
  onChange,
  options,
  showName = true,
}: {
  value: ComponentInput;
  onChange: (value: ComponentInput) => void;
  options: ManageOptions;
  showName?: boolean;
}) {
  function change<K extends keyof ComponentInput>(
    key: K,
    next: ComponentInput[K],
  ) {
    onChange({ ...value, [key]: next });
  }

  return (
    <>
      {showName && (
        <Field label="Tên linh kiện *">
          <input
            required
            maxLength={180}
            value={value.name}
            onChange={(e) => change("name", e.target.value)}
          />
        </Field>
      )}
      <div className="im-form-grid">
        <Field label="Model">
          <input
            maxLength={100}
            value={value.model ?? ""}
            placeholder="Ví dụ: ESP32-S3"
            onChange={(e) => change("model", e.target.value)}
          />
        </Field>
        <Field label="Danh mục *">
          <select
            required
            value={value.categoryId}
            onChange={(e) => change("categoryId", e.target.value)}
          >
            <option value="">Chọn danh mục</option>
            {options.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Đơn vị tính *">
        <input
          required
          maxLength={32}
          value={value.unit}
          placeholder="Con, cái, kit, bộ..."
          onChange={(e) => change("unit", e.target.value)}
        />
      </Field>
      <Field label="Thông số kỹ thuật">
        <textarea
          rows={2}
          maxLength={4000}
          value={value.specs ?? ""}
          onChange={(e) => change("specs", e.target.value)}
        />
      </Field>
      <Field label="Mô tả">
        <textarea
          rows={2}
          maxLength={4000}
          value={value.description ?? ""}
          onChange={(e) => change("description", e.target.value)}
        />
      </Field>
    </>
  );
}

function StockFields({
  value,
  onChange,
}: {
  value: StockDetails;
  onChange: (value: StockDetails) => void;
}) {
  return (
    <>
      <Field label="Vị trí lưu trữ">
        <input
          maxLength={500}
          value={value.location ?? ""}
          placeholder="Ví dụ: Kệ 01, khay 03"
          onChange={(e) => onChange({ ...value, location: e.target.value })}
        />
      </Field>
      <Field label="Tình trạng">
        <input
          maxLength={80}
          value={value.condition ?? ""}
          placeholder="Mới, đã sử dụng..."
          onChange={(e) => onChange({ ...value, condition: e.target.value })}
        />
      </Field>
      <Field label="Ghi chú">
        <textarea
          rows={2}
          maxLength={2000}
          value={value.note ?? ""}
          onChange={(e) => onChange({ ...value, note: e.target.value })}
        />
      </Field>
    </>
  );
}

function cleanComponent(value: ComponentInput): ComponentInput {
  return {
    ...value,
    name: value.name.trim(),
    unit: value.unit.trim(),
    model: nullable(value.model ?? ""),
    specs: nullable(value.specs ?? ""),
    description: nullable(value.description ?? ""),
  };
}

function cleanStock(value: StockDetails): StockDetails {
  return {
    location: nullable(value.location ?? ""),
    condition: nullable(value.condition ?? ""),
    note: nullable(value.note ?? ""),
  };
}

function CreateForm({
  options,
  initialZone,
  onClose,
  onComplete,
}: {
  options: ManageOptions;
  initialZone: Zone;
  onClose: () => void;
  onComplete: Complete;
}) {
  const [zoneId, setZoneId] = useState(initialZone.id);
  const [component, setComponent] = useState<ComponentInput>({
    name: "",
    model: null,
    categoryId: "",
    unit: "cái",
    specs: null,
    description: null,
  });
  const [stock, setStock] = useState<StockDetails>({
    location: null,
    condition: null,
    note: null,
  });
  const [quantity, setQuantity] = useState("1");
  const [unknown, setUnknown] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selected, setSelected] = useState<Suggestion | null>(null);
  const [mode, setMode] = useState<"search" | "new" | "existing">("search");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [checkedKey, setCheckedKey] = useState("");
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);

  const name = component.name.trim();
  const searchKey = `${zoneId}:${name}`;
  const checked = checkedKey === searchKey;
  const canSearch = name.length >= 2 && !!zoneId;
  const pending = canSearch && (!checked || searching) && !searchError;
  const canSelect = canSearch && checked && !searching && !searchError && !busy;

  useEffect(() => {
    if (!canSearch) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");

      try {
        const result = await manageApi.suggest(zoneId, name, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(result);
          setCheckedKey(searchKey);
        }
      } catch (e) {
        if (!controller.signal.aborted) setSearchError(errorMessage(e));
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, SUGGEST_DELAY);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canSearch, name, zoneId, searchKey, retry]);

  function resetSelection(clearSuggestions = false) {
    setSelected(null);
    setMode("search");
    setCheckedKey("");
    setSearching(false);
    setSearchError("");
    setError("");
    setUnknown(false);
    if (clearSuggestions) setSuggestions([]);
  }

  function changeName(value: string) {
    setComponent((previous) => ({ ...previous, name: value }));
    if (value.trim() !== name) resetSelection(value.trim().length < 2);
  }

  function changeZone(value: string) {
    if (value === zoneId) return;
    setZoneId(value);
    resetSelection(true);
  }

  function selectSuggestion(item: Suggestion) {
    setSelected(item);
    setMode("existing");
    setUnknown(false);
    setError("");
  }

  const receiving = mode === "existing" && selected?.inZone === true;
  const restoring = receiving && selected?.archived === true;
  const count = Number(quantity);
  const note = (stock.note ?? "").trim();

  const validQuantity =
    quantity.trim() !== "" &&
    Number.isInteger(count) &&
    count >= (receiving ? 1 : 0) &&
    count <= MAX_QUANTITY;

  const cannotReceive = receiving && selected?.available === null;
  const overflow =
    receiving &&
    selected?.available !== null &&
    (selected?.available ?? 0) + count > MAX_QUANTITY;

  const validRestore =
    !restoring ||
    (!!selected?.inventoryId &&
      !!selected?.updatedAt &&
      selected.available === 0 &&
      note.length > 0 &&
      note.length <= 2000);

  const canSubmit =
    canSelect &&
    mode !== "search" &&
    !cannotReceive &&
    !overflow &&
    validRestore &&
    ((!receiving && unknown) || validQuantity);

  const submitLabel = restoring
    ? "Khôi phục và nhập kho"
    : receiving
      ? "Xác nhận nhập thêm"
      : "Thêm vào kho";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || locked.current) return;

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      if (restoring) {
        if (!selected?.inventoryId || !selected.updatedAt) {
          setError("Dữ liệu lưu trữ không hợp lệ. Vui lòng tìm kiếm lại.");
          return;
        }

        await manageApi.restoreAndReceive(
          selected.inventoryId,
          count,
          note,
          selected.updatedAt,
        );
        onComplete("Đã khôi phục linh kiện và nhập thêm số lượng.");
        return;
      }

      if (mode === "existing" && selected?.inZone && selected.inventoryId) {
        await manageApi.receive(selected.inventoryId, count, nullable(note));
        onComplete("Đã nhập thêm số lượng.");
        return;
      }

      const data = {
        ...cleanStock(stock),
        zoneId,
        available: unknown ? null : count,
      };

      if (mode === "existing" && selected) {
        await manageApi.attach({ ...data, componentId: selected.componentId });
        onComplete("Đã thêm linh kiện vào khu vực.");
        return;
      }

      if (mode === "new") {
        await manageApi.create({
          ...data,
          component: cleanComponent(component),
        });
        onComplete("Đã tạo linh kiện mới.");
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="im-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <Field label="Khu vực nhập kho *">
          <select value={zoneId} onChange={(e) => changeZone(e.target.value)}>
            {options.zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zoneLabel(zone.code)} — {zone.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tên linh kiện *">
          <input
            required
            maxLength={180}
            autoComplete="off"
            value={component.name}
            placeholder="Nhập tên để kiểm tra trùng..."
            onChange={(e) => changeName(e.target.value)}
          />
        </Field>
        <div className="im-search-status" role="status">
          <span className="im-hint">
            {!canSearch
              ? "Nhập ít nhất 2 ký tự để tìm linh kiện."
              : searchError
                ? "Không thể kiểm tra linh kiện tương tự."
                : pending
                  ? "Đang kiểm tra linh kiện tương tự..."
                  : `Tìm thấy ${suggestions.length} linh kiện tương tự.`}
          </span>
          {pending && <span className="im-spinner" />}
        </div>
        {searchError && (
          <Notice>
            {searchError}
            <button
              type="button"
              className="im-text-button"
              onClick={() => {
                setSearchError("");
                setCheckedKey("");
                setRetry((value) => value + 1);
              }}
            >
              Thử lại
            </button>
          </Notice>
        )}
        {canSearch && !searchError && (
          <section className="im-suggestions" aria-busy={pending}>
            <h3>Linh kiện tương tự</h3>
            <p className="im-hint">
              Kiểm tra model và thông số trước khi chọn linh kiện có sẵn.
            </p>
            <div className="im-suggestion-list">
              {suggestions.map((item) => (
                <button
                  type="button"
                  className="im-suggestion"
                  key={item.componentId}
                  disabled={!canSelect}
                  aria-pressed={
                    mode === "existing" &&
                    selected?.componentId === item.componentId
                  }
                  onClick={() => selectSuggestion(item)}
                >
                  <span className="im-suggestion-info">
                    <strong>{item.name}</strong>
                    <small>{item.specs || item.model || item.category}</small>
                    <small>
                      {item.archived
                        ? "Đã lưu trữ — Có thể sử dụng lại"
                        : item.inZone
                          ? amount(item.available, item.unit)
                          : "Chưa có trong khu vực này"}
                    </small>
                  </span>
                  <span className="im-match">
                    {Math.round(item.score * 100)}%<small>Tương đồng</small>
                  </span>
                </button>
              ))}
              {!suggestions.length && (
                <div className="im-suggestion-empty">
                  {pending
                    ? "Đang kiểm tra danh mục..."
                    : "Không tìm thấy linh kiện tương tự."}
                </div>
              )}
            </div>
            <button
              type="button"
              className="im-button im-new-option"
              disabled={!canSelect}
              aria-pressed={mode === "new"}
              onClick={() => {
                setSelected(null);
                setMode("new");
                setError("");
              }}
            >
              <Plus size={17} />
              {suggestions.length
                ? "Không trùng — Tạo linh kiện mới"
                : "Tạo linh kiện mới"}
            </button>
          </section>
        )}
        {mode === "new" && (
          <ComponentFields
            value={component}
            onChange={setComponent}
            options={options}
            showName={false}
          />
        )}
        {mode !== "search" && (
          <>
            {receiving && selected && (
              <div className="im-summary">
                <strong>{selected.name}</strong>
                <span>
                  Hiện có: {amount(selected.available, selected.unit)}
                </span>
                {restoring && <span>Trạng thái: Đã lưu trữ</span>}
              </div>
            )}
            {restoring && (
              <div className="im-archive-info">
                <ArchiveRestore size={22} />
                <div>
                  <strong>Khôi phục và nhập kho</strong>
                  <p>
                    Linh kiện sẽ tự động được khôi phục khi xác nhận nhập kho.
                    Thông tin, vị trí lưu trữ và lịch sử trước đây được giữ
                    nguyên.
                  </p>
                </div>
              </div>
            )}
            {!receiving && (
              <label className="im-check">
                <input
                  type="checkbox"
                  checked={unknown}
                  onChange={(e) => setUnknown(e.target.checked)}
                />
                Chưa xác định số lượng
              </label>
            )}
            {(!unknown || receiving) && (
              <Field
                label={
                  receiving ? "Số lượng nhập thêm *" : "Số lượng ban đầu *"
                }
              >
                <input
                  type="number"
                  required
                  min={receiving ? 1 : 0}
                  max={MAX_QUANTITY}
                  step={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </Field>
            )}
            {receiving &&
              selected &&
              selected.available !== null &&
              validQuantity &&
              !overflow && (
                <div className="im-preview">
                  <span>
                    {restoring ? "Tồn kho sau khi khôi phục" : "Sau khi nhập"}
                  </span>
                  <strong>
                    {amount(selected.available + count, selected.unit)}
                  </strong>
                </div>
              )}
            {cannotReceive && (
              <Notice>
                Linh kiện chưa được kiểm kê. Cần xác định tồn kho trước khi nhập
                thêm.
              </Notice>
            )}
            {overflow && <Notice>Số lượng vượt giới hạn cho phép.</Notice>}
            {restoring &&
              (!selected?.updatedAt || selected.available !== 0) && (
                <Notice>
                  Dữ liệu lưu trữ không hợp lệ. Vui lòng tìm kiếm lại.
                </Notice>
              )}
            {receiving ? (
              <Field
                label={
                  restoring
                    ? "Lý do khôi phục và nhập kho *"
                    : "Ghi chú nhập kho"
                }
              >
                <textarea
                  rows={3}
                  required={restoring}
                  maxLength={2000}
                  value={stock.note ?? ""}
                  placeholder={
                    restoring
                      ? "Ví dụ: Nhập thêm linh kiện phục vụ dự án mới..."
                      : "Ghi chú nhập kho (không bắt buộc)"
                  }
                  onChange={(e) => setStock({ ...stock, note: e.target.value })}
                />
              </Field>
            ) : (
              <StockFields value={stock} onChange={setStock} />
            )}
          </>
        )}
      </fieldset>
      {error && <Notice>{error}</Notice>}
      <FormActions
        busy={busy}
        disabled={!canSubmit}
        label={submitLabel}
        onClose={onClose}
      />
    </form>
  );
}

function ReceiveForm({
  item,
  onClose,
  onComplete,
}: {
  item: Stock;
  onClose: () => void;
  onComplete: Complete;
}) {
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);

  const count = Number(quantity);
  const valid =
    quantity.trim() !== "" &&
    item.active &&
    item.available !== null &&
    Number.isInteger(count) &&
    count > 0 &&
    count + item.available <= MAX_QUANTITY;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || locked.current) return;

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      await manageApi.receive(item.id, count, nullable(note));
      onComplete("Đã nhập thêm số lượng.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="im-form" onSubmit={submit}>
      <div className="im-summary">
        <strong>{item.component.name}</strong>
        <span>{zoneLabel(item.zone.code)}</span>
        <span>Hiện có: {amount(item.available, item.component.unit)}</span>
      </div>
      {item.available === null && (
        <Notice>Cần kiểm kê trước khi nhập thêm.</Notice>
      )}
      <fieldset disabled={busy}>
        <Field label="Số lượng nhập thêm *">
          <input
            type="number"
            min={1}
            max={MAX_QUANTITY}
            step={1}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <Field label="Ghi chú nhập kho">
          <textarea
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </fieldset>
      {valid && (
        <div className="im-preview">
          <span>Sau khi nhập</span>
          <strong>
            {amount((item.available ?? 0) + count, item.component.unit)}
          </strong>
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      <FormActions
        busy={busy}
        disabled={!valid}
        label="Xác nhận nhập thêm"
        onClose={onClose}
      />
    </form>
  );
}

function EditForm({
  item,
  kind,
  options,
  onClose,
  onComplete,
}: {
  item: Stock;
  kind: "stock" | "component";
  options: ManageOptions;
  onClose: () => void;
  onComplete: Complete;
}) {
  const [component, setComponent] = useState<ComponentInput>({
    name: item.component.name,
    model: item.component.model,
    categoryId: item.component.categoryId,
    unit: item.component.unit,
    specs: item.component.specs,
    description: item.component.description,
  });
  const [stock, setStock] = useState<StockDetails>({
    location: item.location,
    condition: item.condition,
    note: item.note,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked.current) return;

    locked.current = true;
    setBusy(true);
    setError("");

    try {
      if (kind === "component") {
        await manageApi.updateComponent(
          item.componentId,
          cleanComponent(component),
        );
      } else {
        await manageApi.updateStock(item.id, cleanStock(stock));
      }
      onComplete("Đã lưu thay đổi.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="im-form" onSubmit={submit}>
      <div className="im-summary">
        <strong>{item.component.name}</strong>
        <span>{zoneLabel(item.zone.code)}</span>
      </div>
      {kind === "component" && (
        <Notice>
          Thông tin chung có thể được sử dụng ở nhiều khu vực. Backend sẽ kiểm
          tra quyền trước khi lưu.
        </Notice>
      )}
      <fieldset disabled={busy}>
        {kind === "component" ? (
          <ComponentFields
            value={component}
            onChange={setComponent}
            options={options}
          />
        ) : (
          <StockFields value={stock} onChange={setStock} />
        )}
      </fieldset>
      {error && <Notice>{error}</Notice>}
      <FormActions busy={busy} onClose={onClose} />
    </form>
  );
}

export default function ManageWorkspace({
  initialZone,
}: {
  initialZone: string;
}) {
  const user = useIdentity();
  const [options, setOptions] = useState<ManageOptions | null>(null);
  const [zoneId, setZoneId] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [listing, setListing] = useState<ManageListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [modal, setModal] = useState<Modal | null>(null);
  const [notice, setNotice] = useState("");
  const [inventoryState, setInventoryState] =
    useState<InventoryState>("active");
  const [archiveItem, setArchiveItem] = useState<Stock | null>(null);

  const role = user?.role;
  const userId = user?.id;
  const authorized = role === "ADMIN" || role === "MANAGER";
  const searchQuery = query.trim();

  useEffect(() => {
    if (!authorized || !userId) return;

    const controller = new AbortController();

    manageApi
      .options(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setOptions(data);
        setOptionsError("");

        const initial =
          data.zones.find((zone) => zone.code === initialZone) ?? data.zones[0];
        setZoneId(initial?.id ?? "");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setOptionsError(errorMessage(e));
      });

    return () => controller.abort();
  }, [authorized, userId, initialZone, optionsRetry]);

  useEffect(() => {
    if (!zoneId || !authorized) return;

    const controller = new AbortController();
    const timer = window.setTimeout(
      async () => {
        setLoading(true);
        setError("");

        try {
          const data = await manageApi.list(
            zoneId,
            searchQuery,
            page,
            limit,
            controller.signal,
            inventoryState,
          );
          if (!controller.signal.aborted) setListing(data);
        } catch (e) {
          if (!controller.signal.aborted) setError(errorMessage(e));
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      searchQuery ? SEARCH_DELAY : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [zoneId, searchQuery, page, limit, refresh, authorized, inventoryState]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const zone = options?.zones.find((item) => item.id === zoneId);

  function changeZone(id: string) {
    if (id === zoneId) return;
    setZoneId(id);
    setPage(1);
    setQuery("");
    setListing(null);
    setLoading(true);
    setError("");
    setNotice("");
    setModal(null);
    setArchiveItem(null);
  }

  function changeInventoryState(next: InventoryState) {
    if (next === inventoryState) return;
    setInventoryState(next);
    setPage(1);
    setListing(null);
    setLoading(true);
    setError("");
    setNotice("");
    setModal(null);
    setArchiveItem(null);
  }

  function changeQuery(value: string) {
    setQuery(value);
    if (value.trim() === searchQuery) return;
    setPage(1);
    setLoading(true);
    setError("");
  }

  function changePage(next: number) {
    if (next === page) return;
    setPage(next);
    setLoading(true);
    setError("");
  }

  function changeSize(next: number) {
    if (next === limit) return;
    setLimit(next);
    setPage(1);
    setLoading(true);
    setError("");
  }

  function reload() {
    setLoading(true);
    setError("");
    setRefresh((value) => value + 1);
  }

  function complete(message: string) {
    setModal(null);
    setNotice(message);
    reload();
  }

  function completeCreate(message: string) {
    setInventoryState("active");
    setPage(1);
    setListing(null);
    complete(message);
  }

  if (!authorized) {
    return (
      <main className="frame im-page">
        <Notice>Bạn không có quyền quản lý kho.</Notice>
        <Link href="/inventory" className="im-button">
          Quay lại tra cứu
        </Link>
      </main>
    );
  }

  if (optionsError) {
    return (
      <main className="frame im-page">
        <Notice>{optionsError}</Notice>
        <button
          className="im-button"
          onClick={() => {
            setOptionsError("");
            setOptionsRetry((value) => value + 1);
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
        <p>Đang tải quyền quản lý kho...</p>
      </main>
    );
  }

  if (!zone) {
    return (
      <main className="frame im-page">
        <Notice>Bạn chưa được phân công khu vực quản lý.</Notice>
        <Link href="/inventory" className="im-button">
          Quay lại tra cứu
        </Link>
      </main>
    );
  }

  const items = listing?.items ?? [];
  const actionsDisabled = loading || !!error;

  const titles = {
    create: "Nhập kho",
    receive: "Nhập thêm số lượng",
    stock: "Chỉnh sửa tồn kho",
    component: "Chỉnh sửa linh kiện",
  };

  return (
    <>
      <main className="frame im-page">
        <section className="im-heading">
          <div>
            <h1>Quản lý kho</h1>
          </div>
          <button
            className="im-button im-primary"
            onClick={() => setModal({ kind: "create" })}
          >
            <Plus size={19} />
            Nhập kho
          </button>
        </section>
        <section className="im-zone-panel">
          <div className="im-zone-list">
            {options.zones.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={zoneId === item.id}
                onClick={() => changeZone(item.id)}
              >
                {zoneLabel(item.code)}
              </button>
            ))}
          </div>
          <div className="im-zone-description">
            <MapPin size={16} />
            <strong>{zone.name}</strong>
          </div>
        </section>
        {notice && <Notice success>{notice}</Notice>}
        <section className="im-catalog">
          <div className="im-state-tabs">
            <button
              type="button"
              aria-pressed={inventoryState === "active"}
              onClick={() => changeInventoryState("active")}
            >
              <Boxes size={17} />
              Đang hoạt động
            </button>
            <button
              type="button"
              aria-pressed={inventoryState === "archived"}
              onClick={() => changeInventoryState("archived")}
            >
              <Archive size={17} />
              Đã lưu trữ
            </button>
          </div>
          <div className="im-toolbar">
            <div className="im-search">
              <Search size={19} />
              <input
                aria-label="Tìm linh kiện quản lý"
                maxLength={180}
                placeholder="Tìm linh kiện trong khu..."
                value={query}
                onChange={(e) => changeQuery(e.target.value)}
              />
              <span className="im-search-indicator">
                {loading && <span className="im-spinner" />}
              </span>
              {query && (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => changeQuery("")}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            <button className="im-button" onClick={reload} disabled={loading}>
              <RefreshCw size={16} />
              Làm mới
            </button>
          </div>
          <div className="im-result-info" role="status">
            <span>
              {listing
                ? `${listing.total} bản ghi tồn kho`
                : loading
                  ? "Đang tải dữ liệu..."
                  : "Chưa có dữ liệu"}
            </span>
            {loading && listing && (
              <span className="im-updating">Đang cập nhật...</span>
            )}
          </div>
          {error && <Notice>{error}</Notice>}
          <div className="im-results" aria-busy={loading}>
            {!listing && loading ? (
              <div className="im-empty">
                <span className="im-spinner im-spinner-large" />
                <span>Đang tải danh sách linh kiện...</span>
              </div>
            ) : !items.length ? (
              <div className="im-empty">
                <Boxes size={32} />
                <strong>
                  {loading
                    ? "Đang tìm linh kiện..."
                    : error
                      ? "Không thể tải danh sách"
                      : "Không tìm thấy linh kiện"}
                </strong>
                {!loading && !error && (
                  <span>
                    {inventoryState === "archived"
                      ? "Không có linh kiện lưu trữ phù hợp."
                      : "Thử tìm kiếm bằng tên khác hoặc thêm linh kiện mới."}
                  </span>
                )}
              </div>
            ) : (
              <>
                <div className="im-table-scroll" aria-busy={loading}>
                  <table className="im-table">
                    <thead>
                      <tr>
                        <th>Linh kiện</th>
                        <th>Vị trí lưu trữ</th>
                        <th>Số lượng</th>
                        <th>Tình trạng</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.component.name}</strong>
                            <small>
                              {item.component.category.name}
                              {item.component.model
                                ? ` · ${item.component.model}`
                                : ""}
                            </small>
                          </td>
                          <td>{item.location || "Chưa cập nhật"}</td>
                          <td>
                            <span
                              className={
                                item.available === null
                                  ? "im-unknown"
                                  : "im-quantity"
                              }
                            >
                              {amount(item.available, item.component.unit)}
                            </span>
                          </td>
                          <td>{item.condition || "—"}</td>
                          <td>
                            <div className="im-row-actions">
                              {item.active ? (
                                <>
                                  <button
                                    type="button"
                                    className="im-icon"
                                    title="Nhập thêm số lượng"
                                    aria-label={`Nhập thêm ${item.component.name}`}
                                    disabled={
                                      item.available === null || actionsDisabled
                                    }
                                    onClick={() =>
                                      setModal({ kind: "receive", item })
                                    }
                                  >
                                    <PackagePlus size={19} />
                                  </button>
                                  <button
                                    type="button"
                                    className="im-icon"
                                    title="Chỉnh sửa tồn kho"
                                    aria-label={`Sửa tồn kho ${item.component.name}`}
                                    disabled={actionsDisabled}
                                    onClick={() =>
                                      setModal({ kind: "stock", item })
                                    }
                                  >
                                    <MapPin size={18} />
                                  </button>
                                  <button
                                    type="button"
                                    className="im-icon"
                                    title="Chỉnh sửa thông tin linh kiện"
                                    aria-label={`Sửa linh kiện ${item.component.name}`}
                                    disabled={actionsDisabled}
                                    onClick={() =>
                                      setModal({ kind: "component", item })
                                    }
                                  >
                                    <Pencil size={17} />
                                  </button>
                                  <button
                                    type="button"
                                    className="im-icon im-archive-action"
                                    title={
                                      item.available === 0
                                        ? "Lưu trữ linh kiện"
                                        : item.available === null
                                          ? "Cần kiểm kê trước khi lưu trữ"
                                          : "Tồn kho phải bằng 0"
                                    }
                                    aria-label={`Lưu trữ ${item.component.name}`}
                                    disabled={
                                      actionsDisabled || item.available !== 0
                                    }
                                    onClick={() => setArchiveItem(item)}
                                  >
                                    <Archive size={18} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="im-button"
                                  disabled={actionsDisabled}
                                  onClick={() => setArchiveItem(item)}
                                >
                                  <ArchiveRestore size={17} />
                                  Khôi phục
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={listing?.page ?? page}
                  limit={listing?.limit ?? limit}
                  total={listing?.total ?? 0}
                  count={items.length}
                  busy={actionsDisabled}
                  changePage={changePage}
                  onSize={changeSize}
                />
              </>
            )}
          </div>
        </section>
        <div className="im-legend">
          {inventoryState === "active" ? (
            <>
              <span>
                <PackagePlus size={16} /> Nhập thêm
              </span>
              <span>
                <MapPin size={16} /> Sửa tồn kho
              </span>
              <span>
                <Pencil size={16} /> Sửa thông tin chung
              </span>
              <span>
                <Archive size={16} /> Lưu trữ
              </span>
            </>
          ) : (
            <span>
              <ArchiveRestore size={16} /> Khôi phục linh kiện
            </span>
          )}
        </div>
      </main>
      {archiveItem && (
        <ArchiveDialog
          item={archiveItem}
          onClose={() => setArchiveItem(null)}
          onComplete={(message) => {
            setArchiveItem(null);
            setPage(1);
            complete(message);
          }}
        />
      )}
      {modal && (
        <Dialog title={titles[modal.kind]} onClose={() => setModal(null)}>
          {modal.kind === "create" ? (
            <CreateForm
              options={options}
              initialZone={zone}
              onClose={() => setModal(null)}
              onComplete={completeCreate}
            />
          ) : modal.kind === "receive" ? (
            <ReceiveForm
              item={modal.item}
              onClose={() => setModal(null)}
              onComplete={complete}
            />
          ) : (
            <EditForm
              item={modal.item}
              kind={modal.kind}
              options={options}
              onClose={() => setModal(null)}
              onComplete={complete}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
