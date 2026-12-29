import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import * as argon from "argon2";
import { z } from "zod";
import type { Prisma, User } from "../generated/prisma/client";
import type { Request } from "express";

export const id = z.uuid();
export const name = z.string().trim().min(2).max(90).refine(s => !s.includes("\0"));
export const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_.-]{2,31}$/);
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{9,15}$/);
export const current = z.string().min(1).max(128);
export const password = current
  .min(8)
  .regex(/[A-Z]/)
  .regex(/[a-z]/)
  .regex(/[0-9]/)
  .regex(/[\p{P}\p{S}]/u)
  .refine(
    (s) =>
      !/^(password|qwerty|admin|welcome|abc|iloveyou|letmein|passw0rd|123456)[\d\W]*$/i.test(
        s,
      ),
  );
export const credentials = z.strictObject({ username, name, email, password });
export const memberFields = {
  memberType: z.enum(["STUDENT", "TEACHER"]),
  major: z.enum(["SE", "AI", "IC", "AS", "IA", "IS", "OTHER"]).optional(),
  cohort: z.string().trim().toUpperCase().regex(/^(?:[0-9]{2}[A-Z])?$/).optional(),
};
export function validMember(d: { memberType: string; major?: string; cohort?: string }) {
  return d.memberType === "STUDENT" ? !!d.major : !d.major && !d.cohort;
}
export const registration = credentials
  .extend({
    phone,
    studentId: z.string().trim().min(2).max(30).refine(s => !s.includes("\0")),
    ...memberFields,
    confirm: current,
  })
  .refine((d) => d.password === d.confirm && validMember(d));
export function validate<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success)
    throw new BadRequestException(
      "Kiểm tra lại thông tin, định dạng và độ mạnh mật khẩu.",
    );
  return r.data;
}
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const secret = () => randomBytes(32).toString("hex");
// Limit concurrent native Argon2 work; each operation allocates about 19 MiB.
let hashing = 0;
async function bounded<T>(work: () => Promise<T>): Promise<T> {
  if (hashing >= 4) throw new HttpException("Máy chủ đang bận. Vui lòng thử lại.", 429);
  hashing++;
  try { return await work(); } finally { hashing--; }
}
export const hash = (s: string) =>
  bounded(() => argon.hash(s, {
    type: argon.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  }));
export const verify = (encoded: string, supplied: string) => bounded(() => argon.verify(encoded, supplied));
export const token = z.string().regex(/^[0-9a-f]{64}$/);
export const unlocked = {
  failures: 0,
  windowStart: null,
  lockedUntil: null,
  level: 0,
};
export const invalid = () =>
  new UnauthorizedException(
    "Thông tin đăng nhập không đúng hoặc tài khoản tạm thời không khả dụng.",
  );
export const fields = {
  id: true,
  name: true,
  username: true,
  email: true,
  phone: true,
  sharePhone: true,
  shareEmail: true,
  shareStudentId: true,
  major: true,
  memberType: true,
  studentId: true,
  role: true,
  cohort: true,
  skills: true,
  bio: true,
  website: true,
  interests: true,
  avatar: true,
} as const;
export const metadata = (req: Request) => ({
  ip: (req.ip ?? req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, ""),
  agent: (req.headers["user-agent"] ?? "").slice(0, 180),
});
export type Signed = Request & {
  account: Pick<User, "id" | "role">;
  sessionId: string;
};
export type Tx = Prisma.TransactionClient;
export async function lock(tx: Tx) {
  // Serialize the few security mutations in this small lab, including CLI bootstrap.
  await tx.$queryRaw`SELECT 1 AS ok FROM pg_advisory_xact_lock(570021)`;
}
export async function recheck(tx: Tx, r: Signed, admin = false) {
  await lock(tx);
  return recheckRead(tx, r, admin);
}
// Read-only requests do not hold the global mutation lock.
export async function recheckRead(tx: Tx, r: Signed, admin = false) {
  const session = await tx.session.findFirst({
    where: {
      id: r.sessionId,
      userId: r.account.id,
      expiresAt: { gt: new Date() },
      user: { state: "ACTIVE" },
    },
    include: { user: true },
  });
  if (!session) throw new UnauthorizedException();
  if (admin && session.user.role !== "ADMIN") throw new ForbiddenException();
  return session.user;
}
export function audit(tx: Tx, actor: string, target: string, action: string) {
  return tx.auditLog.create({ data: { actor, target, action } });
}
export async function revoke(tx: Tx, userId: string) {
  await tx.session.deleteMany({ where: { userId } });
  await tx.authToken.deleteMany({ where: { userId } });
}
