import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { InventoryModule } from "./inventory/inventory.module";

@Module({
  imports: [HealthModule, InventoryModule],
})
export class AppModule {}
