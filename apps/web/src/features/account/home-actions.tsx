"use client";
import Link from "next/link";
import { ArrowRight, Boxes, Users, MapPin, ShieldCheck } from "lucide-react";
import { useIdentity } from "./session";

export function HomeActions() {
  const user = useIdentity();
  if (!user) return null;
  const admin = user.role === "ADMIN";
  const manager = user.role === "MANAGER";
  const actions = [
    ...(admin
      ? [
          {
            href: "/admin",
            title: "Quản lý thành viên",
            description: "Duyệt đăng ký, phân quyền và quản lý tài khoản.",
            Icon: ShieldCheck,
          },
        ]
      : []),
    ...(manager
      ? [
          {
            href: "/manager",
            title: "Khu vực phụ trách",
            description: "Xem các khu được phân công quản lý.",
            Icon: MapPin,
          },
        ]
      : []),
    {
      href: "/inventory",
      title: "Kho linh kiện",
      description: "Tra cứu linh kiện, dụng cụ và vị trí lưu trữ.",
      Icon: Boxes,
    },
    {
      href: "/members",
      title: "Danh bạ thành viên",
      description: "Tìm kiếm và kết nối với các thành viên của Lab.",
      Icon: Users,
    },
  ];
  return (
    <section
      id="tai-nguyen"
      className="home-actions"
      aria-labelledby="workspace-title"
    >
      <div className="home-actions-heading">
        <div>
          <h2 id="workspace-title">Xin chào, {user.name}!</h2>
          <p>Không gian làm việc của bạn</p>
        </div>
      </div>
      <div className="home-action-grid">
        {actions.map(({ href, title, description, Icon }) => (
          <Link href={href} className="resource" key={href}>
            <span>
              <Icon />
            </span>
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
            <ArrowRight size={20} />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function PublicResources() {
  const user = useIdentity();
  if (user) return null;
  return (
    <section id="tai-nguyen" aria-labelledby="resources">
      <h2 id="resources">Tài nguyên dành cho thành viên</h2>
      <Link href="/inventory" className="resource">
        <span>
          <Boxes />
        </span>
        <div>
          <h3>Kho linh kiện</h3>
          <p>Tra cứu linh kiện, dụng cụ và vị trí lưu trữ trong Lab.</p>
        </div>
        <ArrowRight size={20} />
      </Link>
    </section>
  );
}
