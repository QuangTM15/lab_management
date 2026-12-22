import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";
import { InventoryManageService } from "./inventory.manage";

@Module({
  imports: [DatabaseModule],
  controllers: [InventoryController],
  providers: [
    InventoryService,
    InventoryManageService,
  ],
})
export class InventoryModule {}