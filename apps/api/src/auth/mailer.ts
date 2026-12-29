import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";
import { origin } from "./access.guard";

export type MailPurpose = "VERIFY" | "RESET" | "APPROVED" | "REJECTED";

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]!,
  );
}

export function mailContent(purpose: MailPurpose, raw?: string) {
  const reset = purpose === "RESET";
  const verification = purpose === "VERIFY" || reset;
  if (verification && !/^[0-9a-f]{64}$/.test(raw ?? ""))
    throw new Error("Invalid email token");
  const subject = {
    VERIFY: "Xác minh địa chỉ email",
    RESET: "Đặt lại mật khẩu",
    APPROVED: "Tài khoản đã được phê duyệt",
    REJECTED: "Thông báo kết quả duyệt tài khoản",
  }[purpose];
  const description = {
    VERIFY:
      "Cảm ơn bạn đã đăng ký tham gia AI Robotics Lab. Xác minh email để gửi hồ sơ đến người quản trị.",
    RESET: "Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản AI Robotics Lab. Nếu tài khoản chưa xác minh, sau khi đổi mật khẩu hãy đăng nhập và yêu cầu gửi lại thư xác minh.",
    APPROVED:
      "Hồ sơ của bạn đã được phê duyệt. Bạn có thể đăng nhập và sử dụng tài nguyên phòng Lab.",
    REJECTED:
      "Hồ sơ của bạn chưa được phê duyệt. Hãy liên hệ người quản trị phòng Lab nếu cần hỗ trợ.",
  }[purpose];
  const url =
    origin() +
    (verification
      ? (reset ? "/reset-password" : "/verify-email") + "#" + raw
      : "/login");
  const label = verification ? subject : "Đăng nhập";
  const note = verification
    ? "Liên kết dùng một lần, hết hạn sau " +
      (reset ? "15 phút." : "24 giờ.") +
      " Nếu không yêu cầu, hãy bỏ qua thư này."
    : "Đây là thông báo tự động từ AI Robotics Lab.";
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin())
    ? "Hệ thống đang chạy trên máy thử nghiệm. Mở liên kết trên máy đang chạy web."
    : "";
  const text = [subject, description, url, note, local]
    .filter(Boolean)
    .join("\n\n");
  const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f0f4f8;color:#203347;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:32px 12px" align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border:1px solid #dce5ed;border-radius:16px;overflow:hidden;text-align:left">
<tr><td style="background:#102a45;padding:24px 30px;color:#fff"><strong style="font-size:21px">AI Robotics Lab</strong><p style="margin:6px 0 0;color:#c9dcec;font-size:13px">Đại học FPT</p></td></tr>
<tr><td style="padding:30px;line-height:1.65"><h1 style="font-size:24px;line-height:1.3;margin:0 0 16px;color:#102a45">${escapeHtml(subject)}</h1><p>${escapeHtml(description)}</p>
<p style="margin:26px 0"><a href="${escapeHtml(url)}" style="background:#087c73;text-decoration:none;color:#fff;font-weight:bold;padding:14px 20px;display:inline-block;border-radius:8px">${escapeHtml(label)}</a></p>
<p style="font-size:13px;color:#54687a">${escapeHtml(note)}</p>${local ? `<p style="font-size:13px;color:#54687a">${escapeHtml(local)}</p>` : ""}
<p style="font-size:12px;overflow-wrap:anywhere;color:#54687a">Nếu nút không mở được, sao chép liên kết sau:<br><a style="color:#087c73" href="${escapeHtml(url)}">${escapeHtml(url)}</a></p></td></tr>
</table></td></tr></table></body></html>`;
  return { subject: subject + " · AI Robotics Lab", text, html };
}

@Injectable()
export class Mailer implements OnModuleDestroy {
  private transport?: Transporter;
  private pending = 0;
  private settings() {
    const {
      SMTP_HOST: host,
      SMTP_USER: user,
      SMTP_PASS: pass,
      SMTP_PORT,
      MAIL_FROM: from,
    } = process.env;
    const port = Number(SMTP_PORT || 587);
    if (process.env.NODE_ENV === "test")
      throw new Error("SMTP is disabled in automated tests");
    if (
      !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin()) &&
      !origin().startsWith("https:")
    )
      throw new Error("Remote deployment requires HTTPS");
    if (process.env.NODE_ENV === "production" && !origin().startsWith("https:"))
      throw new Error("Production requires HTTPS");
    if (!host?.trim() || !user?.trim() || !pass?.trim() || !from?.trim())
      throw new Error(
        "Missing SMTP_HOST, SMTP_USER, SMTP_PASS or MAIL_FROM in apps/api/.env",
      );
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error("Invalid SMTP_PORT");
    return { host, user, pass, port, from };
  }
  assertConfigured() {
    this.settings();
  }
  private connection() {
    const { host, user, pass, port } = this.settings();
    return (this.transport ??= createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 15000,
    }));
  }
  async check() {
    await this.connection().verify();
  }
  async send(email: string, purpose: MailPurpose, raw?: string) {
    if (this.pending >= 8) return false;
    this.pending++;
    try {
      const result = await this.connection().sendMail({
        from: this.settings().from,
        to: email,
        ...mailContent(purpose, raw),
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (!result.accepted?.length) throw new Error("Recipient not accepted");
      return true;
    } catch {
      // Never log SMTP error payloads: they may contain addresses or secrets.
      Logger.error(
        "Không gửi được email. Kiểm tra cấu hình SMTP và kết nối mạng.",
        "Mailer",
      );
      return false;
    } finally {
      this.pending--;
    }
  }
  async sendBorrow(email: string, subject: string, text: string) {
    try {
      const result = await this.connection().sendMail({from:this.settings().from,to:email,subject,text,disableFileAccess:true,disableUrlAccess:true});
      return Boolean(result.accepted?.length);
    } catch { return false; }
  }
  onModuleDestroy() {
    this.transport?.close();
  }
}
