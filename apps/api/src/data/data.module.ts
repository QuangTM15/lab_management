import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { DataController } from "./data.controller";
import { DataExportService } from "./export.service";
import { DataImportService } from "./import.service";
import { DataSheetsService } from "./sheets.service";

@Module({
  imports: [DatabaseModule],
  controllers: [DataController],
  providers: [DataExportService, DataImportService, DataSheetsService],
})
export class DataModule {}
