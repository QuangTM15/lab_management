"use client";
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Sun, Moon, CircleHelp, Bookmark, Boxes, House, Orbit, Layers } from "lucide-react";
import { Dialog, Help } from "@/features/inventory/inventory-dialogs";
const homeLinks = [
  ["/", "Trang chủ", House],
  ["/#nghien-cuu", "Nghiên cứu", Orbit],
  ["/#tai-nguyen", "Tài nguyên", Layers],
] as const;
const links = [
  ["/", "Trang chủ", House],
  ["/inventory", "Kho linh kiện", Boxes],
  ["/inventory?view=saved", "Đã lưu", Bookmark],
] as const;
export default function Header({ initialDark }: { initialDark: boolean }) {
  const [dark, setDark] = useState(initialDark);
  const [help, setHelp] = useState(false);
  const path = usePathname();
  const saved = useSearchParams().get("view") === "saved";
  const active = path === "/inventory" && saved ? links[2][0] : path;
  function toggle() {
    const value = dark ? "light" : "dark";
    document.documentElement.dataset.theme = value;
    document.cookie = "lab-theme=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax";
    setDark(!dark);
  }
  return (
    <>
      <header className="top">
        <div className="frame header-inner">
          <Link href="/" className="brand">
            <span className="brand-mark" />
            AI Robotics Lab
          </Link>
          <nav aria-label="Điều hướng">
            {(path === "/" ? homeLinks : links).map(([href, label, Icon]) => (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
                <Icon />
                {label}
              </Link>
            ))}
          </nav>
          <div className="utility">
            {path === "/inventory" && (
              <button className="help" aria-label="Hướng dẫn tra cứu" onClick={() => setHelp(true)}>
                <CircleHelp />
                <span>Hướng dẫn</span>
              </button>
            )}
            <button
              className="icon mode"
              onClick={toggle}
              aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      {help && (
        <Dialog title="Hướng dẫn tra cứu" onClose={() => setHelp(false)}>
          <Help />
        </Dialog>
      )}
    </>
  );
}
