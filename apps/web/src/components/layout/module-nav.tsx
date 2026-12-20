"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIdentity } from "@/features/account/session";
import type { Role } from "@/features/account/api";
type Item = { label: string; href?: string; roles?: Role[] };
const managers: Role[] = ["ADMIN", "MANAGER"];
const modules: Record<"inventory" | "members", Item[]> = {
  inventory: [
    { label: "Tra cứu", href: "/inventory" },
    { label: "Mượn trả của tôi", roles: ["MEMBER"] },
    { label: "Mượn trả", roles: managers },
    { label: "Quản lý kho", roles: managers },
    { label: "Kiểm kê", roles: managers },
    { label: "Lịch sử", roles: managers },
  ],
  members: [
    { label: "Danh bạ thành viên", href: "/members" },
    { label: "Quản lý thành viên", href: "/admin", roles: ["ADMIN"] },
  ],
};
export function ModuleNav({ module, saved = false }: { module: keyof typeof modules; saved?: boolean }) {
  const user = useIdentity();
  const path = usePathname();
  if (!user) return null;
  return (
    <nav className="module-nav" aria-label={module === "inventory" ? "Chức năng kho" : "Chức năng thành viên"}>
      {modules[module].filter(item => !item.roles || item.roles.includes(user.role)).map(item =>
        item.href ? <Link key={item.label} href={item.href} aria-current={path === item.href && !saved ? "page" : undefined}>{item.label}</Link> :
          <button key={item.label} type="button" disabled>{item.label}<small>Sắp ra mắt</small></button>
      )}
    </nav>
  );
}
