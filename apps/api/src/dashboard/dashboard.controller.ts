import { Controller, Get, Req } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { recheckRead, type Signed, type Tx } from "../auth/policy";
import type { Prisma } from "../generated/prisma/client";
import { today } from "../borrow/borrow.service";

const loaned = ["BORROWED", "PARTIALLY_RETURNED"] as const;
const open = ["PENDING", "APPROVED", ...loaned] as const;
const selectTicket = {
  id: true,
  code: true,
  status: true,
  dueDate: true,
  zone: { select: { code: true, name: true } },
  items: { select: { name: true }, take: 4, orderBy: { id: "asc" } },
  _count: { select: { items: true } },
} satisfies Prisma.BorrowRequestSelect;

function summarize(rows: { status: string; _count: { _all: number } }[]) {
  const count = (...states: string[]) =>
    rows.reduce((sum, row) => sum + (states.includes(row.status) ? row._count._all : 0), 0);
  return {
    pending: count("PENDING"),
    approved: count("APPROVED"),
    borrowed: count(...loaned),
    completed: count("COMPLETED", "ISSUE"),
    open: count(...open),
  };
}

async function personalSummary(tx: Tx, userId: string, day: Date, tomorrow: Date) {
  const where = { requesterId: userId };
  const onLoan = { ...where, status: { in: [...loaned] } };
  const [groups, overdue, dueToday, dueTomorrow, tickets] = await Promise.all([
    tx.borrowRequest.groupBy({ by: ["status"], where, _count: { _all: true } }),
    tx.borrowRequest.count({ where: { ...onLoan, dueDate: { lt: day } } }),
    tx.borrowRequest.count({ where: { ...onLoan, dueDate: day } }),
    tx.borrowRequest.count({ where: { ...onLoan, dueDate: tomorrow } }),
    tx.borrowRequest.findMany({
      where: { ...where, status: { in: [...open] } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }, { id: "asc" }],
      take: 5,
      select: selectTicket,
    }),
  ]);
  return { ...summarize(groups), overdue, dueToday, dueTomorrow, tickets };
}

async function managementSummary(tx: Tx, userId: string, admin: boolean, day: Date) {
  const zoneWhere: Prisma.ZoneWhereInput = admin ? {} : { managers: { some: { userId } } };
  const zones = await tx.zone.findMany({ where: zoneWhere, select: { id: true, code: true, name: true }, orderBy: { code: "asc" } });
  const zoneIds = zones.map((zone) => zone.id);
  const scope = { zoneId: { in: zoneIds } };
  const stock = { ...scope, active: true, component: { active: true } };
  const unavailable = { ...stock, available: { lte: tx.inventory.fields.reserved } };
  const uncounted = { ...stock, available: null };
  const owned = { ...scope, approverId: userId, requesterId: { not: userId } };
  const [components, stockGroups, emptyGroups, unknownGroups, borrowGroups, overdue, pendingReview, myHandover, myOverdue, myDueToday, members, pendingMembers, activity] = await Promise.all([
    tx.component.count({ where: { active: true, stock: { some: stock } } }),
    tx.inventory.groupBy({ by: ["zoneId"], where: stock, _count: { _all: true } }),
    tx.inventory.groupBy({ by: ["zoneId"], where: unavailable, _count: { _all: true } }),
    tx.inventory.groupBy({ by: ["zoneId"], where: uncounted, _count: { _all: true } }),
    tx.borrowRequest.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    tx.borrowRequest.count({ where: { ...scope, status: { in: [...loaned] }, dueDate: { lt: day } } }),
    tx.borrowRequest.count({ where: { ...scope, status: "PENDING", requesterId: { not: userId } } }),
    tx.borrowRequest.count({ where: { ...owned, status: "APPROVED" } }),
    tx.borrowRequest.count({ where: { ...owned, status: { in: [...loaned] }, dueDate: { lt: day } } }),
    tx.borrowRequest.count({ where: { ...owned, status: { in: [...loaned] }, dueDate: day } }),
    admin ? tx.user.count({ where: { state: "ACTIVE" } }) : Promise.resolve(null),
    admin ? tx.user.count({ where: { state: "PENDING" } }) : Promise.resolve(null),
    tx.borrowEvent.findMany({
      where: { request: scope },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      select: {
        id: true, action: true, createdAt: true,
        actor: { select: { name: true } },
        request: { select: { id: true, code: true, zone: { select: { code: true } } } },
      },
    }),
  ]);
  const count = (rows: typeof stockGroups, id: string) => rows.find((row) => row.zoneId === id)?._count._all ?? 0;
  return {
    components, ...summarize(borrowGroups), overdue, pendingReview, myHandover, myOverdue, myDueToday, members, pendingMembers,
    zones: zones.map((zone) => ({
      code: zone.code, name: zone.name,
      stock: count(stockGroups, zone.id),
      unavailable: count(emptyGroups, zone.id),
      uncounted: count(unknownGroups, zone.id),
    })),
    activity,
  };
}

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  summary(@Req() request: Signed) {
    return this.db.$transaction(async (tx) => {
      const user = await recheckRead(tx, request);
      const day = new Date(today() + "T00:00:00.000Z");
      const tomorrow = new Date(day.getTime() + 86400000);
      const personal = await personalSummary(tx, user.id, day, tomorrow);
      const management = user.role === "MEMBER" ? null : await managementSummary(tx, user.id, user.role === "ADMIN", day);
      return { role: user.role, date: day.toISOString().slice(0, 10), generatedAt: new Date().toISOString(), personal, management };
    }, { timeout: 8000 });
  }
}
