"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Bookmark,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  LayoutGrid,
  List,
  MapPin,
  PackageOpen,
  RefreshCw,
  Search,
  SearchX,
  SlidersHorizontal,
  Wrench,
  X,
} from "lucide-react";
import {
  api,
  bin,
  counted,
  initial,
  sorts,
  states,
  status,
  zoneName,
  type Filters,
  type Listing,
  type Options,
  type Part,
} from "./inventory";
import { Detail, Dialog, FilterForm, Help } from "./inventory-dialogs";
import PartArt from "./part-art";

const key = "airl.catalog.bookmarks.1";
const empty: Listing = { items: [], total: 0, limit: 10, page: 1 };
const noOptions: Options = { categories: [], conditions: [], zones: [] };
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function useRequest<T>(url: string, retry: number, delay: number) {
  const [state, set] = useState<{ url: string; retry: number; data: T | null }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]);
        const response = await fetch(url, { signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data = (await response.json()) as T;
        if (!controller.signal.aborted) set({ url, retry, data });
      } catch {
        if (!controller.signal.aborted) set({ url, retry, data: null });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, retry, delay]);
  const current = state?.url === url && state.retry === retry;
  return { data: state?.data, pending: !!url && !current, error: current && state.data === null };
}

export default function InventoryBrowser() {
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState("");
  const [filters, setFilters] = useState<Filters>(initial);
  const [page, setPage] = useState(1);
  const [grid, setGrid] = useState(false);
  const [favorites, setFavorites] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [modal, setModal] = useState<"filters" | "help" | Part | null>(null);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(-1);
  const [retry, setRetry] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => {
      try {
        const ids = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(ids))
          setSaved(ids.filter((v) => typeof v === "string" && uuid.test(v)).slice(0, 100));
      } catch {
        /* Private browsing may disable persistent storage. */
      }
    };
    read();
    function shortcuts(event: globalThis.KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !document.querySelector("dialog[open]") &&
        document.activeElement !== input.current
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcuts);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener("keydown", shortcuts);
      window.removeEventListener("storage", read);
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(""), 2200);
    return () => clearTimeout(id);
  }, [message]);

  const q = query.trim();
  const savedEmpty = favorites && !saved.length;
  const params = new URLSearchParams({ ...filters, zone, q: q.length >= 2 ? q : "", page: String(page) });
  if (favorites) params.set("ids", saved.join(","));
  const response = useRequest<Listing>(savedEmpty ? "" : api + "?" + params, retry, q.length >= 2 ? 240 : 0);
  const optionRequest = useRequest<Options>(api + "/filters", retry, 0);
  const options = optionRequest.data ?? noOptions;
  const listing = savedEmpty ? empty : (response.data ?? empty);
  const { items, total, limit } = listing;
  const error = response.error || optionRequest.error;
  const busy = response.pending || optionRequest.pending;
  const suggestions = open && q.length >= 2 && !error && !busy ? items.slice(0, 5) : [];
  const pages = Math.ceil(total / limit);
  const filterCount = (Object.keys(initial) as (keyof Filters)[]).filter(
    (k) => filters[k] !== initial[k],
  ).length;

  function save(item: Part) {
    const has = saved.includes(item.id);
    if (!has && saved.length >= 100) {
      setMessage("Đã đạt giới hạn 100 mục đã lưu.");
      return;
    }
    const ids = has ? saved.filter((id) => id !== item.id) : [...saved, item.id];
    setSaved(ids);
    if (favorites && items.length === 1 && page > 1) setPage(page - 1);
    try {
      localStorage.setItem(key, JSON.stringify(ids));
      setMessage(has ? "Đã bỏ lưu linh kiện" : "Đã lưu linh kiện");
    } catch {
      setMessage("Chỉ lưu tạm trong lần mở trang này");
    }
  }
  function reset(tab = favorites) {
    setQuery("");
    setZone("");
    setFilters(initial);
    setPage(1);
    setOpen(false);
    setFavorites(tab);
  }
  function detail(item: Part) {
    input.current?.blur();
    setOpen(false);
    setModal(item);
  }
  function keydown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      setOpen(false);
      setFocus(-1);
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const n = Math.min(5, items.length);
      if (n) setFocus(event.key === "ArrowDown" ? (focus + 1) % n : focus <= 0 ? n - 1 : focus - 1);
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (suggestions[focus]) detail(suggestions[focus]);
      else {
        setOpen(false);
        input.current?.blur();
      }
    }
  }
  function changePage(n: number) {
    setPage(n);
    results.current?.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <header className="top">
        <div className="frame header-inner">
          <button onClick={() => reset(false)} className="brand">
            <span className="brand-mark" />
            AI Robotics Lab
          </button>
          <nav aria-label="Điều hướng">
            <button aria-pressed={!favorites} onClick={() => reset(false)}>
              <Boxes />
              Kho linh kiện
            </button>
            <button aria-pressed={favorites} onClick={() => reset(true)}>
              <Bookmark />
              Đã lưu{saved.length > 0 && <span className="counter">{saved.length}</span>}
            </button>
          </nav>
          <div className="utility">
            <button className="help" aria-label="Hướng dẫn" onClick={() => setModal("help")}>
              <CircleHelp />
              <span>Hướng dẫn</span>
            </button>
            <span className="demo">Bản demo</span>
          </div>
        </div>
      </header>
      <main className="frame">
        <section className="hero" aria-label="Tra cứu">
          <div className="blueprint" />
          <div className="hero-art" />
          <h1>{favorites ? "Linh kiện đã lưu" : "Kho linh kiện"}</h1>
          <p>
            {favorites
              ? "Các linh kiện bạn đã đánh dấu trên trình duyệt này."
              : "Tra cứu linh kiện, số lượng và vị trí trong phòng Lab."}
          </p>
          <div
            className="search-wrap"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
            }}
          >
            <div className="search-box">
              <Search />
              <input
                ref={input}
                type="text"
                inputMode="search"
                role="combobox"
                autoComplete="off"
                maxLength={100}
                aria-label="Tìm linh kiện"
                aria-autocomplete="list"
                aria-expanded={!!suggestions.length}
                aria-controls="suggestions"
                aria-activedescendant={suggestions[focus] ? "choice" + focus : undefined}
                placeholder="Tìm theo tên, model hoặc thông số..."
                value={query}
                onKeyDown={keydown}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  setOpen(true);
                  setFocus(-1);
                }}
                onFocus={() => {
                  setOpen(true);
                  setFocus(-1);
                }}
              />
              {query ? (
                <button
                  className="icon"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                    input.current?.focus();
                  }}
                >
                  <X />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
            <div
              className="suggestions"
              role="listbox"
              id="suggestions"
              aria-label="Gợi ý"
              hidden={!suggestions.length}
            >
              {suggestions.map((item, i) => (
                <button
                  role="option"
                  tabIndex={-1}
                  id={"choice" + i}
                  key={item.id}
                  aria-selected={i === focus}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => detail(item)}
                >
                  <span className="thumb">
                    <PartArt art={item.art} />
                  </span>
                  <span>
                    <b>{item.name}</b>
                    <small>
                      {zoneName(item.zone)} · {bin(item)}
                    </small>
                  </span>
                  <span className={status(item)}>
                    {item.available === null ? "Chưa kiểm kê" : `${item.available} ${item.unit}`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="toolbar" ref={results}>
          <div className="zones" aria-label="Chọn khu" role="group">
            <button
              aria-pressed={!zone}
              onClick={() => {
                setZone("");
                setPage(1);
              }}
            >
              Tất cả
            </button>
            {options.zones.map((z) => (
              <button
                key={z.code}
                aria-pressed={zone === z.code}
                title={z.name}
                onClick={() => {
                  setZone(z.code);
                  setPage(1);
                }}
              >
                {z.code === "TOOLS" && <Wrench size={15} />}
                {zoneName(z.code)}
              </button>
            ))}
          </div>
          <div className="tools">
            <button
              className={`btn ${filterCount ? "applied" : ""}`}
              disabled={!!optionRequest.error}
              onClick={() => setModal("filters")}
            >
              <SlidersHorizontal size={17} />
              Bộ lọc{filterCount > 0 && <span className="counter">{filterCount}</span>}
            </button>
            <div className="views">
              <button
                className="icon"
                aria-pressed={!grid}
                aria-label="Dạng danh sách"
                title="Dạng danh sách"
                onClick={() => setGrid(false)}
              >
                <List />
              </button>
              <button
                className="icon"
                aria-pressed={grid}
                aria-label="Dạng lưới"
                title="Dạng lưới"
                onClick={() => setGrid(true)}
              >
                <LayoutGrid />
              </button>
            </div>
          </div>
        </div>
        {(filterCount > 0 || q.length === 1) && (
          <div className="applied-list">
            {filters.category && <span>{filters.category}</span>}
            {filters.condition && <span>{filters.condition}</span>}
            {filters.status && <span>{states[filters.status as keyof typeof states]}</span>}
            {filters.sort !== "default" && <span>{sorts[filters.sort as keyof typeof sorts]}</span>}
            {filterCount > 0 && (
              <button
                onClick={() => {
                  setFilters(initial);
                  setPage(1);
                }}
              >
                Xóa bộ lọc
              </button>
            )}
            {q.length === 1 && <small>Nhập thêm một ký tự để tìm kiếm</small>}
          </div>
        )}

        <section
          aria-label="Kết quả tra cứu"
          aria-busy={busy}
          className={`catalog ${grid ? "grid-mode" : ""}`}
        >
          {error ? (
            <div className="empty" role="alert">
              <RefreshCw />
              <h2>Chưa kết nối được với kho</h2>
              <p>Kiểm tra kết nối rồi thử tải lại.</p>
              <button className="btn" onClick={() => setRetry(retry + 1)}>
                Thử lại
              </button>
            </div>
          ) : busy && !response.data ? (
            <div className="empty" role="status">
              Đang tải kho linh kiện…
            </div>
          ) : !items.length ? (
            <div className="empty" role="status">
              {savedEmpty ? <PackageOpen /> : <SearchX />}
              <h2>{savedEmpty ? "Bạn chưa lưu linh kiện nào" : "Không tìm thấy linh kiện"}</h2>
              <p>
                {savedEmpty
                  ? "Nhấn biểu tượng dấu trang cạnh linh kiện để lưu tại đây."
                  : "Thử tìm với tên ngắn hơn hoặc chọn một khu khác."}
              </p>
              <button className="btn" onClick={() => reset(savedEmpty ? false : favorites)}>
                {savedEmpty ? "Khám phá kho" : "Xóa tìm kiếm và bộ lọc"}
              </button>
            </div>
          ) : (
            <>
              <div className="headings">
                <span aria-live="polite">
                  Linh kiện <em>({total})</em>
                </span>
                <span>Vị trí lưu trữ</span>
                <span>Số lượng</span>
                <span>Trạng thái</span>
              </div>
              <div className={`records ${busy ? "waiting" : ""}`}>
                {items.map((item) => {
                  const state = status(item);
                  const active = saved.includes(item.id);
                  const label =
                    item.zone === "A" && item.available !== null ? "Kiểm kê " + counted(item) : "";
                  return (
                    <article key={item.id}>
                      <button className="record" onClick={() => detail(item)}>
                        <span className="part">
                          <span className="thumb">
                            <PartArt art={item.art} />
                          </span>
                          <span className="identity">
                            <b>{item.name}</b>
                            <small>{item.category}</small>
                          </span>
                        </span>
                        <span className="place">
                          <MapPin />
                          <span>
                            <strong>{zoneName(item.zone)}</strong>
                            <i>·</i>
                            {bin(item)}
                          </span>
                        </span>
                        <span className="amount">
                          {item.available === null ? (
                            "—"
                          ) : (
                            <>
                              <b>{item.available}</b> {item.unit}
                            </>
                          )}
                          {label && <small>{label}</small>}
                        </span>
                        <span className={`badge ${state}`}>{states[state]}</span>
                        <ChevronRight className="forward" />
                      </button>
                      <button
                        className="icon save"
                        aria-label={`${active ? "Bỏ lưu" : "Lưu"} ${item.name} · ${zoneName(item.zone)}`}
                        aria-pressed={active}
                        title={active ? "Bỏ lưu" : "Lưu linh kiện"}
                        onClick={() => save(item)}
                      >
                        <Bookmark fill={active ? "currentColor" : "none"} />
                      </button>
                    </article>
                  );
                })}
              </div>
              <div className="pagebar">
                <span>
                  {(listing.page - 1) * limit + 1}–{(listing.page - 1) * limit + items.length} trong {total}{" "}
                  kết quả
                </span>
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
            </>
          )}
        </section>
      </main>
      {modal && (
        <Dialog
          title={
            modal === "help"
              ? "Hướng dẫn tra cứu"
              : modal === "filters"
                ? "Bộ lọc và sắp xếp"
                : "Chi tiết linh kiện"
          }
          onClose={() => setModal(null)}
        >
          {modal === "help" ? (
            <Help />
          ) : modal === "filters" ? (
            <FilterForm
              options={options}
              filters={filters}
              apply={(draft) => {
                setFilters(draft);
                setPage(1);
                setModal(null);
              }}
            />
          ) : (
            <Detail item={modal} saved={saved.includes(modal.id)} onSave={() => save(modal)} />
          )}
        </Dialog>
      )}
      {message && !modal && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
