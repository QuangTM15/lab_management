import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service";
import { Limits } from "./limits";
import { Mailer } from "./mailer";
import type { Response } from "express";
import { Admin, cookieName, cookieOptions } from "./access.guard";
import {
  audit,
  current,
  id,
  name,
  metadata,
  memberFields,
  validMember,
  phone,
  recheck,
  recheckRead,
  revoke,
  unlocked,
  validate,
  verify,
  type Signed,
} from "./policy";
import type { Prisma } from "../generated/prisma/client";

const short = z.string().trim().max(120);
const profile = z.strictObject({
  name,
  phone: phone.or(z.literal("")),
  sharePhone: z.boolean().optional(),
  shareEmail: z.boolean().optional(),
  shareStudentId: z.boolean().optional(),
  ...memberFields,
  bio: z.string().trim().max(400),
  skills: short,
  interests: short,
  website: z
    .url({ protocol: /^https$/ })
    .max(240)
    .or(z.literal("")),
  avatar: z.enum(["bot", "chip", "orbit", "code", "gear", "spark"]),
}).refine(validMember);
const action = z.strictObject({
  id,
  action: z.enum([
    "APPROVE",
    "REJECT",
    "BLOCK",
    "RESTORE",
    "UNLOCK",
    "DELETE",
    "ROLE",
    "DISABLE_SELF",
  ]),
  role: z.enum(["ADMIN", "MEMBER", "MANAGER"]).optional(),
  zones: z.array(z.string().max(10)).max(20).default([]),
  password: current.optional(),
});
const directoryFields = {
  id: true,
  name: true,
  major: true,
  memberType: true,
  role: true,
  cohort: true,
  skills: true,
  bio: true,
  website: true,
  interests: true,
  avatar: true,
} as const satisfies Prisma.UserSelect;
const sessionFields = {
  id: true,
  userId: true,
  ip: true,
  agent: true,
  createdAt: true,
  expiresAt: true,
} as const;
@Controller("accounts")
export class AccountsController {
  constructor(
    private db: PrismaService,
    private limits: Limits,
    private mail: Mailer,
  ) {}
  @Get("members")
  members() {
    return this.db.user.findMany({
      where: { state: "ACTIVE" },
      orderBy: { name: "asc" },
      select: directoryFields,
    });
  }
  @Get("members/:id")
  async member(@Req() r: Signed, @Param("id") rawId: string) {
    const memberId = validate(id, rawId);
    return this.db.$transaction(async (tx) => {
      const viewer = await recheckRead(tx, r);
      const target = await tx.user.findFirst({
        where: { id: memberId, state: "ACTIVE" },
        select: {
          ...directoryFields,
          email: true,
          phone: true,
          studentId: true,
          sharePhone: true,
          shareEmail: true,
          shareStudentId: true,
        },
      });
      if (!target) throw new NotFoundException("Không tìm thấy thành viên.");
      const { email, phone, studentId, sharePhone, shareEmail, shareStudentId, ...person } = target;
      const privileged = viewer.id === target.id || viewer.role === "ADMIN";
      return {
        ...person,
        email: privileged || shareEmail ? email : null,
        phone: privileged || sharePhone ? phone : null,
        studentId: privileged || shareStudentId ? studentId : null,
      };
    });
  }
  @Post("profile")
  async edit(@Req() r: Signed, @Body() body: unknown) {
    const data = validate(profile, body);
    return this.db.$transaction(async (tx) => {
      const u = await recheck(tx, r);
      if (u.memberType && u.memberType !== data.memberType)
        throw new ForbiddenException("Không thể tự đổi đối tượng đã được Admin phê duyệt.");
      await tx.user.update({ where: { id: u.id }, data: { ...data, major: data.major ?? null, cohort: data.cohort || null } });
      await audit(tx, u.id, u.id, "PROFILE");
      return { ok: true };
    });
  }
  @Get("managed-zones")
  managedZones(@Req() r: Signed) {
    if (r.account.role === "MEMBER") throw new ForbiddenException();
    return this.db.zone.findMany({
      where:
        r.account.role === "ADMIN"
          ? {}
          : { managers: { some: { userId: r.account.id } } },
      select: { code: true, name: true },
      orderBy: { code: "asc" },
    });
  }
  @Get("sessions")
  sessions(@Req() r: Signed) {
    return this.db.session.findMany({
      where: { userId: r.account.id, expiresAt: { gt: new Date() } },
      select: sessionFields,
      orderBy: { createdAt: "desc" },
    });
  }
  @Post("revoke")
  async remove(
    @Req() r: Signed,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const d = validate(
      z.strictObject({ userId: id, sessionId: id.optional() }),
      body,
    );
    await this.db.$transaction(async (tx) => {
      const u = await recheck(tx, r);
      const other = d.userId !== u.id;
      if (other && u.role !== "ADMIN") throw new ForbiddenException();
      const target = await tx.user.findUnique({ where: { id: d.userId } });
      if (!target || (other && target.role === "ADMIN"))
        throw new ForbiddenException();
      await tx.session.deleteMany({
        where: { userId: d.userId, id: d.sessionId },
      });
      await audit(tx, u.id, d.userId, d.sessionId ? "REVOKE" : "REVOKE_ALL");
    });
    if (
      d.userId === r.account.id &&
      (!d.sessionId || d.sessionId === r.sessionId)
    ) {
      res.clearCookie(cookieName(), cookieOptions());
    }
    return { ok: true };
  }

  @Admin()
  @Get("admin")
  async dashboard() {
    const [users, zones] = await this.db.$transaction([
      this.db.user.findMany({
        where: { state: { not: "DELETED" } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          major: true,
          memberType: true,
          cohort: true,
          studentId: true,
          username: true,
          role: true,
          state: true,
          lockedUntil: true,
          verifiedAt: true,
          assignments: { select: { zone: { select: { code: true } } } },
        },
      }),
      this.db.zone.findMany({
        select: { code: true, name: true },
        orderBy: { code: "asc" },
      }),
    ]);
    return { users, zones };
  }
  @Admin()
  @Get("security")
  async security() {
    const [sessions, events, logs, identities] = await this.db.$transaction([
      this.db.session.findMany({
        where: { expiresAt: { gt: new Date() } },
        select: sessionFields,
        orderBy: { createdAt: "desc" },
      }),
      this.db.securityEvent.findMany({ orderBy: { at: "desc" }, take: 100 }),
      this.db.auditLog.findMany({ orderBy: { at: "desc" }, take: 100 }),
      this.db.user.findMany({
        select: { id: true, username: true, role: true },
      }),
    ]);
    return { sessions, events, logs, identities, sources: this.limits.list() };
  }
  @Admin()
  @Post("release")
  async release(@Req() r: Signed, @Body() body: unknown) {
    const { ip } = validate(
      z.strictObject({ ip: z.union([z.ipv4(), z.ipv6()]) }),
      body,
    );
    await this.db.$transaction(async (tx) => {
      const u = await recheck(tx, r, true);
      await audit(tx, u.id, u.id, "Mở giới hạn nguồn " + ip);
    });
    this.limits.clear(ip);
    return { ok: true };
  }

  @Admin()
  @Post("manage")
  async manage(
    @Req() r: Signed,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const d = validate(action, body);
    const needsPassword = d.id === r.account.id || d.action === "DELETE" || d.action === "ROLE";
    let confirmedHash: string | undefined;
    if (needsPassword && d.action !== "UNLOCK") {
      const actor = await this.db.user.findUniqueOrThrow({ where: { id: r.account.id }, select: { passwordHash: true } });
      if (!d.password || !(await verify(actor.passwordHash, d.password)))
        throw new ForbiddenException("Cần xác nhận đúng mật khẩu Admin.");
      confirmedHash = actor.passwordHash;
    }
    const notification = await this.db.$transaction(async (tx) => {
      const actor = await recheck(tx, r, true);
      const target = await tx.user.findUnique({ where: { id: d.id } });
      if (!target || target.state === "DELETED") throw new NotFoundException();
      const self = actor.id === d.id;
      const data: Prisma.UserUpdateInput = {};
      const conflict = () =>
        new ConflictException(
          "Thao tác không phù hợp với trạng thái hiện tại.",
        );
      if (d.action === "UNLOCK") {
        await tx.user.update({ where: { id: d.id }, data: unlocked });
        await audit(tx, actor.id, d.id, "UNLOCK");
        return null;
      }
      if (target.role === "ADMIN" && !self)
        throw new ForbiddenException(
          "Không thể thay đổi tài khoản Admin khác.",
        );
      if (self && !["DELETE", "DISABLE_SELF", "ROLE"].includes(d.action))
        throw new ForbiddenException();
      if (needsPassword) {
        if (confirmedHash !== actor.passwordHash)
          throw new ForbiddenException("Cần xác nhận đúng mật khẩu Admin.");
      }
      if (self) {
        // A second administrator must have signed in and still be able to log in.
        const available = await tx.user.findFirst({
          where: {
            role: "ADMIN",
            state: "ACTIVE",
            adminConfirmed: true,
            id: { not: d.id },
            OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }],
          },
          select: { id: true },
        });
        if (!available)
          throw new ConflictException(
            "Cần một Admin khác đang hoạt động và đã đăng nhập trước khi bàn giao.",
          );
      }
      switch (d.action) {
        case "APPROVE":
        case "REJECT":
          if (target.state !== "PENDING" || !target.verifiedAt)
            throw conflict();
          data.state = d.action === "APPROVE" ? "ACTIVE" : "REJECTED";
          break;
        case "BLOCK":
          if (target.state !== "ACTIVE") throw conflict();
          data.state = "BLOCKED";
          break;
        case "DISABLE_SELF":
          if (!self) throw new ForbiddenException();
          data.state = "BLOCKED";
          data.role = "MEMBER";
          break;
        case "RESTORE":
          if (target.state === "BLOCKED") data.state = "ACTIVE";
          else if (target.state === "REJECTED") data.state = "PENDING";
          else throw conflict();
          break;
        case "DELETE":
          data.state = "DELETED";
          data.role = "MEMBER";
          data.passwordHash = "disabled";
          await tx.managerZone.deleteMany({ where: { userId: d.id } });
          break;
        case "ROLE": {
          if (
            target.state !== "ACTIVE" ||
            !d.role ||
            (self && d.role === "ADMIN")
          )
            throw conflict();
          if (d.role !== "MANAGER" && d.zones.length) throw conflict();
          const zones = await tx.zone.findMany({
            where: { code: { in: d.zones } },
          });
          if (zones.length !== d.zones.length) throw conflict();
          await tx.managerZone.deleteMany({ where: { userId: d.id } });
          if (zones.length)
            await tx.managerZone.createMany({
              data: zones.map((zone) => ({ userId: d.id, zoneId: zone.id })),
            });
          data.role = d.role;
          data.adminConfirmed = false;
          break;
        }
      }
      await tx.user.update({
        where: { id: d.id },
        data: { ...data, ...unlocked },
      });
      await revoke(tx, d.id);
      await audit(
        tx,
        actor.id,
        d.id,
        d.action === "ROLE"
          ? ["ROLE", target.role, d.role, ...d.zones].join(" / ")
          : d.action,
      );
      return d.action === "APPROVE" || d.action === "REJECT"
        ? {
            email: target.email,
            purpose:
              d.action === "APPROVE"
                ? ("APPROVED" as const)
                : ("REJECTED" as const),
          }
        : null;
    });
    if (
      d.id === r.account.id &&
      ["ROLE", "DELETE", "DISABLE_SELF"].includes(d.action)
    ) {
      res.clearCookie(cookieName(), cookieOptions());
    }
    if (notification) {
      // SMTP failure must never undo a committed approval/rejection.
      const sent = await this.mail
        .send(notification.email, notification.purpose)
        .catch(() => false);
      // Audit mail delivery without storing email content, password or token.
      await this.db.securityEvent
        .create({
          data: {
            ...metadata(r),
            userId: d.id,
            kind: sent ? "MAIL_SENT" : "MAIL_ERROR",
          },
        })
        .catch(() => undefined);
      return { ok: true, notification: sent ? "SENT" : "FAILED" };
    }
    return { ok: true };
  }
}
