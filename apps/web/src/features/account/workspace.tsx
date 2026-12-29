"use client";
import Link from "next/link";
import { useState } from "react";
import { Bot, Cpu, Orbit, Code, Settings, Sparkles } from "lucide-react";

import { useIdentity } from "./session";
import { type Account, type Person, call, message, roles } from "./api";
import { Password, payload } from "./forms";
import { MemberFields, majorLabel } from "./member-fields";
import { AdminPanel } from "./management";
import { Data, run } from "./shared";
const avatars = {
  bot: Bot,
  chip: Cpu,
  orbit: Orbit,
  code: Code,
  gear: Settings,
  spark: Sparkles,
};
export function Avatar({ user }: { user: Person }) {
  const Icon = avatars[user.avatar as keyof typeof avatars] || Bot;
  return (
    <span className="avatar">
      <Icon size={25} />
    </span>
  );
}
function Profile({ user: u }: { user: Account }) {
  const [error, setError] = useState("");
  const [icon, setIcon] = useState(u.avatar || "bot");
  return (
    <>
      <section>
        <h1>Hồ sơ cá nhân</h1>
        <div className="identity-line">
          <Avatar user={{ ...u, avatar: icon }} />
          <div>
            <strong>
              {u.name} · {roles[u.role]}
            </strong>
            <p>
              @{u.username} · {u.email} {u.studentId && "· " + u.studentId}
            </p>
          </div>
        </div>
        <p>
          Họ tên và các mục giới thiệu hiển thị trong danh bạ nội bộ. Email,
          điện thoại và mã sinh viên chỉ dành cho bạn và Admin.
        </p>
        <form
          onSubmit={async (e) => {
            try {
              const data = payload(e);
              await call("/accounts/profile", data);
              window.location.reload();
            } catch (err) {
              setError(message(err));
            }
          }}
        >
          <div className="pairs">
            <label>
              Họ tên *
              <input
                name="name"
                defaultValue={u.name}
                required
                minLength={2}
                maxLength={90}
              />
            </label>
            <label>
              Số điện thoại
              <input
                name="phone"
                type="tel"
                defaultValue={u.phone || ""}
                pattern="\+?[0-9]{9,15}"
              />
            </label>
            <label>
              Biểu tượng đại diện
              <select
                name="avatar"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
              >
                {Object.keys(avatars).map((k, i) => (
                  <option key={k} value={k}>
                    {
                      [
                        "Robot",
                        "Vi mạch",
                        "Quỹ đạo",
                        "Lập trình",
                        "Bánh răng",
                        "Ngôi sao",
                      ][i]
                    }
                  </option>
                ))}
              </select>
            </label>
            <MemberFields fixedType initialType={u.memberType} initialMajor={u.major} initialCohort={u.cohort} />
            {(
              [
                ["skills", "Kỹ năng"],
                ["interests", "Sở thích chuyên môn"],
                ["website", "Liên kết cá nhân (HTTPS)"],
              ] as const
            ).map(([k, t]) => (
              <label key={k}>
                {t}
                <input
                  name={k}
                  defaultValue={u[k] || ""}
                  maxLength={k === "website" ? 240 : 120}
                  type={k === "website" ? "url" : "text"}
                />
              </label>
            ))}
          </div>
          <label>
            Giới thiệu
            <textarea name="bio" maxLength={400} defaultValue={u.bio || ""} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn strong">Lưu hồ sơ</button>
        </form>
      </section>
      <section>
        <h2>Đăng xuất khỏi các thiết bị</h2>
        <p>Đăng xuất tất cả phiên nếu bạn đã đăng nhập trên máy khác.</p>
        <button
          className="btn"
          onClick={() => run("/accounts/revoke", { userId: u.id }, "/login")}
        >
          Đăng xuất tất cả
        </button>
      </section>
      <section>
        <details>
          <summary>Đổi mật khẩu</summary>
          <form
            onSubmit={(e) => {
              try {
                void run("/auth/password", payload(e), "/login?updated=1");
              } catch (err) {
                window.alert(message(err));
              }
            }}
          >
            <Password name="current" label="Mật khẩu hiện tại" />
            <Password name="password" label="Mật khẩu mới" rules />
            <Password name="confirm" label="Nhập lại mật khẩu" />
            <button className="btn strong">Đổi mật khẩu và đăng xuất</button>
          </form>
        </details>
      </section>
    </>
  );
}
function Members() {
  const [q, set] = useState("");
  const [major, setMajor] = useState("");
  const [type, setType] = useState("");
  const [cohort, setCohort] = useState("");
  return (
    <section>
      <h1>Danh bạ thành viên</h1>
      <input
        type="search"
        aria-label="Tìm thành viên"
        placeholder="Tìm tên hoặc chuyên ngành"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Data<Person[]> path="members">
        {(people) => {
          const rows = people.filter(
            (p) =>
              (!major || p.major === major) &&
              (!type || p.memberType === type) &&
              (!cohort || p.cohort === cohort) &&
              [p.name, p.major, p.skills]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
          );
          return (
            <>
              <div className="directory-filter">
                <select
                  aria-label="Chuyên ngành"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                >
                  <option value="">Tất cả chuyên ngành</option>
                  {Array.from(
                    new Set(people.map((p) => p.major).filter(Boolean)),
                  ).map((m) => (
                    <option key={m} value={m!}>
                      {majorLabel(m)}
                    </option>
                  ))}
                </select>
                <select aria-label="Đối tượng" value={type} onChange={e => setType(e.target.value)}>
                  <option value="">Tất cả đối tượng</option>
                  <option value="STUDENT">Sinh viên</option>
                  <option value="TEACHER">Giảng viên</option>
                </select>
                <select aria-label="Khóa" value={cohort} onChange={e => setCohort(e.target.value)}>
                  <option value="">Tất cả khóa</option>
                  {Array.from(new Set(people.map(p => p.cohort).filter((c): c is string => !!c))).sort().map(c => <option key={c}>{c}</option>)}
                </select>
                <p>{rows.length} thành viên</p>
              </div>
              <div className="member-grid">
                {rows.map((p) => (
                  <article className="member-card" key={p.id}>
                    <Avatar user={p} />
                    <strong>{p.name}</strong>
                    <small>{roles[p.role]}</small>
                    <p>{[p.memberType === "TEACHER" ? "Giảng viên" : p.memberType === "STUDENT" ? "Sinh viên" : null, majorLabel(p.major), p.cohort].filter(Boolean).join(" · ")}</p>
                    {p.skills && <p>{p.skills}</p>}
                    <details>
                      <summary>Xem hồ sơ</summary>
                      <p>{p.bio}</p>
                      {p.interests && <p>{p.interests}</p>}
                      {p.website && (
                        <a
                          href={p.website}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Trang cá nhân
                        </a>
                      )}
                    </details>
                  </article>
                ))}
              </div>
              {!rows.length && <p>Không tìm thấy thành viên.</p>}
            </>
          );
        }}
      </Data>
    </section>
  );
}
function Manager({ user }: { user: Account }) {
  if (user.role === "MEMBER")
    return <section>Chỉ dành cho người quản lý.</section>;
  return (
    <section>
      <h2>Khu vực phụ trách</h2>
      <p>Phân công hiện tại của bạn</p>
      <Data<{ code: string; name: string }[]> path="managed-zones">
        {(list) => {
          return list.length ? (
            list.map((z) => (
              <Link
                key={z.code}
                className="account-row"
                href={"/inventory?zone=" + z.code}
              >
                {z.code} · {z.name} →
              </Link>
            ))
          ) : (
            <p>Chưa có khu vực được phân công.</p>
          );
        }}
      </Data>
    </section>
  );
}
export function Workspace({ screen }: { screen: string }) {
  const user = useIdentity();
  if (!user) return null;
  const admin = user.role === "ADMIN";
  return (
    <main className={`frame workspace account workspace-${screen}`}>
      <div className="panels">
        {screen === "profile" ? (
          <Profile user={user} />
        ) : screen === "members" ? (
          <Members />
        ) : screen === "manager" ? (
          <Manager user={user} />
        ) : screen === "admin" && admin ? (
          <AdminPanel user={user} />
        ) : null}
      </div>
    </main>
  );
}
