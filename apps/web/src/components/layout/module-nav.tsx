"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIdentity } from "@/features/account/session";
import type { Role } from "@/features/account/api";
import { useRequest } from "@/hooks/use-request";
import { api } from "@/features/inventory/inventory";

type Item = {
  label: string;
  href?: string;
  roles?: Role[];
  requiresZoneAccess?: boolean;
};

type InventoryPermissions = {
  role: Role;
  canManageInventory: boolean;
  manageableZones: {
    id: string;
    code: string;
    name: string;
  }[];
};

const managers: Role[] = ["ADMIN", "MANAGER"];

const modules: Record<
  "inventory" | "members",
  Item[]
> = {
  inventory: [
    {
      label: "Tra cứu",
      href: "/inventory",
    },
    {
      label: "Mượn trả",
    },
    {
      label: "Quản lý kho",
      href: "/inventory/manage",
      roles: managers,
      requiresZoneAccess: true,
    },
    {
      label: "Kiểm kê",
      roles: managers,
      requiresZoneAccess: true,
    },
    {
      label: "Lịch sử",
      roles: managers,
      requiresZoneAccess: true,
    },
  ],
  members: [
    {
      label: "Danh bạ thành viên",
      href: "/members",
    },
    {
      label: "Quản lý thành viên",
      href: "/admin",
      roles: ["ADMIN"],
    },
  ],
};

export function ModuleNav({
  module,
  saved = false,
  zone = "",
}: {
  module: keyof typeof modules;
  saved?: boolean;
  zone?: string;
}) {
  const user = useIdentity();
  const path = usePathname();

  const permissions =
    useRequest<InventoryPermissions>(
      module === "inventory" && user
        ? api + "/permissions"
        : "",
      0,
      0,
    );

  if (!user) return null;

  const access = permissions.data;

  const canManageZone =
    !permissions.pending &&
    !permissions.error &&
    access?.role === user.role &&
    access.canManageInventory &&
    access.manageableZones.length > 0 &&
    (
      !zone ||
      access.manageableZones.some(
        (z) => z.code === zone,
      )
    );

  const items = modules[module].filter((item) => {
    if (
      item.roles &&
      !item.roles.includes(user.role)
    ) {
      return false;
    }

    if (
      item.requiresZoneAccess &&
      !canManageZone
    ) {
      return false;
    }

    return true;
  });

  return (
    <nav
      className="module-nav"
      aria-label={
        module === "inventory"
          ? "Chức năng kho"
          : "Chức năng thành viên"
      }
    >
      {items.map((item) => {
        if (!item.href) {
          return (
            <button
              key={item.label}
              type="button"
              disabled
            >
              {item.label}
              <small>Sắp ra mắt</small>
            </button>
          );
        }

        const href =
          module === "inventory" && zone
            ? `${item.href}?zone=${encodeURIComponent(zone)}`
            : item.href;

        return (
          <Link
            key={item.label}
            href={href}
            aria-current={
              path === item.href && !saved
                ? "page"
                : undefined
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}