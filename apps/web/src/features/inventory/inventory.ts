export type Part = {
  id: string;
  componentId: string;
  name: string;
  model: string | null;
  category: string;
  art: string | null;
  description: string | null;
  specs: string | null;
  unit: string;
  zone: string;
  zoneName: string;
  available: number | null;
  countedAt: string | null;
  condition: string | null;
  location: string | null;
};

export type Options = {
  zones: { code: string; name: string }[];
  categories: string[];
  conditions: string[];
};
export type Listing = { items: Part[]; total: number; page: number; limit: number };
export const initial = { category: "", status: "", condition: "", sort: "default" };
export type Filters = typeof initial;
export const states = { ready: "Còn hàng", empty: "Hết hàng", unknown: "Chưa kiểm kê" };
export const sorts = {
  default: "Mặc định",
  name: "Tên từ A đến Z",
  quantity: "Số lượng giảm dần",
  location: "Theo khu vực",
};
export function status(item: Part) {
  return item.available === null ? "unknown" : item.available === 0 ? "empty" : "ready";
}
export function zoneName(code: string) {
  return code === "TOOLS" ? "Dụng cụ" : "Khu " + code;
}
export function bin(item: Part) {
  return item.location || "Chưa cập nhật vị trí";
}
export function counted(item: Part) {
  return item.countedAt
    ? new Date(item.countedAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "Chưa kiểm kê";
}

export const api =
  (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "/api" : "http://localhost:3001/api")).replace(/\/+$/, "") + "/inventory";
