import { BadRequestException, ConflictException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { audit, id, type Signed, type Tx } from "../auth/policy";
import { requireZoneAccess } from "../auth/zone.policy";
import { PrismaService } from "../database/prisma.service";
import { writeInventoryAudit } from "../inventory/inventory.audit";
import { normalizeName } from "../inventory/inventory.search";
import { parseInventory } from "../inventory/inventory.validation";
import { fingerprint, MAX_FILE, MAX_QUANTITY, MAX_ROWS, readImport, type ImportRow } from "./template";

const uploadSchema = z.strictObject({
  zoneId: id,
  fileName: z.string().trim().min(1).max(200).regex(/\.xlsx$/i),
  file: z.string().min(1).max(Math.ceil(MAX_FILE / 3) * 4),
});
const value = z.string().trim().max(4000).refine((s) => !s.includes("\0"));
const rowSchema = z.strictObject({
  row: z.number().int().min(5).max(20000),
  legacyCode: value, name: value, model: value, category: value,
  description: value, specs: value, location: value, quantity: value,
  unit: value, condition: value, price: value, datasheet: value, note: value,
});
const reviseSchema = z.strictObject({ draftId: id, version: id, row: rowSchema });
const commitSchema = z.strictObject({
  draftId: id,
  version: id,
  decisions: z.array(z.strictObject({
    row: z.number().int().min(5),
    action: z.enum(["CREATE", "USE", "SKIP"]),
    componentId: id.optional(),
  })).min(1).max(MAX_ROWS),
});

const norm = normalizeName;
function identity(row: { name: string; model?: string | null; specs?: string | null; category: string }) {
  return [row.name, row.model ?? "", row.specs ?? "", row.category].map(norm).join("\u001f");
}
function tokens(s: string) {
  return norm(s).split(/[^a-z0-9]+/u).filter(Boolean);
}
function trigrams(s: string) {
  const plain = "  " + norm(s).replace(/[^a-z0-9]+/g, " ") + "  ";
  return new Set(Array.from({ length: plain.length - 2 }, (_, i) => plain.slice(i, i + 3)));
}
function similarity(a: string, b: string) {
  const x = trigrams(a), y = trigrams(b);
  const shared = [...x].filter((t) => y.has(t)).length;
  const ta = tokens(a), tb = tokens(b);
  const overlap = ta.filter((t) => tb.includes(t)).length / Math.max(ta.length, tb.length, 1);
  const compact = (s: string) => tokens(s).sort().join("");
  return Math.max(2 * shared / Math.max(x.size + y.size, 1), overlap * 0.92,
    compact(a) === compact(b) && compact(a) ? 0.97 : 0);
}
function numberOrNull(s: string, price = false) {
  if (!s || ["-", "—", "?", "chua kiem ke", "chua ro", "n/a"].includes(norm(s))) return null;
  if (!(price ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/).test(s)) return NaN;
  const n = Number(s);
  return n <= (price ? 999999999999.99 : MAX_QUANTITY) ? n : NaN;
}
function issues(row: ImportRow, zoneCode: string) {
  const errors: string[] = [];
  if (!row.name || row.name.length > 180) errors.push("Tên linh kiện (1–180 ký tự)");
  if (!row.category || row.category.length > 100) errors.push("Phân nhóm (1–100 ký tự)");
  if (!row.unit || row.unit.length > 32) errors.push("Đơn vị (1–32 ký tự)");
  if (zoneCode !== "A" && !row.condition) errors.push("Thiếu tình trạng");
  if (row.condition.length > 80 || row.location.length > 500 || row.note.length > 2000 ||
      row.model.length > 100 || row.legacyCode.length > 100) errors.push("Một số trường vượt độ dài cho phép");
  if (Number.isNaN(numberOrNull(row.quantity))) errors.push("Số lượng phải là số nguyên không âm hoặc để trống");
  if (Number.isNaN(numberOrNull(row.price, true))) errors.push("Đơn giá không hợp lệ");
  if (row.datasheet && !/^https?:\/\/[^\s]+$/i.test(row.datasheet)) errors.push("Link tra cứu phải là HTTP/HTTPS");
  return errors;
}

type Candidate = {
  componentId: string;
  inventoryId: string | null;
  name: string;
  model: string | null;
  specs: string | null;
  category: string;
  unit: string;
  location: string | null;
  available: number | null;
  archived: boolean;
  active: boolean;
  score: number;
  exact: boolean;
  reason: string | null;
  revision: string;
};
type Reviewed = { data: ImportRow; issues: string[]; candidates: Candidate[]; duplicate: boolean; defaultAction: string };
type Draft = {
  id: string;
  version: string;
  actorId: string;
  zoneId: string;
  zoneCode: string;
  fileName: string;
  sourceHash: string;
  examples: number;
  rows: ImportRow[];
  reviewed: Reviewed[];
  expires: number;
};

@Injectable()
export class DataImportService {
  private readonly drafts = new Map<string, Draft>();
  private analyzing = 0;

  private async analyze<T>(work: () => Promise<T>): Promise<T> {
    if (this.analyzing >= 2) throw new HttpException("Đang xử lý file khác. Vui lòng thử lại.", 429);
    this.analyzing++;
    try { return await work(); } finally { this.analyzing--; }
  }

  constructor(private readonly db: PrismaService) {}

  private prune() {
    for (const [key, draft] of this.drafts) if (draft.expires < Date.now()) this.drafts.delete(key);
    while (this.drafts.size >= 24) {
      const oldest = this.drafts.keys().next().value;
      if (!oldest) break;
      this.drafts.delete(oldest);
    }
  }

  private get(request: Signed, draftId: string, version: string) {
    const draft = this.drafts.get(draftId);
    if (!draft || draft.expires < Date.now() || draft.actorId !== request.account.id)
      throw new NotFoundException("Bản xem trước đã hết hạn. Vui lòng tải lại file.");
    if (draft.version !== version) throw new ConflictException("Bản xem trước đã thay đổi.");
    return draft;
  }

  private result(draft: Draft) {
    return { draftId: draft.id, version: draft.version, fileName: draft.fileName,
      zoneCode: draft.zoneCode, examples: draft.examples, rows: draft.reviewed };
  }

  private async review(tx: Tx, zoneId: string, zoneCode: string, rows: ImportRow[]): Promise<Reviewed[]> {
    const components = await tx.component.findMany({
      select: { id: true, name: true, model: true, specs: true, legacyCode: true, unit: true, active: true,
        updatedAt: true, category: { select: { name: true } },
        stock: { where: { zoneId }, select: { id: true, location: true, available: true, reserved: true, active: true, updatedAt: true } } },
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      const key = identity(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return rows.map((row) => {
      const errors = issues(row, zoneCode);
      const quantity = numberOrNull(row.quantity);
      const candidates: Candidate[] = [];
      if (row.name) for (const c of components) {
        const exact = identity({ ...c, model: row.model ? c.model : "", category: c.category.name }) === identity(row);
        const codeMatch = !!row.legacyCode && norm(c.legacyCode ?? "") === norm(row.legacyCode);
        const score = exact ? 1 : codeMatch ? 0.99 : similarity(row.name, c.name);
        if (score < 0.48) continue;
        const stock = c.stock[0];
        const reason = !c.active ? "Linh kiện đã ngừng sử dụng"
          : norm(row.unit) !== norm(c.unit) ? "Đơn vị khác — chỉnh về đơn vị hiện có"
          : stock && stock.available === null ? "Cần kiểm kê trước khi nhập thêm"
          : stock && (quantity === null || !Number.isFinite(quantity) || quantity <= 0) ? "Nhập thêm cần số lượng > 0"
          : stock && quantity !== null && stock.available !== null && stock.available + quantity > MAX_QUANTITY ? "Vượt giới hạn tồn kho"
          : null;
        candidates.push({ componentId: c.id, inventoryId: stock?.id ?? null, name: c.name, model: c.model,
          specs: c.specs?.slice(0, 500) ?? null, category: c.category.name, unit: c.unit, location: stock?.location ?? null,
          available: stock?.available ?? null, archived: !!stock && !stock.active,
          active: c.active, exact, score, reason,
          revision: fingerprint([c.updatedAt, stock?.updatedAt, stock?.available, stock?.reserved, stock?.active, c.category.name]) });
      }
      candidates.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.componentId.localeCompare(b.componentId));
      const exact = candidates.filter((c) => c.exact);
      const duplicate = (counts.get(identity(row)) ?? 0) > 1;
      const defaultAction = errors.length || duplicate ? "" :
        exact.length === 1 && !exact[0]!.reason && !exact[0]!.archived ? exact[0]!.componentId :
        candidates.length ? "" : "CREATE";
      // Preserve every exact candidate even if the top suggestions are capped.
      return { data: row, issues: errors, candidates: candidates.filter((c, i) => c.exact || i < 8), duplicate, defaultAction };
    });
  }

  preview(request: Signed, body: unknown) {
    return this.analyze(() => this.previewFile(request, body));
  }

  private async previewFile(request: Signed, body: unknown) {
    const input = parseInventory(uploadSchema, body);
    // Check permissions before decompressing.
    const access = await this.db.$transaction((tx) => requireZoneAccess(tx, request, input.zoneId, true));
    const parsed = await readImport(input.file, access.zone.code);
    if (!parsed.rows.length) throw new BadRequestException("Tab không có dòng dữ liệu thực tế (đã bỏ qua dòng ví dụ).");
    const draft = await this.db.$transaction(async (tx) => {
      const { user, zone } = await requireZoneAccess(tx, request, input.zoneId, true);
      if (await tx.dataImportReceipt.findUnique({ where: { zoneId_sourceHash: { zoneId: zone.id, sourceHash: parsed.sourceHash } } }))
        throw new ConflictException("Dữ liệu tab này đã được nhập. Không cộng lại số lượng.");
      const reviewed = await this.review(tx, zone.id, zone.code, parsed.rows);
      return { id: randomUUID(), version: randomUUID(), actorId: user.id, zoneId: zone.id, zoneCode: zone.code,
        fileName: input.fileName, ...parsed, reviewed, expires: Date.now() + 30 * 60 * 1000 };
    }, { timeout: 30000 });
    this.prune();
    for (const [key, previous] of this.drafts) if (previous.actorId === draft.actorId) this.drafts.delete(key);
    this.drafts.set(draft.id, draft);
    return this.result(draft);
  }

  revise(request: Signed, body: unknown) {
    return this.analyze(() => this.reviseDraft(request, body));
  }

  private async reviseDraft(request: Signed, body: unknown) {
    const input = parseInventory(reviseSchema, body);
    const old = this.get(request, input.draftId, input.version);
    if (!old.rows.some((r) => r.row === input.row.row)) throw new BadRequestException("Dòng không tồn tại.");
    const rows = old.rows.map((r) => r.row === input.row.row ? input.row : r);
    const reviewed = await this.db.$transaction(async (tx) => {
      await requireZoneAccess(tx, request, old.zoneId, true);
      return this.review(tx, old.zoneId, old.zoneCode, rows);
    }, { timeout: 30000 });
    this.get(request, input.draftId, input.version);
    const draft = { ...old, rows, reviewed, version: randomUUID(), expires: Date.now() + 30 * 60 * 1000 };
    this.drafts.set(draft.id, draft);
    return this.result(draft);
  }

  async commit(request: Signed, body: unknown) {
    const input = parseInventory(commitSchema, body);
    const draft = this.get(request, input.draftId, input.version);
    const decisions = new Map(input.decisions.map((d) => [d.row, d]));
    if (decisions.size !== draft.rows.length || input.decisions.length !== draft.rows.length ||
        draft.rows.some((r) => !decisions.has(r.row))) throw new BadRequestException("Cần xác nhận hoặc bỏ qua từng dòng.");
    const result = await this.db.$transaction(async (tx) => {
      const { user, zone } = await requireZoneAccess(tx, request, draft.zoneId);
      const previous = await tx.dataImportReceipt.findUnique({ where: { zoneId_sourceHash: { zoneId: zone.id, sourceHash: draft.sourceHash } } });
      if (previous) throw new ConflictException("Dữ liệu đã được nhập, không thực hiện lại.");
      this.get(request, input.draftId, input.version);
      const current = await this.review(tx, zone.id, zone.code, draft.rows);
      const selected = new Set<string>();
      const identities = new Set<string>();
      let applied = 0, created = 0, added = 0, restored = 0, attached = 0;
      const batchId = randomUUID();
      for (const row of current) {
        const d = decisions.get(row.data.row)!;
        if (d.action === "SKIP") continue;
        const fail = (m: string) => new ConflictException(`Dòng ${row.data.row}: ${m}`);
        const data = row.data;
        if (row.issues.length) throw fail(row.issues.join("; "));
        const key = identity(data);
        if (identities.has(key)) throw fail("Trùng linh kiện trong file. Hãy nhập một dòng và bỏ qua các dòng trùng.");
        identities.add(key);
        const qty = numberOrNull(data.quantity);
        const beforeRow = draft.reviewed.find((r) => r.data.row === data.row)!;
        let componentId = d.componentId;
        let stockId: string | null = null;
        let event: "INVENTORY_CREATE" | "INVENTORY_ATTACH" | "INVENTORY_RECEIVE" = "INVENTORY_CREATE";
        let wasArchived = false;
        if (d.action === "CREATE") {
          if (row.candidates.some((c) => c.exact) || row.candidates.some((c) => !beforeRow.candidates.some((old) => old.componentId === c.componentId)))
            throw fail("Có linh kiện trùng hoặc dữ liệu đã thay đổi. Hãy xem trước lại.");
          const categories = await tx.category.findMany();
          const category = categories.find((c) => norm(c.name) === norm(data.category)) ??
            await tx.category.create({ data: { name: data.category } });
          const component = await tx.component.create({ data: {
            name: data.name, model: data.model || null, categoryId: category.id,
            legacyCode: data.legacyCode || null, unit: data.unit,
            description: data.description || null, specs: data.specs || null, datasheet: data.datasheet || null,
          } });
          componentId = component.id;
          created++;
        } else {
          const candidate = row.candidates.find((c) => c.componentId === componentId);
          const old = beforeRow.candidates.find((c) => c.componentId === componentId);
          if (!candidate || !old || old.revision !== candidate.revision) throw fail("Tồn kho đã thay đổi. Vui lòng tải lại file.");
          if (candidate.reason) throw fail(candidate.reason);
          stockId = candidate.inventoryId;
          wasArchived = candidate.archived;
          event = stockId ? "INVENTORY_RECEIVE" : "INVENTORY_ATTACH";
          if (stockId) added++; else attached++;
          if (wasArchived) restored++;
        }
        if (!componentId || selected.has(componentId)) throw fail("Một linh kiện chỉ được nhập một lần trong một đợt.");
        selected.add(componentId);
        const before = stockId ? await tx.inventory.findUniqueOrThrow({ where: { id: stockId } }) : null;
        const stock = stockId
          ? await tx.inventory.update({ where: { id: stockId }, data: {
              available: { increment: qty! },
              ...(wasArchived ? { active: true, archivedAt: null, archivedBy: null } : {}),
            }, include: { component: true } })
          : await tx.inventory.create({ data: {
              componentId, zoneId: zone.id, available: qty,
              lastCountedAt: qty === null ? null : new Date(),
              location: data.location || null, condition: data.condition || null,
              referencePrice: numberOrNull(data.price, true), note: data.note || null,
            }, include: { component: true } });
        const context = { actor: user, targetId: stock.id, inventoryId: stock.id, zone,
          component: stock.component, note: `Excel: ${draft.fileName} · dòng ${data.row}`, batchId, source: "EXCEL_IMPORT" };
        if (wasArchived) await writeInventoryAudit(tx, { ...context, event: "INVENTORY_RESTORE",
          before: { active: false, available: before?.available }, after: { active: true, available: before?.available }, difference: 0 });
        await writeInventoryAudit(tx, { ...context, event,
          before: before ? { available: before.available, reserved: before.reserved } : null,
          after: { available: stock.available, reserved: stock.reserved, active: stock.active },
          difference: qty });
        applied++;
      }
      if (!applied) throw new BadRequestException("Chưa chọn dòng nào để nhập kho.");
      const skipped = draft.rows.length - applied;
      await tx.dataImportReceipt.create({ data: { id: batchId, actorId: user.id, zoneId: zone.id,
        sourceHash: draft.sourceHash, fileName: draft.fileName, applied, skipped } });
      await audit(tx, user.id, batchId, JSON.stringify({ schemaVersion: 1, module: "DATA", event: "EXCEL_IMPORT",
        zoneCode: zone.code, zoneId: zone.id, fileName: draft.fileName, applied, skipped, created, attached, added, restored }));
      return { batchId, applied, skipped, created, attached, added, restored };
    }, { timeout: 60000, maxWait: 10000 });
    this.drafts.delete(draft.id);
    return result;
  }
}
