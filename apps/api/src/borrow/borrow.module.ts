import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { MailModule } from "../auth/mail.module";
import { BorrowController } from "./borrow.controller";
import { BorrowService } from "./borrow.service";
import { BorrowReminderService } from "./borrow.reminder";
@Module({imports:[DatabaseModule,MailModule],controllers:[BorrowController],providers:[BorrowService,BorrowReminderService]})
export class BorrowModule {}
