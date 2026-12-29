import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "prisma/config";

for (const file of process.env.NODE_ENV === "production" ? [".env"] : [".env", ".env.catalog.local"]) {
  if (existsSync(file)) loadEnvFile(file);
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
});
