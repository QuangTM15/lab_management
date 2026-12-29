import { Module } from "@nestjs/common";
import { Mailer } from "./mailer";

// Share one SMTP transport and one concurrency budget across all modules.
@Module({ providers: [Mailer], exports: [Mailer] })
export class MailModule {}
