import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Limits } from "./limits";
import { Reflector } from "@nestjs/core";
import { parse as parseCookie } from "cookie";
import type { Response } from "express";
import { PrismaService } from "../database/prisma.service";
import { digest, metadata, type Signed } from "./policy";

export const Public = () => SetMetadata("open", true);
export const Admin = () => SetMetadata("admin", true);
export const origin = () =>
  new URL(process.env.WEB_ORIGIN ?? "http://localhost:3000").origin;
export const secure = () => origin().startsWith("https:");
export const cookieName = () =>
  secure() ? "__Host-lab_session" : "lab_session";
export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "strict" as const,
  secure: secure(),
  path: "/",
});
export const limited = () =>
  new HttpException("Quá nhiều yêu cầu. Vui lòng thử lại sau.", 429);
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private db: PrismaService,
    private limits: Limits,
    private reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Signed>();
    ctx
      .switchToHttp()
      .getResponse<Response>()
      .setHeader("Cache-Control", "no-store");
    const handler = ctx.getHandler();
    const open = this.reflector.get<boolean>("open", handler);
    if (req.method !== "GET") {
      // Reject cross-site forms and require preflight for browser mutations.
      if (
        req.headers.origin !== origin() ||
        req.get("X-Lab-Request") !== "1" ||
        !req.is("application/json")
      )
        throw new ForbiddenException();
      const { ip } = metadata(req);
      const state = open ? this.limits.hit("guest:" + ip, 35, ip) : "ok";
      if (state !== "ok") {
        if (state === "first")
          await this.db.securityEvent.create({
            data: { ...metadata(req), kind: "RATE_LIMIT" },
          });
        throw limited();
      }
    }
    if (open) return true;
    const raw = parseCookie(req.headers.cookie ?? "")[cookieName()];
    if (!raw) throw new UnauthorizedException();
    const session = await this.db.session.findUnique({
      where: { hash: digest(raw) },
      select: {
        id: true,
        expiresAt: true,
        user: { select: { id: true, state: true, role: true } },
      },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      session.user.state !== "ACTIVE"
    ) {
      ctx
        .switchToHttp()
        .getResponse<Response>()
        .clearCookie(cookieName(), cookieOptions());
      throw new UnauthorizedException();
    }
    req.account = session.user;
    req.sessionId = session.id;
    if (
      req.method !== "GET" &&
      this.limits.hit("write:" + session.user.id, 90) !== "ok"
    )
      throw limited();
    if (
      this.reflector.get<boolean>("admin", handler) &&
      session.user.role !== "ADMIN"
    ) {
      if (this.limits.hit("denied:" + session.user.id, 10) !== "ok")
        throw limited();
      await this.db.securityEvent.create({
        data: { ...metadata(req), userId: session.user.id, kind: "DENIED" },
      });
      throw new ForbiddenException();
    }
    return true;
  }
}
