import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { PrismaService } from "../database/prisma.service";
import { audit, id, type Signed } from "../auth/policy";
import { requireZoneAccess } from "../auth/zone.policy";

const quantity = z.number().int().min(0).max(2147483647);

const countItemSchema = z.strictObject({
  inventoryId: id,
  expectedAvailable: quantity.nullable(),
  expectedUpdatedAt: z.iso.datetime(),
  actualAvailable: quantity,
  note: z.string().trim().max(2000).optional(),
});

const countSchema = z.strictObject({
  zoneId: id,
  note: z.string().trim().max(2000).optional(),
  items: z.array(countItemSchema).min(1).max(100),
});

@Injectable()
export class InventoryCountService {
  constructor(private readonly db: PrismaService) {}

  async count(request: Signed, body: unknown) {
    const parsed = countSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu kiểm kê không hợp lệ.",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const data = parsed.data;
    const ids = data.items.map((item) => item.inventoryId);

    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        "Danh sách kiểm kê chứa linh kiện bị trùng.",
      );
    }

    return this.db.$transaction(async (tx) => {
      const { user, zone } = await requireZoneAccess(
        tx,
        request,
        data.zoneId,
      );

      const inventories = await tx.inventory.findMany({
        where: {
          id: { in: ids },
          zoneId: zone.id,
          active: true,
          component: { active: true },
        },
        include: {
          component: {
            select: {
              id: true,
              name: true,
              unit: true,
            },
          },
        },
      });

      if (inventories.length !== ids.length) {
        throw new BadRequestException(
          "Có linh kiện không tồn tại, đã ngừng sử dụng hoặc không thuộc khu vực kiểm kê.",
        );
      }

      const records = new Map(
        inventories.map((item) => [item.id, item]),
      );

      for (const item of data.items) {
        const current = records.get(item.inventoryId)!;

        if (
          current.available !== item.expectedAvailable ||
          current.updatedAt.getTime() !==
            new Date(item.expectedUpdatedAt).getTime()
        ) {
          throw new ConflictException(
            `Tồn kho của "${current.component.name}" đã thay đổi. Vui lòng tải lại dữ liệu trước khi kiểm kê.`,
          );
        }

        const changed =
          current.available !== null &&
          current.available !== item.actualAvailable;

        if (changed && !item.note && !data.note) {
          throw new BadRequestException(
            `Cần nhập lý do điều chỉnh cho "${current.component.name}".`,
          );
        }
      }

      const batchId = randomUUID();
      const countedAt = new Date();

      let matched = 0;
      let adjusted = 0;
      let initialized = 0;

      const results = [];

      for (const item of data.items) {
        const current = records.get(item.inventoryId)!;
        const before = current.available;
        const after = item.actualAvailable;

        const difference =
          before === null ? null : after - before;

        if (before === null) {
          initialized++;
        } else if (difference === 0) {
          matched++;
        } else {
          adjusted++;
        }

        const updated = await tx.inventory.update({
          where: { id: current.id },
          data: {
            available: after,
            lastCountedAt: countedAt,
          },
        });

        await audit(
          tx,
          user.id,
          current.id,
          JSON.stringify({
            event: "INVENTORY_COUNT",
            batchId,
            zoneId: zone.id,
            componentId: current.componentId,
            componentName: current.component.name,
            before: {
              available: before,
              lastCountedAt: current.lastCountedAt,
            },
            after: {
              available: after,
              lastCountedAt: countedAt,
            },
            difference,
            note: item.note || data.note || null,
          }),
        );

        results.push({
          inventoryId: updated.id,
          componentId: current.componentId,
          name: current.component.name,
          unit: current.component.unit,
          before,
          after,
          difference,
          countedAt,
          updatedAt: updated.updatedAt,
        });
      }

      return {
        batchId,
        zone,
        countedAt,
        total: results.length,
        matched,
        adjusted,
        initialized,
        items: results,
      };
    }, {
      timeout: 30000,
    });
  }
}