"use client";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  PackageOpen,
  RefreshCw,
  Search,
} from "lucide-react";
import { useRequest } from "@/hooks/use-request";
import { root } from "../account/api";
import { useIdentity } from "../account/session";
import { zoneName } from "../inventory/inventory";
import {
  canManage,
  closed,
  due,
  labels,
  loans,
  names,
  onLoan,
  overdue,
  queue,
  today,
  type Ticket,
} from "./model";
import TicketDialog from "./ticket-dialog";

const states = [
  "PENDING",
  "APPROVED",
  "BORROWED",
  "PARTIALLY_RETURNED",
  "OVERDUE",
  "TODAY",
  "COMPLETED",
  "ISSUE",
  "REJECTED",
  "CANCELLED",
];
const captions: Record<string, string> = {
  ...labels,
  OVERDUE: "Quá hạn",
  TODAY: "Hạn hôm nay",
};
export default function BorrowWorkspace() {
  const search = useSearchParams();
  const user = useIdentity()!;
  const manage = search.get("tab") === "manage" && canManage(user);
  return <List key={search.toString()} manage={manage} />;
}
function List({ manage }: { manage: boolean }) {
  const user = useIdentity()!,
    params = useSearchParams(),
    router = useRouter();
  const [status, setStatus] = useState(
    states.find((s) => s === params.get("status")) ?? "",
  );
  const [mine, setMine] = useState(manage && params.get("mine") === "1");
  const [review, setReview] = useState(manage && params.get("review") === "1");
  const [q, setQuery] = useState(""),
    [zone, setZone] = useState("");
  const [notice, setNotice] = useState(""),
    [retry, setRetry] = useState(0);
  const [selected, select] = useState(params.get("ticket") ?? "");
  const { pending, data, error } = useRequest<Ticket[]>(
    root + "/borrow?manage=" + Number(manage),
    retry,
    0,
  );
  const tickets = data ?? [];
  const current = tickets.find((t) => t.id === selected);
  const shown = tickets.filter((t) => {
    if (
      (mine && t.approver?.id !== user.id) ||
      (zone && t.zone.code !== zone) ||
      (review && t.requester.id === user.id)
    )
      return false;
    if (
      ![names(t), t.requester.name, t.code]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase().trim())
    )
      return false;
    if (status === "HISTORY") return closed(t);
    if (status === "OVERDUE") return overdue(t);
    if (status === "TODAY") return onLoan(t) && t.dueDate.startsWith(today());
    if (status) return t.status === status;
    return !closed(t);
  });
  function reset() {
    setZone("");
    setMine(false);
    setQuery("");
    setStatus("");
    setReview(false);
  }
  function clear() {
    reset();
    if (params.size > Number(manage)) router.replace(manage ? queue : loans);
  }
  return (
    <main className="frame loan-page">
      <div className="split page-head">
        <h1>{manage ? "Quản lý phiếu" : "Phiếu của tôi"}</h1>
        <Link className="btn strong" href="/inventory">
          Mượn linh kiện <ArrowUpRight size={17} />
        </Link>
      </div>
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
      <section className="sheet">
        <div className="loan-tools">
          <label className="find">
            <Search size={17} />
            <input
              aria-label="Tìm phiếu"
              type="search"
              placeholder={
                manage
                  ? "Linh kiện, người mượn, mã phiếu"
                  : "Tên linh kiện, mã phiếu"
              }
              value={q}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            aria-label="Trạng thái phiếu"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setReview(false);
            }}
          >
            <option value="">Đang mở</option>
            <optgroup label="Đang xử lý">
              {states.slice(0, 6).map((s) => (
                <option key={s} value={s}>
                  {captions[s]}
                </option>
              ))}
            </optgroup>
            <optgroup label="Lịch sử">
              <option value="HISTORY">Tất cả phiếu đã đóng</option>
              {states.slice(6).map((s) => (
                <option key={s} value={s}>
                  {captions[s]}
                </option>
              ))}
            </optgroup>
          </select>
          <select
            aria-label="Khu vực"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
          >
            <option value="">Tất cả khu</option>
            {[...new Set(tickets.map((t) => t.zone.code))].sort().map((z) => (
              <option key={z} value={z}>
                {zoneName(z)}
              </option>
            ))}
          </select>
          {manage && (
            <label className="tick">
              <input
                type="checkbox"
                checked={mine}
                onChange={(e) => {
                  setMine(e.target.checked);
                  setReview(false);
                }}
              />
              Tôi đã duyệt
            </label>
          )}
          <button
            aria-label="Tải lại"
            className="square"
            disabled={pending}
            onClick={() => {
              setNotice("");
              setRetry(retry + 1);
            }}
          >
            <RefreshCw />
          </button>
        </div>
        {(review || mine || q || zone || status) && (
          <button className="clear" onClick={clear}>
            {review ? "Chỉ phiếu của người khác · " : ""}Xóa bộ lọc
          </button>
        )}
        {pending ? (
          <p className="quiet" role="status">
            Đang tải phiếu…
          </p>
        ) : error ? (
          <p role="alert" className="quiet">
            Chưa tải được phiếu. Hãy thử tải lại.
          </p>
        ) : !shown.length ? (
          <div className="quiet">
            <PackageOpen />
            Không có phiếu phù hợp.
          </div>
        ) : (
          shown.map((t) => (
            <button
              className="loan-row"
              key={t.id}
              onClick={() => {
                setNotice("");
                select(t.id);
              }}
            >
              <span className="loan-zone">
                {t.zone.code === "TOOLS" ? "DC" : t.zone.code}
              </span>
              <span className="loan-name">
                <strong>{names(t)}</strong>
                <small>
                  {manage ? t.requester.name + " · " : ""}
                  {t.code} · {zoneName(t.zone.code)}
                </small>
              </span>
              <span className={overdue(t) ? "late" : ""}>Hạn {due(t)}</span>
              <span
                className="tag"
                data-state={overdue(t) ? "OVERDUE" : t.status}
              >
                {overdue(t) ? "Quá hạn" : labels[t.status]}
              </span>
              <ChevronRight size={17} />
            </button>
          ))
        )}
      </section>
      {current && (
        <TicketDialog
          ticket={current}
          key={current.id}
          manage={manage}
          close={() => select("")}
          updated={(result) => {
            select("");
            setNotice(result.code + " · " + labels[result.status]);
            setRetry(retry + 1);
          }}
        />
      )}
    </main>
  );
}
