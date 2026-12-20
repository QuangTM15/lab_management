"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Info, Users, type LucideIcon } from "lucide-react";
import { useIdentity } from "@/features/account/session";
type NavLink = readonly [string, string, LucideIcon];
export function HeaderLinks({ homeLinks, links, active }: { homeLinks: readonly NavLink[]; links: readonly NavLink[]; active: string }) {
  const user = useIdentity();
  const path = usePathname();
  const items: NavLink[] = [
    ...homeLinks.filter(([href]) => href === "/"),
    ["/about", "Giới thiệu", Info],
    ...(user ? [...links.filter(([href]) => href === "/inventory"), ["/members", "Thành viên", Users] as const] : []),
  ];
  const current = path.startsWith("/admin") ? "/members" : path === "/manager" ? "/inventory" : path === "/inventory" ? "/inventory" : path === "/" && active === "/" ? active : path;
  return <>{items.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}><Icon />{label}</Link>)}</>;
}
