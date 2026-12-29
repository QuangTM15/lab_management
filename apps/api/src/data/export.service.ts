import { BadRequestException, Injectable } from "@nestjs/common";
import { z } from "zod";
import { audit, recheckRead, type Signed, type Tx } from "../auth/policy";
import { PrismaService } from "../database/prisma.service";
import { parseInventory } from "../inventory/inventory.validation";
import { borrowTemplate, excelBuffer, templates, type DataTab } from "./template";

const formatTime = (d: Date | null) => d ? new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
}).format(d) : null;
const formatDate = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const MAX_EXPORT = 12000;
const reportSchema = z.strictObject({
  from: z.iso.date(), to: z.iso.date(),
  types: z.array(z.enum(["INVENTORY", "BORROW", "ACCOUNT", "DATA", "SECURITY", "CATALOG"])).min(1).max(6),
});
const borrowLabels: Record<string, string> = {
  BORROWED: "Đang mượn", PARTIALLY_RETURNED: "Trả một phần", COMPLETED: "Đã trả", ISSUE: "Đã xử lý thiếu/hỏng",
};

export async function catalogTabs(tx: Tx): Promise<DataTab[]> {
  const stocks = await tx.inventory.findMany({
    where: { active: true, component: { active: true } },
    include: { zone: true, component: { include: { category: true } } },
    orderBy: [{ component: { name: "asc" } }, { id: "asc" }],
    take: MAX_EXPORT + 1,
  });
  const loans = await tx.borrowItem.findMany({
    where: { request: { handedAt: { not: null } } },
    include: { inventory: { include: { component: true } }, request: {
      include: { zone: true, requester: { select: { name: true } }, approver: { select: { name: true } },
        events: { where: { action: "RETURN" }, orderBy: { createdAt: "desc" }, take: 1,
          include: { actor: { select: { name: true } } } } },
    } },
    orderBy: [{ request: { handedAt: "asc" } }, { id: "asc" }],
    take: MAX_EXPORT + 1,
  });
  if (stocks.length + loans.length > MAX_EXPORT) throw new BadRequestException("Dữ liệu vượt giới hạn xuất một lần.");
  const tabs: DataTab[] = templates.map((template) => ({
    title: template.title, headers: template.headers,
    rows: stocks.filter((s) => s.zone.code === template.code).map((s, i) => {
      const c = s.component;
      return template.code === "TOOLS" ? [
        i + 1, c.legacyCode, c.name, c.model, c.category.name, s.location,
        s.available, c.unit, c.specs, s.condition,
        [s.available === null ? "Chưa kiểm kê" : `Có thể mượn: ${s.available - s.reserved}`, s.note].filter(Boolean).join(" · "),
      ] : [
        i + 1, c.legacyCode, c.name, c.category.name, c.description, c.specs, s.location,
        s.available, c.unit, s.condition, s.referencePrice === null ? null : Number(s.referencePrice),
        c.datasheet, [s.note, s.reserved ? `Đã giữ chỗ: ${s.reserved}` : null].filter(Boolean).join(" · ") || null,
      ];
    }),
  }));
  tabs.push({ ...borrowTemplate, rows: loans.map((i, n) => {
    const r = i.request, last = r.events[0];
    return [n + 1, formatTime(r.handedAt), i.inventory.component.legacyCode,
      i.name, r.zone.code, i.quantity, r.requester.name, r.purpose, r.approver?.name ?? null,
      formatDate(r.dueDate), formatTime(r.completedAt ?? last?.createdAt ?? null),
      [borrowLabels[r.status] ?? r.status, `Phiếu ${r.code}`,
        `Đủ: ${i.returned}; hỏng: ${i.damaged}; mất: ${i.lost}`,
        last ? `Nhận lại: ${last.actor.name}` : null, last?.note].filter(Boolean).join(" · "),
    ];
  }) });
  return tabs;
}

function parseAction(action: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(action);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch { /* Older account audit entries are plain text. */ }
  return { event: action, module: "ACCOUNT" };
}
function str(value: unknown) {
  return value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
}
function eventModule(data: Record<string, unknown>) {
  if (typeof data.module === "string") return data.module;
  const event = String(data.event ?? "");
  return /^(INVENTORY_|COMPONENT_)/.test(event) ? "INVENTORY" :
    /^BORROW_/.test(event) ? "BORROW" : "ACCOUNT";
}

@Injectable()
export class DataExportService {
  constructor(private readonly db: PrismaService) {}

  async catalog(request: Signed) {
    const tabs = await this.db.$transaction(async (tx) => {
      const user = await recheckRead(tx, request, true);
      const result = await catalogTabs(tx);
      await audit(tx, user.id, user.id, JSON.stringify({ schemaVersion: 1, module: "DATA", event: "EXCEL_EXPORT" }));
      return result;
    }, { timeout: 30000, isolationLevel: "RepeatableRead" });
    return excelBuffer(tabs);
  }

  async report(request: Signed, body: unknown) {
    const input = parseInventory(reportSchema, body);
    const from = new Date(input.from + "T00:00:00+07:00");
    const to = new Date(input.to + "T00:00:00+07:00");
    to.setUTCDate(to.getUTCDate() + 1);
    if (to <= from || to.getTime() - from.getTime() > 366 * 86400000)
      throw new BadRequestException("Khoảng thời gian báo cáo phải từ 1 đến 366 ngày.");
    const tabs = await this.db.$transaction(async (tx) => {
      const user = await recheckRead(tx, request, true);
      const logs = input.types.some((t) => t !== "CATALOG") ? await tx.auditLog.findMany({ where: { at: { gte: from, lt: to } },
        orderBy: { at: "desc" }, take: MAX_EXPORT + 1 }) : [];
      const security = input.types.includes("SECURITY") ? await tx.securityEvent.findMany({
        where: { at: { gte: from, lt: to } }, orderBy: { at: "desc" }, take: MAX_EXPORT + 1,
        select: { at: true, userId: true, kind: true },
      }) : [];
      if (logs.length + security.length > MAX_EXPORT) throw new BadRequestException("Quá nhiều hoạt động, hãy chọn khoảng ngày ngắn hơn.");
      const users = await tx.user.findMany({ select: { id: true, name: true } });
      const names = new Map(users.map((u) => [u.id, u.name]));
      const rows: DataTab["rows"] = [];
      const selected = new Set<string>(input.types);
      for (const log of logs) {
        const data = parseAction(log.action);
        const module = eventModule(data);
        if (!selected.has(module)) continue;
        rows.push([formatTime(log.at), module, str(data.event), names.get(log.actor) ?? log.actor,
          str(data.zoneCode), str(data.componentName) || log.target, str(data.difference),
          str(data.before).slice(0, 30000), str(data.after ?? data.details).slice(0, 30000),
          str(data.note).slice(0, 30000)]);
      }
      for (const log of security) rows.push([formatTime(log.at), "SECURITY", log.kind,
        log.userId ? names.get(log.userId) ?? log.userId : null, null, null, null, null, null, null]);
      await audit(tx, user.id, user.id, JSON.stringify({ schemaVersion: 1, module: "DATA", event: "REPORT_EXPORT",
        from: input.from, to: input.to, types: input.types, count: rows.length }));
      const result: DataTab[] = input.types.includes("CATALOG") ? (await catalogTabs(tx)).filter((t) => t.title !== borrowTemplate.title) : [];
      if (input.types.some((t) => t !== "CATALOG")) result.push({ title: "Bao_cao_hoat_dong", headers: [
        "Thời gian", "Phân loại", "Hoạt động", "Người thực hiện", "Khu vực", "Đối tượng",
        "Chênh lệch", "Trước", "Sau / Chi tiết", "Ghi chú",
      ], rows });
      return result;
    }, { timeout: 30000, isolationLevel: "RepeatableRead" });
    return excelBuffer(tabs);
  }
}
