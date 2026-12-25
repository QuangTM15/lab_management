import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { Mailer } from "../auth/mailer";
import { BorrowController } from "./borrow.controller";
import { BorrowService } from "./borrow.service";
import { BorrowReminderService } from "./borrow.reminder";
@Module({imports:[DatabaseModule],controllers:[BorrowController],providers:[BorrowService,BorrowReminderService,Mailer]})
export class BorrowModule {}
