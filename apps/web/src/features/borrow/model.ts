import type { Account } from "../account/api";
export type Item = {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  returned: number;
  damaged: number;
  lost: number;
};
export type Ticket = {
  id: string;
  code: string;
  status: string;
  purpose: string;
  dueDate: string;
  requester: { id: string; name: string };
  approver: { id: string; name: string } | null;
  canProcess?: boolean;
  zone: { code: string; name: string };
  items: Item[];
  events: {
    id: string;
    action: string;
    note: string | null;
    createdAt: string;
    actor: { name: string };
  }[];
};
export const labels: Record<string, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Chờ bàn giao",
  BORROWED: "Đang mượn",
  PARTIALLY_RETURNED: "Trả một phần",
  COMPLETED: "Đã trả",
  ISSUE: "Đã xử lý thiếu/hỏng",
  REJECTED: "Từ chối",
  CANCELLED: "Đã hủy",
  CREATE: "Tạo phiếu",
  APPROVE: "Duyệt",
  APPROVE_HANDOVER: "Duyệt và giao đồ",
  HANDOVER: "Bàn giao",
  RETURN: "Nhận trả",
  REJECT: "Từ chối",
  CANCEL: "Hủy",
};
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
export const remaining = (i: Item) =>
  i.quantity - i.returned - i.damaged - i.lost;

export const canManage = (u: Account) =>
  u.role === "ADMIN" || (u.role === "MANAGER" && u.assignments.length > 0);
export const closed = (t: Ticket) =>
  ["COMPLETED", "ISSUE", "REJECTED", "CANCELLED"].includes(t.status);
export const onLoan = (t: Ticket) =>
  ["BORROWED", "PARTIALLY_RETURNED"].includes(t.status);
export const overdue = (t: Ticket) =>
  onLoan(t) && t.dueDate.slice(0, 10) < today();
export const due = (t: Ticket) =>
  t.dueDate.slice(0, 10).split("-").reverse().join("/");
export const loans = "/inventory/borrow";
export const queue = loans + "?tab=manage";
export const names = (t: Ticket) => t.items.map((i) => i.name).join(", ");
