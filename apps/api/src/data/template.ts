import { BadRequestException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { Workbook, type Cell, type CellValue } from "exceljs";
import { normalizeName } from "../inventory/inventory.search";

export const MAX_QUANTITY = 2147483647;
export const MAX_ROWS = 1000;
export const MAX_FILE = 2 * 1024 * 1024;

export const inventoryHeaders = [
  "STT", "Mã LK", "Tên linh kiện", "Phân nhóm", "Chức năng / Mô tả",
  "Thông số kỹ thuật chính", "Vị trí lưu trữ", "Số lượng tồn",
  "Đơn vị tính", "Tình trạng", "Đơn giá tham khảo (đ)",
  "Link Tra cứu / Datasheet", "Người quản lý / Ghi chú",
];
export const toolHeaders = [
  "STT", "Mã TB", "Tên dụng cụ / Thiết bị", "Hãng / Model", "Phân loại",
  "Vị trí để", "Số lượng", "Đơn vị", "Phụ kiện kèm theo",
  "Tình trạng hoạt động", "Trạng thái sử dụng",
];
export const borrowHeaders = [
  "STT", "Ngày mượn", "Mã LK / TB", "Tên linh kiện / Thiết bị",
  "Khu vực / Loại", "Số lượng", "Người mượn", "Mục đích / Đề tài",
  "Người duyệt bàn giao", "Hạn trả", "Ngày trả thực tế",
  "Tình trạng khi trả & Ghi chú",
];
export const templates = [
  { code: "A", title: "Khu_A_CoBan_MienPhi", headers: inventoryHeaders },
  { code: "B", title: "Khu_B_Module_ThanhVien", headers: inventoryHeaders },
  { code: "C", title: "Khu_C_DuAn_NghienCuu", headers: inventoryHeaders },
  { code: "D", title: "Khu_D_ThietBi_DacBiet", headers: inventoryHeaders },
  { code: "TOOLS", title: "Dung_Cu_Thiet_Bi", headers: toolHeaders },
] as const;
export const borrowTemplate = { title: "Nhat_Ky_Muon_Tra", headers: borrowHeaders };
export type DataCell = string | number | null;
export type DataTab = { title: string; headers: readonly string[]; rows: DataCell[][] };
export type ImportRow = {
  row: number;
  legacyCode: string;
  name: string;
  model: string;
  category: string;
  description: string;
  specs: string;
  location: string;
  quantity: string;
  unit: string;
  condition: string;
  price: string;
  datasheet: string;
  note: string;
};
export const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const headerMatches = (actual: unknown[], expected: readonly string[]) =>
  expected.every((h, i) => normalizeName(String(actual[i] ?? "")) === normalizeName(h));

const badFile = () => new BadRequestException("File Excel không hợp lệ, quá lớn hoặc chứa nội dung không được hỗ trợ.");

// XLSX is ZIP. Reject encrypted/ZIP64 archives and bound actual decompression
// before ExcelJS parses the file. Never evaluate imported formulas.
function validateArchive(buffer: Buffer) {
  try {
    const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0 || end + 22 > buffer.length) throw badFile();
    const count = buffer.readUInt16LE(end + 10);
    const size = buffer.readUInt32LE(end + 12);
    let offset = buffer.readUInt32LE(end + 16);
    if (buffer.readUInt16LE(end + 4) || buffer.readUInt16LE(end + 6) ||
        count > 400 || count === 0 || offset + size !== end) throw badFile();
    let total = 0;
    const names = new Set<string>();
    for (let i = 0; i < count; i++) {
      if (offset + 46 > end || buffer.readUInt32LE(offset) !== 0x02014b50) throw badFile();
      const flags = buffer.readUInt16LE(offset + 8);
      const method = buffer.readUInt16LE(offset + 10);
      const compressed = buffer.readUInt32LE(offset + 20);
      const expanded = buffer.readUInt32LE(offset + 24);
      const nameLength = buffer.readUInt16LE(offset + 28);
      const extra = buffer.readUInt16LE(offset + 30);
      const comment = buffer.readUInt16LE(offset + 32);
      const local = buffer.readUInt32LE(offset + 42);
      const entry = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);
      if ((flags & 1) || ![0, 8].includes(method) || expanded > 24 * 1024 * 1024 ||
          total + expanded > 48 * 1024 * 1024 || names.has(entry) ||
          entry.includes("..") || entry.startsWith("/") || /vbaProject|externalLinks/i.test(entry) ||
          local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) throw badFile();
      names.add(entry);
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      if (start + compressed > buffer.length || buffer.readUInt16LE(local + 8) !== method) throw badFile();
      const bytes = buffer.subarray(start, start + compressed);
      const actual = method === 0 ? bytes : inflateRawSync(bytes, { maxOutputLength: Math.max(1, expanded) });
      if (actual.length !== expanded) throw badFile();
      total += expanded;
      offset += 46 + nameLength + extra + comment;
    }
    if (offset !== end || !names.has("xl/workbook.xml")) throw badFile();
  } catch {
    throw badFile();
  }
}

function cellText(cell: Cell, url = false, cachedNote = false): string {
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    return String(value).trim();
  if (typeof value === "object" && "hyperlink" in value)
    return String(url ? value.hyperlink : value.text).trim();
  if (typeof value === "object" && "richText" in value)
    return value.richText.map((run) => run.text).join("").trim();
  if (typeof value === "object" && ("formula" in value || "sharedFormula" in value)) {
    // The Lab template has prefilled IF formulas in the note column.
    // Keep their cached text only; never execute formulas or trust computed quantities.
    if (cachedNote) return typeof value.result === "string" ? value.result.trim() : "";
    throw new BadRequestException(`Dòng ${cell.row}: không nhập công thức Excel. Hãy dán giá trị tĩnh.`);
  }
  throw new BadRequestException(`Dòng ${cell.row}: ô dữ liệu không hợp lệ.`);
}

export async function readImport(base64: string, code: string) {
  const template = templates.find((t) => t.code === code);
  if (!template) throw new BadRequestException("Khu vực không thuộc mẫu Excel.");
  if (base64.length > Math.ceil(MAX_FILE / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    throw badFile();
  const buffer = Buffer.from(base64, "base64");
  if (buffer.length > MAX_FILE) throw badFile();
  validateArchive(buffer);
  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(new Uint8Array(buffer).buffer);
  } catch {
    throw badFile();
  }
  const sheet = workbook.getWorksheet(template.title);
  if (!sheet || !headerMatches(template.headers.map((_, i) => cellText(sheet.getCell(4, i + 1))), template.headers))
    throw new BadRequestException(`Không tìm thấy đúng mẫu tab "${template.title}" (hàng tiêu đề 4).`);
  const rows: ImportRow[] = [];
  let examples = 0;
  if (sheet.rowCount > 20000) throw new BadRequestException("Tab có quá nhiều dòng. Hãy thu gọn file.");
  for (let n = 5; n <= sheet.rowCount; n++) {
    const get = (i: number, url = false) => cellText(sheet.getCell(n, i), url, code !== "TOOLS" && i === 13);
    const name = get(3);
    if (/^\s*\[\s*v[ií]\s*d[uụ]\s*\]/iu.test(name)) {
      examples++;
      continue;
    }
    const raw = template.headers.slice(1).map((_, i) => get(i + 2, code !== "TOOLS" && i + 2 === 12));
    if (!raw.some(Boolean)) continue;
    if (raw.some((s) => s.length > 4000 || s.includes("\0")))
      throw new BadRequestException(`Dòng ${n}: có ô quá dài hoặc chứa ký tự không hợp lệ.`);
    const row: ImportRow = code === "TOOLS" ? {
      row: n, legacyCode: get(2), name, model: get(4), category: get(5),
      description: "", specs: get(9), location: get(6), quantity: get(7),
      unit: get(8), condition: get(10), price: "", datasheet: "", note: get(11),
    } : {
      row: n, legacyCode: get(2), name, model: "", category: get(4),
      description: get(5), specs: get(6), location: get(7), quantity: get(8),
      unit: get(9), condition: get(10), price: get(11), datasheet: get(12, true), note: get(13),
    };
    rows.push(row);
    if (rows.length > MAX_ROWS) throw new BadRequestException(`Tối đa ${MAX_ROWS} dòng mỗi lần nhập.`);
  }
  const sourceHash = fingerprint(rows.map(({ row: _row, ...data }) => {
    void _row;
    return data;
  }).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
  return { rows, examples, sourceHash };
}

export async function excelBuffer(tabs: DataTab[]): Promise<Buffer> {
  const workbook = new Workbook();
  workbook.creator = "AI Robotics Lab";
  const guide = workbook.addWorksheet("00_TongQuan_LienHe");
  guide.getCell("A1").value = "AI ROBOTICS LAB";
  guide.getCell("A1").font = { bold: true, size: 18, color: { argb: "FF087E77" } };
  guide.getCell("A3").value = "Dữ liệu xuất từ hệ thống. Số lượng trống = chưa kiểm kê.";
  guide.getCell("A4").value = "Nhập Excel là bổ sung số lượng, không phải khôi phục hoặc đồng bộ hai chiều.";
  guide.getColumn(1).width = 100;
  for (const tab of tabs) {
    const sheet = workbook.addWorksheet(tab.title, { views: [{ state: "frozen", ySplit: 4 }] });
    sheet.mergeCells(1, 1, 1, tab.headers.length);
    sheet.getCell(1, 1).value = tab.title.replace(/_/g, " ");
    sheet.getCell(1, 1).font = { bold: true, size: 17, color: { argb: "FF087E77" } };
    sheet.getRow(1).height = 28;
    const header = sheet.getRow(4);
    header.values = [...tab.headers];
    header.height = 32;
    header.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF087E77" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: tab.headers.length } };
    tab.headers.forEach((h, i) => { sheet.getColumn(i + 1).width = i === 0 ? 7 : Math.max(14, Math.min(44, h.length + 8)); });
    for (const values of tab.rows) {
      const row = sheet.addRow(values as CellValue[]);
      row.alignment = { vertical: "top", wrapText: true };
      if (row.number % 2 === 0) row.eachCell((c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F7F6" } };
      });
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
