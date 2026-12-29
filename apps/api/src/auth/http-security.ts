import type { RequestHandler } from "express";
import { Limits } from "./limits";
import { digest, metadata } from "./policy";
import { parse as parseCookie } from "cookie";
import { cookieName, origin } from "./access.guard";
import { PrismaService } from "../database/prisma.service";

// Runs before JSON decoding, Prisma queries and password hashing.
export function requestBudget(limits: Limits): RequestHandler {
  return (req, res, next) => {
    const { ip } = metadata(req);
    res.setHeader("Cache-Control", "no-store");
    if (
      limits.hit("edge:all", 6000) !== "ok" ||
      limits.hit("edge:" + ip, 1200) !== "ok"
    ) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({ message: "Quá nhiều yêu cầu. Vui lòng thử lại sau." });
      return;
    }
    next();
  };
}

export function importGate(db: PrismaService): RequestHandler {
  return async (req, res, next) => {
    if (req.method !== "POST") { next(); return; }
    if (req.headers.origin !== origin() || req.get("X-Lab-Request") !== "1" || !req.is("application/json")) {
      res.status(403).json({ message: "Không có quyền thực hiện yêu cầu." });
      return;
    }
    const raw = parseCookie(req.headers.cookie ?? "")[cookieName()];
    if (!raw || !/^[0-9a-f]{64}$/.test(raw)) {
      res.status(401).json({ message: "Phiên đăng nhập không hợp lệ." });
      return;
    }
    try {
      const session = await db.session.findUnique({
        where: { hash: digest(raw) },
        select: { expiresAt: true, user: { select: { state: true, role: true } } },
      });
      if (!session || session.expiresAt <= new Date() || session.user.state !== "ACTIVE") {
        res.status(401).json({ message: "Phiên đăng nhập không hợp lệ." });
        return;
      }
      if (session.user.role === "MEMBER") {
        res.status(403).json({ message: "Bạn không có quyền nhập kho." });
        return;
      }
      next();
    } catch {
      res.status(503).json({ message: "Không thể xác thực yêu cầu." });
    }
  };
}
