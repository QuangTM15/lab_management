"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  LayoutDashboard,
  FileBarChart,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useIdentity, UserLink } from "@/features/account/session";
import { CartProvider } from "@/features/borrow/cart";
import { canManage } from "@/features/borrow/model";
import { WorkItems } from "./work-items";

function ThemeButton() {
  function change() {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie =
      "lab-theme=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
  }
  return (
    <button
      className="square theme-switch"
      aria-label="Đổi giao diện sáng tối"
      onClick={change}
    >
      <Sun />
      <Moon />
    </button>
  );
}
function Brand({ internal = false }: { internal?: boolean }) {
  return (
    <Link
      className="lab-brand"
      aria-label="AI Robotics Lab"
      href={internal ? "/dashboard" : "/"}
    >
      <span className="brand-mark" />
      <span>AI Robotics Lab</span>
    </Link>
  );
}
function Alerts() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="alert-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        className="square"
        ref={trigger}
        aria-label="Việc cần xử lý"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell />
      </button>
      {open && (
        <section className="pop">
          <h2>Việc cần xử lý</h2>
          <WorkItems compact />
        </section>
      )}
    </div>
  );
}
function Navigation({
  compact,
  expand,
  close,
}: {
  compact: boolean;
  expand: () => void;
  close: () => void;
}) {
  const user = useIdentity()!;
  const path = usePathname(),
    params = useSearchParams();
  const manage = canManage(user);
  const groups = [
    {
      label: "Kho linh kiện",
      Icon: Package,
      links: [
        ["Tra cứu", "/inventory"],
        ...(manage
          ? [
              ["Quản lý kho", "/inventory/manage"],
              ["Kiểm kê", "/inventory/count"],
              ["Nhập Excel", "/inventory/data"],
              ...(user.role === "ADMIN" ? [["Google Sheets", "/inventory/sheets"]] : []),
            ]
          : []),
      ],
    },
    {
      label: "Mượn trả",
      Icon: ArrowLeftRight,
      links: [
        ["Phiếu của tôi", "/inventory/borrow"],
        ...(manage ? [["Quản lý phiếu", "/inventory/borrow?tab=manage"]] : []),
      ],
    },
    {
      label: "Thành viên",
      Icon: Users,
      links: [
        ["Danh bạ", "/members"],
        ...(user.role === "ADMIN" ? [["Quản lý tài khoản", "/admin"]] : []),
      ],
    },
  ];
  const current =
    path === "/inventory/borrow" && params.get("tab") === "manage" && manage
      ? path + "?tab=manage"
      : path;
  const [expanded, setExpanded] = useState(
    groups.find((g) => g.links.some(([, url]) => url === current))?.label,
  );
  return (
    <>
      <div className="rail-head">
        <Brand internal />
        <button
          onClick={close}
          className="square mobile"
          aria-label="Đóng menu"
        >
          <X />
        </button>
      </div>
      <nav className="rail-nav" aria-label="Điều hướng chính">
        <Link
          title="Tổng quan"
          href="/dashboard"
          onClick={close}
          aria-current={path === "/dashboard" ? "page" : undefined}
        >
          <LayoutDashboard />
          <span>Tổng quan</span>
        </Link>
        {groups.map(({ label, Icon, links }) => {
          const active = links.some(([, url]) => url === current);
          const open = expanded === label;
          if (links.length === 1)
            return (
              <Link
                key={label}
                title={label}
                onClick={close}
                aria-current={active ? "page" : undefined}
                href={links[0][1]}
              >
                <Icon />
                <span>{label}</span>
              </Link>
            );
          return (
            <div key={label}>
              <button
                title={label}
                aria-label={label}
                aria-expanded={!compact && open}
                data-active={active}
                onClick={() => {
                  expand();
                  setExpanded(!compact && open ? undefined : label);
                }}
              >
                <Icon />
                <span>{label}</span>
                <ChevronDown />
              </button>
              {open && !compact && (
                <div className="rail-links">
                  {links.map(([text, url]) => (
                    <Link
                      key={url}
                      href={url}
                      aria-current={current === url ? "page" : undefined}
                      onClick={close}
                    >
                      {text}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {user.role === "ADMIN" && <Link title="Báo cáo hệ thống" href="/reports" onClick={close} aria-current={path === "/reports" ? "page" : undefined}><FileBarChart /><span>Báo cáo hệ thống</span></Link>}
      </nav>
    </>
  );
}
function Internal({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("lab.sidebar.compact") === "1";
    } catch {
      return false;
    }
  });
  function updateCompact(value: boolean) {
    setCompact(value);
    try {
      localStorage.setItem("lab.sidebar.compact", value ? "1" : "0");
    } catch {
      /* Storage may be disabled. */
    }
  }
  const mobile = useRef<HTMLDialogElement>(null);
  const path = usePathname(),
    params = useSearchParams();
  const route = path + "?" + params.toString();
  const close = () => mobile.current?.close();
  useEffect(() => {
    close();
  }, [route]);
  const title = path === "/reports" ? "Báo cáo hệ thống" : path.startsWith("/inventory/borrow")
    ? "Mượn trả"
    : path.startsWith("/inventory")
      ? "Kho linh kiện"
      : path === "/profile"
        ? "Tài khoản"
        : path === "/dashboard"
          ? "Tổng quan"
          : "Thành viên";
  return (
    <div className={"shell" + (compact ? " compact" : "")}>
      <aside className="rail">
        <Navigation
          key={route}
          compact={compact}
          expand={() => updateCompact(false)}
          close={close}
        />
        <button
          type="button"
          className="rail-toggle"
          title={compact ? "Mở rộng sidebar" : "Thu gọn sidebar"}
          aria-label={compact ? "Mở rộng sidebar" : "Thu gọn sidebar"}
          aria-expanded={!compact}
          onClick={() => updateCompact(!compact)}
        >
          {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          <span>Thu gọn</span>
        </button>
        <div className="rail-user">
          <UserLink />
        </div>
      </aside>
      <dialog
        ref={mobile}
        className="rail drawer"
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === mobile.current) close();
        }}
      >
        <div>
          <Navigation
            key={route}
            compact={false}
            expand={() => {}}
            close={close}
          />
          <div className="rail-user">
            <UserLink />
          </div>
        </div>
      </dialog>
      <div className="desk">
        <header className="desk-bar">
          <button
            className="square mobile"
            aria-label="Mở menu"
            onClick={() => mobile.current?.showModal()}
          >
            <Menu />
          </button>
          <span>{title}</span>
          <div className="bar-actions">
            <Alerts key={route} />
            <ThemeButton />
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
export default function Workspace({ children }: { children: ReactNode }) {
  const user = useIdentity(),
    path = usePathname();
  if (/^\/(dashboard|inventory|admin|members|manager|profile|reports)(\/|$)/.test(path))
    return user ? (
      <Internal
        key={
          user.sessionId +
          user.role +
          user.assignments.map((a) => a.zone.code).join()
        }
      >
        <CartProvider>{children}</CartProvider>
      </Internal>
    ) : (
      children
    );
  return (
    <>
      <header className="public-bar">
        <Brand />
        <div className="bar-actions">
          <ThemeButton />
          {user ? (
            path !== "/" ? (
              <Link className="btn strong" href="/dashboard">
                Tổng quan
              </Link>
            ) : null
          ) : path !== "/login" && path !== "/" ? (
            <Link href="/login" className="btn">
              Đăng nhập
            </Link>
          ) : null}
        </div>
      </header>
      {children}
    </>
  );
}
