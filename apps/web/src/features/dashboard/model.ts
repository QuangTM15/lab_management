import type { Role } from "@/features/account/api";
import { root } from "@/features/account/api";
import { useRequest } from "@/hooks/use-request";
import { loans, queue } from "@/features/borrow/model";
import { CalendarDays, ClipboardList, Clock3, PackageCheck, PackageOpen, Users, type LucideIcon } from "lucide-react";

type Counts = {
  pending: number;
  approved: number;
  borrowed: number;
  completed: number;
  open: number;
  overdue: number;
};
export type DashboardData = {
  role: Role;
  date: string;
  generatedAt: string;
  personal: Counts & {
    dueToday: number;
    dueTomorrow: number;
    tickets: {
      id: string;
      code: string;
      status: string;
      dueDate: string;
      zone: { code: string; name: string };
      items: { name: string }[];
      _count: { items: number };
    }[];
  };
  management: (Counts & {
    components: number;
    pendingReview: number;
    myHandover: number;
    myOverdue: number;
    myDueToday: number;
    members: number | null;
    pendingMembers: number | null;
    zones: { code: string; name: string; stock: number; unavailable: number; uncounted: number }[];
    activity: {
      id: string;
      action: string;
      createdAt: string;
      actor: { name: string };
      request: { id: string; code: string; zone: { code: string } };
    }[];
  }) | null;
};
export const useDashboard = (retry: number) => useRequest<DashboardData>(root + "/dashboard", retry, 0);
export type Task = { title: string; href: string; count: number; icon: LucideIcon; tone: "red" | "amber" | "green" | "blue" };
export function tasks(data: DashboardData): Task[] {
  const p = data.personal, m = data.management;
  const all: Task[] = [
    { title: "Phiếu của bạn đã quá hạn", href: loans + "?status=OVERDUE", count: p.overdue, icon: Clock3, tone: "red" },
    { title: "Phiếu bạn duyệt đã quá hạn", href: queue + "&status=OVERDUE&mine=1", count: m?.myOverdue ?? 0, icon: Clock3, tone: "red" },
    { title: "Bạn cần trả hôm nay", href: loans + "?status=TODAY", count: p.dueToday, icon: CalendarDays, tone: "amber" },
    { title: "Phiếu bạn duyệt đến hạn hôm nay", href: queue + "&status=TODAY&mine=1", count: m?.myDueToday ?? 0, icon: CalendarDays, tone: "amber" },
    { title: "Phiếu mượn chờ duyệt", href: queue + "&status=PENDING&review=1", count: m?.pendingReview ?? 0, icon: ClipboardList, tone: "amber" },
    { title: "Tài khoản chờ duyệt", href: "/admin?state=PENDING", count: m?.pendingMembers ?? 0, icon: Users, tone: "blue" },
    { title: "Chờ bạn bàn giao", href: queue + "&status=APPROVED&mine=1", count: m?.myHandover ?? 0, icon: PackageOpen, tone: "green" },
    { title: "Phiếu của bạn chờ bàn giao", href: loans + "?status=APPROVED", count: p.approved, icon: PackageCheck, tone: "green" },
  ];
  return all.filter((task) => task.count > 0);
}
