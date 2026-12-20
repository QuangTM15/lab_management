import { input, password as hidden } from "@inquirer/prompts";
import { loadEnvironment } from "./config/environment";
import { PrismaService } from "./database/prisma.service";
import { audit, credentials, hash, lock } from "./auth/policy";

export async function bootstrapAdmin(db: PrismaService, raw: unknown) {
  const d = credentials.parse(raw);
  const passwordHash = await hash(d.password);
  return db.$transaction(async (tx) => {
    await lock(tx);
    if (await tx.user.count({ where: { role: "ADMIN" } })) throw new Error("ALREADY_EXISTS");
    const u = await tx.user.create({
      data: {
        username: d.username,
        name: d.name,
        email: d.email,
        role: "ADMIN",
        state: "ACTIVE",
        passwordHash,
        verifiedAt: new Date(),
      },
      select: { id: true },
    });
    await audit(tx, u.id, u.id, "BOOTSTRAP");
    return u.id;
  });
}
async function main() {
  loadEnvironment();
  const db = new PrismaService();
  try {
    if (await db.user.count({ where: { role: "ADMIN" } })) throw new Error("ALREADY_EXISTS");
    console.log("Tạo Admin đầu tiên. Hãy dùng email bạn đã kiểm tra và có quyền truy cập.");
    const name = await input({ message: "Họ tên" });
    const username = await input({ message: "Tên đăng nhập (3–32 ký tự, không dấu)" });
    const email = await input({ message: "Email" });
    const password = await hidden({
      message: "Mật khẩu (8–128 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt)",
      mask: "*",
    });
    if (password !== (await hidden({ message: "Nhập lại mật khẩu", mask: "*" }))) throw new Error("MISMATCH");
    await bootstrapAdmin(db, { name, username, email, password });
    console.log("Đã tạo tài khoản Admin.");
  } finally {
    await db.$disconnect();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(
      e.message === "ALREADY_EXISTS"
        ? "Đã có Admin. Chức năng khởi tạo đã đóng."
        : "Không tạo được Admin. Kiểm tra thông tin, mật khẩu và kết nối database.",
    );
    process.exitCode = 1;
  });
