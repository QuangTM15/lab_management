import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service";
import { Mailer } from "./mailer";
import { Public, cookieName, cookieOptions, limited } from "./access.guard";
import {
  audit,
  current,
  digest,
  email,
  fields,
  hash,
  invalid,
  lock,
  metadata,
  password,
  recheck,
  registration,
  revoke,
  secret,
  token,
  unlocked,
  validate,
  verify,
  type Signed,
} from "./policy";

const badLink = () =>
  new BadRequestException(
    "Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu thư mới.",
  );
const minute = 60000;
const life = 8 * 60 * minute;
const accepted = { ok: true };
const newPassword = z.strictObject({ password, confirm: current });
@Controller("auth")
export class AuthController {
  constructor(
    private db: PrismaService,
    private mail: Mailer,
  ) {}
  private dummy = hash(secret());

  private async issue(
    req: Request,
    address: string,
    purpose: "VERIFY" | "RESET",
    report = false,
  ) {
    const raw = secret();
    const queued = await this.db.$transaction(async (tx) => {
      await lock(tx);
      const user = await tx.user.findUnique({ where: { email: address } });
      if (
        !user ||
        (purpose === "VERIFY"
          ? user.state !== "UNVERIFIED"
          : !["ACTIVE", "PENDING", "UNVERIFIED"].includes(user.state))
      )
        return false;
      const kind = "MAIL_" + purpose;
      const recent = await tx.securityEvent.count({
        where: {
          userId: user.id,
          kind,
          at: { gte: new Date(Date.now() - 15 * minute) },
        },
      });
      if (recent >= 3) return false;
      await tx.securityEvent.create({
        data: { ...metadata(req), kind, userId: user.id },
      });
      await tx.authToken.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      await tx.authToken.create({
        data: {
          hash: digest(raw),
          purpose,
          userId: user.id,
          expiresAt: new Date(
            Date.now() + (purpose === "RESET" ? 15 : 1440) * minute,
          ),
        },
      });
      return user.id;
    });
    if (!queued) {
      if (report) throw limited();
      return accepted;
    }
    const deliver = async () => {
      let sent = false;
      try {
        sent = await this.mail.send(address, purpose, raw);
      } finally {
        await this.db.securityEvent.create({
          data: {
            ...metadata(req),
            userId: queued,
            kind: sent ? "MAIL_SENT" : "MAIL_ERROR",
          },
        });
      }
      return sent;
    };
    // Public recovery responses must not disclose whether an address exists.
    // Only password-confirmed resend exposes SMTP acceptance/failure.
    if (!report) {
      void deliver().catch(() => undefined);
      return accepted;
    }
    const sent = await deliver().catch(() => false);
    return { ...accepted, delivery: sent ? "SENT" : "FAILED" };
  }

  @Public()
  @Post("register")
  async register(@Req() req: Request, @Body() body: unknown) {
    const d = validate(registration, body);
    const passwordHash = await hash(d.password);
    // A duplicate must never overwrite the registered password or identity.
    const made = await this.db.user.createMany({
      skipDuplicates: true,
      data: [
        {
          username: d.username,
          name: d.name,
          phone: d.phone,
          email: d.email,
          studentId: d.studentId,
          memberType: d.memberType,
          major: d.major ?? null,
          cohort: d.cohort || null,
          passwordHash,
        },
      ],
    });
    if (made.count) await this.issue(req, d.email, "VERIFY");
    return accepted;
  }
  @Public()
  @Post("resend")
  async resend(@Req() req: Request, @Body() body: unknown) {
    const d = validate(z.strictObject({ email, password: current }), body);
    const { result } = await this.authenticate(req, d.email, d.password, true);
    if (result !== "UNVERIFIED") throw invalid();
    return this.issue(req, d.email, "VERIFY", true);
  }
  @Public()
  @Post("forgot")
  forgot(@Req() req: Request, @Body() body: unknown) {
    return this.issue(
      req,
      validate(z.strictObject({ email }), body).email,
      "RESET",
    );
  }

  @Public()
  @Post("verify")
  async confirmEmail(@Body() body: unknown) {
    const d = validate(z.strictObject({ token, password: current }), body);
    const ticket = await this.db.authToken.findUnique({
      where: { hash: digest(d.token) },
      include: { user: true },
    });
    if (
      !ticket ||
      ticket.purpose !== "VERIFY" ||
      ticket.expiresAt <= new Date()
    )
      throw badLink();
    if (!(await verify(ticket.user.passwordHash, d.password))) throw invalid();
    return this.db.$transaction(async (tx) => {
      await lock(tx);
      const consumed = await tx.authToken.deleteMany({
        where: { hash: ticket.hash, expiresAt: { gt: new Date() } },
      });
      if (!consumed.count) throw badLink();
      await tx.user.update({
        where: { id: ticket.userId, state: "UNVERIFIED" },
        data: { state: "PENDING", verifiedAt: new Date() },
      });
      await tx.authToken.deleteMany({ where: { userId: ticket.userId } });
      await audit(tx, ticket.userId, ticket.userId, "VERIFIED");
      return accepted;
    });
  }

  @Public()
  @Post("reset")
  async reset(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const d = validate(
      newPassword.extend({ token }).refine((v) => v.password === v.confirm),
      body,
    );
    // Reject bogus tokens without allocating Argon2 memory.
    const ticket = await this.db.authToken.findUnique({
      where: { hash: digest(d.token) },
      select: { purpose: true, expiresAt: true, user: { select: { state: true } } },
    });
    if (!ticket || ticket.purpose !== "RESET" || ticket.expiresAt <= new Date() ||
        !["PENDING", "ACTIVE", "UNVERIFIED"].includes(ticket.user.state)) throw badLink();
    const passwordHash = await hash(d.password);
    await this.db.$transaction(async (tx) => {
      await lock(tx);
      const t = await tx.authToken.findUnique({
        where: { hash: digest(d.token) },
        include: { user: true },
      });
      if (
        !t ||
        t.purpose !== "RESET" ||
        t.expiresAt <= new Date() ||
        !["PENDING", "ACTIVE", "UNVERIFIED"].includes(t.user.state)
      )
        throw badLink();
      await tx.user.update({
        where: { id: t.userId },
        data: { passwordHash, ...unlocked },
      });
      await revoke(tx, t.userId);
      await audit(tx, t.userId, t.userId, "RESET");
    });
    res.clearCookie(cookieName(), cookieOptions());
    return accepted;
  }

  @Public()
  @Post("login")
  async login(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    const d = validate(
      z.strictObject({
        login: z.string().trim().toLowerCase().min(1).max(254),
        password: current,
      }),
      body,
    );
    const { result, raw } = await this.authenticate(req, d.login, d.password);
    if (result === "PENDING" || result === "UNVERIFIED") {
      res.clearCookie(cookieName(), cookieOptions());
      return { state: result };
    }
    if (result !== "OK") throw invalid();
    res.cookie(cookieName(), raw, { ...cookieOptions(), maxAge: life });
    return { state: "ACTIVE" };
  }

  private async authenticate(
    req: Request,
    login: string,
    supplied: string,
    resendOnly = false,
  ) {
    const u = await this.db.user.findUnique({
      where: login.includes("@") ? { email: login } : { username: login },
    });
    const meta = metadata(req);
    if (u?.lockedUntil && u.lockedUntil > new Date()) throw limited();
    const valid = await verify(
      u && u.state !== "DELETED" ? u.passwordHash : await this.dummy,
      supplied,
    );
    if (!u || u.state === "DELETED") {
      await this.db.securityEvent.create({ data: { ...meta, kind: "FAILED" } });
      throw invalid();
    }
    const raw = secret();
    const result = await this.db.$transaction(async (tx) => {
      await lock(tx);
      const user = await tx.user.findUniqueOrThrow({ where: { id: u.id } });
      const now = Date.now();
      if (user.passwordHash !== u.passwordHash) return "FAILED";
      if (user.lockedUntil && +user.lockedUntil > now) return "LOCKED";
      const log = (kind: string) =>
        tx.securityEvent.create({ data: { ...meta, userId: user.id, kind } });
      if (!valid) {
        const recent =
          user.windowStart && now - +user.windowStart < 10 * minute;
        const attempts = recent ? user.failures + 1 : 1;
        const level =
          user.windowStart && now - +user.windowStart < 60 * minute
            ? user.level
            : 0;
        const duration = level === 0 ? 5 : level === 1 ? 15 : 30;
        const blocked = attempts >= 5;
        await tx.user.update({
          where: { id: user.id },
          data: {
            failures: blocked ? 0 : attempts,
            level: blocked ? level + 1 : level,
            windowStart: recent && !blocked ? user.windowStart : new Date(),
            lockedUntil: blocked ? new Date(now + duration * minute) : null,
          },
        });
        await log(blocked ? "LOCKED" : "FAILED");
        return blocked ? "LOCKED" : "FAILED";
      }
      if (resendOnly && user.state !== "UNVERIFIED") return "FAILED";
      if (user.state !== "ACTIVE") {
        await log("INACTIVE");
        return user.state;
      }
      await tx.user.update({
        where: { id: user.id },
        data: { ...unlocked, adminConfirmed: user.role === "ADMIN" },
      });
      await tx.session.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      // Limit active sessions for one account without disturbing other users.
      const sessions = await tx.session.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, skip: 9, select: { id: true } });
      if (sessions.length) await tx.session.deleteMany({ where: { id: { in: sessions.map(s => s.id) } } });
      await tx.session.create({
        data: {
          ...meta,
          userId: user.id,
          hash: digest(raw),
          expiresAt: new Date(now + life),
        },
      });
      await log("LOGIN");
      return "OK";
    });
    if (result === "LOCKED") throw limited();
    return { result, raw };
  }

  @Get("me")
  async me(@Req() r: Signed) {
    const u = await this.db.user.findUnique({
      where: { id: r.account.id, state: "ACTIVE" },
      select: {
        ...fields,
        assignments: { select: { zone: { select: { code: true } } } },
      },
    });
    if (!u) throw new UnauthorizedException();
    return { ...u, sessionId: r.sessionId };
  }

  @Post("logout")
  async logout(@Req() r: Signed, @Res({ passthrough: true }) res: Response) {
    await this.db.$transaction(async (tx) => {
      await lock(tx);
      await tx.session.deleteMany({ where: { id: r.sessionId, userId: r.account.id } });
    });
    res.clearCookie(cookieName(), cookieOptions());
    return accepted;
  }

  @Post("password")
  async change(
    @Req() r: Signed,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const d = validate(
      newPassword.extend({ current }).refine((v) => v.password === v.confirm),
      body,
    );
    const snapshot = await this.db.user.findUniqueOrThrow({ where: { id: r.account.id }, select: { passwordHash: true } });
    if (!(await verify(snapshot.passwordHash, d.current)))
      throw new BadRequestException("Mật khẩu hiện tại không đúng.");
    const passwordHash = await hash(d.password);
    await this.db.$transaction(async (tx) => {
      const u = await recheck(tx, r);
      if (u.passwordHash !== snapshot.passwordHash)
        throw new BadRequestException("Mật khẩu hiện tại không đúng.");
      await tx.user.update({
        where: { id: u.id },
        data: { passwordHash, ...unlocked },
      });
      await revoke(tx, u.id);
      await audit(tx, u.id, u.id, "PASSWORD");
    });
    res.clearCookie(cookieName(), cookieOptions());
    return accepted;
  }
}
