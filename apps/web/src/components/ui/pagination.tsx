import { ChevronLeft, ChevronRight } from "lucide-react";
type Props = {
  page: number;
  limit: number;
  total: number;
  count: number;
  busy: boolean;
  changePage: (n: number) => void;
  onSize: (n: number) => void;
};
export default function Pagination({ page, limit, total, count, busy, changePage, onSize }: Props) {
  const pages = Math.ceil(total / limit);
  return (
    <div className="pagebar">
      <span>
        {(page - 1) * limit + 1}–{(page - 1) * limit + count} trong {total} kết quả
      </span>
      <label>
        Số dòng{" "}
        <select
          aria-label="Số dòng mỗi trang"
          value={limit}
          disabled={busy}
          onChange={(e) => onSize(Number(e.target.value))}
        >
          {[20, 50, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {pages > 1 && (
        <div className="pager">
          <button
            className="icon"
            aria-label="Trang trước"
            disabled={page <= 1 || busy}
            onClick={() => changePage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {Array.from(
            { length: Math.min(pages, 5) },
            (_, i) => Math.max(1, Math.min(page - 2, pages - 4)) + i,
          ).map((n) => (
            <button
              key={n}
              aria-current={n === page ? "page" : undefined}
              disabled={busy}
              onClick={() => changePage(n)}
            >
              {n}
            </button>
          ))}
          <button
            className="icon"
            aria-label="Trang sau"
            disabled={page >= pages || busy}
            onClick={() => changePage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
