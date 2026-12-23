import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";
import { InventoryManageService } from "./inventory.manage";
import { InventoryCountService } from "./inventory.count";
import { InventoryArchiveService } from "./inventory.archive";

@Module({
  imports: [DatabaseModule],
  controllers: [InventoryController],
  providers: [
    InventoryService,
    InventoryManageService,
    InventoryCountService,
    InventoryArchiveService,
  ],
})
export class InventoryModule {}