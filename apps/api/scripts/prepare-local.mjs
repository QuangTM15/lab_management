import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

const apiEnv = new URL("../.env", import.meta.url);
const dbEnv = new URL("../.env.catalog.local", import.meta.url);
const read = (file) => parseEnv(readFileSync(file, "utf8"));
const url = (password) => `postgresql://lab_dev:${password}@127.0.0.1:55433/lab_catalog_demo`;

// Never run the local migration/seed workflow against a configured external DB.
if (
  process.env.DATABASE_URL !== undefined ||
  (existsSync(apiEnv) && read(apiEnv).DATABASE_URL !== undefined)
) {
  throw new Error(
    "Local setup stopped: DATABASE_URL already set in the shell or apps/api/.env. Use an isolated development checkout.",
  );
}

if (!existsSync(dbEnv)) {
  const pass = randomBytes(24).toString("hex");
  writeFileSync(dbEnv, `POSTGRES_PASSWORD=${pass}\nDATABASE_URL=${url(pass)}\n`, {
    mode: 0o600,
    flag: "wx",
  });
}
const values = read(dbEnv);
if (
  !/^[0-9a-f]{48}$/.test(values.POSTGRES_PASSWORD ?? "") ||
  values.DATABASE_URL !== url(values.POSTGRES_PASSWORD)
) {
  throw new Error("Unexpected apps/api/.env.catalog.local. Check the local configuration. No changes made.");
}
console.log("Local database config ready: 127.0.0.1:55433/lab_catalog_demo");
