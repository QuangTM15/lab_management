import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Workbook } = require("exceljs");
const { templates, readImport, excelBuffer } = require("../apps/api/dist/data/template.js");
const template = templates.find((s) => s.code === "B");

async function workbook(rows, header = template.headers) {
  const wb = new Workbook();
  const sheet = wb.addWorksheet(template.title);
  sheet.getRow(4).values = [...header];
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await wb.xlsx.writeBuffer()).toString("base64");
}

const example = [1, "E", "[Ví dụ] Thiết bị", "Test", null, null, null, 100, "cái"];
const actual = [2, "X", "ESP32 thử nghiệm", "Vi điều khiển", null, "3.3V", "Tủ B", null, "cái", "Tốt"];

test("Import retains unknown quantities and skips example rows", async () => {
  const result = await readImport(await workbook([example, actual]), "B");
  assert.equal(result.examples, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].row, 6);
  assert.equal(result.rows[0].quantity, "");
  assert.equal(result.rows[0].name, actual[2]);
});

test("Duplicate protection fingerprint ignores row order and workbook serialization", async () => {
  const other = [3, "Y", "Thiết bị thứ hai", "Test", null, null, null, 4, "cái"];
  const first = await readImport(await workbook([actual, other]), "B");
  const second = await readImport(await workbook([other, actual]), "B");
  assert.equal(first.sourceHash, second.sourceHash);
});

test("Rejects incorrect template and formulas", async () => {
  await assert.rejects(readImport(await workbook([actual], ["STT", "Wrong"]), "B"));
  const formula = [...actual];
  formula[7] = { formula: "1+1", result: 2 };
  await assert.rejects(readImport(await workbook([formula]), "B"), /công thức/);
  await assert.rejects(readImport(Buffer.from("not an xlsx").toString("base64"), "B"));
});

test("Export preserves template headers and emits text rather than formulas", async () => {
  const input = [{ title: template.title, headers: template.headers, rows: [actual.map((v) => v ?? null)] }];
  const exported = await excelBuffer(input);
  const result = await readImport(exported.toString("base64"), "B");
  assert.equal(result.rows[0].name, actual[2]);
  assert.equal(result.rows[0].quantity, "");
});

test("rejects inconsistent ZIP metadata and extreme spreadsheet coordinates", async () => {
  const file = Buffer.from(await workbook([actual]), "base64");
  // Change the local name without modifying the central directory.
  file[30] ^= 1;
  await assert.rejects(readImport(file.toString("base64"), "B"));
  const wb = new Workbook();
  const sheet = wb.addWorksheet(template.title);
  sheet.getRow(4).values = [...template.headers];
  sheet.getCell("A20001").value = "too far";
  await assert.rejects(readImport(Buffer.from(await wb.xlsx.writeBuffer()).toString("base64"), "B"));
});
