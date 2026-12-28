CREATE TABLE "data_import_receipts" (
  "id" UUID PRIMARY KEY,
  "zone_id" UUID NOT NULL,
  "source_hash" VARCHAR(64) NOT NULL,
  "actor_id" UUID NOT NULL,
  "file_name" TEXT NOT NULL,
  "applied" INTEGER NOT NULL,
  "skipped" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("zone_id", "source_hash")
);
CREATE INDEX "data_import_receipts_created_at_idx" ON "data_import_receipts"("created_at");

CREATE TABLE "data_sheet_settings" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "spreadsheet_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "synced_at" TIMESTAMPTZ(3),
  "sync_state" TEXT NOT NULL DEFAULT 'READY',
  "synced_rows" INTEGER,
  "sync_run_id" UUID,
  "started_at" TIMESTAMPTZ(3)
);
