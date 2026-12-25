"use client";
import { useRouter } from "next/navigation";
import { ShoppingBag, Trash2 } from "lucide-react";
import {
  useEffect,
  useState,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import { useIdentity } from "../account/session";
import { call, message } from "../account/api";
import { Dialog } from "../inventory/inventory-dialogs";
import { zoneName, type Part } from "../inventory/inventory";
import { loans, today } from "./model";

type Line = { part: Part; quantity: number };
type Cart = {
  rows: Line[];
  update: (part: Part, value: number) => void;
  open: () => void;
};
const Context = createContext<Cart | null>(null);
export const useCart = () => useContext(Context)!;
export function CartProvider({ children }: { children: ReactNode }) {
  const user = useIdentity()!;
  const key = "lab.cart." + user.sessionId;
  const [rows, setRows] = useState<Line[]>(() => {
    try {
      const a: Line[] = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      return Array.isArray(a)
        ? a
            .filter(
              (r) =>
                r?.part?.id &&
                Number.isSafeInteger(r.quantity) &&
                r.quantity > 0,
            )
            .slice(0, 100)
        : [];
    } catch {
      return [];
    }
  });
  const [visible, setVisible] = useState(false);
  const [purpose, setPurpose] = useState(""),
    [deadline, setDeadline] = useState(today);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef({ data: "", id: "" }),
    lock = useRef(false);
  const router = useRouter();
  useEffect(() => {
    try {
      if (rows.length) sessionStorage.setItem(key, JSON.stringify(rows));
      else sessionStorage.removeItem(key);
    } catch {
      /* Keep the in-memory cart if storage is disabled. */
    }
  }, [key, rows]);
  function update(part: Part, quantity: number | null) {
    if (lock.current) return;
    setRows((prev) => {
      if (quantity === null)
        return prev.filter((row) => row.part.id !== part.id);
      if (prev.some((row) => row.part.id === part.id))
        return prev.map((row) =>
          row.part.id === part.id ? { part, quantity } : row,
        );
      return prev.length >= 100 ? prev : [...prev, { part, quantity }];
    });
  }
  const valid =
    rows.length > 0 &&
    rows.every(
      ({ quantity, part }) =>
        Number.isSafeInteger(quantity) &&
        quantity >= 1 &&
        quantity <= (part.available ?? 0),
    );
  const zones = new Set(rows.map((r) => r.part.zone));
  async function send() {
    if (lock.current || !valid || !purpose.trim() || deadline < today()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const body = {
        purpose: purpose.trim(),
        dueDate: deadline,
        items: rows.map((r) => ({
          inventoryId: r.part.id,
          quantity: r.quantity,
        })),
      };
      const data = JSON.stringify(body);
      if (request.current.data !== data)
        request.current = { data, id: crypto.randomUUID() };
      await call("/borrow", { ...body, batchId: request.current.id });
      request.current = { data: "", id: "" };
      setVisible(false);
      setRows([]);
      setPurpose("");
      setDeadline(today());
      router.push(loans + "?status=PENDING");
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        rows,
        update,
        open: () => {
          setError("");
          setVisible(true);
        },
      }}
    >
      {children}
      {visible && (
        <Dialog
          title="Đăng ký mượn"
          onClose={() => {
            if (!busy) setVisible(false);
          }}
        >
          <form
            className="loan-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <fieldset disabled={busy}>
              {rows.map(({ part, quantity }) => (
                <div className="split loan-item" key={part.id}>
                  <div>
                    <strong>{part.name}</strong>
                    <small>
                      {zoneName(part.zone)} · Còn {part.available} {part.unit}
                    </small>
                  </div>
                  <input
                    className="qty"
                    aria-label={"Số lượng " + part.name}
                    type="number"
                    required
                    min={1}
                    max={part.available ?? 0}
                    value={quantity > 0 ? quantity : ""}
                    onChange={(e) => update(part, e.target.valueAsNumber || 0)}
                  />
                  <button
                    type="button"
                    className="square danger"
                    aria-label={"Bỏ " + part.name}
                    onClick={() => {
                      update(part, null);
                      if (rows.length === 1) setVisible(false);
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {zones.size > 1 && (
                <p>Hệ thống sẽ tạo {zones.size} phiếu, mỗi khu một phiếu.</p>
              )}
              <label>
                Mục đích mượn
                <textarea
                  required
                  maxLength={2000}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Ví dụ, thử nghiệm tay máy"
                />
              </label>
              <label>
                Hạn trả
                <input
                  required
                  type="date"
                  min={today()}
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <div className="actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setVisible(false)}
                >
                  Chọn thêm
                </button>
                <button
                  className="btn strong"
                  disabled={
                    !purpose.trim() || busy || !valid || deadline < today()
                  }
                >
                  {busy ? "Đang gửi…" : "Gửi đăng ký"}
                </button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}
    </Context.Provider>
  );
}
export function CartButton() {
  const { rows, open } = useCart();
  if (!rows.length) return null;
  return (
    <button className="btn strong cart-button" onClick={open}>
      <ShoppingBag size={17} />
      Giỏ mượn ({rows.length})
    </button>
  );
}
export function AddPart({ part, after }: { part: Part; after?: () => void }) {
  const { update, rows, open } = useCart();
  const selected = rows.find((r) => r.part.id === part.id);
  if (selected)
    return (
      <button
        className="add-part chosen"
        onClick={() => {
          after?.();
          open();
        }}
      >
        Đã chọn
      </button>
    );
  if (!part.available) return null;
  return (
    <button
      className="add-part"
      disabled={rows.length >= 100}
      title={rows.length >= 100 ? "Tối đa 100 loại" : part.name}
      onClick={() => {
        update(part, 1);
        after?.();
      }}
    >
      + Mượn
    </button>
  );
}
