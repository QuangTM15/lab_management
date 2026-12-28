"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Boxes, CalendarDays, CheckCircle2,
  ClipboardList, Clock3, Cpu, FileSpreadsheet, Gauge, Package, PackageCheck,
  RefreshCw, Search, ShieldCheck, Users, type LucideIcon,
} from "lucide-react";
import { useIdentity } from "@/features/account/session";
import { roles } from "@/features/account/api";
import { labels, loans, queue } from "@/features/borrow/model";
import { zoneName } from "@/features/inventory/inventory";
import { TaskList } from "@/components/layout/work-items";
import { tasks, useDashboard, type DashboardData } from "./model";

const number = new Intl.NumberFormat("vi-VN");
const dateLabel = (date: string) => date.slice(0, 10).split("-").reverse().join("/");
const timeLabel = (date: string) => new Date(date).toLocaleString("vi-VN", {
  day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh",
});
type Metric = { title: string; value: number; icon: LucideIcon; tone: string; detail: string; href?: string };
type Shortcut = [string, string, LucideIcon];

function Metrics({ data }: { data: DashboardData }) {
  const m = data.management, p = data.personal;
  const management = m && (data.role === "ADMIN" || m.zones.length > 0);
  const metrics: Metric[] = management && m ? [
    { title: "Loại linh kiện", value: m.components, icon: Cpu, tone: "green", detail: number.format(m.zones.length) + " khu vực quản lý", href: "/inventory/manage" },
    data.role === "ADMIN"
      ? { title: "Thành viên hoạt động", value: m.members ?? 0, icon: Users, tone: "blue", detail: number.format(m.pendingMembers ?? 0) + " tài khoản chờ duyệt", href: "/admin" }
      : { title: "Phiếu chờ duyệt", value: m.pendingReview, icon: ClipboardList, tone: "blue", detail: "Cần bạn xử lý", href: queue + "&status=PENDING&review=1" },
    { title: "Phiếu đang mượn", value: m.borrowed, icon: Package, tone: "amber", detail: number.format(m.approved) + " phiếu chờ bàn giao", href: queue },
    { title: "Phiếu quá hạn", value: m.overdue, icon: Clock3, tone: "red", detail: "Chưa hoàn tất trả đồ", href: queue + "&status=OVERDUE" },
  ] : [
    { title: "Chờ duyệt", value: p.pending, icon: ClipboardList, tone: "blue", detail: "Phiếu của bạn", href: loans + "?status=PENDING" },
    { title: "Chờ nhận đồ", value: p.approved, icon: PackageCheck, tone: "green", detail: "Phiếu đã được duyệt", href: loans + "?status=APPROVED" },
    { title: "Đang mượn", value: p.borrowed, icon: Package, tone: "amber", detail: "Bao gồm trả một phần", href: loans },
    { title: "Quá hạn", value: p.overdue, icon: Clock3, tone: "red", detail: "Cần hoàn tất trả đồ", href: loans + "?status=OVERDUE" },
  ];
  return <div className="dash-metrics">{metrics.map(({ title, value, icon: Icon, tone, detail, href }) => (
    <Link href={href ?? loans} className="dash-metric sheet" data-tone={tone} key={title}>
      <div className="dash-metric-top"><span className="dash-metric-icon"><Icon size={21} /></span><ArrowUpRight size={16} /></div>
      <span className="dash-metric-title">{title}</span>
      <strong>{number.format(value)}</strong>
      <small>{detail}</small>
    </Link>
  ))}</div>;
}

function ZoneOverview({ management: m }: { management: NonNullable<DashboardData["management"]> }) {
  const total = m.zones.reduce((sum, z) => sum + z.stock, 0);
  const unavailable = m.zones.reduce((sum, z) => sum + z.unavailable, 0);
  const uncounted = m.zones.reduce((sum, z) => sum + z.uncounted, 0);
  const max = Math.max(1, ...m.zones.map((z) => z.stock));
  const legend = [
    ["ready", "Có thể sử dụng", total - unavailable - uncounted],
    ["unavailable", "Không còn khả dụng", unavailable],
    ["unknown", "Chưa rõ số lượng", uncounted],
  ] as const;
  return (
    <section className="sheet dash-panel dash-zone-panel">
      <div className="dash-panel-head"><div><h2>Tình hình kho</h2><p>Số dòng tồn kho đang hoạt động theo khu</p></div><Link href="/inventory/manage" className="dash-text-link">Quản lý kho <ArrowUpRight size={15} /></Link></div>
      <div className="dash-stock-total"><strong>{number.format(total)}</strong><span>dòng tồn kho</span></div>
      <div className="dash-zones">
        {m.zones.map((z) => (
          <div className="dash-zone" key={z.code}>
            <span className="dash-zone-code">{z.code === "TOOLS" ? "DC" : z.code}</span>
            <div className="dash-zone-main">
              <div><strong>{z.name}</strong><b>{number.format(z.stock)}</b></div>
              <div className="dash-bar" aria-label={z.name + ": " + z.stock + " dòng, " + z.unavailable + " không khả dụng, " + z.uncounted + " chưa rõ số lượng"}>
                <span className="ready" style={{ width: (z.stock - z.unavailable - z.uncounted) / max * 100 + "%" }} />
                <span className="unavailable" style={{ width: z.unavailable / max * 100 + "%" }} />
                <span className="unknown" style={{ width: z.uncounted / max * 100 + "%" }} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="dash-legend">{legend.map(([color, name, count]) => <div key={color}><i className={color} /><span>{name}</span><b>{number.format(count)}</b></div>)}</div>
    </section>
  );
}

function PersonalOverview({ data }: { data: DashboardData }) {
  const p = data.personal;
  const series = [
    { name: "Chờ duyệt", value: p.pending, color: "#709fea" },
    { name: "Chờ bàn giao", value: p.approved, color: "#27ad94" },
    { name: "Đang mượn", value: p.borrowed, color: "#e5aa48" },
  ];
  let offset = 0;
  const slices = series.map((s) => {
    const start = offset;
    offset += p.open ? s.value / p.open * 100 : 0;
    return s.color + " " + start + "% " + offset + "%";
  });
  return (
    <section className="sheet dash-panel">
      <div className="dash-panel-head"><div><h2>Mượn trả của tôi</h2><p>Tiến trình đang mở</p></div><Link href={loans} className="dash-text-link">Xem phiếu <ArrowUpRight size={15} /></Link></div>
      <div className="dash-personal-chart">
        <div className="dash-ring" style={{ background: p.open ? "conic-gradient(" + slices.join(",") + ")" : "var(--line)" }}>
          <div><strong>{number.format(p.open)}</strong><span>phiếu đang mở</span></div>
        </div>
        <div className="dash-ring-legend">
          {series.map((s) => <div key={s.name}><i style={{ background: s.color }} /><span>{s.name}</span><b>{number.format(s.value)}</b></div>)}
          <div className="dash-completed"><CheckCircle2 size={16} /><span>Đã hoàn tất trả</span><b>{number.format(p.completed)}</b></div>
        </div>
      </div>
    </section>
  );
}

function PersonalTickets({ data }: { data: DashboardData }) {
  const p = data.personal;
  return (
    <section className="sheet dash-panel">
      <div className="dash-panel-head"><div><h2>Phiếu của tôi</h2><p>Ưu tiên theo hạn trả</p></div><Link href={loans} className="dash-text-link">Xem tất cả <ArrowUpRight size={15} /></Link></div>
      {!!(p.dueToday + p.dueTomorrow) && <div className="dash-due"><CalendarDays size={17} /><span>Hạn hôm nay: <b>{p.dueToday}</b> · Ngày mai: <b>{p.dueTomorrow}</b></span></div>}
      {p.tickets.length ? <div className="dash-ticket-list">{p.tickets.map((t) => {
        const late = ["BORROWED", "PARTIALLY_RETURNED"].includes(t.status) && t.dueDate.slice(0, 10) < data.date;
        const extra = t._count.items - t.items.length;
        return <Link href={loans + "?ticket=" + encodeURIComponent(t.id)} className="dash-ticket" key={t.id}>
          <span className="dash-ticket-icon"><Package size={18} /></span>
          <span className="dash-ticket-main"><strong>{t.items.map((i) => i.name).join(", ")}{extra > 0 ? " +" + extra : ""}</strong><small>{zoneName(t.zone.code)} · Hạn {dateLabel(t.dueDate)}</small></span>
          <span className="tag" data-state={late ? "OVERDUE" : t.status}>{late ? "Quá hạn" : labels[t.status] ?? t.status}</span>
        </Link>;
      })}</div> : <div className="dash-empty"><PackageCheck size={28} /><span>Bạn chưa có phiếu đang mở.</span><Link href="/inventory">Tra cứu linh kiện <ArrowRight size={14} /></Link></div>}
    </section>
  );
}

function ActivityList({ management: m }: { management: NonNullable<DashboardData["management"]> }) {
  return (
    <section className="sheet dash-panel">
      <div className="dash-panel-head"><div><h2>Hoạt động mượn trả</h2><p>Cập nhật gần nhất</p></div><Link href={queue} className="dash-text-link">Quản lý phiếu <ArrowUpRight size={15} /></Link></div>
      {m.activity.length ? <div className="dash-activity">{m.activity.map((e) => (
        <Link key={e.id} href={queue + "&ticket=" + encodeURIComponent(e.request.id)}>
          <span className="dash-event-icon"><Activity size={16} /></span>
          <span><strong>{e.actor.name} · {labels[e.action] ?? "Cập nhật phiếu"}</strong><small>{e.request.code} · {zoneName(e.request.zone.code)}</small></span>
          <time dateTime={e.createdAt}>{timeLabel(e.createdAt)}</time>
        </Link>
      ))}</div> : <div className="dash-empty"><Activity size={28} />Chưa có hoạt động mượn trả.</div>}
    </section>
  );
}

export default function Dashboard() {
  const user = useIdentity()!;
  const [retry, setRetry] = useState(0);
  const { data, pending, error } = useDashboard(retry);
  useEffect(() => {
    const update = () => { if (!document.hidden) setRetry((n) => n + 1); };
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  // Ignore an old summary if a refreshed identity has a different role.
  const summary = data?.role === user.role ? data : null;
  const m = summary?.management;
  const managed = !!m && (user.role === "ADMIN" || m.zones.length > 0);
  const routes: Shortcut[] = [
    ["/inventory", "Tra cứu & mượn", Search],
    [loans, "Phiếu của tôi", ClipboardList],
  ];
  if (managed) routes.push(["/inventory/manage", "Quản lý kho", Boxes], [queue, "Quản lý phiếu", PackageCheck], ["/inventory/data", "Nhập Excel", FileSpreadsheet]);
  if (user.role === "ADMIN") routes.push(["/admin", "Quản lý thành viên", Users], ["/reports", "Báo cáo hệ thống", Activity], ["/inventory/sheets", "Google Sheets", FileSpreadsheet]);
  else routes.push(["/members", "Danh bạ thành viên", Users]);
  return (
    <main className="frame dash-page">
      <header className="dash-heading"><div><h1>Tổng quan</h1><p>{user.role === "ADMIN" ? "Toàn bộ phòng lab" : user.role === "MANAGER" ? "Khu vực phụ trách và hoạt động cá nhân" : "Không gian làm việc của bạn"}</p></div><button className="dash-refresh" disabled={pending} onClick={() => setRetry((n) => n + 1)}><RefreshCw size={16} className={pending ? "dash-spin" : ""} /> Làm mới</button></header>
      <section className="dash-hero">
        <div className="dash-hero-copy"><span className="dash-hero-role"><ShieldCheck size={15} /> {roles[user.role]}</span><h2>Chào {user.name.trim().split(/\s+/).at(-1)}!</h2><p>{summary ? "Hôm nay, " + dateLabel(summary.date) : "AI Robotics Lab"}</p><Link href="/inventory" className="dash-hero-action">Khám phá kho linh kiện <ArrowRight size={17} /></Link></div>
        <div className="dash-hero-art" aria-hidden="true"><div className="dash-orbit orbit-one" /><div className="dash-orbit orbit-two" /><div className="dash-orbit orbit-three" /><div className="dash-chip"><Cpu size={82} strokeWidth={1} /></div></div>
        <div className="dash-hero-mark"><Gauge size={15} /> AI ROBOTICS LAB</div>
      </section>
      {!summary && pending && <div className="dash-metrics" role="status" aria-label="Đang tải thống kê">{[0,1,2,3].map((i) => <div className="sheet dash-skeleton" key={i} />)}</div>}
      {error && <div className="sheet dash-error" role="alert">Không tải được dữ liệu. <button onClick={() => setRetry((n) => n + 1)}>Thử lại</button></div>}
      {summary && <>
        <Metrics data={summary} />
        <div className="dash-grid dash-grid-main">
          {managed && m ? <ZoneOverview management={m} /> : <PersonalOverview data={summary} />}
          <section className="sheet dash-panel dash-tasks">
            <div className="dash-panel-head"><div><h2>Cần xử lý</h2><p>Những việc đang chờ bạn</p></div><span className="dash-task-count">{tasks(summary).length}</span></div>
            <TaskList items={tasks(summary)} />
            {managed && m && m.zones.some((z) => z.uncounted > 0) && <Link className="dash-count-link" href="/inventory/count"><Boxes size={17} /> Kiểm kê linh kiện chưa rõ số lượng <ArrowUpRight size={15} /></Link>}
          </section>
        </div>
        <div className={managed ? "dash-grid dash-grid-equal" : "dash-grid-single"}>
          <PersonalTickets data={summary} />
          {managed && m && <ActivityList management={m} />}
        </div>
      </>}
      {user.role === "MANAGER" && summary && !managed && <div className="sheet dash-error">Bạn chưa được phân công khu vực quản lý.</div>}
      <section className="dash-shortcuts"><h2>Truy cập nhanh</h2><div>{routes.map(([href, title, Icon]) => <Link className="sheet" key={href} href={href}><span><Icon size={19} /></span><strong>{title}</strong><ArrowUpRight size={15} /></Link>)}</div></section>
      {summary && <p className="dash-updated">Cập nhật: {timeLabel(summary.generatedAt)} (giờ Việt Nam)</p>}
    </main>
  );
}
