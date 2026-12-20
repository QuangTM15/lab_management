import { loadEnvironment } from "./config/environment";
import { Mailer } from "./auth/mailer";
async function main() {
  const mailer = new Mailer();
  try {
    loadEnvironment();
    mailer.assertConfigured();
    await mailer.check();
    console.log("SMTP: xác thực và kết nối thành công.");
  } catch {
    console.error(
      "SMTP: kiểm tra thất bại. Kiểm tra apps/api/.env, mật khẩu ứng dụng và kết nối mạng.",
    );
    process.exitCode = 1;
  } finally {
    mailer.onModuleDestroy();
  }
}
void main();
