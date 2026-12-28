import { Body, Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { Admin } from "../auth/access.guard";
import type { Signed } from "../auth/policy";
import { DataExportService } from "./export.service";
import { DataImportService } from "./import.service";
import { DataSheetsService } from "./sheets.service";

@Controller("data")
export class DataController {
  constructor(
    private readonly imports: DataImportService,
    private readonly exports: DataExportService,
    private readonly sheets: DataSheetsService,
  ) {}

  @Post("import/preview")
  preview(@Req() r: Signed, @Body() body: unknown) { return this.imports.preview(r, body); }

  @Post("import/revise")
  revise(@Req() r: Signed, @Body() body: unknown) { return this.imports.revise(r, body); }

  @Post("import/commit")
  commit(@Req() r: Signed, @Body() body: unknown) { return this.imports.commit(r, body); }

  @Admin()
  @Get("export")
  async catalog(@Req() r: Signed, @Res() res: Response) {
    const buffer = await this.exports.catalog(r);
    this.download(res, buffer, "lab-inventory.xlsx");
  }

  @Admin()
  @Post("report")
  async report(@Req() r: Signed, @Body() body: unknown, @Res() res: Response) {
    const buffer = await this.exports.report(r, body);
    this.download(res, buffer, "lab-activity-report.xlsx");
  }

  @Admin()
  @Get("sheets")
  status(@Req() r: Signed) { return this.sheets.status(r); }

  @Admin()
  @Post("sheets/config")
  save(@Req() r: Signed, @Body() body: unknown) { return this.sheets.save(r, body); }

  @Admin()
  @Post("sheets/sync")
  sync(@Req() r: Signed, @Body() body: unknown) { return this.sheets.sync(r, body); }

  private download(res: Response, buffer: Buffer, filename: string) {
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
