"use client";
import {
  useState,
  useEffect,
  useContext,
  createContext,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronUp, House, UserCircle, Bookmark, LogOut } from "lucide-react";
import { call, message, roles, type Account } from "./api";
const Identity = createContext<Account | null | undefined>(undefined);
export const useIdentity = () => useContext(Identity);
export function Provider({
  children,
  signed,
}: {
  children: ReactNode;
  signed: boolean;
}) {
  const [user, setUser] = useState<Account | null | undefined>(
    signed ? undefined : null,
  );
  const path = usePathname();
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      try {
        const me = await call<Account>("/auth/me");
        if (alive) setUser(me);
      } catch {
        if (alive) setUser(null);
      }
    };
    if (signed) {
      void sync();
      const timer = setInterval(sync, 60000);
      window.addEventListener("focus", sync);
      return () => {
        alive = false;
        clearInterval(timer);
        window.removeEventListener("focus", sync);
      };
    }
  }, [signed, path]);
  return <Identity.Provider value={user}>{children}</Identity.Provider>;
}
export function Gate({
  children,
  admin = false,
}: {
  children: ReactNode;
  admin?: boolean;
}) {
  const user = useIdentity();
  const path = usePathname();
  useEffect(() => {
    if (user === null)
      window.location.replace(
        "/login?next=" + encodeURIComponent(path + window.location.search),
      );
  }, [user, path]);
  if (!user)
    return <main className="frame">Đang kiểm tra phiên đăng nhập…</main>;
  if (admin && user.role !== "ADMIN")
    return (
      <main className="frame">
        Chỉ Admin được truy cập. <Link href="/">Về trang chủ</Link>
      </main>
    );
  return (
    <Identity.Provider key={user.sessionId} value={user}>
      {children}
    </Identity.Provider>
  );
}
export function UserLink() {
  const user = useIdentity();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  if (!user)
    return (
      <Link href="/login" className="account-link">
        Đăng nhập
      </Link>
    );
  return (
    <div
      className="user-menu"
      key={path}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="user-menu-trigger"
        aria-label="Menu tài khoản"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <b className="monogram">
          {user.name
            .trim()
            .split(/\s+/)
            .slice(-2)
            .map((w) => w[0])
            .join("")
            .toUpperCase()}
        </b>
        <span>
          {user.name}
          <small>{roles[user.role]}</small>
        </span>
        <ChevronUp size={14} />
      </button>
      {open && (
        <div className="user-menu-popover">
          <div className="user-menu-heading">
            <strong>{user.name}</strong>
            <small>{roles[user.role]}</small>
          </div>
          <Link href="/profile" onClick={() => setOpen(false)}>
            <UserCircle size={17} /> Hồ sơ cá nhân
          </Link>
          <Link href="/inventory?view=saved" onClick={() => setOpen(false)}>
            <Bookmark size={17} /> Đã lưu
          </Link>
          <Link href="/" onClick={() => setOpen(false)}>
            <House size={17} /> Trang chủ
          </Link>
          <button
            type="button"
            onClick={async () => {
              try {
                await call("/auth/logout", {});
                try {
                  sessionStorage.removeItem("lab.cart." + user.sessionId);
                } catch {
                  /* Storage may be disabled. */
                }
                window.location.replace("/");
              } catch (e) {
                window.alert(message(e));
              }
            }}
          >
            <LogOut size={17} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
