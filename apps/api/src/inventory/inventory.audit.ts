import { randomUUID } from "node:crypto";
import { audit, type Tx } from "../auth/policy";

export type InventoryEvent =
  | "INVENTORY_CREATE"
  | "INVENTORY_ATTACH"
  | "INVENTORY_UPDATE"
  | "COMPONENT_UPDATE"
  | "INVENTORY_RECEIVE"
  | "INVENTORY_COUNT"
  | "INVENTORY_ARCHIVE"
  | "INVENTORY_RESTORE";

type Actor = {
  id: string;
  role: "ADMIN" | "MANAGER" | "MEMBER";
};

type Zone = {
  id: string;
  code: string;
};

type Component = {
  id: string;
  name: string;
};

export type InventoryAuditInput = {
  event: InventoryEvent;
  actor: Actor;
  targetId: string;
  inventoryId?: string | null;
  zone?: Zone | null;
  component: Component;
  before: unknown;
  after: unknown;
  note?: string | null;
  batchId?: string | null;
  operationId?: string;
  difference?: number | null;
  source?: string;
};

export function writeInventoryAudit(tx: Tx, input: InventoryAuditInput) {
    return audit(tx, input.actor.id, input.targetId, JSON.stringify({
    schemaVersion: 1,
    module: "INVENTORY",
    event: input.event,
    operationId: input.operationId ?? randomUUID(),
    actorRole: input.actor.role,
    targetType: input.event === "COMPONENT_UPDATE" ? "COMPONENT" : "INVENTORY",
    inventoryId: input.inventoryId ?? null,
    zoneId: input.zone?.id ?? null,
    zoneCode: input.zone?.code ?? null,
    componentId: input.component.id,
    componentName: input.component.name,
    before: input.before,
    after: input.after,
    difference: input.difference ?? null,
    note: input.note ?? null,
    batchId: input.batchId ?? null,
    source: input.source ?? "MANUAL",
  }));
}
