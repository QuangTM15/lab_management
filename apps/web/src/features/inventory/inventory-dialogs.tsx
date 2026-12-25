import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bookmark,
  Box,
  ChevronDown,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  bin,
  counted,
  initial,
  states,
  sorts,
  status,
  zoneName,
  type Filters,
  type Options,
  type Part,
} from "./inventory";
import PartArt from "./part-art";

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <section>
        <div className="modal-heading">
          <h2>{title}</h2>
          <button
            type="button"
            aria-label="Đóng"
            className="icon"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}

export function FilterForm({
  options,
  filters,
  apply,
}: {
  options: Options;
  filters: Filters;
  apply: (value: Filters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  function choice(
    key: keyof Filters,
    label: string,
    values: Record<string, string>,
  ) {
    return (
      <label>
        {label}
        <span className="select-wrap">
          <select
            value={draft[key]}
            onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
          >
            {key !== "sort" && <option value="">Tất cả</option>}
            {Object.entries(values).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown size={17} />
        </span>
      </label>
    );
  }
  const list = (values: string[]) =>
    Object.fromEntries(values.map((v) => [v, v]));
  return (
    <form
      className="filters"
      onSubmit={(e) => {
        e.preventDefault();
        apply(draft);
      }}
    >
      {choice("category", "Phân nhóm", list(options.categories))}
      {choice("status", "Trạng thái tồn kho", states)}
      {choice("condition", "Tình trạng thiết bị", list(options.conditions))}
      {choice("sort", "Sắp xếp", sorts)}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={() => setDraft(initial)}>
          Đặt lại
        </button>
        <button className="btn strong">Áp dụng</button>
      </div>
    </form>
  );
}

export function Detail({
  item,
  saved,
  onSave,
}: {
  item: Part;
  saved: boolean;
  onSave: () => void;
}) {
  const free = item.zone === "A";
  const state = status(item);
  return (
    <div className="detail">
      <div className="detail-top">
        <div className="thumb">
          <PartArt art={item.art} />
        </div>
        <div>
          <span className={`badge ${state}`}>{states[state]}</span>
          <h3>{item.name}</h3>
          <p>{item.category}</p>
        </div>
      </div>
      <div className="where">
        <MapPin size={21} />
        <div>
          <b>
            {zoneName(item.zone)} · {bin(item)}
          </b>
          <p>
            {item.zone === "TOOLS"
              ? "Dùng tại chỗ, đăng ký nếu mang ra ngoài Lab."
              : free
                ? "Tự do lấy dùng. Số lượng tham khảo theo lần kiểm kê gần nhất."
                : "Cần được duyệt trước khi mang thiết bị ra khỏi Lab."}
          </p>
        </div>
      </div>
      <dl>
        <div>
          <dt>{free ? "Tồn tham khảo" : "Số lượng sẵn có"}</dt>
          <dd>
            {item.available === null
              ? "Chưa kiểm kê"
              : `${item.available} ${item.unit}`}
          </dd>
        </div>
        <div>
          <dt>Kiểm kê gần nhất</dt>
          <dd>{counted(item)}</dd>
        </div>
        <div>
          <dt>Tình trạng</dt>
          <dd>{item.condition ?? "Chưa cập nhật"}</dd>
        </div>
        {item.model && (
          <div>
            <dt>Model</dt>
            <dd>{item.model}</dd>
          </div>
        )}
        {item.specs && (
          <div>
            <dt>Thông số</dt>
            <dd>{item.specs}</dd>
          </div>
        )}
      </dl>
      {item.description && <p className="description">{item.description}</p>}
      <button
        type="button"
        className={`btn wide ${saved ? "" : "strong"}`}
        onClick={onSave}
      >
        <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
        {saved ? "Bỏ lưu" : "Lưu linh kiện"}
      </button>
    </div>
  );
}

export function Help() {
  return (
    <div className="guide">
      <div>
        <Search />
        <p>
          <b>Tìm theo tên hoặc thông số</b>Gõ từ hai ký tự, ví dụ “esp”, “cam
          bien” hoặc “10k”. Nhấn / để tìm nhanh, dùng ↑ ↓ để chọn và Enter để
          mở.
        </p>
      </div>
      <div>
        <SlidersHorizontal />
        <p>
          <b>Chọn khu và lọc kết quả</b>Lọc theo nhóm, tình trạng hoặc số lượng
          khả dụng. Mỗi dòng là một loại linh kiện tại một khu.
        </p>
      </div>
      <div>
        <Box />
        <p>
          <b>Kiểm tra nơi cất</b>Nhấn vào linh kiện để xem vị trí cụ thể. Khu A
          cập nhật theo đợt kiểm kê. “Chưa kiểm kê” nghĩa là chưa xác nhận số
          lượng thực tế.
        </p>
      </div>
      <div>
        <Bookmark />
        <p>
          <b>Lưu để tìm lại</b>Dấu trang ghi nhớ linh kiện tại đúng khu trên
          trình duyệt này.
        </p>
      </div>
    </div>
  );
}
