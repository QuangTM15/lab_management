import { DashboardController } from "./dashboard/dashboard.controller";
import { DataModule } from "./data/data.module";
import { BorrowModule } from "./borrow/borrow.module";
import { Limits } from "./auth/limits";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { HealthModule } from "./health/health.module";
import { InventoryModule } from "./inventory/inventory.module";
import { DatabaseModule } from "./database/database.module";
import { AccessGuard } from "./auth/access.guard";
import { AuthController } from "./auth/auth.controller";
import { AccountsController } from "./auth/accounts.controller";
import { MailModule } from "./auth/mail.module";
@Module({
  imports: [HealthModule, InventoryModule, DatabaseModule, BorrowModule, DataModule, MailModule],
  controllers: [AuthController, AccountsController, DashboardController],
  providers: [Limits, { provide: APP_GUARD, useClass: AccessGuard }],
})
export class AppModule {}
