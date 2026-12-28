"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { call, message } from "./api";
import { titles } from "./titles";
import { majors, majorLabel } from "./member-fields";
type Screen = keyof typeof titles;
export function Password({
  name,
  label,
  rules = false,
}: {
  name: string;
  label: string;
  rules?: boolean;
}) {
  const [show, toggle] = useState(false);
  const [value, set] = useState("");
  const checks = [
    ["8–128 ký tự", value.length >= 8],
    ["Chữ hoa", /[A-Z]/.test(value)],
    ["Chữ thường", /[a-z]/.test(value)],
    ["Số", /[0-9]/.test(value)],
    ["Ký tự đặc biệt", /[\p{P}\p{S}]/u.test(value)],
  ] as const;
  return (
    <div className="pw">
      <label>
        {label} *
        <input
          type={show ? "text" : "password"}
          name={name}
          value={value}
          onChange={(e) => set(e.target.value)}
          autoComplete={
            rules || name === "confirm" ? "new-password" : "current-password"
          }
          required
          maxLength={128}
          minLength={rules ? 8 : 1}
          pattern={
            rules
              ? "(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[\\p{P}\\p{S}]).{8,128}"
              : undefined
          }
        />
      </label>
      <button
        type="button"
        aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        onClick={() => toggle(!show)}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
      {rules && (
        <div className="rules">
          {checks.map(([t, ok]) => (
            <span key={t} className={ok ? "met" : ""}>
              {ok ? "✓ " : "· "}
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
export function payload(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.currentTarget));
  if (data.confirm !== undefined && data.confirm !== data.password)
    throw new Error("Hai mật khẩu chưa khớp.");
  return data;
}
export function AuthForm({ screen }: { screen: Screen }) {
  const [busy, setBusy] = useState(false);
  const [memberType, setMemberType] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const params = useSearchParams();
  const router = useRouter();
  const login = screen === "login",
    register = screen === "register",
    reset = screen === "reset-password",
    verify = screen === "verify-email",
    pending = screen === "pending-approval";
  async function submit(e: FormEvent<HTMLFormElement>) {
    setError("");
    setBusy(true);
    try {
      const body = payload(e);
      if (reset || verify) body.token = window.location.hash.slice(1);
      const path = reset
        ? "reset"
        : verify
          ? "verify"
          : screen === "forgot-password"
            ? "forgot"
            : screen;
      const result = await call<{
        state?: string;
        delivery?: "SENT" | "FAILED";
      }>("/auth/" + path, body);
      if (login) {
        if (result.state === "PENDING") router.push("/pending-approval");
        else if (result.state === "UNVERIFIED") router.push("/resend");
        else {
          const next = params.get("next") || "";
          window.location.assign(
            /^\/(dashboard|inventory(?:\/(?:manage|count|borrow))?|profile|admin|members|manager)(\?.*)?$/.test(
              next,
            )
              ? next
              : "/dashboard",
          );
        }
      } else if (verify) window.location.replace("/pending-approval");
      else if (reset) window.location.replace("/login?updated=1");
      else if (screen === "resend") {
        if (result.delivery === "FAILED") {
          setError(
            "Không gửi được email xác minh. Vui lòng thử lại sau hoặc liên hệ Admin.",
          );
        } else {
          setNotice(
            "Máy chủ email đã tiếp nhận thư xác minh. Kiểm tra hộp thư đến và thư rác.",
          );
        }
      } else
        setNotice(
          screen === "forgot-password"
            ? "Nếu email thuộc tài khoản hợp lệ, hệ thống sẽ thử gửi liên kết đặt lại mật khẩu. Kiểm tra hộp thư đến và thư rác; nếu chưa nhận được, hãy thử lại sau."
            : "Đã tiếp nhận đăng ký. Hãy kiểm tra hộp thư đến và thư rác để xác minh email. Nếu chưa nhận được thư, chọn Gửi lại thư xác minh. Bạn phải xác minh trước khi Admin phê duyệt.",
        );
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="frame auth-shell account">
      <section className="auth-panel">
        <ShieldCheck size={29} />
        <h1>{titles[screen]}</h1>
        {login && (
          <p>
            {params.has("updated")
              ? "Mật khẩu đã được cập nhật. Hãy đăng nhập lại."
              : "Dùng tài khoản đã được Admin phê duyệt."}
          </p>
        )}
        {register && <p>Xác minh email và chờ Admin duyệt để vào Lab.</p>}
        {verify && (
          <p>Nhập mật khẩu bạn đã tạo khi đăng ký để xác nhận email này.</p>
        )}
        {pending && (
          <p>
            Email đã được xác minh. Bạn có thể đăng nhập sau khi Admin phê duyệt
            hồ sơ.
          </p>
        )}
        {screen === "forgot-password" && (
          <p>Liên kết đặt lại mật khẩu có hiệu lực trong 15 phút.</p>
        )}
        {screen === "resend" && (
          <p>Nhập email và mật khẩu lúc đăng ký để gửi lại thư xác minh.</p>
        )}
        {notice ? (
          <p role="status" className="feedback">
            {notice}
          </p>
        ) : (
          !pending && (
            <form onSubmit={submit}>
              {login && (
                <label>
                  Tên đăng nhập hoặc email *
                  <input
                    name="login"
                    autoComplete="username"
                    required
                    maxLength={254}
                  />
                </label>
              )}
              {register && (
                <label>Đối tượng *
                  <select name="memberType" required value={memberType} onChange={e => setMemberType(e.target.value)}>
                    <option value="">Chọn đối tượng</option>
                    <option value="STUDENT">Sinh viên</option>
                    <option value="TEACHER">Giảng viên</option>
                  </select>
                </label>
              )}
              {register && memberType && (
                <div className="pairs">
                  <label>
                    Họ tên *
                    <input
                      name="name"
                      autoComplete="name"
                      minLength={2}
                      maxLength={90}
                      required
                    />
                  </label>
                  <label>
                    Tên đăng nhập *
                    <input
                      name="username"
                      autoComplete="username"
                      placeholder="VD quangtm"
                      required
                      pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{2,31}"
                      title="3–32 ký tự không dấu, bắt đầu bằng chữ hoặc số"
                    />
                  </label>
                  <label>
                    {memberType === "TEACHER" ? "Mã giảng viên *" : memberType === "STUDENT" ? "Mã sinh viên *" : "Mã sinh viên / giảng viên *"}
                    <input
                      name="studentId"
                      minLength={2}
                      maxLength={30}
                      required
                    />
                  </label>
                  <label>
                    Số điện thoại *
                    <input
                      type="tel"
                      name="phone"
                      pattern="\+?[0-9]{9,15}"
                      title="9 đến 15 chữ số"
                      required
                    />
                  </label>
                  {memberType === "STUDENT" && <>
                    <label>Chuyên ngành *
                      <select name="major" required defaultValue="">
                        <option value="">Chọn chuyên ngành</option>
                        {majors.map(m => <option key={m} value={m}>{majorLabel(m)}</option>)}
                      </select>
                    </label>
                    <label>Khóa (không bắt buộc)
                      <input name="cohort" placeholder="VD: 20A" maxLength={3} pattern="[0-9]{2}[A-Z]" onChange={e => { e.target.value = e.target.value.toUpperCase().replace(/\s/g, ""); }} />
                    </label>
                  </>}
                  <label>
                    Email *
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                    />
                  </label>
                </div>
              )}
              {!login && !verify && !register && !reset && (
                <label>
                  Email *<input type="email" name="email" required />
                </label>
              )}
              {(login ||
                verify ||
                (register && memberType) ||
                reset ||
                screen === "resend") && (
                <Password
                  name="password"
                  label={reset ? "Mật khẩu mới" : "Mật khẩu"}
                  rules={register || reset}
                />
              )}
              {((register && memberType) || reset) && (
                <Password name="confirm" label="Nhập lại mật khẩu" />
              )}
              {login && <Link href="/forgot-password">Quên mật khẩu?</Link>}
              {error && <p role="alert">{error}</p>}
              <button className="btn strong" disabled={busy || (register && !memberType)}>
                {busy
                  ? "Đang xử lý…"
                  : screen === "forgot-password"
                    ? "Gửi liên kết"
                    : titles[screen]}
                <ArrowRight size={17} />
              </button>
            </form>
          )
        )}
        <div className="account-links">
          {login ? (
            <>
              <span>Chưa có tài khoản?</span>
              <Link href="/register">Đăng ký</Link>
            </>
          ) : (
            <Link href="/login">Về đăng nhập</Link>
          )}
          {(login || register || verify) && (
            <Link href="/resend">Gửi lại thư xác minh</Link>
          )}
        </div>
      </section>
    </main>
  );
}
