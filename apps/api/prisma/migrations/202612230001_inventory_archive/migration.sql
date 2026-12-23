ALTER TABLE "inventory"
ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "archived_at" TIMESTAMPTZ(3),
ADD COLUMN "archived_by" UUID;

CREATE INDEX "inventory_zone_id_active_idx"
ON "inventory" ("zone_id", "active");

ALTER TABLE "inventory"
ADD CONSTRAINT "inventory_archive_state_check"
CHECK (
  (
    "active" = true
    AND "archived_at" IS NULL
    AND "archived_by" IS NULL
  )
  OR
  (
    "active" = false
    AND "archived_at" IS NOT NULL
    AND "archived_by" IS NOT NULL
    AND "available" IS NOT NULL
    AND "available" = 0
  )
);