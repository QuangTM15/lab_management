import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../database/prisma.service";
import { Prisma } from "../generated/prisma/client";
import { writeInventoryAudit } from "./inventory.audit";

import {
  recheck,
  audit,
  type Signed,
  type Tx,
} from "../auth/policy";

import {
  requireZoneAccess,
  requireInventoryAccess,
  requireComponentAccess,
} from "../auth/zone.policy";

import {
  parseInventory,
  createComponentSchema,
  attachComponentSchema,
  updateComponentSchema,
  updateInventorySchema,
  receiveSchema,
  suggestSchema,
  manageQuerySchema,
} from "./inventory.validation";

import {
  normalizeName,
  suggestComponents,
} from "./inventory.search";

const inventoryInclude = {
  component: {
    include: {
      category: true,
    },
  },
  zone: true,
} as const;

async function checkCategory(
  tx: Tx,
  categoryId: string,
) {
  const category = await tx.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });

  if (!category) {
    throw new BadRequestException(
      "Danh mục linh kiện không tồn tại.",
    );
  }
}

async function writeHistory(
  tx: Tx,
  actor: string,
  target: string,
  event: string,
  before: unknown,
  after: unknown,
  note?: string | null,
) {
  return audit(
    tx,
    actor,
    target,
    JSON.stringify({
      event,
      before,
      after,
      note: note ?? null,
    }),
  );
}

@Injectable()
export class InventoryManageService {
  constructor(
    private readonly db: PrismaService,
  ) {}

  /*
   * Dữ liệu phục vụ form quản lý kho.
   */
  async options(request: Signed) {
    return this.db.$transaction(async (tx) => {
      const user = await recheck(tx, request);

      if (user.role === "MEMBER") {
        throw new ForbiddenException();
      }

      const zones = await tx.zone.findMany({
        where:
          user.role === "ADMIN"
            ? {}
            : {
                managers: {
                  some: { userId: user.id },
                },
              },
        orderBy: { code: "asc" },
      });

      const categories = await tx.category.findMany({
        orderBy: { name: "asc" },
      });

      return {
        role: user.role,
        zones,
        categories,
      };
    });
  }

  /*
   * Danh sách tồn kho trong phạm vi quản lý.
   */
  async list(
    request: Signed,
    query: Record<string, unknown>,
  ) {
    const data = parseInventory(
      manageQuerySchema,
      query,
    );

    return this.db.$transaction(async (tx) => {
      const user = await recheck(tx, request);

      if (user.role === "MEMBER") {
        throw new ForbiddenException();
      }

      if (data.zoneId) {
        await requireZoneAccess(
          tx,
          request,
          data.zoneId,
        );
      }

      const where: Prisma.InventoryWhereInput = {
        active: data.state === "active",
        component: { active: true },
        ...(data.zoneId
          ? { zoneId: data.zoneId }
          : {}),
        ...(user.role === "MANAGER"
          ? {
              zone: {
                managers: {
                  some: { userId: user.id },
                },
              },
            }
          : {}),
      };

      if (data.q) {
        const q = normalizeName(data.q);

        const matches = await tx.$queryRaw<
          { id: string }[]
        >`
          SELECT c.id
          FROM components c
          WHERE c.active = true
          AND (
            strpos(
              lower(unaccent(
                concat_ws(' ', c.name, c.model, c.specs)
              )),
              ${q}
            ) > 0
            OR word_similarity(
              ${q},
              lower(unaccent(
                concat_ws(' ', c.name, c.model)
              ))
            ) >= 0.35
          )
        `;

        where.componentId = {
          in: matches.map((item) => item.id),
        };
      }

      const total = await tx.inventory.count({
        where,
      });

      const items = await tx.inventory.findMany({
        where,
        include: inventoryInclude,
        orderBy: [
          { component: { name: "asc" } },
          { id: "asc" },
        ],
        skip: (data.page - 1) * data.limit,
        take: data.limit,
      });

      return {
        page: data.page,
        limit: data.limit,
        total,
        items,
      };
    });
  }

  /*
   * Tìm linh kiện tương tự trước khi thêm mới.
   */
  async suggest(
    request: Signed,
    query: Record<string, unknown>,
  ) {
    const data = parseInventory(
      suggestSchema,
      query,
    );

    return this.db.$transaction(async (tx) => {
      await requireZoneAccess(
        tx,
        request,
        data.zoneId,
      );

      return suggestComponents(
        tx,
        data.zoneId,
        data.q,
      );
    });
  }

  /*
   * Tạo Component mới và Inventory ban đầu.
   */
  async create(
    request: Signed,
    body: unknown,
  ) {
    const data = parseInventory(
      createComponentSchema,
      body,
    );

    return this.db.$transaction(async (tx) => {
      const { user } = await requireZoneAccess(
        tx,
        request,
        data.zoneId,
      );

      await checkCategory(
        tx,
        data.component.categoryId,
      );

      const candidates = await tx.component.findMany({
        where: { active: true },
        select: {
          id: true,
          name: true,
          model: true,
          specs: true,
          categoryId: true,
        },
      });

      const duplicate = candidates.find((item) =>
        normalizeName(item.name) ===
          normalizeName(data.component.name) &&
        normalizeName(item.model ?? "") ===
          normalizeName(data.component.model ?? "") &&
        normalizeName(item.specs ?? "") ===
          normalizeName(data.component.specs ?? "") &&
        item.categoryId === data.component.categoryId
      );

      if (duplicate) {
        throw new ConflictException({
          message:
            "Linh kiện này đã tồn tại. Hãy sử dụng linh kiện có sẵn.",
          componentId: duplicate.id,
        });
      }

      const component = await tx.component.create({
        data: data.component,
      });

      const inventory = await tx.inventory.create({
        data: {
          componentId: component.id,
          zoneId: data.zoneId,
          location: data.location,
          condition: data.condition,
          note: data.note,
          available: data.available,
        },
        include: inventoryInclude,
      });

      await writeInventoryAudit(tx, {
        event: "INVENTORY_CREATE",
        actor: user,
        targetId: inventory.id,
        inventoryId: inventory.id,
        zone: inventory.zone,
        component: inventory.component,
        before: null,
        after: inventory,
        note: inventory.note,
        difference: inventory.available,
      });

      return inventory;
    });
  }

  /*
   * Thêm Component đã có vào một khu vực khác.
   */
  async attach(
    request: Signed,
    body: unknown,
  ) {
    const data = parseInventory(
      attachComponentSchema,
      body,
    );

    return this.db.$transaction(async (tx) => {
      const { user } = await requireZoneAccess(
        tx,
        request,
        data.zoneId,
      );

      const component = await tx.component.findUnique({
        where: { id: data.componentId },
      });

      if (!component?.active) {
        throw new NotFoundException(
          "Linh kiện không tồn tại hoặc đã ngừng sử dụng.",
        );
      }

      const existing = await tx.inventory.findUnique({
        where: {
          componentId_zoneId: {
            componentId: data.componentId,
            zoneId: data.zoneId,
          },
        },
      });

      if (existing) {
        if (!existing.active) {
          throw new ConflictException({
            message:
              "Linh kiện đã được lưu trữ tại khu vực này. Hãy khôi phục trước khi nhập kho.",
            inventoryId: existing.id,
          });
        }

        throw new ConflictException({
          message:
            "Linh kiện đã có trong khu vực này. Hãy nhập thêm số lượng.",
          inventoryId: existing.id,
        });
      }

      const inventory = await tx.inventory.create({
        data,
        include: inventoryInclude,
      });

  await writeInventoryAudit(tx, {
    event: "INVENTORY_ATTACH",
    actor: user,
    targetId: inventory.id,
    inventoryId: inventory.id,
    zone: inventory.zone,
    component: inventory.component,
    before: null,
    after: inventory,
    note: inventory.note,
    difference: inventory.available,
  });

      return inventory;
    });
  }

  /*
   * Chỉnh sửa thông tin tồn kho tại một khu vực.
   * Không cho sửa số lượng qua API này.
   */
  async updateInventory(
    request: Signed,
    inventoryId: string,
    body: unknown,
  ) {
    const data = parseInventory(
      updateInventorySchema,
      body,
    );

    return this.db.$transaction(async (tx) => {
      const { user, inventory } =
        await requireInventoryAccess(
          tx,
          request,
          inventoryId,
        );

      if (!inventory.active) {
        throw new ConflictException(
          "Linh kiện đã được lưu trữ. Vui lòng khôi phục trước khi thao tác.",
        );
      }

      const updated = await tx.inventory.update({
        where: { id: inventoryId },
        data,
        include: inventoryInclude,
      });
  await writeInventoryAudit(tx, {
    event: "INVENTORY_UPDATE",
    actor: user,
    targetId: inventoryId,
    inventoryId,
    zone: updated.zone,
    component: updated.component,
    before: {
      location: inventory.location,
      condition: inventory.condition,
      note: inventory.note,
    },
    after: {
      location: updated.location,
      condition: updated.condition,
      note: updated.note,
    },
  });
      return updated;
    });
  }

  /*
   * Chỉnh sửa thông tin Component dùng chung.
   */
  async updateComponent(
    request: Signed,
    componentId: string,
    body: unknown,
  ) {
    const data = parseInventory(
      updateComponentSchema,
      body,
    );

    return this.db.$transaction(async (tx) => {
      const { user, component } =
        await requireComponentAccess(
          tx,
          request,
          componentId,
        );

      if (!component.active) {
        throw new ConflictException(
          "Linh kiện đã ngừng sử dụng.",
        );
      }

      if (data.categoryId) {
        await checkCategory(tx, data.categoryId);
      }

      const next = { ...component, ...data };

      const candidates = await tx.component.findMany({
        where: {
          active: true,
          id: { not: componentId },
        },
        select: {
          name: true,
          model: true,
          specs: true,
          categoryId: true,
        },
      });

      if (candidates.some((item) =>
        normalizeName(item.name) === normalizeName(next.name) &&
        normalizeName(item.model ?? "") === normalizeName(next.model ?? "") &&
        normalizeName(item.specs ?? "") === normalizeName(next.specs ?? "") &&
        item.categoryId === next.categoryId
      )) {
        throw new ConflictException(
          "Thông tin sau khi chỉnh sửa bị trùng với linh kiện khác.",
        );
      }

      const updated = await tx.component.update({
        where: { id: componentId },
        data,
      });
  await writeInventoryAudit(tx, {
    event: "COMPONENT_UPDATE",
    actor: user,
    targetId: componentId,
    component: updated,
    before: {
      name: component.name,
      model: component.model,
      categoryId: component.categoryId,
      unit: component.unit,
      description: component.description,
      specs: component.specs,
    },
    after: {
      name: updated.name,
      model: updated.model,
      categoryId: updated.categoryId,
      unit: updated.unit,
      description: updated.description,
      specs: updated.specs,
    },
  });
      return updated;
    });
  }

  /*
   * Nhập thêm số lượng vào tồn kho hiện tại.
   */
  async receive(
    request: Signed,
    inventoryId: string,
    body: unknown,
  ) {
    const data = parseInventory(
      receiveSchema,
      body,
    );

    return this.db.$transaction(async (tx) => {
      const { user, inventory } =
        await requireInventoryAccess(
          tx,
          request,
          inventoryId,
        );

      if (!inventory.active) {
        throw new ConflictException(
          "Linh kiện đã được lưu trữ. Vui lòng khôi phục trước khi thao tác.",
        );
      }

      const component = await tx.component.findUnique({
        where: { id: inventory.componentId },
        select: { active: true },
      });

      if (!component?.active) {
        throw new ConflictException(
          "Linh kiện đã ngừng sử dụng.",
        );
      }

      if (inventory.available === null) {
        throw new ConflictException(
          "Linh kiện chưa được kiểm kê. Cần xác định số lượng hiện tại trước khi nhập thêm.",
        );
      }

      if (
        inventory.available + data.quantity >
        2147483647
      ) {
        throw new BadRequestException(
          "Số lượng tồn kho vượt giới hạn.",
        );
      }

      const updated = await tx.inventory.update({
        where: { id: inventoryId },
        data: {
          available: {
            increment: data.quantity,
          },
        },
        include: inventoryInclude,
      });
  await writeInventoryAudit(tx, {
    event: "INVENTORY_RECEIVE",
    actor: user,
    targetId: inventoryId,
    inventoryId,
    zone: updated.zone,
    component: updated.component,
    before: {
      available: inventory.available,
    },
    after: {
      available: updated.available,
      received: data.quantity,
    },
    difference: data.quantity,
    note: data.note,
  });
      return updated;
    });
  }
}
