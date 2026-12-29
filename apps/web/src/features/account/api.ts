export const root = (
  process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "/api" : "http://localhost:3001/api")
).replace(/\/+$/, "");
export async function call<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(root + path, {
    cache: "no-store",
    credentials: "include",
    signal: AbortSignal.timeout(
      path === "/auth/resend" || path === "/accounts/manage" ? 60000 : 15000,
    ),
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Lab-Request": "1" },
          body: JSON.stringify(body),
        }),
  });
  if (!r.ok) {
    if (
      r.status === 401 &&
      path !== "/auth/login" &&
      path !== "/auth/resend" &&
      path !== "/auth/verify" &&
      path !== "/auth/me"
    )
      window.location.replace("/login");
    const error = await r.json().catch(() => null);
    throw new Error(
      r.status >= 500
        ? "Dịch vụ tạm thời gián đoạn. Hãy thử lại."
        : error?.message === "Forbidden resource"
          ? "Bạn không có quyền thực hiện thao tác này."
          : error?.message || "Không thể xử lý yêu cầu.",
    );
  }
  return r.json();
}
export const message = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError)
    ? e.message
    : "Không kết nối được với máy chủ.";
export const roles = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  MEMBER: "Thành viên",
};
export type Role = keyof typeof roles;
export type Person = {
  id: string;
  name: string;
  role: Role;
  major: string | null;
  memberType?: "STUDENT" | "TEACHER" | null;
  skills: string | null;
  cohort: string | null;
  bio: string | null;
  interests: string | null;
  website: string | null;
  avatar: string | null;
};
export type MemberProfile = Person & {
  studentId: string | null;
  email: string | null;
  phone: string | null;
};
export type Account = Person & {
  username: string;
  studentId: string | null;
  email: string;
  phone: string | null;
  sharePhone: boolean;
  shareEmail: boolean;
  shareStudentId: boolean;
  assignments: { zone: { code: string } }[];
  sessionId: string;
};
export type Session = {
  id: string;
  userId: string;
  ip: string;
  agent: string;
  createdAt: string;
};
export const date = (s: string) => new Date(s).toLocaleString("vi-VN");
