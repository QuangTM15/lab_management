import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service";
import { audit, type Signed } from "../auth/policy";
import { requireInventoryAccess } from "../auth/zone.policy";
import { parseInventory } from "./inventory.validation";

const archiveSchema = z.strictObject({
  note: z.string()
    .trim()
    .min(1)
    .max(2000)
    .refine((value) => !value.includes("\0")),
  expectedUpdatedAt: z.iso.datetime(),
});

const restoreReceiveSchema = archiveSchema.extend({
  quantity: z.number().int().min(1).max(2147483647),
});

@Injectable()
export class InventoryArchiveService {
  constructor(private readonly db: PrismaService) {}

  archive(request: Signed, inventoryId: string, body: unknown) {
    return this.changeState(request, inventoryId, body, false);
  }

  restore(request: Signed, inventoryId: string, body: unknown) {
    return this.changeState(request, inventoryId, body, true);
  }

  restoreAndReceive(
    request: Signed,
    inventoryId: string,
    body: unknown,
  ) {
    const data = parseInventory(restoreReceiveSchema, body);

    return this.changeState(
      request,
      inventoryId,
      {
        note: data.note,
        expectedUpdatedAt: data.expectedUpdatedAt,
      },
      true,
      data.quantity,
    );
  }

  private async changeState(
    request: Signed,
    inventoryId: string,
    body: unknown,
    active: boolean,
    quantity = 0,
  ) {
    const data = parseInventory(archiveSchema, body);

    return this.db.$transaction(async (tx) => {
      const { user, zone, inventory } =
        await requireInventoryAccess(tx, request, inventoryId);

      if (
        inventory.updatedAt.getTime() !==
        new Date(data.expectedUpdatedAt).getTime()
      ) {
        throw new ConflictException(
          "Dữ liệu đã thay đổi. Vui lòng tải lại danh sách.",
        );
      }

      if (inventory.active === active) {
        throw new ConflictException(
          active
            ? "Linh kiện đang hoạt động."
            : "Linh kiện đã được lưu trữ.",
        );
      }

      const component = await tx.component.findUnique({
        where: { id: inventory.componentId },
        select: {
          id: true,
          name: true,
          active: true,
        },
      });

      if (!component?.active) {
        throw new ConflictException(
          "Linh kiện đã ngừng sử dụng trên hệ thống.",
        );
      }

      if (inventory.available !== 0) {
        throw new BadRequestException(
          inventory.available === null
            ? "Cần kiểm kê linh kiện trước khi lưu trữ."
            : "Tồn kho phải bằng 0 để thực hiện thao tác này.",
        );
      }

      const updated = await tx.inventory.update({
        where: { id: inventory.id },
        data: {
          active,
          archivedAt: active ? null : new Date(),
          archivedBy: active ? null : user.id,
          available: active ? quantity : 0,
        },
        include: {
          component: {
            include: { category: true },
          },
          zone: true,
        },
      });

      const context = {
        actorRole: user.role,
        zoneId: zone.id,
        zoneCode: zone.code,
        componentId: component.id,
        componentName: component.name,
      };

      await audit(
        tx,
        user.id,
        inventory.id,
        JSON.stringify({
          event: active
            ? "INVENTORY_RESTORE"
            : "INVENTORY_ARCHIVE",
          ...context,
          before: {
            active: inventory.active,
            available: inventory.available,
            archivedAt: inventory.archivedAt,
            archivedBy: inventory.archivedBy,
          },
          after: {
            active: updated.active,
            available: 0,
            archivedAt: updated.archivedAt,
            archivedBy: updated.archivedBy,
          },
          note: data.note,
        }),
      );

      if (active && quantity > 0) {
        await audit(
          tx,
          user.id,
          inventory.id,
          JSON.stringify({
            event: "INVENTORY_RECEIVE",
            ...context,
            source: "RESTORE_AND_RECEIVE",
            before: {
              available: 0,
            },
            after: {
              available: updated.available,
              received: quantity,
            },
            note: data.note,
          }),
        );
      }

      return updated;
    });
  }
}
