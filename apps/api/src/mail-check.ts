import { loadEnvironment } from "./config/environment";
import { Mailer } from "./auth/mailer";
async function main() {
  const mailer = new Mailer();
  try {
    loadEnvironment();
    mailer.assertConfigured();
    await mailer.check();
    console.log("Mail provider: xác thực thành công. Cần gửi thư thực tế để kiểm tra delivery.");
  } catch {
    console.error(
      "Mail provider: kiểm tra thất bại. Kiểm tra cấu hình và kết nối mạng.",
    );
    process.exitCode = 1;
  } finally {
    mailer.onModuleDestroy();
  }
}
void main();
