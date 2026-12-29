import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { JWT } from "google-auth-library";
import { z } from "zod";
import { audit, recheck, recheckRead, type Signed } from "../auth/policy";
import { PrismaService } from "../database/prisma.service";
import { parseInventory } from "../inventory/inventory.validation";
import { catalogTabs } from "./export.service";
import { borrowTemplate, headerMatches, templates, type DataTab } from "./template";

const base = "https://sheets.googleapis.com/v4/spreadsheets/";
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{20,150}$/);
const saveSchema = z.strictObject({ url: z.string().trim().max(500) });
const syncSchema = z.strictObject({ spreadsheetId: idSchema, confirm: z.literal(true) });
const sheetSchema = z.object({
  properties: z.object({ title: z.string() }),
  sheets: z.array(z.object({ properties: z.object({
    sheetId: z.number(), title: z.string(),
    gridProperties: z.object({ rowCount: z.number(), columnCount: z.number() }).optional(),
  }) })),
});
type Sheet = z.infer<typeof sheetSchema>["sheets"][number]["properties"];
type Connection = { id: string; title: string; sheets: Sheet[]; token: string };
const templateTabs = [...templates, borrowTemplate];
const lockDuration = 10 * 60 * 1000;
const busy = (s: { syncState: string; startedAt: Date | null } | null) =>
  s?.syncState === "SYNCING" && !!s.startedAt && Date.now() - s.startedAt.getTime() < lockDuration;
const googleError = (status: number) => new BadRequestException(
  status === 403 || status === 404
    ? "Không truy cập được Google Sheet. Kiểm tra quyền Editor của service account và Sheets API."
    : status === 400
      ? "Google không chấp nhận bảng tính. Hãy chuyển file Excel thành Google Sheets gốc và kiểm tra mẫu."
      : "Google Sheets chưa xử lý được yêu cầu. Vui lòng thử lại sau.",
);

function spreadsheetId(url: string) {
  try {
    const parsed = new URL(url);
    const match = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,150})\/(?:edit|view)?$/.exec(parsed.pathname);
    if (parsed.protocol !== "https:" || parsed.hostname !== "docs.google.com" ||
      parsed.username || parsed.password || parsed.port || !match) throw new Error();
    return match[1]!;
  } catch {
    throw new BadRequestException("Dán link Google Sheets dạng https://docs.google.com/spreadsheets/d/…/edit.");
  }
}

@Injectable()
export class DataSheetsService {
  constructor(private readonly db: PrismaService) {}

  private async credentials() {
    const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
    if (!file) throw new ServiceUnavailableException("Chưa cấu hình GOOGLE_SERVICE_ACCOUNT_FILE trên máy chủ.");
    try {
      const data = z.object({ type: z.literal("service_account"), client_email: z.email(),
        private_key: z.string().min(100), }).parse(JSON.parse(await readFile(file, "utf8")));
      return { email: data.client_email, key: data.private_key };
    } catch {
      throw new ServiceUnavailableException("Không đọc được thông tin service account trên máy chủ.");
    }
  }

  private async accessToken() {
    const credentials = await this.credentials();
    try {
      const auth = new JWT({ email: credentials.email, key: credentials.key,
        scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
      const { token } = await auth.getAccessToken();
      if (!token) throw new Error();
      return token;
    } catch {
      throw new ServiceUnavailableException("Không xác thực được service account Google.");
    }
  }

  private async google(token: string, url: string, body?: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: body === undefined ? "GET" : "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: "error", signal: AbortSignal.timeout(45000),
      });
    } catch {
      throw new ServiceUnavailableException("Không kết nối được Google Sheets. Kiểm tra bảng trước khi thử lại.");
    }
    if (!response.ok) throw googleError(response.status);
    return response.json();
  }

  private async inspect(id: string): Promise<Connection> {
    const token = await this.accessToken();
    const raw = await this.google(token, base + id + "?fields=properties(title),sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))");
    const parsed = sheetSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException("Không đọc được cấu trúc Google Sheets.");
    const sheets = parsed.data.sheets.map((s) => s.properties);
    const ranges = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
    for (const template of templateTabs) {
      const sheet = sheets.find((s) => s.title === template.title);
      if (!sheet?.gridProperties || sheet.gridProperties.columnCount < template.headers.length || sheet.gridProperties.rowCount < 4)
        throw new BadRequestException(`Thiếu tab hoặc cột trong mẫu: ${template.title}`);
      ranges.append("ranges", `'${template.title}'!A4:${String.fromCharCode(64 + template.headers.length)}4`);
    }
    const result = z.object({ valueRanges: z.array(z.object({ values: z.array(z.array(z.unknown())).optional() })) })
      .safeParse(await this.google(token, base + id + "/values:batchGet?" + ranges));
    if (!result.success || templateTabs.some((tab, i) =>
      !headerMatches(result.data.valueRanges[i]?.values?.[0] ?? [], tab.headers)))
      throw new BadRequestException("Tiêu đề hàng 4 không đúng mẫu. Google Sheet chưa được thay đổi.");
    return { id, title: parsed.data.properties.title, sheets, token };
  }

  async status(request: Signed) {
    const setting = await this.db.$transaction(async (tx) => {
      await recheckRead(tx, request, true);
      return tx.dataSheetSetting.findUnique({ where: { id: 1 } });
    });
    let serviceEmail: string | null = null;
    try { serviceEmail = (await this.credentials()).email; } catch { /* Not configured. */ }
    return { serviceEmail, setting: setting ? {
      spreadsheetId: setting.spreadsheetId, title: setting.title, syncedAt: setting.syncedAt,
      syncedRows: setting.syncedRows, syncState: setting.syncState === "SYNCING" && !busy(setting) ? "FAILED" : setting.syncState,
    } : null };
  }

  async save(request: Signed, body: unknown) {
    const input = parseInventory(saveSchema, body);
    const id = spreadsheetId(input.url);
    await this.db.$transaction(async (tx) => { await recheck(tx, request, true); });
    const connection = await this.inspect(id);
    await this.db.$transaction(async (tx) => {
      const user = await recheck(tx, request, true);
      const old = await tx.dataSheetSetting.findUnique({ where: { id: 1 } });
      if (busy(old)) throw new ConflictException("Đang đồng bộ, vui lòng đợi hoàn tất.");
      await tx.dataSheetSetting.upsert({ where: { id: 1 }, create: { id: 1, spreadsheetId: id, title: connection.title },
        update: { spreadsheetId: id, title: connection.title, syncState: "READY",
          syncedAt: old?.spreadsheetId === id ? old.syncedAt : null,
          syncedRows: old?.spreadsheetId === id ? old.syncedRows : null,
          syncRunId: null, startedAt: null } });
      await audit(tx, user.id, user.id, JSON.stringify({ schemaVersion: 1, module: "DATA", event: "SHEET_CONFIG", spreadsheetId: id }));
    });
    return this.status(request);
  }

  private async overwrite(connection: Connection, tabs: DataTab[]) {
    const requests: unknown[] = [];
    for (const tab of tabs) {
      const sheet = connection.sheets.find((s) => s.title === tab.title)!;
      const actual = sheet.gridProperties!.rowCount;
      const required = Math.max(5, tab.rows.length + 4);
      if (required > actual) requests.push({ appendDimension: {
        sheetId: sheet.sheetId, dimension: "ROWS", length: required - actual,
      } });
      // A single atomic batch fills the current snapshot and clears old trailing values.
      // Formatting, headers, and any columns outside the fixed template stay unchanged.
      requests.push({ updateCells: {
        range: { sheetId: sheet.sheetId, startRowIndex: 4, endRowIndex: Math.max(actual, required),
          startColumnIndex: 0, endColumnIndex: tab.headers.length },
        rows: tab.rows.map((row) => ({ values: row.map((cell) => cell === null ? {} : {
          userEnteredValue: typeof cell === "number" ? { numberValue: cell } : { stringValue: cell },
        }) })),
        fields: "userEnteredValue",
      } });
    }
    const body = { requests };
    if (Buffer.byteLength(JSON.stringify(body)) > 8 * 1024 * 1024)
      throw new BadRequestException("Bảng dữ liệu quá lớn để đồng bộ một lần.");
    await this.google(connection.token, base + connection.id + ":batchUpdate", body);
  }

  async sync(request: Signed, body: unknown) {
    const input = parseInventory(syncSchema, body);
    const runId = randomUUID();
    const snapshot = await this.db.$transaction(async (tx) => {
      const user = await recheck(tx, request, true);
      const setting = await tx.dataSheetSetting.findUnique({ where: { id: 1 } });
      if (!setting || setting.spreadsheetId !== input.spreadsheetId)
        throw new ConflictException("Bảng tính đã thay đổi. Tải lại cài đặt.");
      if (busy(setting)) throw new ConflictException("Đang có một lần đồng bộ khác.");
      const tabs = await catalogTabs(tx);
      await tx.dataSheetSetting.update({ where: { id: 1 }, data: { syncState: "SYNCING", syncRunId: runId, startedAt: new Date() } });
      return { actorId: user.id, setting, tabs };
    }, { timeout: 30000 });
    let succeeded = false;
    const rows = snapshot.tabs.reduce((sum, t) => sum + t.rows.length, 0);
    try {
      const connection = await this.inspect(snapshot.setting.spreadsheetId);
      await this.db.$transaction(async (tx) => {
        await recheck(tx, request, true);
        const setting = await tx.dataSheetSetting.findUnique({ where: { id: 1 } });
        if (setting?.syncRunId !== runId) throw new ConflictException("Lần đồng bộ đã hết hiệu lực.");
      });
      await this.overwrite(connection, snapshot.tabs);
      succeeded = true;
    } finally {
      await this.db.$transaction(async (tx) => {
        // Finalize even if the initiating browser disconnected or its session expired.
        const updated = await tx.dataSheetSetting.updateMany({ where: { id: 1, syncRunId: runId },
          data: { syncState: succeeded ? "SUCCESS" : "FAILED", syncRunId: null, startedAt: null,
            ...(succeeded ? { syncedAt: new Date(), syncedRows: rows } : {}) } });
        if (updated.count) await audit(tx, snapshot.actorId, snapshot.actorId, JSON.stringify({
          schemaVersion: 1, module: "DATA", event: succeeded ? "SHEET_SYNC" : "SHEET_SYNC_FAILED",
          spreadsheetId: snapshot.setting.spreadsheetId, rows: succeeded ? rows : null,
        }));
      });
    }
    return { rows, syncedAt: new Date().toISOString() };
  }
}
