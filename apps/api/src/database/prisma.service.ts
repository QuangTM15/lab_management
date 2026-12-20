import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL missing. Run npm run db:setup for local development.");
    }
    super({
      adapter: new PrismaPg({ connectionString, max: 5, connectionTimeoutMillis: 3000 }),
    });
  }

  // Connect on demand so /api/health remains available during a DB outage.
  async read<T>(query: () => Promise<T>): Promise<T> {
    try {
      return await query();
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String(error.code) : "DB_READ";
      Logger.error(`Database read failed (${code})`, "PrismaService");
      throw new ServiceUnavailableException("Không thể đọc kho. Kiểm tra PostgreSQL và migration.");
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
