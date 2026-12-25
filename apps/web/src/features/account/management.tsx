"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Data } from "./shared";
import { type Account, type Role, date, roles, call, message } from "./api";
import { Password } from "./forms";
import { Dialog } from "../inventory/inventory-dialogs";

const states = {
  PENDING: "Chờ phê duyệt",
  UNVERIFIED: "Chưa xác minh",
  ACTIVE: "Đang hoạt động",
  BLOCKED: "Đã khóa",
  REJECTED: "Đã từ chối",
};
const actions = {
  APPROVE: "Phê duyệt",
  REJECT: "Từ chối",
  RESTORE: "Khôi phục",
  BLOCK: "Khóa tài khoản",
  DISABLE_SELF: "Tự vô hiệu hóa",
  DELETE: "Xóa tài khoản",
  ROLE: "Phân quyền",
  UNLOCK: "Bỏ khóa đăng nhập",
};
type Action = keyof typeof actions;
type User = Account & {
  state: keyof typeof states;
  lockedUntil: string | null;
};
type Directory = { users: User[]; zones: { code: string; name: string }[] };
function Manage({
  u,
  self,
  zones,
  close,
}: {
  u: User;
  self: boolean;
  zones: Directory["zones"];
  close: () => void;
}) {
  const [role, setRole] = useState<Role>(u.role);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const list: Action[] = [];
  const [now] = useState(Date.now);
  const locked = u.lockedUntil && Date.parse(u.lockedUntil) > now;
  if (locked) list.push("UNLOCK");
  if (u.state === "PENDING") list.push("APPROVE", "REJECT");
  if (u.state === "REJECTED" || u.state === "BLOCKED") list.push("RESTORE");
  if (u.state === "ACTIVE" && (u.role !== "ADMIN" || self))
    list.push("ROLE", self ? "DISABLE_SELF" : "BLOCK");
  if (self || u.role !== "ADMIN") list.push("DELETE");
  return (
    <Dialog title={u.name} onClose={close}>
      <div className="account">
        <p>
          @{u.username} · {u.email}
        </p>
        <p>{[u.studentId, u.phone, u.major].filter(Boolean).join(" · ")}</p>
        <p>
          {states[u.state]} · {roles[u.role]}
        </p>
        {u.state === "UNVERIFIED" && (
          <p>
            Thành viên cần xác minh email trước khi được phê duyệt. Hướng dẫn họ
            sử dụng mục Gửi lại thư xác minh trên trang đăng nhập.
          </p>
        )}
        {locked && <p>Khóa đăng nhập đến {date(u.lockedUntil!)}</p>}
        {self && (
          <p className="feedback">
            Chỉ bàn giao sau khi một Admin khác đã đăng nhập với quyền Admin.
            Bạn sẽ bị đăng xuất khi thay đổi quyền.
          </p>
        )}
        {!action ? (
          <div className="action-list">
            {list.map((a) => (
              <button
                key={a}
                className={a === "APPROVE" ? "btn strong" : "btn"}
                onClick={() => setAction(a)}
              >
                {a === "ROLE" && self ? "Tự hạ quyền" : actions[a]}
              </button>
            ))}
            {!list.length && <p>Không thể chỉnh sửa Admin khác.</p>}
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              const data = new FormData(e.currentTarget);
              try {
                const result = await call<{ notification?: "SENT" | "FAILED" }>(
                  "/accounts/manage",
                  {
                    id: u.id,
                    action,
                    ...(action === "ROLE"
                      ? { role, zones: data.getAll("zones") }
                      : {}),
                    password: data.get("password") || undefined,
                  },
                );
                if (result.notification === "FAILED")
                  window.alert(
                    "Trạng thái tài khoản đã được cập nhật, nhưng không gửi được email thông báo. Hãy liên hệ thành viên trực tiếp.",
                  );
                if (self && action !== "UNLOCK")
                  window.location.replace("/login");
                else window.location.reload();
              } catch (err) {
                setError(message(err));
                setBusy(false);
              }
            }}
          >
            <strong>
              {actions[action]} · {u.name}
            </strong>
            {action === "ROLE" && (
              <>
                <label>
                  Vai trò
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                    required
                  >
                    {self && (
                      <option value="ADMIN" disabled>
                        Chọn vai trò mới
                      </option>
                    )}
                    {Object.entries(roles)
                      .filter(([k]) => !self || k !== "ADMIN")
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
                {role === "MANAGER" && (
                  <fieldset>
                    <legend>Khu phụ trách</legend>
                    {zones.map((z) => (
                      <label className="check" key={z.code}>
                        <input
                          type="checkbox"
                          name="zones"
                          value={z.code}
                          defaultChecked={u.assignments.some(
                            (a) => a.zone.code === z.code,
                          )}
                        />
                        {z.code} · {z.name}
                      </label>
                    ))}
                  </fieldset>
                )}
                {role === "ADMIN" && !self && (
                  <p role="alert">
                    Tài khoản này sẽ có quyền quản trị ngang bạn. Bạn không thể
                    hạ quyền hoặc xóa Admin khác.
                  </p>
                )}
              </>
            )}
            {action === "DELETE" && (
              <p role="alert">
                Tài khoản sẽ bị xóa mềm và mất quyền truy cập. Lịch sử được giữ
                lại. Giao diện không hỗ trợ khôi phục sau khi xóa.
              </p>
            )}
            {action === "DISABLE_SELF" && (
              <p role="alert">
                Bạn sẽ mất quyền Admin. Một Admin khác có thể mở lại tài khoản ở
                vai trò thành viên.
              </p>
            )}
            {(self || action === "DELETE" || action === "ROLE") && (
              <Password name="password" label="Mật khẩu của bạn" />
            )}
            {error && <p role="alert">{error}</p>}
            <div className="action-list">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setAction(null);
                  setError("");
                }}
              >
                Quay lại
              </button>
              <button
                className="btn strong"
                disabled={
                  busy || (self && action === "ROLE" && role === "ADMIN")
                }
              >
                Xác nhận
              </button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}
export function AdminPanel({ user }: { user: Account }) {
  const state = useSearchParams().get("state") ?? "";
  const initial = Object.hasOwn(states, state) ? state : "";
  return <DirectoryPanel key={initial} initial={initial} user={user} />;
}
function DirectoryPanel({ user, initial }: { user: Account; initial: string }) {
  const [now] = useState(Date.now);
  const [q, setQ] = useState("");
  const [state, setState] = useState(initial);
  const [selected, setSelected] = useState<User | null>(null);
  return (
    <section>
      <h1>Quản lý tài khoản</h1>
      <Data<Directory> path="admin">
        {({ users, zones }) => {
          const rows = users.filter(
            (u) =>
              (!state || state === u.state) &&
              [u.name, u.studentId, u.email, u.username]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
          );
          return (
            <>
              <div className="metrics">
                {[
                  ["Tất cả tài khoản", ""],
                  ["Chưa xác minh", "UNVERIFIED"],
                  ["Chờ duyệt", "PENDING"],
                  ["Đang hoạt động", "ACTIVE"],
                  ["Đã khóa", "BLOCKED"],
                  ["Đã từ chối", "REJECTED"],
                ].map(([text, key]) => (
                  <button
                    key={key}
                    aria-pressed={state === key}
                    onClick={() => setState(key)}
                  >
                    <b>{users.filter((u) => !key || u.state === key).length}</b>
                    {text}
                  </button>
                ))}
              </div>
              <div className="admin-search">
                <input
                  aria-label="Tìm tài khoản"
                  type="search"
                  placeholder="Tìm tên, email, mã sinh viên"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {!rows.length && <p>Không có tài khoản phù hợp.</p>}
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Thành viên</th>
                      <th>Vai trò</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="person">
                            <b className="monogram">
                              {u.name
                                .trim()
                                .split(/\s+/)
                                .slice(-2)
                                .map((w) => w[0])
                                .join("")}
                            </b>
                            <div>
                              <strong>
                                {u.name}
                                {user.id === u.id ? " (Bạn)" : ""}
                              </strong>
                              <p>{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td>{roles[u.role]}</td>
                        <td>
                          <span className="state-pill" data-state={u.state}>
                            {states[u.state]}
                          </span>
                          {u.lockedUntil && Date.parse(u.lockedUntil) > now && (
                            <p>Tạm khóa</p>
                          )}
                        </td>
                        <td>
                          <button
                            className="btn"
                            onClick={() => setSelected(u)}
                          >
                            Quản lý
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="admin-count">
                Hiển thị {rows.length} / {users.length} tài khoản
              </p>
              {selected && (
                <Manage
                  u={selected}
                  self={selected.id === user.id}
                  zones={zones}
                  close={() => setSelected(null)}
                />
              )}
            </>
          );
        }}
      </Data>
    </section>
  );
}
