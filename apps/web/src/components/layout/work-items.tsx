"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileSpreadsheet,
  PackageOpen,
  Package,
  PackageCheck,
  Search,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useRequest } from "@/hooks/use-request";
import { root } from "@/features/account/api";
import { useIdentity } from "@/features/account/session";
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
} from "@/features/borrow/model";
import { zoneName } from "@/features/inventory/inventory";

export function WorkItems({ compact = false }: { compact?: boolean }) {
  const user = useIdentity()!;
  const [retry, setRetry] = useState(0);
  const admin = user.role === "ADMIN",
    manage = canManage(user);
  const personal = useRequest<Ticket[]>(root + "/borrow?manage=0", retry, 0);
  const team = useRequest<Ticket[]>(
    manage ? root + "/borrow?manage=1" : "",
    retry,
    0,
  );
  const accounts = useRequest<{ users: { state: string }[] }>(
    admin ? root + "/accounts/admin" : "",
    retry,
    0,
  );
  const sources = [
    personal,
    ...(manage ? [team] : []),
    ...(admin ? [accounts] : []),
  ];
  const pending = sources.some((s) => s.pending),
    failure = sources.some((s) => s.error);
  const tasks: {
    title: string;
    url: string;
    icon: LucideIcon;
    count: number;
    tone: string;
  }[] = [];
  function add(
    title: string,
    url: string,
    icon: LucideIcon,
    count = 0,
    tone = "blue",
  ) {
    if (count) tasks.push({ title, url, icon, count, tone });
  }
  const mine = personal.data ?? [],
    others = team.data ?? [];
  add(
    "Phiếu của bạn đã quá hạn",
    loans + "?status=OVERDUE",
    Clock3,
    mine.filter(overdue).length,
    "red",
  );
  add(
    "Bạn cần trả hôm nay",
    loans + "?status=TODAY",
    CalendarDays,
    mine.filter((t) => onLoan(t) && t.dueDate.startsWith(today())).length,
    "amber",
  );
  add(
    "Bạn có thể đến nhận đồ",
    loans + "?status=APPROVED",
    PackageCheck,
    mine.filter(
      (t) => t.status === "APPROVED" && t.dueDate.slice(0, 10) >= today(),
    ).length,
    "green",
  );
  if (manage) {
    add(
      "Phiếu mượn chờ duyệt",
      queue + "&status=PENDING&review=1",
      ClipboardList,
      others.filter((t) => t.status === "PENDING" && t.requester.id !== user.id)
        .length,
      "amber",
    );
    add(
      "Tài khoản chờ duyệt",
      "/admin?state=PENDING",
      Users,
      accounts.data?.users.filter((u) => u.state === "PENDING").length,
    );
    add(
      "Phiếu bạn duyệt đã quá hạn",
      queue + "&status=OVERDUE&mine=1",
      Clock3,
      others.filter((t) => t.approver?.id === user.id && overdue(t)).length,
      "red",
    );
    add(
      "Chờ bạn bàn giao",
      queue + "&status=APPROVED&mine=1",
      PackageOpen,
      others.filter(
        (t) => t.status === "APPROVED" && t.approver?.id === user.id,
      ).length,
      "green",
    );
  }
  const active = mine
    .filter((t) => !closed(t))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const list = (
    <div className="jobs">
      {pending ? (
        <p className="quiet" role="status">
          Đang tải…
        </p>
      ) : (
        <>
          {failure && (
            <button className="quiet" onClick={() => setRetry(retry + 1)}>
              Chưa tải đủ dữ liệu. Thử lại
            </button>
          )}
          {tasks.map(({ url, title, icon: Icon, count, tone }) => (
            <Link href={url} key={url}>
              <span className={"tile " + tone}>
                <Icon />
              </span>
              <strong>{title}</strong>
              <b className={tone}>{count}</b>
              <ChevronRight />
            </Link>
          ))}
          {!failure && !tasks.length && (
            <p className="quiet">
              <CheckCircle2 />
              Bạn đã xử lý hết việc cần làm.
            </p>
          )}
        </>
      )}
    </div>
  );
  if (compact) return list;
  return (
    <div className="overview-grid">
      <section className="sheet">
        <h2>Cần xử lý</h2>
        {list}
      </section>
      <section className="sheet">
        <h2>
          Phiếu của tôi
          <Link href={loans}>
            Xem tất cả <ArrowUpRight size={15} />
          </Link>
        </h2>
        {personal.pending ? (
          <p className="quiet">Đang tải…</p>
        ) : personal.error ? (
          <p className="quiet">Chưa tải được phiếu.</p>
        ) : !active.length ? (
          <p className="quiet">
            <Package />
            Bạn chưa có phiếu đang mở.
          </p>
        ) : (
          active.slice(0, 4).map((t) => (
            <Link
              className="recent"
              key={t.id}
              href={loans + "?ticket=" + encodeURIComponent(t.id)}
            >
              <span>
                <strong>{names(t)}</strong>
                <small>
                  {zoneName(t.zone.code)} · Hạn {due(t)}
                </small>
              </span>
              <span
                className="tag"
                data-state={overdue(t) ? "OVERDUE" : t.status}
              >
                {overdue(t) ? "Quá hạn" : labels[t.status]}
              </span>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
export function Dashboard() {
  const user = useIdentity()!;
  const routes: [string, string, LucideIcon][] = [
    ["/inventory", "Tra cứu & mượn", Search],
  ];
  if (canManage(user))
    routes.push(
      ["/inventory/manage", "Quản lý kho", Package],
      [queue, "Quản lý phiếu", ClipboardList],
      ["/inventory/data", "Nhập Excel", FileSpreadsheet],
    );
  else routes.push([loans, "Phiếu của tôi", ClipboardList]);
  if (user.role === "ADMIN") routes.push(["/reports", "Báo cáo hệ thống", FileSpreadsheet], ["/inventory/sheets", "Google Sheets", FileSpreadsheet]);
  routes.push(
    user.role === "ADMIN"
      ? ["/admin", "Quản lý tài khoản", Users]
      : ["/members", "Danh bạ", Users],
  );
  return (
    <main className="frame overview">
      <div className="hello">
        <div>
          <p className="kicker">
            {new Date().toLocaleDateString("vi-VN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "Asia/Ho_Chi_Minh",
            })}
          </p>
          <h1>Chào {user.name.trim().split(/\s+/).at(-1)}!</h1>
        </div>
        <div className="schematic" aria-hidden="true" />
      </div>
      <WorkItems />
      <h2>Truy cập nhanh</h2>
      <div className="shortcuts">
        {routes.map(([url, title, Icon]) => (
          <Link className="sheet" href={url} key={url}>
            <Icon />
            {title}
            <ArrowUpRight />
          </Link>
        ))}
      </div>
    </main>
  );
}
