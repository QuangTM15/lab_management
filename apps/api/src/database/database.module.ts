import { Controller, Get, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Controller("health")
class DatabaseHealthController {
  constructor(private readonly db: PrismaService) {}

  @Get("db")
  async check() {
    await this.db.read(() => this.db.inventory.findFirst({ select: { id: true } }));
    return { status: "ok", database: "postgresql" };
  }
}

@Module({
  controllers: [DatabaseHealthController],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
